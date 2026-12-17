#!/usr/bin/env python3
"""Internship alert scanner.

Checks aerospace, space and defense company job boards for new intern and
co-op postings, remembers what it has already seen, and writes:

  state/seen.json      ids of every posting already seen
  docs/jobs.json       the current open intern postings (the website reads this)
  out/new.json         postings that are new since the last run
  out/new.md           the same, as an email-ready list

Only Python's standard library is used, so it runs anywhere (GitHub Actions,
a laptop, a Claude routine).

Usage:
  python scanner.py            normal run
  python scanner.py --seed     first run: record everything as seen, alert nothing
  python scanner.py --only spacex,boeing   test a few companies
"""

import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (compatible; internship-alerts/0.1)"

INTERN_RE = re.compile(r"\b(intern|interns|internship|co-?op|summer\s+20\d\d|student)\b", re.I)

FIELDS = {
    "aerospace": r"aero|propulsion|flight|gnc|guidance|structures|thermal|orbital|mission|launch|rocket|spacecraft|satellite|avionics",
    "mechanical": r"mechanical|design engineer|manufacturing|production|test engineer|materials|tooling|quality",
    "electrical": r"electrical|electronics|rf\b|antenna|power|hardware|pcb|fpga",
    "software": r"software|data|machine learning|\bml\b|\bai\b|embedded|firmware|cyber|it\b",
    "civil": r"civil|structural|construction|geotech|transportation|environmental",
    "chemical": r"chemical|process engineer|battery|cell|chemistry|materials science",
    "industrial": r"industrial|manufacturing engineer|operations|supply chain|lean|production",
    "biomedical": r"biomedical|medical|clinical|bio",
    "nuclear": r"nuclear|reactor|fusion",
    "systems": r"systems|integration|test|validation|reliability",
    "business": r"business|finance|marketing|sales|legal|people|recruit|communications",
}


