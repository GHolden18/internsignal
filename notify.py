#!/usr/bin/env python3
"""Turn out/new.json into an email in Buttondown (the newsletter service).

By default it saves a DRAFT, so a person approves each send. Set
ALERT_MODE=send once the alerts look right to send automatically.
Needs the BUTTONDOWN_API_KEY secret; does nothing without it.
Sends only to subscribers tagged paid-season.
"""
import json, os, sys, urllib.request

key = os.environ.get("BUTTONDOWN_API_KEY")
root = os.path.dirname(os.path.abspath(__file__))
new = json.load(open(os.path.join(root, "out", "new.json")))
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
body = "\n".join(lines)
first = new[0]
subject = f"Just opened: {first['company']} {first['title']}" + (f" (+{len(new) - 1} more)" if len(new) > 1 else "")

H = {"Authorization": f"Token {key}", "Content-Type": "application/json"}

def paid_tag_id():
    """Buttondown filters need the tag's id, not its name."""
    url = "https://api.buttondown.com/v1/tags"
    while url:
        with urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=30) as r:
            page = json.load(r)
        for t in page.get("results", []):
            if t.get("name") == "paid-season":
                return t["id"]
        url = page.get("next")
    return None

tag_id = paid_tag_id()
if not tag_id:
    print("no paid-season tag yet (no paying buyers); skipping")
    sys.exit(0)

status = "about_to_send" if MODE == "send" else "draft"
req = urllib.request.Request(
    "https://api.buttondown.com/v1/emails",
    # Instant alerts go only to paying buyers (season pass or bundle), tagged by the playbook webhook.
    data=json.dumps({"subject": subject[:140], "body": body, "status": status,
                     "filters": {"predicate": "and", "groups": [], "filters": [
                         {"field": "subscriber.tags", "operator": "contains", "value": tag_id}]}}).encode(),
    headers=H,
)
with urllib.request.urlopen(req, timeout=30) as r:
    print("buttondown", r.status, status)
