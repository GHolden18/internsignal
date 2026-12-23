"""Build the free web playbook (docs/playbook/index.html) from playbook/playbook.xml.

playbook/playbook.xml is an export of the "The Internship Playbook" Claude Doc. To update the page,
export the doc again over that file and run: python playbook.py
Stdlib only.
"""
import html
import os
import re
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "playbook", "playbook.xml")
OUT = os.path.join(ROOT, "docs", "playbook", "index.html")
SITE = "https://internsignal.com"
WEEK = "/?start=week"  # opens the free-week pop-up on the homepage
PORTAL = "https://billing.stripe.com/p/login/5kQ7sM8TYdAWazAdk71ck00"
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


chapters = []  # (label, title, id)


def heading(text):
    mb = re.match(r"Before you start:\s*(.*)", text)
    m = re.match(r"(Chapter (\d+)|Bonus):\s*(.*)", text)
    if mb:
        lab, title = "BEFORE YOU START", mb.group(1)
    elif m:
        lab = f"CHAPTER {int(m.group(2)):02d}" if m.group(2) else "BONUS"
        title = m.group(3)[:1].upper() + m.group(3)[1:]
    else:
        title = text
        lab = {"How this works": "START HERE", "Who this is for": "START HERE",
               "Your first 30 days": "THE PLAN", "Tracker": "TOOLS"}.get(title, "")
    cid = SLUGS.get(title) or (f"chapter-{int(m.group(2))}" if m and m.group(2) else slug(title))
    chapters.append((lab, title, cid))
    return lab, title, cid


def block(el):
    t = el.tag
    if t == "paragraph":
        h = el.get("heading")
        s = inline(el)
        if h == "1":
            return ""
        if h == "2":
            lab, title, cid = heading(html.unescape(s))
            cta = ALERT_BOX if title.lower().startswith("apply early") else ""
            return f'{cta}<h2 id="{cid}"><span class="lab">{E(lab)}</span>{E(title)}</h2>'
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
        cls = "note" if re.match(r"\s*(Every consortium|From the author|From my experience)", txt) else "tpl"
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


ALERT_BOX = f"""<aside class="alert-box">
  <p class="lab">INSTANT ALERTS</p>
  <p class="ab-h">The next chapter says apply early. Alerts make that easy.</p>
  <p>An email minutes after a new engineering internship opens, from 2,000+ company job boards. Free for 7 days, then $9.99 a month until you cancel.</p>
  <a class="btn" href="{WEEK}">Start my free week</a>
</aside>"""


def main():
    root = ET.parse(SRC).getroot()
    kids = list(root)
    lede = inline(kids[1])
    body = "".join(block(c) for c in kids[2:])
    toc = "".join(f'<li><a href="#{cid}"><span>{E(lab)}</span>{E(title)}</a></li>' for lab, title, cid in chapters)
    desc = ("A free, step-by-step guide to landing engineering internships and co-ops: who to reach, what to send, "
            "the 15-minute call, applying early and the résumé that gets read. From a student with two NASA internships.")
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Internship Playbook: how to land an engineering internship (free) · InternSignal</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{SITE}/playbook/">
<script type="application/ld+json">{{"@context":"https://schema.org","@type":"Article","headline":"The Internship Playbook: how to land an engineering internship","description":"{E(desc)}","url":"{SITE}/playbook/","image":"{SITE}/og.png","isAccessibleForFree":true,"author":{{"@type":"Organization","name":"InternSignal","url":"{SITE}/"}},"publisher":{{"@type":"Organization","name":"InternSignal","url":"{SITE}/"}}}}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="The Internship Playbook (free)">
<meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:url" content="{SITE}/playbook/">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@600;700&family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/playbook/playbook.css">
</head>
<body>
<header class="top">
  <div class="bg" aria-hidden="true"></div>
  <div class="in">
    <nav><a class="brand" href="/">{LOGO}InternSignal</a><div class="links"><a href="/#openings">OPENINGS</a><a href="/account/">MY MATCHES</a><a href="/playbook/" aria-current="page">PLAYBOOK</a><a href="/#pricing">PRICING</a></div><a class="pill" href="{WEEK}">START MY FREE WEEK</a></nav>
    <p class="lab">THE INTERNSHIP PLAYBOOK · FREE</p>
    <h1>Land it.</h1>
    <p class="lede">{lede}</p>
    <p class="meta">7 CHAPTERS · MESSAGE TEMPLATES · TRACKER · NO SIGNUP</p>
  </div>
</header>
<div class="wrap">
  <nav class="toc" aria-label="Contents"><p class="lab">CONTENTS</p><ol>{toc}</ol></nav>
  <main><article>
{body}
  </article></main>
</div>
<section class="end">
  <div class="in">
    <p class="lab">KNOW THE SECOND IT OPENS</p>
    <h2>Get the alerts.</h2>
    <p>Every tip here works better when you see the posting the day it opens. InternSignal checks 2,000+ company job boards every few minutes and emails you new engineering internships and co-ops right away.</p>
    <p>Not sure which ones suit you? <a href="/account/">Add your résumé and see your matches</a>, free.</p>
    <div class="cta"><a class="pill solid" href="{WEEK}">START MY FREE WEEK</a><a class="pill" href="/#signup">OR THE FREE WEEKLY ROUNDUP</a></div>
    <p class="fine">Free for 7 days, then $9.99 a month until you cancel. Cancel anytime from <a href="{PORTAL}">your billing page</a>. Unsubscribing from emails doesn't cancel billing. Secure checkout by Stripe. All sales final. <a href="/terms.html">Terms</a></p>
  </div>
</section>
<footer>InternSignal by Calstead Studios · This playbook shares one engineering student's experience. It doesn't guarantee an internship, and no employer or agency mentioned endorses it. · <a href="/terms.html">Terms and contact</a> · <a href="/privacy.html">Privacy</a></footer>
<script src="/t.js" defer></script>
</body>
</html>
"""
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        f.write(page)
    print(f"playbook: {len(chapters)} sections -> {OUT}")


if __name__ == "__main__":
    main()
