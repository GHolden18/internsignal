"""Build the public playbook page (docs/playbook/index.html): one free chapter, and what the others cover.

The full text is paid (Gabe, Dec 24, 2026), so it must never be committed: this repo is public. It lives in
public.playbook_chapters in Supabase, and the `match` function sends it to people who may read it.

    python playbook.py path/to/playbook.xml chapters.json

playbook.xml is an export of the "The Internship Playbook" Claude Doc. chapters.json gets every chapter's HTML, for
the table (see delivery/README.md). Keep both files outside the repo. Stdlib only.
"""
import html
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "docs", "playbook", "index.html")
SITE = "https://internsignal.com"
WEEK = "/start/"  # setting up an account, then the free week
PORTAL = "/billing/"
FREE = "chapter-2"
E = html.escape

LOGO = ('<svg viewBox="8 1 55 55" aria-hidden="true"><path d="M20 24a20 20 0 0 1 20 20" fill="none" stroke="currentColor" '
        'stroke-width="6" stroke-linecap="round"/><path d="M20 8a36 36 0 0 1 36 36" fill="none" stroke="currentColor" '
        'stroke-width="6" stroke-linecap="round" opacity=".5"/><circle cx="20" cy="44" r="8" fill="currentColor"/></svg>')

SLUGS = {"How this works": "how-it-works", "Who this is for": "who-its-for", "Your first 30 days": "first-30-days",
         "Tracker": "tracker"}


def inline(el):
    out = [E(el.text or "")]
    for c in el:
        inner = inline(c)
        if c.tag == "bold":
            out.append(f"<strong>{inner}</strong>")
        elif c.tag == "link":
            out.append(f'<a href="{E(c.get("href", ""))}">{inner}</a>')
        elif c.tag == "dropdown":
            out.append(f'<span class="pill">{inner}</span>')
        else:
            out.append(inner)
        out.append(E(c.tail or ""))
    return "".join(out)


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


chapters = []  # (title, id)
PICS = {"first-30-days": "calendar", "chapter-1": "grant", "chapter-2": "people", "chapter-3": "note", "chapter-4": "call",
        "chapter-5": "early", "chapter-6": "stairs", "chapter-7": "resume", "tracker": "check"}  # docs/art/t-*.svg


def heading(text):
    mb = re.match(r"Before you start:\s*(.*)", text)
    m = re.match(r"(Chapter (\d+)|Bonus):\s*(.*)", text)
    name = mb.group(1) if mb else m.group(3)[:1].upper() + m.group(3)[1:] if m else text
    cid = SLUGS.get(name) or (f"chapter-{int(m.group(2))}" if m and m.group(2) else slug(name))
    # The number is part of the heading, never a small label above it (Gabe, Dec 24, 2026: no eyebrows).
    title = f"{int(m.group(2))}. {name}" if m and m.group(2) else name
    chapters.append((title, cid))
    return title, cid


def block(el):
    t = el.tag
    if t == "paragraph":
        h = el.get("heading")
        s = inline(el)
        if h == "1":
            return ""
        if h == "2":
            title, cid = heading(html.unescape(s))
            pic = f'<p class="chap"><img class="pic" src="/art/t-{PICS[cid]}.svg" alt="" width="220" height="170" loading="lazy"></p>' if cid in PICS else ""
            return f'<h2 id="{cid}">{E(title)}</h2>{pic}'
        m1 = re.fullmatch(r"<strong>((?:(?!</strong>).)*)</strong>", s.strip())
        if m1:
            return f"<h3>{m1.group(1)}</h3>"
        m2 = re.fullmatch(r"<strong>((?:(?!</strong>).)*)</strong>\s*(\(.*\))", s.strip())
        if m2:
            return f'<h3>{m2.group(1)} <span class="h3n">{m2.group(2)}</span></h3>'
        if re.match(r"\s*What worked for me", html.unescape(s)):
            return f'<p class="worked">{s}</p>'
        return f"<p>{s}</p>" if s.strip() else ""
    if t == "list":
        k = el.get("kind")
        tag = "ol" if k == "ordered" else "ul"
        cls = ' class="check"' if k == "check" else ""
        return f"<{tag}{cls}>" + "".join(f'<li>{"".join(block(c) for c in li)}</li>' for li in el) + f"</{tag}>"
    if t == "blockquote":
        inner = "".join(block(c) for c in el)
        txt = "".join(el.itertext())
        cls = "note" if re.match(r"\s*(Every funder|From the author|From my experience)", txt) else "tpl"
        return f'<blockquote class="{cls}">{inner}</blockquote>'
    if t == "table":
        rows = []
        for r in el:
            cells = "".join(
                ("<th>" if c.get("header") == "true" else "<td>") + "".join(inline(p) for p in c)
                + ("</th>" if c.get("header") == "true" else "</td>") for c in r)
            rows.append(f"<tr>{cells}</tr>")
        return '<div class="tw" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table>' + "".join(rows) + "</table></div>"
    return ""


