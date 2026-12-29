#!/usr/bin/env python3
"""Turn out/new.json into an email in Buttondown (the newsletter service).

By default it saves a DRAFT, so a person approves each send. Set
ALERT_MODE=send once the alerts look right to send automatically.
Needs the BUTTONDOWN_API_KEY secret; does nothing without it.
Sends only to subscribers tagged paid-season (bought alerts) or referral-month
(a free month earned by inviting 3 friends; see delivery/referral) or club-month
(a free month from a student club code; see delivery/club) or free-week (a new
subscriber's free first week; see delivery/alerts).
People who picked fields (tags f-mechanical, f-finance, ...) only hear about those fields. People who never picked
joined when this was engineering only, so they hear about every engineering role.
"""
import atexit, datetime as dt, json, os, subprocess, sys, time, urllib.error, urllib.request

from fields import LABEL, is_eng

key = os.environ.get("BUTTONDOWN_API_KEY")
root = os.path.dirname(os.path.abspath(__file__))
new = json.load(open(os.path.join(root, "out", "new.json")))
# Once the alerts are out (or there were none), pass new roles on to the AI matching. It hangs off this script
# because the Orgo runner loop only picks up a changed runner.sh when someone restarts it.
atexit.register(lambda: subprocess.run([sys.executable, os.path.join(root, "match_push.py")], timeout=120, check=False))
# The Monday roundup (Gabe: 7 AM Central). GitHub starts its timer 8 to 10 hours late, so the always-on scanner starts it
# on time from here. weekly.py skips if a roundup went out in the last 5 days, so GitHub's late run doesn't send a second one.
def monday_roundup(now=None):
    from zoneinfo import ZoneInfo  # imported here so a problem with it could never stop the alerts
    now = now or dt.datetime.now(ZoneInfo("America/Chicago"))
    if not key or os.environ.get("GITHUB_ACTIONS") or now.weekday() != 0 or not 7 <= now.hour < 12:
        return
    mark = os.path.join(root, "out", "roundup-tried.txt")  # out/ stays on the scanner's disk
    try:
        if open(mark).read().strip() == f"{now:%Y-%m-%d}":
            return
    except FileNotFoundError:
        pass
    # Marked before trying: one try a day, so an unclear failure can never email everyone twice. GitHub's run is the backup.
    with open(mark, "w") as f:
        f.write(f"{now:%Y-%m-%d}")
    subprocess.run([sys.executable, os.path.join(root, "weekly.py")], timeout=120, check=False)
atexit.register(monday_roundup)
# Mailings Buttondown refused on an earlier run wait here (out/ stays on the scanner's disk) and go out
# with the next one. Anything older than 6 hours is dropped: it isn't "just opened" any more.
UNSENT = os.path.join(root, "out", "unsent.json")
try:
    waiting = [m for m in json.load(open(UNSENT)) if time.time() - m["queued_at"] < 6 * 3600]
except (FileNotFoundError, ValueError):
    waiting = []
# Roles whose title names no field ("other") reach students through their matches, not here.
def role_fields(p):
    return sorted(set(p.get("fields") or []) & set(LABEL))
# (Files queued before field picks existed hold bare postings, not mailings: treat those as new.)
ids_now = {p["id"] for p in new}
new += [m for m in waiting if "roles" not in m and m["id"] not in ids_now]
waiting = [m for m in waiting if "roles" in m]
new = [p for p in new if role_fields(p)]
# Mode: alerts.json in the repo (so every scanner picks it up on its next pull), else ALERT_MODE.
try:
    MODE = json.load(open(os.path.join(root, "alerts.json"))).get("mode", "draft")
except FileNotFoundError:
    MODE = os.environ.get("ALERT_MODE", "draft")
# Student accounts are open: mention them in alerts.
try:
    ACCOUNTS = json.load(open(os.path.join(root, "alerts.json"))).get("matching", False)
except FileNotFoundError:
    ACCOUNTS = False
# Guard: a burst this big is almost always a glitch (e.g. a board re-listing everything), not real news.
if len(new) > 150:
    print(f"{len(new)} new at once looks like a glitch; saving as draft instead of sending")
    MODE = "draft"
if not key or not (new or waiting):
    print("nothing to send" if key else "no BUTTONDOWN_API_KEY set; skipping")
    sys.exit(0)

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

