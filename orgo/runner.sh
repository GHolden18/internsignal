#!/usr/bin/env bash
# InternSignal fast scanner for an always-on computer (Orgo).
# Checks every job board about once a minute, saves to GitHub when a posting
# opens or closes (plus an hourly heartbeat), and runs the alert sender.
# Settings come from ~/.internsignal.env:
#   export GITHUB_TOKEN='fine-grained token, Contents read/write on GHolden18/internsignal only'
#   export BUTTONDOWN_API_KEY='...'   # optional until the newsletter exists
#   export ALERT_MODE='draft'         # or 'send'
set -u
REPO_DIR="$HOME/internsignal"
. "$HOME/.internsignal.env"
cd "$REPO_DIR" || exit 1
git config user.name "orgo-scanner"
git config user.email "orgo-scanner@users.noreply.github.com"
git remote set-url origin "https://x-access-token:${GITHUB_TOKEN}@github.com/GHolden18/internsignal.git"

last_heartbeat=0
while true; do
  started=$(date +%s)
  git fetch -q origin main && git reset -q --hard origin/main   # this computer never keeps local edits
  if python3 scanner.py > /tmp/internsignal-scan.log 2>&1; then
    python3 notify.py >> /tmp/internsignal-scan.log 2>&1
    changed=0
    git diff --quiet -- state/seen.json state/open_ids.txt || changed=1
    if [ $changed -eq 1 ] || [ $((started - last_heartbeat)) -ge 3600 ]; then
      git add docs/jobs.json docs/speed.json state/
      if ! git diff --cached --quiet; then
        git commit -q -m "Orgo scan $(date -u +%Y-%m-%dT%H:%MZ)"
        git push -q origin HEAD:main || echo "$(date -u) push failed; will retry next loop"
      fi
      last_heartbeat=$started
    fi
  else
    echo "$(date -u) scan failed:"; tail -5 /tmp/internsignal-scan.log
  fi
  grep -E "^speed:|new this run: [1-9]|ALERT NOT SENT|^buttondown" /tmp/internsignal-scan.log | sed "s/^/$(date -u +%H:%MZ) /"
  # aim for one loop per minute (each loop already spends ~45s politely spacing requests)
  sleep $(( 60 - ( $(date +%s) - started ) > 5 ? 60 - ( $(date +%s) - started ) : 5 ))
done
