"""Build search-friendly pages from the live feed (docs/jobs.json).

Writes, under docs/:
  internships/index.html                 every company with open engineering roles
  internships/<company key>/index.html   "Is <Company> hiring interns right now?" with the open roles
  internships/field/<field>/index.html   open roles in one engineering field
  internships/field/<field>/<term>/       one field in one term ("Aerospace engineering internships, Summer 2027")
  internships/<term>/index.html          one term, all fields ("summer-2027")
  internships/state/<state>/index.html   open roles in one US state
  sitemap.xml, robots.txt, llms.txt

A company page is never deleted: when a company has nothing open, its page says so and asks
search engines not to index it until roles come back, so links to it don't break.
Stdlib only. Run: python pages.py
"""
import datetime as dt
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(ROOT, "docs")
OUT = os.path.join(DOCS, "internships")
SITE = "https://internsignal.com"

FIELDS = {
    "aerospace": "Aerospace", "mechanical": "Mechanical", "electrical": "Electrical",
    "software": "Software", "systems": "Systems and test", "industrial": "Industrial",
    "civil": "Civil", "chemical": "Chemical", "biomedical": "Biomedical", "nuclear": "Nuclear",
    "engineering": "General engineering",
}
FIELD_NOUN = {  # "Mechanical engineering internships"
    "systems": "Systems and test engineering", "software": "Software engineering", "engineering": "General engineering",
}
TAGGED = {"aerospace", "mechanical", "electrical", "software", "systems", "industrial", "civil", "engineering"}  # have tag colours
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()

e = lambda s: html.escape(str(s if s is not None else ""), quote=True)
KEY_OK = re.compile(r"^[a-z0-9][a-z0-9-]{0,60}$")


def seen(j):
    s = str(j.get("first_seen") or "")
    try:
        return dt.datetime.strptime(s, "%Y-%m-%dT%H:%MZ")
    except ValueError:
        return dt.datetime(1970, 1, 1)


def day(d):
    return f"{MONTHS[d.month - 1]} {d.day}, {d.year}"


def is_coop(j):
    return re.search(r"co-?op", j.get("title", ""), re.I) is not None


def term(j):
    m = re.search(r"\b(summer|fall|spring|winter)\b", j.get("title", ""), re.I)
    return m.group(1).capitalize() if m else ""


SEASON_START = {"spring": 1, "winter": 1, "summer": 5, "fall": 8}


def term_key(j):
    """'summer-2027' from the title. A season with no year means its next start after the role opened."""
    m = re.search(r"\b(summer|fall|spring|winter)\b", j.get("title", ""), re.I)
    if not m:
        return ""
    season = m.group(1).lower()
    y = re.search(r"\b(20[2-3]\d)\b", j.get("title", ""))
    if y:
        year = int(y.group(1))
    else:
        s = seen(j)
        if s.year < 2000:
            return ""
        year = s.year if SEASON_START[season] > s.month else s.year + 1
    return f"{season}-{year}"


def upcoming(k, today=None):
    """True while a term hasn't started yet or is under way (a term runs about four months)."""
    today = today or dt.date.today()
    season, year = k.split("-")
    start = dt.date(int(year), SEASON_START[season], 1)
    return (today - start).days < 120


def term_label(k):
    season, year = k.split("-")
    return f"{season.capitalize()} {year}"


STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "DC": "Washington DC", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii",
    "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
    "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi",
    "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey",
    "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
    "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
    "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington",
    "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}
STATE_BY_NAME = {v.lower(): k for k, v in STATES.items()}
CITY_STATE = {  # big cities that boards often list without a state
    "san francisco": "CA", "los angeles": "CA", "san jose": "CA", "san diego": "CA", "santa clara": "CA",
    "palo alto": "CA", "mountain view": "CA", "sunnyvale": "CA", "austin": "TX", "houston": "TX", "dallas": "TX",
    "new york": "NY", "new york city": "NY", "nyc": "NY", "boston": "MA", "cambridge": "MA", "seattle": "WA",
    "chicago": "IL", "denver": "CO", "atlanta": "GA", "pittsburgh": "PA", "detroit": "MI", "huntsville": "AL",
}
NON_US = re.compile(r"\b(canada|united kingdom|uk|india|germany|france|singapore|japan|china|mexico|netherlands|"
                    r"ireland|australia|israel|poland|spain|italy|switzerland|sweden|korea|taiwan|vietnam|brazil)\b", re.I)


