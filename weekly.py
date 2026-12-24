#!/usr/bin/env python3
"""Free weekly roundup: new internships and co-ops from the past 7 days.

Goes to subscribers tagged "weekly" (everyone who signs up on the site).
alerts.json "weekly_mode": "draft" saves a draft for a person to approve; "send" sends it.
Needs the BUTTONDOWN_API_KEY secret. Run by .github/workflows/weekly.yml.
"""
import datetime as dt, json, os, sys, urllib.parse, urllib.request

from fields import ENGINEERING

root = os.path.dirname(os.path.abspath(__file__))
key = os.environ.get("BUTTONDOWN_API_KEY")
cfg = json.load(open(os.path.join(root, "alerts.json")))
MODE = cfg.get("weekly_mode", "draft")

jobs = json.load(open(os.path.join(root, "docs", "jobs.json")))["jobs"]
today = dt.datetime.now(dt.timezone.utc).date()
since = today - dt.timedelta(days=7)
week = [j for j in jobs if (j.get("posted") or "") >= since.isoformat()]
week.sort(key=lambda j: j.get("posted_at") or j.get("posted") or "", reverse=True)

# The list has a short section per area, so every major finds something: US/remote roles first,
# spread across the fields in the section, at most 2 per company.
STATES = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split())
def in_us(loc):
    loc = loc.strip()
    if not loc or "remote" in loc.lower():
        return True
    if loc.endswith((", US", "United States", "USA")):
        return True
    parts = [p.strip() for p in loc.split(",")]
    return len(parts) == 2 and parts[1] in STATES  # "City, ST"
SECTIONS = [  # heading, fields, most roles to show
    ("Engineering and tech", [*ENGINEERING, "data"], 8),
    ("Business", ["finance", "business", "marketing", "sales", "people"], 6),
    ("Creative and media", ["design", "media"], 4),
    ("Science and health", ["science", "health", "environment"], 4),
    ("Law, education and hospitality", ["law", "education", "hospitality"], 4),
]
picks, per = [], {}  # picks: (heading, roles)
for name, fields, most in SECTIONS:
    # A role belongs to the section of its first field, so it's listed once.
    pool = sorted((j for j in week if (j.get("fields") or [""])[0] in fields), key=lambda j: not in_us(j.get("location") or ""))
    chosen, used = [], {}
    while len(chosen) < most:
        left = [j for j in pool if j not in chosen and per.get(j["company"], 0) < 2]
        if not left:
            break
        # Next: a US role in the field shown least so far (min keeps the newest first).
        j = min(left, key=lambda j: (not in_us(j.get("location") or ""), used.get(j["fields"][0], 0)))
        chosen.append(j)
        used[j["fields"][0]] = used.get(j["fields"][0], 0) + 1
        per[j["company"]] = per.get(j["company"], 0) + 1
    if chosen:
        picks.append((name, chosen))
shown = sum(len(c) for _, c in picks)
if not week:
    print("no new roles this week; nothing to send")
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
    f"**{len(week)} new internships and co-ops** opened this week at {companies} companies"
    + (f", including {coops} co-op{'s' if coops != 1 else ''}." if coops else "."),
    "",
    *alert_pitch,
    f"{shown} worth a look:" if shown else "",
]
for name, chosen in picks:
    lines += ["", f"### {name}", ""]
    for j in chosen:
        lines.append(f"- **{j['company']}**: [{j['title']}]({j['url']}) ({j.get('location') or 'location not listed'}, opened {opened(j)})")
if len(week) > shown:
    lines += ["", f"[See all {len(week)} on internsignal.com](https://internsignal.com/#openings)"]
lines += [
    "",
    "---",
    "",
    "**Want these as soon as we spot them?** Instant alerts email you when we spot a new role, usually within minutes of it opening, "
    "and we point out the ones that fit your résumé. Free for 7 days, then $9.99 a month until you cancel. [Find my internship](https://internsignal.com/start/?src=em-weekly-end)",
    "",
    "**Free chapter: how to find people at almost any company.** It's the first step I used to land two NASA internships and a "
    "defense-industry internship. [Read it](https://internsignal.com/playbook/)",
]
if dt.date.today() < dt.date(2027, 1, 12):  # the playbook was free until Dec 24, 2026; tell the people who had it (Gabe)
    lines += ["", "Joined this list before December 25, 2026? The full Internship Playbook stays free for you. "
              "[Log in with this email](https://internsignal.com/account/#playbook) to read it."]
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
subject = f"This week: {len(week)} new internships and co-ops"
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
