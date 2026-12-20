# InternSignal (working name): engineering internship alerts

An always-on computer (Orgo, about once a minute) and a backup GitHub Action (every 5 minutes) check over 2,000 engineering employers' public job boards. It finds new intern and co-op postings, updates the website's list, and drafts an alert email.

## What's here
- `scanner.py`: checks the boards in `companies.json` and writes `docs/jobs.json` (the site list), `state/seen.json` (what we've already seen) and `out/new.json` (new since the last run).
- `notify.py`: turns new postings into a Buttondown email. It saves a **draft** by default and only sends when the repo variable `ALERT_MODE=send` is set.
- `docs/index.html`: the signup page and live list, served by GitHub Pages.
- `.github/workflows/scan.yml`: the 5-minute schedule.
- `companies-not-active.json`: big companies (Boeing, Northrop, RTX and others) whose job sites refused automated checks. They need an official data source before they can be added.

## Setup (Gabe)
1. **Domain:** buy the .com you pick (internsignal.com was open on Dec 17) at Cloudflare or Porkbun, about $10–11 a year.
2. **GitHub:** create a repo and upload this `alerts` folder as its root, or ask Claude to create a private one and push it. Note that Pages on a private repo needs a paid GitHub plan; a public repo is free.
3. **Pages:** in the repo, go to Settings → Pages, choose "Deploy from a branch", then `main` / `/docs`. Add your domain under Custom domain and follow GitHub's DNS steps at your registrar.
4. **Buttondown:** make a free account. Replace `YOUR_BUTTONDOWN_USERNAME` in `docs/index.html` with your username. Copy your API key into the repo under Settings → Secrets and variables → Actions as `BUTTONDOWN_API_KEY`.
5. **Run it once:** under Actions → "scan" → Run workflow. After that it runs every hour on its own.
6. When the drafts look right, set the variable `ALERT_MODE` to `send`.

## Rules
- No company logos and nothing that implies a company endorses this. The footer already says so.
- Respect each job board: hand-picked companies (no `every` in companies.json) are checked every run; the rest rotate, so each is checked about every 5 minutes (`every`). Boards are asked with their ETag, so an unchanged board answers "304 not modified" and nothing is downloaded. A limited number of parallel requests per hiring system (`WORKERS` in scanner.py), gzip, and a 30-minute rest for any company whose board says "429 slow down". If a site blocks automated checks, park the company; don't work around the block.
- Hiring systems used: Greenhouse, Lever, Ashby, SmartRecruiters and Workable public job feeds. Workday (Boeing, NVIDIA, Northrop and most big primes) blocks a whole computer after a few requests (tested Dec 18, 2026 from GitHub), so those stay in companies-not-active.json.
- If a board fails or isn't due this run, its postings from the last run are kept, so nothing looks closed by mistake. `cache/checks.json` (not in git) holds last-check times and ETags.

## Fast scanner on Orgo (optional)
`orgo/runner.sh` runs the scan about once a minute on an always-on computer. Settings live in `~/.internsignal.env` on that computer (a GitHub fine-grained token with Contents read/write on this repo only, and later the Buttondown key). Start it with:
`tmux new -d -s internsignal '~/internsignal/orgo/runner.sh >> ~/internsignal-runner.log 2>&1'`
While it's saving at least hourly, the GitHub Actions scan skips itself and acts as a backup.

## Marketing tracking and search pages

- `docs/t.js` (on every page): keeps the `?src=` tag from shared links for the visit and logs anonymous
  events (view, signup, checkout_click, purchase, confirm) to Supabase `public.site_events` through the
  `hit` edge function (`delivery/hit`). No cookies, IPs, emails or visitor ids. Stripe links get
  `client_reference_id=<tag>`. Visitors who land on a search page get the tag `seo-<page>`.
- `pages.py` + `.github/workflows/pages.yml` (every 6 hours): builds `/internships/` (all companies),
  `/internships/<company>/` and `/internships/field/<field>/` from `docs/jobs.json`, plus `sitemap.xml`,
  `robots.txt` and `llms.txt`. Company pages are never deleted; when nothing is open they say so and are
  marked noindex until roles come back.