def plan(new, waiting):
    """One mailing per audience. fields == [] is everyone who picked no fields: one email with every engineering role.
    Pickers get one email per set of fields, so a mechanical student never sees a software-only role."""
    eng = [p for p in new if is_eng(p["fields"])]
    groups = {(): eng} if eng else {}
    for p in new:
        groups.setdefault(tuple(role_fields(p)), []).append(p)
    out = [{"fields": list(f), "roles": r, "queued_at": time.time()} for f, r in groups.items()]
    for m in waiting:  # add an earlier refused mailing to the same audience's new one
        same = next((o for o in out if o["fields"] == m["fields"]), None)
        if same:
            have = {p["id"] for p in same["roles"]}
            same["roles"] += [p for p in m["roles"] if p["id"] not in have]
            same["queued_at"] = min(same["queued_at"], m["queued_at"])
        else:
            out.append(m)
    return out

def audience(fields, ids):
    """Buttondown filter for a mailing, or None when nobody can match (a tag nobody has doesn't exist)."""
    has = lambda t, op="contains": {"field": "subscriber.tags", "operator": op, "value": t}
    alerts = [ids[n] for n in ("paid-season", "referral-month", "club-month", "free-week") if n in ids]
    if fields:
        picked = [ids["f-" + f] for f in fields if "f-" + f in ids]
        if not alerts or not picked:
            return None
        rule = {"predicate": "or", "groups": [], "filters": [has(t) for t in picked]}
    else:
        if not alerts:
            return None
        rule = {"predicate": "and", "groups": [], "filters": [has(t, "not_contains") for n, t in sorted(ids.items()) if n.startswith("f-")]}
    who = {"predicate": "or", "groups": [], "filters": [has(t) for t in alerts]}
    # Students who asked for only their high alerts (delivery/match) don't get these.
    skip = [has(ids["matches-only"], "not_contains")] if "matches-only" in ids else []
    groups = [who, rule] if rule["filters"] else [who]
    return {"predicate": "and", "filters": skip, "groups": groups} if skip or len(groups) > 1 else who

def write_email(roles, fields=()):
    n = len(roles)
    lines = [f"{n} new internship{'s' if n != 1 else ''} or co-op{'s' if n != 1 else ''} just opened.", ""]
    if fields:
        # Buttondown refuses an email whose subject and body match one it already has, and pickers often get the same
        # single role as everyone else. This line says why they got it, and makes their copy different.
        lines += [f"For students who picked {' or '.join(LABEL[f] for f in fields)}.", ""]
    for p in roles:
        lines.append(f"- **{p['company']}**: [{p['title']}]({p['url']}) ({p['location'] or 'location not listed'})")
    # {{ subscriber.id }} is filled in by Buttondown: each reader's own private settings link.
    lines += ["", "---", ""]
    if ACCOUNTS:
        lines += ["**Only want the ones that fit you?** "
                  "[Add your résumé and get high alerts](https://internsignal.com/account/?src=em-alert)", ""]
    lines += ["**Too many, or the wrong kind?** "
              "[Pick the fields you want](https://internsignal.com/fields.html?s={{ subscriber.id }})", "",
              "**On a free week or month with no card?** It ends on its own. To keep the alerts, they're $9.99 a month: "
              "[keep instant alerts](https://buy.stripe.com/aFadRac6a7cy5fg0xl1ck03?client_reference_id=em-alert)", "",
              # Buttondown puts its own "unsubscribe" link under every email, and that never touches Stripe billing.
              "**Paying, or on a free week with a card?** Unsubscribing only stops the emails. It doesn't stop the $9.99 a month. "
              "So you aren't charged, [cancel on your account page](https://internsignal.com/billing/)."]
    first = roles[0]
    subject = f"Just opened: {first['company']} {first['title']}" + (f" (+{n - 1} more)" if n > 1 else "")
    return subject[:140], "\n".join(lines)

ids = tag_ids()
status = "about_to_send" if MODE == "send" else "draft"
failed = []
for m in plan(new, waiting):
    who = audience(m["fields"], ids)
    label = "+".join(m["fields"]) or "no fields picked"
    if not who:
        print(f"nobody to send to ({label}); skipping")
        continue
    subject, body = write_email(m["roles"], m["fields"])
    req = urllib.request.Request(
        "https://api.buttondown.com/v1/emails",
        data=json.dumps({"subject": subject, "body": body, "status": status, "filters": who}).encode(),
        headers=SEND_H if status == "about_to_send" else H,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print("buttondown", r.status, status, label)
    except urllib.error.HTTPError as e:
        # A refusal means nothing was sent to this audience, so it's safe to try it again on the next run.
        failed.append(m)
        print(f"ALERT NOT SENT ({label}): buttondown {e.code} {e.read().decode(errors='replace')[:500]}")
    except urllib.error.URLError as e:
        # No answer: it may or may not have gone out, so don't risk sending it twice. Carry on with the rest.
        print(f"no answer from buttondown ({label}): {e.reason}")
if failed:
    json.dump(failed, open(UNSENT, "w"))
    sys.exit(1)
if os.path.exists(UNSENT):
    os.remove(UNSENT)