def state_of(j):
    """Two-letter US state from a location like 'Austin, TX', 'El Segundo, California, United States' or 'Austin'."""
    loc = str(j.get("location") or "")
    first = re.split(r"[;|/]| or ", loc)[0]
    first = re.sub(r"\bD\.C\.?|\bDistrict of Columbia\b", "DC", re.sub(r"\(.*?\)", "", first))
    first = re.sub(r"\s+(United States( of America)?|USA|US)\s*$", "", first.strip(), flags=re.I)
    parts = [p.strip() for p in first.split(",") if p.strip()]
    if NON_US.search(first):
        return ""
    if parts and parts[-1].upper() in ("US", "USA", "UNITED STATES", "UNITED STATES OF AMERICA"):
        parts = parts[:-1]
    elif len(parts) >= 3:
        return ""  # "Bengaluru, KA, IN": the last part is a country, and it isn't the US
    if len(parts) >= 2:
        p = parts[1]
        if p.upper() in STATES and p.isupper():
            return p.upper()
        if p.lower() in STATE_BY_NAME:
            return STATE_BY_NAME[p.lower()]
        return ""
    if parts and parts[0].lower() in CITY_STATE:
        return CITY_STATE[parts[0].lower()]
    return ""


def state_slug(code):
    return re.sub(r"[^a-z0-9]+", "-", STATES[code].lower()).strip("-")


def eng_fields(j):
    return [f for f in j.get("fields", []) if f in FIELDS]


# ---------- shared page parts ----------

LOGO = ('<svg viewBox="8 1 55 55" aria-hidden="true"><path d="M20 24a20 20 0 0 1 20 20" fill="none" stroke="currentColor" '
        'stroke-width="6" stroke-linecap="round"/><path d="M20 8a36 36 0 0 1 36 36" fill="none" stroke="currentColor" '
        'stroke-width="6" stroke-linecap="round" opacity=".5"/><circle cx="20" cy="44" r="8" fill="currentColor"/></svg>')


