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
            "posted_at": j.get("first_published") or "",  # exact publish time, for speed tracking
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
            "posted_at": dt.datetime.fromtimestamp(ts / 1000, dt.timezone.utc).isoformat() if ts else "",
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
            "posted_at": j.get("publishedAt") or "",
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


def parse_ts(s):
    """Parse an ISO timestamp from a job board (or our own HH:MMZ stamps) to an aware datetime."""
    if not s:
        return None
    s = s.strip().replace("Z", "+00:00")
    try:
        t = dt.datetime.fromisoformat(s)
    except ValueError:
        return None
    return t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc)


def append_jsonl(path, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "a") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")


def speed_summary(lag_path, days=30):
    """How fast we catch postings: minutes from the company publishing to our first sighting."""
    cutoff = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)
    lags, by_co = [], {}
    if os.path.exists(lag_path):
        for line in open(lag_path):
            try:
                r = json.loads(line)
            except ValueError:
                continue
            t = parse_ts(r.get("first_seen"))
            if not t or t < cutoff or r.get("lag_min") is None or r.get("suspect"):
                continue
            lags.append(r["lag_min"])
            by_co.setdefault(r["company"], []).append(r["lag_min"])

    def pct(xs, q):
        xs = sorted(xs)
        return xs[min(len(xs) - 1, int(q * len(xs)))] if xs else None

    return {
        "window_days": days,
        "postings_measured": len(lags),
        "median_min": pct(lags, 0.5),
        "p90_min": pct(lags, 0.9),
        "within_60_min_pct": round(100 * sum(x <= 60 for x in lags) / len(lags)) if lags else None,
        "by_company_median_min": {c: pct(v, 0.5) for c, v in sorted(by_co.items())},
    }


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
    scanned = set(load(os.path.join(ROOT, "state", "companies_scanned.json"), []))
    lag_rows = []
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    open_now, new, report = [], [], []

    for i, c in enumerate(companies):
        if i:
            time.sleep(1)  # space out requests so no site gets hammered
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
                # A company's first scan is a seed for that company: its backlog isn't "new",
                # so it isn't alerted and is dated by the company's own posting date.
                first_scan = args.seed or c["key"] not in scanned
                stamp = now
                if first_scan and re.match(r"\d{4}-\d{2}-\d{2}$", p.get("posted", "")):
                    stamp = p["posted"] + "T00:00Z"
                seen[p["id"]] = stamp
                if not first_scan:
                    new.append(p)
                    # Speed check: compare the company's own publish time with when we first saw it.
                    # Skip companies scanned for the first time (their whole backlog looks "new").
                    pub, seen_t = parse_ts(p.get("posted_at")), parse_ts(now)
                    if c["key"] in scanned and pub and seen_t:
                        lag = round((seen_t - pub).total_seconds() / 60)
                        lag_rows.append({
                            "id": p["id"], "company": c["name"], "title": p["title"],
                            "posted_at": p["posted_at"], "first_seen": now, "lag_min": lag,
                            # Over 3 days usually means a repost or a back-dated listing, not a slow catch.
                            "suspect": lag > 3 * 24 * 60 or lag < -5,
                        })
            p["first_seen"] = seen[p["id"]]
            open_now.append(p)
        scanned.add(c["key"])

    open_now.sort(key=lambda p: p["first_seen"], reverse=True)
    save(os.path.join(ROOT, "state", "seen.json"), seen)
    save(os.path.join(ROOT, "docs", "jobs.json"), {"updated": now, "tracked": len(companies), "jobs": open_now})
    save(os.path.join(ROOT, "out", "new.json"), new)
    save(os.path.join(ROOT, "state", "companies_scanned.json"), sorted(scanned))
    # Plain list of open posting ids: the workflow saves a run only when this or seen.json changes.
    with open(os.path.join(ROOT, "state", "open_ids.txt"), "w") as f:
        f.write("\n".join(sorted(p["id"] for p in open_now)) + "\n")
    append_jsonl(os.path.join(ROOT, "state", "lag.jsonl"), lag_rows)
    append_jsonl(os.path.join(ROOT, "state", "runs.jsonl"), [{
        "at": now, "companies_ok": sum(r.startswith("ok") for r in report),
        "companies_failed": sum(r.startswith("FAIL") for r in report), "new": len(new)}])
    speed = speed_summary(os.path.join(ROOT, "state", "lag.jsonl"))
    speed["updated"] = now
    save(os.path.join(ROOT, "docs", "speed.json"), speed)

    lines = [f"# {len(new)} new internship posting(s), {now}", ""]
    for p in new:
        lines.append(f"- **{p['company']}**: [{p['title']}]({p['url']}) ({p['location'] or 'location not listed'})")
    with open(os.path.join(ROOT, "out", "new.md"), "w") as f:
        f.write("\n".join(lines) + "\n")

    print("\n".join(report))
    print(f"open intern postings: {len(open_now)}, new this run: {len(new)}")
    for r in lag_rows:
        print(f"speed: {r['company']} | {r['title']} | caught {r['lag_min']} min after posting" + (" (suspect)" if r["suspect"] else ""))
    print(f"speed, last 30 days: median {speed['median_min']} min, 90% within {speed['p90_min']} min, "
          f"{speed['postings_measured']} postings measured")
    if any(r.startswith("FAIL") for r in report) and not open_now:
        sys.exit(1)


if __name__ == "__main__":
    main()
