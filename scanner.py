#!/usr/bin/env python3
"""Internship alert scanner.

Checks engineering employers' public job boards for new intern and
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
import concurrent.futures as cf
import datetime as dt
import gzip
import hashlib
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (compatible; internship-alerts/0.1)"

INTERN_RE = re.compile(r"\b(intern|interns|internship|co-?op|summer\s+20\d\d|student)\b", re.I)

FIELDS = {
    "aerospace": r"aero|propulsion|flight|gnc|guidance|structures|thermal|orbital|mission|launch|rocket|spacecraft|satellite|avionics|turbomachinery|\bdrone\b|\buav\b|spaceops",
    "mechanical": r"mechanical|mechatronic|robotic|design engineer|manufacturing|production engineer|test engineer|materials|tooling|quality|turbomachinery|naval architect|acoustic|multiphysics|vehicle dynamics",
    "electrical": r"electrical|electronics|electronic (?:design|component|engineer|system)|\brf\b|antenna|power|hardware|pcb|fpga|asic|analog|circuit|signal processing|semiconductor|silicon|controls|\bsoc (?:model|design|archit)|design verification|physical design|\bchip\b|photonic|\boptics\b|optical (?:sensing|metrology)|\blasers?\b|energy storage",
    "software": r"software|data|machine learning|\bml\b|\bai\b|embedded|firmware|cyber|security operations|\bit\b|front.?end|back.?end|full.?stack|devops|\bui\b|mobile|reconstruction|computer (?:vision|science)|\bperception\b|state estimation|\bslam\b|\bautonomy\b|autonomous driving|\bswe\b|information technology|python",
    "civil": r"civil|structural|\bconstruction|public works|hydrology|geotech|transportation|traffic|\bwater\b|wastewater|hydraul|survey|environmental|\bbim\b|land/site development|land development",
    "chemical": r"chemical|process engineer|battery|\bcells?\b|chemistry|materials science",
    # Bare "operations" is usually a business role (sales/people/fund operations), so only engineering kinds count.
    "industrial": r"industrial|manufacturing engineer|(?:technical|manufacturing|plant|production|space) operations|operations (?:engineer|research)|supply chain|lean|production (?:engineer|planning|control)",
    "biomedical": r"biomedical|medical|clinical|bio",
    "nuclear": r"nuclear|reactor|fusion|plasma",
    "systems": r"systems|integration|test|validation|reliability|modeling (?:&|and) simulation",
    "business": r"business|finance|marketing|sales|legal|people|recruit|communications",
}


class NotModified(Exception):
    """The board hasn't changed since our last check (HTTP 304), so nothing was downloaded."""


# ETag per board URL, so an unchanged board answers "304 not modified" with no download.
ETAGS = {}
_host_locks, _host_last = {}, {}
_host_guard = threading.Lock()
_local = threading.local()  # _local.full: skip the ETag for this thread's current company


def host_wait(host, gap):
    """Space requests to one host by at least `gap` seconds, across threads."""
    with _host_guard:
        lock = _host_locks.setdefault(host, threading.Lock())
    with lock:
        wait = _host_last.get(host, 0) + gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _host_last[host] = time.monotonic()