def http_json(url, body=None, timeout=30):
    data = None
    headers = {"User-Agent": UA, "Accept": "application/json"}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    for attempt in range(2):
        req = urllib.request.Request(url, data=data, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            # Be polite: if the site says "slow down", wait as long as it asks, once.
            if e.code == 429 and attempt == 0:
                wait = int(e.headers.get("Retry-After") or 30)
                time.sleep(min(wait, 120))
                continue
            raise


def is_intern(title):
    return bool(INTERN_RE.search(title))


def tag_fields(title):
    t = title.lower()
    tags = [name for name, pat in FIELDS.items() if re.search(pat, t)]
    return tags or ["other"]


# ---------- one fetcher per hiring system ----------

def fetch_greenhouse(c):
    d = http_json(f"https://boards-api.greenhouse.io/v1/boards/{c['slug']}/jobs")
    for j in d.get("jobs", []):
        yield {
            "id": f"gh:{c['slug']}:{j['id']}",
            "title": j.get("title", "").strip(),
            "location": (j.get("location") or {}).get("name", ""),
            "url": j.get("absolute_url", ""),
            "posted": (j.get("first_published") or j.get("updated_at") or "")[:10],
        }


def fetch_lever(c):
    d = http_json(f"https://api.lever.co/v0/postings/{c['slug']}?mode=json")
    for j in d:
        cats = j.get("categories") or {}
        ts = j.get("createdAt")
        yield {
            "id": f"lv:{c['slug']}:{j['id']}",
            "title": j.get("text", "").strip(),
            "location": cats.get("location", ""),
            "url": j.get("hostedUrl", ""),
            "posted": dt.datetime.fromtimestamp(ts / 1000, dt.timezone.utc).strftime("%Y-%m-%d") if ts else "",
        }


def fetch_ashby(c):
    d = http_json(f"https://api.ashbyhq.com/posting-api/job-board/{c['slug']}")
    for j in d.get("jobs", []):
        yield {
            "id": f"ab:{c['slug']}:{j['id']}",
            "title": j.get("title", "").strip(),
            "location": j.get("location", ""),
            "url": j.get("jobUrl", ""),
            "posted": (j.get("publishedAt") or "")[:10],
        }


def fetch_workday(c):
    """Workday career sites have a public JSON search used by their own pages."""
    base = f"https://{c['host']}/wday/cxs/{c['tenant']}/{c['site']}"
    seen_paths = set()
    for term in c.get("search", ["intern", "co-op"]):
        offset = 0
        while offset < 200:
            d = http_json(f"{base}/jobs", {"appliedFacets": {}, "limit": 20, "offset": offset, "searchText": term})
            posts = d.get("jobPostings", [])
            for j in posts:
                path = j.get("externalPath", "")
                if not path or path in seen_paths:
                    continue
                seen_paths.add(path)
                yield {
                    "id": f"wd:{c['tenant']}:{path.rsplit('_', 1)[-1]}",
                    "title": j.get("title", "").strip(),
                    "location": j.get("locationsText", ""),
                    "url": f"https://{c['host']}/en-US/{c['site']}{path}",
                    "posted": j.get("postedOn", ""),  # e.g. "Posted Today"
                }
            if len(posts) < 20:
                break
            offset += 20
            time.sleep(0.5)


FETCHERS = {"greenhouse": fetch_greenhouse, "lever": fetch_lever, "ashby": fetch_ashby, "workday": fetch_workday}


# ---------- main run ----------

def load(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(obj, f, indent=1, ensure_ascii=False)
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", action="store_true", help="record everything as seen, alert nothing")
    ap.add_argument("--only", default="", help="comma-separated company keys to test")
    args = ap.parse_args()

    companies = load(os.path.join(ROOT, "companies.json"), [])
    if args.only:
        keep = {k.strip().lower() for k in args.only.split(",")}
        companies = [c for c in companies if c["key"] in keep]

    seen = load(os.path.join(ROOT, "state", "seen.json"), {})
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    open_now, new, report = [], [], []

    for i, c in enumerate(companies):
        if i:
            time.sleep(2)  # space out requests so no site gets hammered
        try:
            postings = list(FETCHERS[c["ats"]](c))
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as e:
            report.append(f"FAIL {c['name']}: {e}")
            continue
        interns = [p for p in postings if is_intern(p["title"])]
        report.append(f"ok   {c['name']}: {len(postings)} postings, {len(interns)} intern")
        for p in interns:
            p["company"] = c["name"]
            p["fields"] = tag_fields(p["title"])
            if p["id"] not in seen:
                # On the first (seed) run, date old postings by when the company posted them,
                # so they don't all look brand new on the website.
                stamp = now
                if args.seed and re.match(r"\d{4}-\d{2}-\d{2}$", p.get("posted", "")):
                    stamp = p["posted"] + "T00:00Z"
                seen[p["id"]] = stamp
                if not args.seed:
                    new.append(p)
            p["first_seen"] = seen[p["id"]]
            open_now.append(p)

    open_now.sort(key=lambda p: p["first_seen"], reverse=True)
    save(os.path.join(ROOT, "state", "seen.json"), seen)
    save(os.path.join(ROOT, "docs", "jobs.json"), {"updated": now, "jobs": open_now})
    save(os.path.join(ROOT, "out", "new.json"), new)

    lines = [f"# {len(new)} new internship posting(s), {now}", ""]
    for p in new:
        lines.append(f"- **{p['company']}**: [{p['title']}]({p['url']}) ({p['location'] or 'location not listed'})")
    with open(os.path.join(ROOT, "out", "new.md"), "w") as f:
        f.write("\n".join(lines) + "\n")

    print("\n".join(report))
    print(f"open intern postings: {len(open_now)}, new this run: {len(new)}")
    if any(r.startswith("FAIL") for r in report) and not open_now:
        sys.exit(1)


if __name__ == "__main__":
    main()
