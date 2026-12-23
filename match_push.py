#!/usr/bin/env python3
"""Send new job descriptions to the `match` function, which compares them with student profiles (delivery/match).

Runs at the end of every notify.py. It tells the function which roles are open, gets back the ids
it hasn't read yet, fetches those descriptions from the companies' own public boards, and posts them.
Requests are signed with MATCH_KEY, or BUTTONDOWN_API_KEY when that isn't set. Off until alerts.json has "matching": true.
"""
import functools, hashlib, hmac, html, json, os, re, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.abspath(__file__))
API = os.environ.get("MATCH_API", "https://zlndifxflsisksppjnso.supabase.co/functions/v1/match")
STATE = os.path.join(ROOT, "out", "match.json")
UA = "InternSignal/1.0 (+https://internsignal.com)"
QUIET = 600       # with nothing new, still check in every 10 minutes so anything left waiting gets finished
BUDGET = 25       # seconds of fetching descriptions; whatever is left waits for the next run


def call(body, key):
    raw, ts = json.dumps(body).encode(), str(int(time.time()))
    sign = hmac.new(key.encode(), f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
    req = urllib.request.Request(API, data=raw, headers={"Content-Type": "application/json", "x-ts": ts, "x-sign": sign, "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"}), timeout=10) as r:
        return json.load(r)


@functools.lru_cache(maxsize=None)
def board(url):
    """Ashby and Workable return a company's whole board, so ask once per company."""
    return get(url)


def plain(s):
    s = html.unescape(html.unescape(s or ""))
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", s, flags=re.S | re.I)
    s = re.sub(r"</(p|li|h\d|div|tr)>|<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"[ \t\xa0]+", " ", re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"\s*\n\s*", "\n", s).strip()


def describe(job_id):
    """The posting's text, from the same public board the scanner reads."""
    kind, slug, jid = job_id.split(":", 2)
    if kind == "gh":
        return plain(get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs/{jid}")["content"])
    if kind == "lv":
        d = get(f"https://api.lever.co/v0/postings/{slug}/{jid}")
        return plain("\n".join([d.get("descriptionPlain", "")] + [f"{x['text']}\n{x['content']}" for x in d.get("lists", [])] + [d.get("additionalPlain", "")]))
    if kind == "ab":
        d = board(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")
        return plain(next(j for j in d["jobs"] if j["id"] == jid)["descriptionPlain"])
    if kind == "sr":
        parts = get(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings/{jid}")["jobAd"]["sections"]
        return plain("\n".join(f"{p.get('title', '')}\n{p.get('text', '')}" for p in parts.values() if p))
    if kind == "wk":
        d = board(f"https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true")
        return plain(next(j for j in d["jobs"] if j["shortcode"] == jid)["description"])
    raise ValueError(f"no reader for {kind}")


def main():
    key = os.environ.get("MATCH_KEY") or os.environ.get("BUTTONDOWN_API_KEY")
    if not key or not json.load(open(os.path.join(ROOT, "alerts.json"))).get("matching"):
        return
    jobs = {j["id"]: j for j in json.load(open(os.path.join(ROOT, "docs", "jobs.json")))["jobs"]}
    # Newest first, so a role that just opened is read before the backlog.
    ids = sorted(jobs, key=lambda i: jobs[i]["first_seen"], reverse=True)
    mark = hashlib.sha256("\n".join(sorted(ids)).encode()).hexdigest()
    try:
        last = json.load(open(STATE))
    except (FileNotFoundError, ValueError):
        last = {}
    # When the field rules change, roles that were already read need their new fields too.
    tags = {i: jobs[i]["fields"] for i in sorted(ids)}
    tagged = hashlib.sha256(json.dumps(tags).encode()).hexdigest()
    retag = {"fields": tags} if last.get("tagged") != tagged else {}
    if last.get("mark") == mark and not retag and not last.get("more") and time.time() - last.get("at", 0) < QUIET:
        return
    started, need = time.time(), call({"action": "sync", "open": ids, **retag}, key)["need"]

    def load(i):
        if time.time() - started > BUDGET:
            return i, None  # not tried yet
        try:
            return i, describe(i)
        except Exception as e:
            print(f"match: no description for {i}: {e!r}"[:200])
            return i, ""
    with ThreadPoolExecutor(4) as pool:
        texts = dict(pool.map(load, need))
    # A role with no readable description still goes in: its title, place and field can be matched.
    send = [{**{k: jobs[i][k] for k in ("id", "company", "title", "location", "url", "fields", "first_seen")}, "text": texts[i]} for i in need if i in jobs and texts[i] is not None]
    read = call({"action": "jobs", "jobs": send}, key)["read"] if send else 0
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    json.dump({"mark": mark, "tagged": tagged, "more": len(need) >= 25 or None in texts.values(), "at": time.time()}, open(STATE, "w"))
    if send:
        print(f"match: sent {len(send)}, read {read}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # matching must never stop the scanner or the regular alerts
        print(f"match: skipped this run: {e!r}"[:300])
        sys.exit(0)