def http_json(url, body=None, timeout=30, gap=0):
    data = None
    headers = {"User-Agent": UA, "Accept": "application/json", "Accept-Encoding": "gzip"}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    elif url in ETAGS and not getattr(_local, "full", False):
        headers["If-None-Match"] = ETAGS[url]
    host = url.split("/")[2]
    for attempt in range(2):
        if gap:
            host_wait(host, gap)
        req = urllib.request.Request(url, data=data, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.decompress(raw)
                if body is None and r.headers.get("ETag"):
                    ETAGS[url] = r.headers["ETag"]
                return json.loads(raw.decode("utf-8", "replace"))
        except urllib.error.HTTPError as e:
            if e.code == 304:
                raise NotModified()
            # Be polite: if the site says "slow down", wait as long as it asks (up to 30s), once.
            if e.code == 429 and attempt == 0:
                wait = int(e.headers.get("Retry-After") or 15)
                time.sleep(min(wait, 30))
                continue
            raise


def is_intern(title):
    return bool(INTERN_RE.search(title))


# Words that make a role non-engineering (InternSignal is engineering-only), unless the title
# also names engineering work: "Sales Data Analyst Intern" is sales, "Sales Engineer Intern" is not.
NON_ENG_RE = re.compile(r"\b(legal|counsel|paralegal|marketing|sales|finance|financial|accounting|accountant|recruit\w*|"
                        r"talent|human resources|people (?:operations|partner)|mba|medical writ\w*|middle office|"
                        r"trade operations|creative|communications|public relations|brand|social media|investment|"
                        r"equity|tax|audit|treasury)\b", re.I)
ENG_WORD_RE = re.compile(r"engineer|developer|scientist|technician|programmer|robotic|hardware|software|firmware|"
                         r"mechanical|electrical|aerospace|civil|chemical|nuclear|cyber", re.I)


# Business roles even when the title names an engineering field ("Business Development (Aerospace) Intern").
BIZ_RE = re.compile(r"\bbusiness development\b", re.I)


def tag_fields(title):
    t = title.lower()
    if BIZ_RE.search(t) and not re.search(r"engineer", t):
        return ["business"]
    tags = [name for name, pat in FIELDS.items() if re.search(pat, t)]
    # "Engineering Intern" and the like name no field but are still engineering roles.
    if not tags and re.search(r"engineer", t):
        tags = ["engineering"]
    if NON_ENG_RE.search(t) and not ENG_WORD_RE.search(t):
        tags = ["business"]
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
            # Workday throttles bursts, so keep at least 3 seconds between requests to one host.
            d = http_json(f"{base}/jobs", {"appliedFacets": {}, "limit": 20, "offset": offset, "searchText": term}, gap=3)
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


def fetch_smartrecruiters(c):
    """SmartRecruiters' public Posting API (meant for career sites and job boards).
    Big employers list thousands of jobs here, so ask only for intern and co-op matches."""
    ids = set()
    for term in ("intern", "co-op", "student"):
        offset = 0
        while offset < 500:
            d = http_json(f"https://api.smartrecruiters.com/v1/companies/{c['slug']}/postings"
                          f"?q={urllib.parse.quote(term)}&limit=100&offset={offset}", gap=0.3)
            posts = d.get("content", [])
            for j in posts:
                if j["id"] in ids:
                    continue
                ids.add(j["id"])
                loc = j.get("location") or {}
                yield {
                    "id": f"sr:{c['slug']}:{j['id']}",
                    "title": (j.get("name") or "").strip(),
                    "location": ", ".join(x for x in (loc.get("city"), loc.get("region"), (loc.get("country") or "").upper()) if x),
                    "url": f"https://jobs.smartrecruiters.com/{c['slug']}/{j['id']}",
                    "posted": (j.get("releasedDate") or "")[:10],
                    "posted_at": j.get("releasedDate") or "",
                }
            if len(posts) < 100:
                break
            offset += 100


def fetch_workable(c):
    """Workable's public job widget feed (what companies embed on their own sites)."""
    d = http_json(f"https://apply.workable.com/api/v1/widget/accounts/{c['slug']}", gap=0.5)
    for j in d.get("jobs", []):
        loc = ", ".join(x for x in (j.get("city"), j.get("state"), j.get("country")) if x)
        yield {
            "id": f"wk:{c['slug']}:{j.get('shortcode')}",
            "title": (j.get("title") or "").strip(),
            "location": loc,
            "url": j.get("url") or j.get("shortlink") or "",
            "posted": (j.get("published_on") or "")[:10],
            "posted_at": "",
        }


FETCHERS = {"greenhouse": fetch_greenhouse, "lever": fetch_lever, "ashby": fetch_ashby, "workday": fetch_workday,
            "smartrecruiters": fetch_smartrecruiters, "workable": fetch_workable}

# How many boards of each hiring system are checked at once. Greenhouse starts answering
# "429 slow down" above a handful of parallel requests; Workday gets one host at a time per thread.
WORKERS = {"greenhouse": 4, "lever": 3, "ashby": 2, "workday": 3, "smartrecruiters": 2, "workable": 2}
# Default minutes between checks of one company. Hand-picked companies (no "every" set) are
# checked on every run; the big list rotates so each run only touches a slice of it.
DEFAULT_EVERY = {"workday": 5}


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
    fails = {}  # "hiring system: error" -> company keys, saved with the run so broken boards are easy to find

    # Last run's open postings, by company: kept as they were for any company that isn't
    # checked this run (not due yet, unchanged since last check, or its board failed),
    # so one flaky board never makes its postings look closed.
    prev = load(os.path.join(ROOT, "docs", "jobs.json"), {})
    prev_jobs = prev.get("jobs", [])
    name_to_key = {c["name"]: c["key"] for c in companies}
    carried = {}
    for p in prev_jobs:
        carried.setdefault(p.get("ck") or name_to_key.get(p.get("company")), []).append(p)

    # When each company was last checked, plus board ETags. Kept outside git (cache/), so a
    # missing cache just means everything is checked once.
    cache_path = os.path.join(ROOT, "cache", "checks.json")
    cache = {} if args.only else load(cache_path, {})
    # The cache only describes the run that wrote it. If that run's results never reached
    # git (a failed push, then a reset to GitHub's copy), "unchanged since last check" would
    # be measured against postings we no longer have, so start fresh instead.
    # Fingerprint: the open postings list as this run starts. It matches the cache whenever
    # the last run's results are what we have now (saved, or nothing changed).
    try:
        with open(os.path.join(ROOT, "state", "open_ids.txt"), "rb") as f:
            start_fp = hashlib.md5(f.read()).hexdigest()
    except FileNotFoundError:
        start_fp = ""
    if cache.get("fp") != start_fp:
        cache = {}
    ETAGS.update(cache.get("etags", {}))
    last_at = cache.get("last", {})
    # Companies whose board said "429 slow down" even after a wait rest for 30 minutes.
    cooling = {k: v for k, v in cache.get("cooling", {}).items() if v > time.time()}
    t_now = time.time()
    minute = int(t_now // 60)

    def due(c):
        every = c.get("every", DEFAULT_EVERY.get(c["ats"], 0))
        if args.only:
            return True
        if cooling.get(c["key"], 0) > t_now:
            return False
        if every <= 1 or c["key"] not in scanned:
            return True
        elapsed = t_now - last_at.get(c["key"], 0)
        # Spread the rotation: each company gets its own minute slot inside its interval.
        slot = int(hashlib.md5(c["key"].encode()).hexdigest(), 16) % every
        return elapsed >= (every + 1) * 60 or (minute % every == slot and elapsed >= (every - 1) * 60)

    def check(c):
        # A never-scanned company: we hold none of its postings, so always download in full.
        _local.full = c["key"] not in scanned
        try:
            return c, list(FETCHERS[c["ats"]](c)), None
        except NotModified:
            return c, None, "unchanged"
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError, OSError) as e:
            return c, None, e

    todo = [c for c in companies if due(c)]
    results = {}
    pools = {ats: cf.ThreadPoolExecutor(WORKERS.get(ats, 2)) for ats in {c["ats"] for c in todo}}
    futures = [pools[c["ats"]].submit(check, c) for c in todo]
    for f in futures:
        c, postings, err = f.result()
        results[c["key"]] = (postings, err)
    for pool in pools.values():
        pool.shutdown()
    print(f"checked {len(todo)} of {len(companies)} companies this run "
          f"({sum(1 for v in results.values() if v[1] == 'unchanged')} unchanged since last check)")

    for c in companies:
        if c["key"] not in results:
            open_now.extend(carried.get(c["key"], []))
            continue
        postings, err = results[c["key"]]
        if err == "unchanged":
            last_at[c["key"]] = t_now
            open_now.extend(carried.get(c["key"], []))
            continue
        if err is not None:
            if isinstance(err, urllib.error.HTTPError) and err.code == 429:
                cooling[c["key"]] = t_now + 30 * 60
            report.append(f"FAIL {c['name']}: {err}")
            code = f"HTTP {err.code}" if isinstance(err, urllib.error.HTTPError) else type(err).__name__
            fails.setdefault(f"{c['ats']}: {code}", []).append(c["key"])
            open_now.extend(carried.get(c["key"], []))
            continue
        last_at[c["key"]] = t_now
        interns = [p for p in postings if is_intern(p["title"])]
        report.append(f"ok   {c['name']}: {len(postings)} postings, {len(interns)} intern")
        for p in interns:
            p["company"] = c["name"]
            p["ck"] = c["key"]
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

    if not args.only:
        live = {c["key"] for c in companies}
        end_fp = hashlib.md5(("\n".join(sorted(p["id"] for p in open_now)) + "\n").encode()).hexdigest()
        save(cache_path, {"fp": end_fp, "last": {k: v for k, v in last_at.items() if k in live}, "etags": ETAGS, "cooling": cooling})

    for p in open_now:  # carried-over postings get the current tagging rules too
        p["fields"] = tag_fields(p["title"])
    open_now.sort(key=lambda p: p["first_seen"], reverse=True)
    save(os.path.join(ROOT, "state", "seen.json"), seen)
    save(os.path.join(ROOT, "docs", "jobs.json"), {"updated": now, "tracked": len(companies), "jobs": open_now})
    save(os.path.join(ROOT, "out", "new.json"), new)
    save(os.path.join(ROOT, "state", "companies_scanned.json"), sorted(scanned))
    # Plain list of open posting ids: the workflow saves a run only when this or seen.json changes.
    with open(os.path.join(ROOT, "state", "open_ids.txt"), "w") as f:
        f.write("\n".join(sorted(p["id"] for p in open_now)) + "\n")
    append_jsonl(os.path.join(ROOT, "state", "lag.jsonl"), lag_rows)
    run = {"at": now, "companies_ok": sum(r.startswith("ok") for r in report),
           "companies_failed": sum(r.startswith("FAIL") for r in report), "new": len(new)}
    if fails:  # count per error, plus up to 5 company keys each
        run["fails"] = {k: {"n": len(v), "keys": v[:5]} for k, v in sorted(fails.items())}
    append_jsonl(os.path.join(ROOT, "state", "runs.jsonl"), [run])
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
    if report and all(r.startswith("FAIL") for r in report) and not open_now:
        sys.exit(1)


if __name__ == "__main__":
    main()