# What each locked chapter covers, for the public page.
ABOUT = {
    "how-it-works": "The idea behind the whole playbook",
    "who-its-for": "Every major, every year, internships and co-ops",
    "get-uncomfortable-on-purpose": "The people skills to build before you need them",
    "first-30-days": "A week-by-week plan, about 3 hours a week",
    "chapter-1": "Find funding first, with a NASA internship as the example",
    "chapter-3": "Message templates to copy, and when to follow up",
    "chapter-4": "Questions that turn 15 minutes into a referral",
    "chapter-5": "Timing, alerts and a deadline plan",
    "chapter-6": "Network from the inside",
    "chapter-7": "What the reader actually skims for",
    "the-interview": "Five stories to have ready",
    "tracker": "Keep every person, call and application in one place",
}


def main(src, out_json):
    root = ET.parse(src).getroot()
    kids = list(root)
    lede = inline(kids[1])
    book = []  # one entry per chapter, in order
    for el in kids[2:]:
        n = len(chapters)
        part = block(el)
        if len(chapters) > n:
            title, cid = chapters[-1]
            book.append({"id": cid, "title": title, "html": ""})
        if part:
            book[-1]["html"] += part + "\n"
    with open(out_json, "w") as f:
        json.dump(book, f, ensure_ascii=False)
    free = next(c for c in book if c["id"] == FREE)
    locked = [c for c in book if c["id"] != FREE]
    toc = f'<li><a href="#{FREE}">{E(free["title"])} (free)</a></li><li><a href="#rest">The other chapters</a></li>'
    rows = "".join(f'<li id="{c["id"]}"><b>{E(c["title"])}</b><em>{E(ABOUT[c["id"]])}</em></li>' for c in locked)
    desc = ("A step-by-step guide to landing internships and co-ops in any major. Read the chapter on finding alumni at almost any "
            "company free, with no signup. From a student with two NASA internships.")
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Internship Playbook: how to land an internship in any major · InternSignal</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{SITE}/playbook/">
<script type="application/ld+json">{{"@context":"https://schema.org","@type":"Article","headline":"The Internship Playbook: how to land an internship in any major","description":"{E(desc)}","url":"{SITE}/playbook/","image":"{SITE}/og.png","author":{{"@type":"Organization","name":"InternSignal","url":"{SITE}/"}},"publisher":{{"@type":"Organization","name":"InternSignal","url":"{SITE}/"}}}}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="The Internship Playbook: one chapter free">
<meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:url" content="{SITE}/playbook/">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Inter+Tight:wght@700;800&display=swap">
<link rel="stylesheet" href="/site.css">
<link rel="stylesheet" href="/playbook/playbook.css">
</head>
<body>
<header class="wide">
  <nav class="site" aria-label="Main"><a class="brand" href="/">{LOGO}InternSignal</a><a class="go" href="/#openings">Openings</a><a class="go" href="/internships/">Companies</a><a class="go" href="/playbook/" aria-current="page">Playbook</a><a class="go x" href="/#pricing">Pricing</a><a class="b line small" href="/account/">Log in</a></nav>
  <div class="scene warm"><div class="say"><h1>Land it.</h1><p>{lede}</p><a class="b ink" href="#{FREE}">Read Chapter 2 free</a></div><img class="art" src="/art/hero-playbook.svg" alt="" fetchpriority="high"></div>
</header>
<div class="wide pages">
  <nav class="toc" aria-label="Contents"><p class="toc-h">Contents</p><ol>{toc}</ol></nav>
  <main><article>
{free["html"]}  </article>
  <section class="rest" id="rest">
    <h2>You have a list. Now what do you send?</h2>
    <p>The rest of the playbook comes with an InternSignal account, with your school, major and year filled in on the message templates. Free for 7 days, then $9.99 a month until you cancel.</p>
    <a class="b" href="{WEEK}">Find my internship</a>
    <ul>{rows}</ul>
    <p>Have a plan, or joined our email list before December 25, 2026? The full playbook is yours to read. <a href="/account/#playbook">Log in with that email</a>.</p>
  </section></main>
</div>
<section class="wide sec">
  <div class="scene"><div class="say"><h2>Be there when it opens.</h2><p>We check 2,000+ company job boards every few minutes and email you the new ones that fit.</p><a class="b" href="{WEEK}">Find my internship</a></div><img class="art" src="/art/hero-door.svg" alt="" loading="lazy"></div>
  <p class="fine">Free for 7 days, then $9.99 a month until you cancel. Cancel anytime from <a href="{PORTAL}">your account page</a>. Unsubscribing from emails doesn't cancel billing. Secure checkout by Stripe. All sales final. <a href="/terms.html">Terms</a><br>Not ready? <a href="/?start=roundup">Get the free weekly roundup</a>.</p>
</section>
<footer class="wide"><div class="ft"><p>InternSignal by Calstead Studios · <a href="/terms.html">Terms and contact</a> · <a href="/privacy.html">Privacy</a></p><p>This playbook shares one student's experience. It doesn't guarantee an internship, and no employer or agency mentioned endorses it.</p></div></footer>
<script src="/t.js" defer></script>
</body>
</html>
"""
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        f.write(page)
    print(f"playbook: 1 free chapter -> {OUT}, all {len(book)} -> {out_json}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python playbook.py playbook.xml chapters.json (both outside this repo)")
    main(*sys.argv[1:])
