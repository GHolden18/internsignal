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
if not key or not new:
    print("nothing to send" if key else "no BUTTONDOWN_API_KEY set; skipping")
    sys.exit(0)

lines = [f"{len(new)} new engineering internship{'s' if len(new) != 1 else ''} or co-op{'s' if len(new) != 1 else ''} just opened.", ""]
for p in new:
    lines.append(f"- **{p['company']}**: [{p['title']}]({p['url']}) ({p['location'] or 'location not listed'})")
body = "\n".join(lines)
first = new[0]
subject = f"Just opened: {first['company']} {first['title']}" + (f" (+{len(new) - 1} more)" if len(new) > 1 else "")

status = "about_to_send" if os.environ.get("ALERT_MODE") == "send" else "draft"
req = urllib.request.Request(
    "https://api.buttondown.com/v1/emails",
    # Instant alerts go only to paying buyers (season pass or bundle), tagged by the playbook webhook.
    data=json.dumps({"subject": subject[:140], "body": body, "status": status,
                     "filters": {"predicate": "and", "groups": [], "filters": [
                         {"field": "subscriber.tags", "operator": "contains", "value": "paid-season"}]}}).encode(),
    headers={"Authorization": f"Token {key}", "Content-Type": "application/json"},
)
with urllib.request.urlopen(req, timeout=30) as r:
    print("buttondown", r.status, status)
