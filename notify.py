#!/usr/bin/env python3
"""Turn out/new.json into an email in Buttondown (the newsletter service).

By default it saves a DRAFT, so a person approves each send. Set
ALERT_MODE=send once the alerts look right to send automatically.
Needs the BUTTONDOWN_API_KEY secret; does nothing without it.
Sends only to subscribers tagged paid-season (bought alerts) or referral-month
(a free month earned by inviting 3 friends; see delivery/referral) or club-month
(a free month from a student club code; see delivery/club).
"""
import json, os, sys, time, urllib.error, urllib.request

key = os.environ.get("BUTTONDOWN_API_KEY")
root = os.path.dirname(os.path.abspath(__file__))
new = json.load(open(os.path.join(root, "out", "new.json")))
# Alerts Buttondown refused on an earlier run wait here (out/ stays on the scanner's disk) and go out
# with the next one. Anything older than 6 hours is dropped: it isn't "just opened" any more.
UNSENT = os.path.join(root, "out", "unsent.json")
try:
    waiting = [p for p in json.load(open(UNSENT)) if time.time() - p["queued_at"] < 6 * 3600]
except (FileNotFoundError, ValueError):
    waiting = []
ids_now = {p["id"] for p in new}
new += [p for p in waiting if p["id"] not in ids_now]
# Paid alerts are for engineering roles: skip postings tagged only "other" or "business"
# (the big company list also carries accounting, sales, HR and similar internships).
new = [p for p in new if set(p.get("fields") or ["other"]) - {"other", "business"}]
# Mode: alerts.json in the repo (so every scanner picks it up on its next pull), else ALERT_MODE.
try:
    MODE = json.load(open(os.path.join(root, "alerts.json"))).get("mode", "draft")
except FileNotFoundError:
    MODE = os.environ.get("ALERT_MODE", "draft")
# Guard: a burst this big is almost always a glitch (e.g. a board re-listing everything), not real news.
if len(new) > 150:
    print(f"{len(new)} new at once looks like a glitch; saving as draft instead of sending")
    MODE = "draft"
if not key or not new:
    print("nothing to send" if key else "no BUTTONDOWN_API_KEY set; skipping")
    sys.exit(0)

lines = [f"{len(new)} new engineering internship{'s' if len(new) != 1 else ''} or co-op{'s' if len(new) != 1 else ''} just opened.", ""]
for p in new:
    lines.append(f"- **{p['company']}**: [{p['title']}]({p['url']}) ({p['location'] or 'location not listed'})")
# Buttondown puts its own "unsubscribe" link under every email, and that never touches Stripe billing.
lines += ["", "---", "", "**Paying for alerts?** Unsubscribing only stops the emails. It doesn't stop the $9.99 a month. "
          "To stop being charged, [cancel on your billing page](https://internsignal.com/billing/)."]
body = "\n".join(lines)
first = new[0]
subject = f"Just opened: {first['company']} {first['title']}" + (f" (+{len(new) - 1} more)" if len(new) > 1 else "")

H = {"Authorization": f"Token {key}", "Content-Type": "application/json"}
# Buttondown refuses (400 sending_requires_confirmation) a key's first about_to_send without this header.
SEND_H = {**H, "X-Buttondown-Live-Dangerously": "true"}

def tag_ids():
    """Buttondown filters need tag ids, not names."""
    ids, url = {}, "https://api.buttondown.com/v1/tags"
    while url:
        with urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=30) as r:
            page = json.load(r)
        for t in page.get("results", []):
            ids[t.get("name")] = t["id"]
        url = page.get("next")
    return ids

ids = tag_ids()
alert_tags = [ids[n] for n in ("paid-season", "referral-month", "club-month") if n in ids]
if not alert_tags:
    print("no paid-season, referral-month or club-month tag yet (nobody has alerts); skipping")
    sys.exit(0)

status = "about_to_send" if MODE == "send" else "draft"
req = urllib.request.Request(
    "https://api.buttondown.com/v1/emails",
    # Instant alerts go only to paying buyers (season pass or bundle, tagged by the playbook webhook)
    # and to anyone in a free month earned through invites (tagged by the referral function).
    data=json.dumps({"subject": subject[:140], "body": body, "status": status,
                     "filters": {"predicate": "or", "groups": [], "filters": [
                         {"field": "subscriber.tags", "operator": "contains", "value": t} for t in alert_tags]}}).encode(),
    headers=SEND_H if status == "about_to_send" else H,
)
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print("buttondown", r.status, status)
except urllib.error.HTTPError as e:
    # A refusal means nothing was sent, so it's safe to try these again on the next run.
    json.dump([{**p, "queued_at": p.get("queued_at", time.time())} for p in new], open(UNSENT, "w"))
    print(f"ALERT NOT SENT: buttondown {e.code} {e.read().decode(errors='replace')[:500]}")
    sys.exit(1)
if os.path.exists(UNSENT):
    os.remove(UNSENT)
