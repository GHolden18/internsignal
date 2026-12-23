#!/usr/bin/env python3
"""Free weekly roundup: new engineering internships and co-ops from the past 7 days.

Goes to subscribers tagged "weekly" (everyone who signs up on the site).
alerts.json "weekly_mode": "draft" saves a draft for a person to approve; "send" sends it.
Needs the BUTTONDOWN_API_KEY secret. Run by .github/workflows/weekly.yml.
"""
import datetime as dt, json, os, sys, urllib.parse, urllib.request

root = os.path.dirname(os.path.abspath(__file__))
key = os.environ.get("BUTTONDOWN_API_KEY")
cfg = json.load(open(os.path.join(root, "alerts.json")))
MODE = cfg.get("weekly_mode", "draft")
SHOW = 20

jobs = json.load(open(os.path.join(root, "docs", "jobs.json")))["jobs"]
today = dt.datetime.now(dt.timezone.utc).date()
since = today - dt.timedelta(days=7)
eng = [j for j in jobs if set(j.get("fields") or ["other"]) - {"other", "business"}]
week = [j for j in eng if (j.get("posted") or "") >= since.isoformat()]
week.sort(key=lambda j: j.get("posted_at") or j.get("posted") or "", reverse=True)

# The list shows US/remote roles first, hardware fields first, at most 2 per company.
STATES = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split())
def in_us(loc):
    loc = loc.strip()
    if not loc or "remote" in loc.lower():
        return True
    if loc.endswith((", US", "United States", "USA")):
        return True
    parts = [p.strip() for p in loc.split(",")]
    return len(parts) == 2 and parts[1] in STATES  # "City, ST"
RANK = ["aerospace", "mechanical", "electrical", "systems", "industrial", "civil", "chemical", "biomedical", "nuclear", "engineering", "software"]
def score(j):
    loc = j.get("location") or ""
    us = in_us(loc)
    best = min((RANK.index(f) for f in (j.get("fields") or []) if f in RANK), default=len(RANK))
    return (0 if us else 1, best)
picks, per = [], {}
for j in sorted(week, key=score):
    if per.get(j["company"], 0) >= 2:
        continue
    per[j["company"]] = per.get(j["company"], 0) + 1
    picks.append(j)
    if len(picks) == SHOW:
        break
if not week:
    print("no new engineering roles this week; nothing to send")
    sys.exit(0)

coops = sum(1 for j in week if "co-op" in j["title"].lower() or "coop" in j["title"].lower())
companies = len({j["company"] for j in week})
def opened(j):
    d = dt.date.fromisoformat(j["posted"][:10])
    return f"{d:%a %b} {d.day}"

# Say plainly how long these have been open: that wait is what the paid alerts remove.
older = sum(1 for j in week if (today - dt.date.fromisoformat(j["posted"][:10])).days >= 3)
alert_pitch = [
    f"**{older} of them {'have' if older != 1 else 'has'} already been open 3 days or more.** Instant alerts email you when we spot a new role, usually within minutes of it opening, "
    "free for 7 days, then $9.99 a month until you cancel. [Find my internship](https://internsignal.com/start/?src=em-weekly-top)",
    "",
] if older else []
lines = [
    f"**{len(week)} new engineering internships and co-ops** opened this week at {companies} companies"
    + (f", including {coops} co-op{'s' if coops != 1 else ''}." if coops else "."),
    "",
    *alert_pitch,
    f"{len(picks)} worth a look:",
    "",
]
for j in picks:
    lines.append(f"- **{j['company']}**: [{j['title']}]({j['url']}) ({j.get('location') or 'location not listed'}, opened {opened(j)})")
if len(week) > SHOW:
    lines += ["", f"[See all {len(week)} on internsignal.com](https://internsignal.com/#openings)"]
lines += [
    "",
    "---",
    "",
    "**Want these as soon as we spot them?** Instant alerts email you when we spot a new role, usually within minutes of it opening, "
    "and we point out the ones that fit your résumé. Free for 7 days, then $9.99 a month until you cancel. [Find my internship](https://internsignal.com/start/?src=em-weekly-end)",
    "",
    "**Free: The Internship Playbook.** How I landed two NASA internships and a defense-industry internship "
    "by networking first. [Read it free](https://internsignal.com/playbook/)",
]
lines += [
    "",
    "Already paying for alerts? Unsubscribing stops all our emails but not your $9.99 a month. "
    "To stop being charged, [cancel on your account page](https://internsignal.com/billing/).",
]
if cfg.get("referrals"):
    # {{ subscriber.referral_code }} is filled in by Buttondown, so every reader gets their own link.
    lines += [
        "",
        "---",
        "",
        "**Get a month of instant alerts free.** Invite 3 friends. When they join with their school email, "
        "your next month is on us. On the free roundup? Alerts turn on for a month, no card.",
        "",
        "Your invite link: https://internsignal.com/?ref={{ subscriber.referral_code }}",
        "",
        "[See your progress](https://internsignal.com/invite.html?ref={{ subscriber.referral_code }})",
    ]
body = "\n".join(lines)
subject = f"This week: {len(week)} new engineering internships and co-ops"
print(subject)
if os.environ.get("PRINT_ONLY"):
    print(body)
    sys.exit(0)
if not key:
    print("no BUTTONDOWN_API_KEY set; skipping")
    sys.exit(0)

H = {"Authorization": f"Token {key}", "Content-Type": "application/json"}

def tag_id(name):
    url = "https://api.buttondown.com/v1/tags"
    while url:
        with urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=30) as r:
            page = json.load(r)
        for t in page.get("results", []):
            if t.get("name") == name:
                return t["id"]
        url = page.get("next")
    return None

def already_sent():
    """The roundup that already went out in the last 5 days, if any. GitHub can start a scheduled run
    hours late, so a by-hand run plus the late one would otherwise email everyone twice (Dec 21, 2026).
    If this lookup fails the script stops, so nothing is sent on a guess."""
    q = urllib.parse.urlencode({"subject": "This week:", "excluded_fields": "body", "ordering": "-creation_date",
                                "creation_date__start": (today - dt.timedelta(days=5)).isoformat()})
    with urllib.request.urlopen(urllib.request.Request(f"https://api.buttondown.com/v1/emails?{q}", headers=H), timeout=30) as r:
        found = json.load(r)["results"]
    unsent = {"draft", "deleted", "errored"}
    return next((e for e in found if e["subject"].startswith("This week:") and e["status"] not in unsent), None)

if MODE == "send":
    dup = already_sent()
    if dup:
        print(f"already sent this week ({dup['subject']!r}, {dup['creation_date']}); skipping")
        sys.exit(0)
if os.environ.get("CHECK_ONLY") == "true":
    print("check only: no roundup sent in the last 5 days, so a normal run would send this one")
    sys.exit(0)

tid = tag_id("weekly")
if not tid:
    print("no weekly tag yet; skipping")
    sys.exit(0)
status = "about_to_send" if MODE == "send" else "draft"
req = urllib.request.Request(
    "https://api.buttondown.com/v1/emails",
    data=json.dumps({"subject": subject, "body": body, "status": status,
                     "filters": {"predicate": "and", "groups": [], "filters": [
                         {"field": "subscriber.tags", "operator": "contains", "value": tid}]}}).encode(),
    # Buttondown refuses (400 sending_requires_confirmation) a key's first about_to_send without this header.
    headers={**H, "X-Buttondown-Live-Dangerously": "true"} if status == "about_to_send" else H,
)
with urllib.request.urlopen(req, timeout=30) as r:
    print("buttondown", r.status, status)