def page(path, title, desc, h1, lab, body, index=True):
    canon = f"{SITE}{path}"
    robots = "" if index else '<meta name="robots" content="noindex,follow">\n'
    # Breadcrumbs for search results: Home > Internships > this page.
    crumbs = [("InternSignal", f"{SITE}/"), ("Internships", f"{SITE}/internships/")]
    if path != "/internships/":
        crumbs.append((h1, canon))
    ld = json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(crumbs)]},
        separators=(",", ":")).replace("</", "<\\/")
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
{robots}<link rel="canonical" href="{e(canon)}">
<script type="application/ld+json">{ld}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:url" content="{e(canon)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@600;700&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/internships/pages.css">
</head>
<body>
<header class="top">
  <div class="in">
    <nav><a class="brand" href="/">{LOGO}InternSignal</a><a class="all" href="/internships/">ALL COMPANIES</a></nav>
    <p class="lab">{e(lab)}</p>
    <h1>{e(h1)}</h1>
  </div>
</header>
<main>
{body}
<section class="cta">
  <div>
    <h2>Get new engineering internships every Monday</h2>
    <p>A free weekly roundup of internships and co-ops that just opened on company job boards. Built for engineering students by a student who's landed these internships.</p>
  </div>
  <form action="https://buttondown.com/api/emails/embed-subscribe/internsignal" method="post" target="_blank">
    <input type="email" name="email" placeholder="you@school.edu" required aria-label="Email address">
    <input type="hidden" name="tag" value="weekly">
    <input type="hidden" name="metadata__plan" value="roundup">
    <button type="submit">FREE WEEKLY ROUNDUP</button>
  </form>
  <div class="now"><p><b>Or let us find the ones that fit you.</b> Your best matches from every open role, plus an email when a new one opens. Free for 7 days, then $9.99 a month until you cancel.</p><a href="/start/">FIND MY INTERNSHIP</a></div>
  <p class="more">Need help landing one? <a href="/playbook/">Read the free playbook</a>.</p>
  <p class="more">By signing up you agree to get our emails. Unsubscribe anytime. <a href="/privacy.html">Privacy</a></p>
</section>
<footer><a href="/terms.html">Terms and contact</a> · <a href="/privacy.html">Privacy</a> · Not affiliated with any company listed. Listings come from each company's public job board and link back to it. Always check the posting itself before applying.</footer>
</main>
<script src="/t.js" defer></script>
</body>
</html>
"""


def rows(jobs):
    out = []
    for j in jobs:
        tags = []
        if is_coop(j):
            tags.append('<span class="tag t-coop">Co-op</span>')
        if term(j):
            tags.append(f'<span class="tag t-term">{e(term(j))}</span>')
        for f in eng_fields(j):
            cls = f" t-{f}" if f in TAGGED else ""
            tags.append(f'<span class="tag{cls}">{e(FIELDS[f])}</span>')
        out.append(
            f'<div class="row"><div><a class="go" href="{e(j.get("url"))}" target="_blank" rel="noopener nofollow">'
            f'<b>{e(j.get("title"))}</b></a><div class="tags">{"".join(tags)}</div>'
            f'</div>'
            f'<div class="loc">{e(j.get("location"))}</div>'
            f'<div class="age">Opened {e(day(seen(j)))}</div></div>'
        )
    return '<div class="list">' + "".join(out) + "</div>"


def write(rel, text):
    full = os.path.join(DOCS, rel)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    old = None
    if os.path.exists(full):
        with open(full, encoding="utf-8") as fh:
            old = fh.read()
    if old != text:
        with open(full, "w", encoding="utf-8") as fh:
            fh.write(text)


def main():
    with open(os.path.join(DOCS, "jobs.json"), encoding="utf-8") as fh:
        feed = json.load(fh)
    updated = str(feed.get("updated", ""))
    today = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None).date()
    as_of = day(today)
    tracked = feed.get("tracked") or 2000

    jobs = [j for j in feed.get("jobs", []) if eng_fields(j) and KEY_OK.match(str(j.get("ck", "")))]
    jobs.sort(key=seen, reverse=True)

    # URL slug from the company's name ("Rocket Lab" -> rocket-lab); the scanner's key breaks ties.
    slug_of, taken = {}, {}
    for j in jobs:
        ck = j["ck"]
        if ck in slug_of:
            continue
        s = re.sub(r"[^a-z0-9]+", "-", str(j.get("company") or ck).lower()).strip("-")[:60].strip("-") or ck
        if not KEY_OK.match(s) or taken.get(s, ck) != ck:
            s = f"{s}-{ck}"[:61].strip("-") if KEY_OK.match(f"{s}-{ck}"[:61].strip("-")) else ck
        slug_of[ck], taken[s] = s, ck
    by_co, names = {}, {}
    for j in jobs:
        k = slug_of[j["ck"]]
        by_co.setdefault(k, []).append(j)
        names[k] = j.get("company") or k

    # Keep pages for companies that had roles before (never break a link).
    old_keys = set()
    if os.path.isdir(OUT):
        for k in os.listdir(OUT):
            if k != "field" and KEY_OK.match(k) and os.path.exists(os.path.join(OUT, k, "index.html")):
                old_keys.add(k)
    old_names = {}
    for k in old_keys - set(by_co):
        try:
            with open(os.path.join(OUT, k, "index.html"), encoding="utf-8") as fh:
                m = re.search(r'data-company="([^"]*)"', fh.read())
            old_names[k] = html.unescape(m.group(1)) if m else k
        except OSError:
            old_names[k] = k

    # Companies that share a field, for "related" links.
    co_fields = {k: {f for j in v for f in eng_fields(j)} for k, v in by_co.items()}
    ranked = sorted(by_co, key=lambda k: (-len(by_co[k]), names[k].lower()))

    sitemap = [(f"{SITE}/", today), (f"{SITE}/playbook/", today), (f"{SITE}/start/", today), (f"{SITE}/internships/", today)]

    # ---- company pages ----
    for k in ranked:
        co, lst = names[k], by_co[k]
        n = len(lst)
        fcount = {}
        for j in lst:
            for f in eng_fields(j):
                fcount[f] = fcount.get(f, 0) + 1
        top = sorted(fcount, key=lambda f: -fcount[f])
        field_links = " · ".join(f'<a href="/internships/field/{f}/">{e(FIELDS[f])} ({fcount[f]})</a>' for f in top)
        main_f = top[0] if top else None
        related = [r for r in ranked if r != k and main_f in co_fields[r]][:8]
        rel_html = "".join(f'<a href="/internships/{r}/">{e(names[r])} <span>{len(by_co[r])}</span></a>' for r in related)
        newest = seen(lst[0])
        coops = sum(1 for j in lst if is_coop(j))
        facts = [
            f"<li><b>{n}</b> engineering internship{'s' if n != 1 else ''} and co-op{'s' if n != 1 else ''} open at {e(co)} as of {e(as_of)}.</li>",
            f"<li>Newest opened {e(day(newest))}.</li>",
        ]
        if coops:
            facts.append(f"<li>{coops} of them {'are co-ops' if coops != 1 else 'is a co-op'}.</li>")
        facts.append(f"<li>Fields: {field_links}.</li>")
        body = (
            f'<p class="lead" data-company="{e(co)}">Yes. {e(co)} has <b>{n}</b> engineering internship and co-op posting{"s" if n != 1 else ""} open right now. '
            f"InternSignal checks {e(co)}'s public job board every few minutes, one of {int(tracked):,} company boards it watches. Each listing links to the posting on {e(co)}'s own site.</p>"
            f'<ul class="facts">{"".join(facts)}</ul>'
            f'<h2>Open {e(co)} internships</h2>{rows(lst)}'
            + (f'<h2>Similar companies hiring {e(FIELDS[main_f].lower())} interns</h2><div class="rel">{rel_html}</div>' if rel_html else "")
        )
        write(f"internships/{k}/index.html", page(
            f"/internships/{k}/",
            f"{co} internships open now ({n}) · InternSignal",
            f"{n} {co} engineering internship and co-op postings open as of {as_of}, checked every few minutes. Free weekly roundup of new engineering internships.",
            f"Is {co} hiring interns right now?",
            f"{co.upper()} · UPDATED {as_of.upper()}",
            body,
        ))
        sitemap.append((f"{SITE}/internships/{k}/", newest.date()))

    # ---- companies with nothing open (kept, not indexed) ----
    for k, co in old_names.items():
        body = (
            f'<p class="lead" data-company="{e(co)}">Not right now. {e(co)} has no engineering internships or co-ops open on its job board as of {e(as_of)}. '
            f"InternSignal keeps checking it every few minutes. Join the free weekly roundup to hear when new roles open, or browse <a href=\"/internships/\">companies hiring now</a>.</p>"
        )
        write(f"internships/{k}/index.html", page(
            f"/internships/{k}/", f"{co} internships · InternSignal",
            f"{co} has no engineering internships open right now. Get new ones in a free weekly roundup.",
            f"Is {co} hiring interns right now?", f"{co.upper()} · UPDATED {as_of.upper()}", body, index=False,
        ))

    def term_links(f, lst):
        """Links from a field page to its field + term pages (same 5-role minimum as the pages themselves)."""
        n = {}
        for j in lst:
            k = term_key(j)
            if k and upcoming(k):
                n[k] = n.get(k, 0) + 1
        ks = sorted((k for k in n if n[k] >= 5), key=lambda k: (k[-4:], SEASON_START[k.split("-")[0]]))
        if not ks:
            return ""
        return '<h2>By term</h2><div class="rel">' + "".join(
            f'<a href="/internships/field/{f}/{k}/">{e(term_label(k))} <span>{n[k]:,}</span></a>' for k in ks) + "</div>"

    # ---- field pages ----
    field_n = {}
    for f, label in FIELDS.items():
        lst = [j for j in jobs if f in eng_fields(j)]
        if not lst:
            continue
        field_n[f] = len(lst)
        noun = FIELD_NOUN.get(f, f"{label} engineering")
        cos = {}
        for j in lst:
            cos[slug_of[j["ck"]]] = cos.get(slug_of[j["ck"]], 0) + 1
        top_cos = sorted(cos, key=lambda c: -cos[c])[:24]
        co_html = "".join(f'<a href="/internships/{c}/">{e(names[c])} <span>{cos[c]}</span></a>' for c in top_cos)
        week = sum(1 for j in lst if (dt.datetime.now(dt.timezone.utc).replace(tzinfo=None) - seen(j)).days < 7)
        body = (
            f'<p class="lead">{len(lst):,} {e(noun.lower())} internships and co-ops are open at {len(cos):,} companies as of {e(as_of)}. '
            f"{week:,} opened in the last 7 days. Newest first; each links to the company's own posting.</p>"
            f'<h2>Companies with the most open roles</h2><div class="rel">{co_html}</div>'
            + term_links(f, lst) +
            f'<h2>Newest {e(noun.lower())} internships</h2>{rows(lst[:150])}'
            + (f'<p class="note">Showing the newest 150 of {len(lst):,}. See every open role on <a href="/#openings">the live feed</a>.</p>' if len(lst) > 150 else "")
        )
        write(f"internships/field/{f}/index.html", page(
            f"/internships/field/{f}/",
            f"{noun} internships open now ({len(lst):,}) · InternSignal",
            f"{len(lst):,} {noun.lower()} internships and co-ops open at {len(cos):,} companies, updated {as_of}. Free weekly roundup of new ones.",
            f"{noun} internships open right now",
            f"{label.upper()} · UPDATED {as_of.upper()}",
            body,
        ))
        sitemap.append((f"{SITE}/internships/field/{f}/", today))

    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)

    def listing_page(path, lst, noun, h1, lab, extra_lead="", min_n=5):
        """A page of open roles for one slice (term, state, field + term). Returns True if written and indexed."""
        cos = {}
        for j in lst:
            cos[slug_of[j["ck"]]] = cos.get(slug_of[j["ck"]], 0) + 1
        top_cos = sorted(cos, key=lambda c: -cos[c])[:24]
        co_html = "".join(f'<a href="/internships/{c}/">{e(names[c])} <span>{cos[c]}</span></a>' for c in top_cos)
        week = sum(1 for j in lst if (now - seen(j)).days < 7)
        body = (
            f'<p class="lead">{len(lst):,} {e(noun)} are open at {len(cos):,} companies as of {e(as_of)}. '
            f"{week:,} opened in the last 7 days. {extra_lead}Newest first; each links to the company's own posting.</p>"
            f'<h2>Companies with the most open roles</h2><div class="rel">{co_html}</div>'
            f'<h2>Newest {e(noun)}</h2>{rows(lst[:150])}'
            + (f'<p class="note">Showing the newest 150 of {len(lst):,}. See every open role on <a href="/#openings">the live feed</a>.</p>' if len(lst) > 150 else "")
        )
        index = len(lst) >= min_n
        cap = noun[:1].upper() + noun[1:]
        write(path.strip("/") + "/index.html", page(
            path, f"{cap} open now ({len(lst):,}) · InternSignal",
            f"{len(lst):,} {noun} open at {len(cos):,} companies, updated {as_of}. Checked every few minutes. Free weekly roundup of new ones.",
            h1, lab, body, index=index,
        ))
        if index:
            sitemap.append((f"{SITE}{path}", today))
        return index

    # ---- term pages (summer-2027) and field + term pages ----
    by_term = {}
    for j in jobs:
        k = term_key(j)
        if k and upcoming(k):
            by_term.setdefault(k, []).append(j)
    term_n, field_terms = {}, {}
    for k in sorted(by_term, key=lambda k: (k[-4:], SEASON_START[k.split("-")[0]])):
        lst, tl = by_term[k], term_label(k)
        if listing_page(f"/internships/{k}/", lst, f"{tl.lower()} engineering internships and co-ops",
                        f"{tl} engineering internships", f"{tl.upper()} · UPDATED {as_of.upper()}"):
            term_n[k] = len(lst)
        for f, label in FIELDS.items():
            fl = [j for j in lst if f in eng_fields(j)]
            if len(fl) < 5:
                continue
            noun = FIELD_NOUN.get(f, f"{label} engineering")
            listing_page(f"/internships/field/{f}/{k}/", fl, f"{noun.lower()} internships for {tl.lower()}",
                         f"{noun} internships, {tl}", f"{label.upper()} · {tl.upper()} · UPDATED {as_of.upper()}",
                         extra_lead=f'See <a href="/internships/field/{f}/">every {e(noun.lower())} internship</a> or <a href="/internships/{k}/">every {e(tl)} role</a>. ')
            field_terms.setdefault(f, []).append((k, len(fl)))

    # ---- state pages ----
    by_state = {}
    for j in jobs:
        st = state_of(j)
        if st:
            by_state.setdefault(st, []).append(j)
    state_n = {}
    for st, lst in sorted(by_state.items()):
        if len(lst) < 3:
            continue
        name = STATES[st]
        if listing_page(f"/internships/state/{state_slug(st)}/", lst, f"engineering internships and co-ops in {name}",
                        f"Engineering internships in {name}", f"{name.upper()} · UPDATED {as_of.upper()}"):
            state_n[st] = len(lst)

    # ---- all companies ----
    field_html = "".join(f'<a href="/internships/field/{f}/">{e(FIELDS[f])} <span>{field_n[f]:,}</span></a>' for f in sorted(field_n, key=lambda f: -field_n[f]))
    letters = {}
    for k in sorted(by_co, key=lambda k: names[k].lower()):
        ch = names[k][:1].upper()
        letters.setdefault(ch if ch.isalpha() else "#", []).append(k)
    az = "".join(
        f'<h3>{e(ch)}</h3><div class="rel">' + "".join(f'<a href="/internships/{k}/">{e(names[k])} <span>{len(by_co[k])}</span></a>' for k in ks) + "</div>"
        for ch, ks in sorted(letters.items())
    )
    body = (
        f'<p class="lead">{len(jobs):,} engineering internships and co-ops are open at {len(by_co):,} companies as of {e(as_of)}. '
        f"InternSignal checks {int(tracked):,} company job boards every few minutes. Pick a field or a company.</p>"
        f'<h2>By field</h2><div class="rel">{field_html}</div>'
        + (f'<h2>By term</h2><div class="rel">' + "".join(f'<a href="/internships/{k}/">{e(term_label(k))} <span>{n:,}</span></a>' for k, n in term_n.items()) + "</div>" if term_n else "")
        + (f'<h2>By state</h2><div class="rel">' + "".join(f'<a href="/internships/state/{state_slug(st)}/">{e(STATES[st])} <span>{state_n[st]:,}</span></a>' for st in sorted(state_n, key=lambda s: -state_n[s])) + "</div>" if state_n else "")
        + f'<h2>By company</h2>{az}'
    )
    write("internships/index.html", page(
        "/internships/", f"Engineering internships open now, by company ({len(by_co):,} companies) · InternSignal",
        f"{len(jobs):,} engineering internships and co-ops open at {len(by_co):,} companies, by field and company. Updated {as_of}.",
        "Engineering internships open right now", f"UPDATED {as_of.upper()}", body,
    ))

    # ---- sitemap, robots, llms.txt ----
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sm += [f"<url><loc>{e(u)}</loc><lastmod>{d.isoformat()}</lastmod></url>" for u, d in sitemap]
    sm.append("</urlset>")
    write("sitemap.xml", "\n".join(sm) + "\n")
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n")
    top_cos = ranked[:40]
    llms = [
        "# InternSignal",
        "",
        "> InternSignal lists engineering internships and co-ops the moment they open on company job boards. "
        f"It checks {int(tracked):,} company job boards every few minutes and sends a free weekly roundup by email. "
        "It also publishes The Internship Playbook for free, a step-by-step guide to landing engineering internships, written by a student with two NASA internships and a defense-industry return offer. "
        f"Paid option: an account ({SITE}/start/) that compares a student's résumé and preferences with every open role using AI, shows the best matches with reasons, and emails instant alerts. "
        "Free for 7 days, then $9.99 a month until cancelled.",
        "",
        f"As of {as_of}: {len(jobs):,} engineering internships and co-ops open at {len(by_co):,} companies.",
        "",
        "## Open internships by field",
        *[f"- [{FIELD_NOUN.get(f, FIELDS[f] + ' engineering')} internships]({SITE}/internships/field/{f}/): {field_n[f]:,} open" for f in sorted(field_n, key=lambda f: -field_n[f])],
        "",
        "## Companies with the most open engineering internships",
        *[f"- [{names[k]}]({SITE}/internships/{k}/): {len(by_co[k])} open" for k in top_cos],
        "",
        "## More",
        f"- [The Internship Playbook (free): how to land an engineering internship]({SITE}/playbook/)",
        f"- [Every company hiring engineering interns now]({SITE}/internships/)",
        f"- [Live feed of open roles]({SITE}/)",
        f"- [Free weekly roundup signup]({SITE}/?start=roundup)",
        f"- [Raw feed of open postings (JSON)]({SITE}/jobs.json)",
        "",
    ]
    write("llms.txt", "\n".join(llms))
    print(f"pages: {len(by_co)} companies, {len(old_names)} closed, {len(field_n)} fields, {len(sitemap)} sitemap urls (feed {updated})")


if __name__ == "__main__":
    main()
