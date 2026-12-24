"""Draw the site's illustrations (docs/art/*.svg). One place for every scene, so they stay in one style.

  hero-*.svg    1280 x 520, empty on the left for the headline (home, playbook, account, Skills)
  wide-*.svg    1280 x 360, the same for the shorter page tops (/internships/, small pages)
  t-*.svg       220 x 170 tiles

Flat shapes, no outlines, no words inside the pictures. Colors come from C. Any motion runs once on
load, lasts under 5 seconds and is off for people who ask for less motion.
Stdlib only. Run: python art.py
"""
import os
import random

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "docs", "art")
C = dict(night="#07132b", navy="#0e2a57", room="#1c4b96", blue="#1b66dc", sky="#bcd6ff", pale="#dbe7fd", white="#fff",
         paper="#f4f7fc", sun="#ffd15c", warm="#ffd98a", glow="#fff3d0", wood="#8a4f2a", plank="#a8653a", clay="#e0662a",
         red="#d63b30", green="#1f9d55", leaf="#2f8f5b", steel="#475f86", mist="#c4d2e6")
SKIN = ["#f0c19c", "#c98a5e", "#8d5a3b", "#e6b088", "#6f4630"]
HAIR = ["#6b3a1e", "#1d1512", "#140d0a", "#3a2114", "#c98b3c"]


def rect(x, y, w, h, f, r=0, more=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{f}"' + (f' rx="{r}"' if r else "") + f"{more}/>"


def circ(x, y, r, f, more=""):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}"{more}/>'


def path(d, f, more=""):
    return f'<path d="{d}" fill="{f}"{more}/>'


def line(d, c, w, more=""):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"{more}/>'


def at(x, y, s, body, turn=0):
    return f'<g transform="translate({x} {y})' + (f" rotate({turn})" if turn else "") + (f" scale({s})" if s != 1 else "") + f'">{body}</g>'


# ---------- people ----------

BACK_HAIR = {"long": "M-48 10C-60 -64 60 -64 48 10C50 50 58 84 44 92H-44C-58 84 -50 50 -48 10z",
             "scarf": "M-52 14C-62 -70 62 -70 52 14C56 60 74 84 60 96H-60C-74 84 -56 60 -52 14z"}
FRONT_HAIR = {"short": "M-43 -8C-48 -60 48 -62 43 -8C36 -26 18 -34 -8 -32C-26 -30 -38 -22 -43 -8z",
              "bob": "M-46 34C-62 -66 62 -66 46 34C44 40 34 40 34 30C38 -6 24 -24 0 -26C-24 -24 -38 -6 -34 30C-34 40 -44 40 -46 34z",
              "long": "M-44 6C-52 -60 52 -60 44 6C38 -18 22 -28 6 -30C-14 -26 -34 -18 -44 6z",
              "bun": "M-43 -4C-48 -58 48 -58 43 -4C32 -24 16 -30 0 -30C-16 -30 -32 -24 -43 -4z"}


def head(skin, hair, style):
    s = ""
    if style == "curly":
        s += "".join(circ(x, y, r, hair) for x, y, r in ((-34, -18, 21), (-20, -40, 23), (4, -48, 24), (26, -36, 22), (36, -14, 20)))
    if style == "bun":
        s += circ(0, -58, 18, hair)
    if style != "scarf":
        s += path("M-20 36V74C-14 92 14 92 20 74V36z", skin) + path("M-20 48C-10 60 10 60 20 48V58C8 70 -8 70 -20 58z", "#000", ' opacity=".14"')
    s += f'<ellipse cy="4" rx="39" ry="46" fill="{skin}"/>'
    if style == "scarf":
        s += path("M-50 20C-60 -70 60 -70 50 20C46 60 24 74 0 76C-24 74 -46 60 -50 20zM-32 0C-34 30 -18 46 0 46C18 46 34 30 32 0C28 -28 -28 -28 -32 0z", hair, ' fill-rule="evenodd"')
    elif style == "curly":
        s += path("M-41 -4C-42 -46 42 -48 41 -4C30 -22 14 -28 0 -28C-14 -28 -30 -22 -41 -4z", hair)
    else:
        s += path(FRONT_HAIR[style], hair)
    return s + circ(-14, 4, 3.6, "#10203c") + circ(14, 4, 3.6, "#10203c") + line("M-11 24Q0 33 11 24", "#10203c", 3.4)


def person(x, y, s, skin, hair, top, style="short", extra=""):
    """Head and shoulders, facing us. (x, y) is the middle of the face."""
    behind = path(BACK_HAIR[style], hair) if style in BACK_HAIR else ""
    return at(x, y, s, behind + path("M-112 190C-112 104 -72 78 -26 70H26C72 78 112 104 112 190z", top) + extra + head(skin, hair, style))


def collar(c=None):
    return line("M-19 74L0 102L19 74", c or C["mist"], 6)


def from_behind(x, y, s, skin, hair, top, pack=None):
    """Head and shoulders from behind: the student whose seat we're looking from. (x, y) is the middle of the head."""
    b = path("M-164 232C-164 108 -104 78 -42 66H42C104 78 162 112 162 232z", top)
    b += path("M-22 12H22V78C12 92 -12 92 -22 78z", skin)
    if pack:
        b += path("M-70 232V136C-70 96 -46 86 0 86C46 86 70 96 70 136V232z", pack) + rect(-46, 168, 92, 64, "#000", 12, ' opacity=".16"')
        b += line("M-14 86C-14 70 14 70 14 86", pack, 8) + line("M-30 184H30", C["sun"], 6)
    b += path("M-52 -26C-56 -108 56 -108 52 -26C52 16 36 46 0 46C-36 46 -52 16 -52 -26z", hair)
    return at(x, y, s, b)


def standing(x, y, s, skin, hair, top, legs, style="short", wave=False):
    """A whole person. (x, y) is between their feet."""
    b = rect(-30, -132, 25, 126, legs, 4) + rect(5, -132, 25, 126, legs, 4) + path("M-38 0C-38 -12 -22 -14 -5 -12V0z", C["night"]) + path("M38 0C38 -12 22 -14 5 -12V0z", C["night"])
    b += line("M-40 -224C-56 -190 -56 -160 -50 -134", top, 21) + circ(-49, -124, 11, skin)
    if wave:
        b += f'<g class="wave" style="transform-origin:42px -224px">{line("M42 -224C70 -232 78 -262 78 -292", top, 21)}{circ(78, -304, 12, skin)}</g>'
    else:
        b += line("M40 -224C56 -190 56 -160 50 -134", top, 21) + circ(49, -124, 11, skin)
    b += path("M-46 -120V-222C-46 -242 -24 -246 0 -246C24 -246 46 -242 46 -222V-120z", top)
    return at(x, y, s, b + at(0, -296, .74, (path(BACK_HAIR[style], hair) if style in BACK_HAIR else "") + head(skin, hair, style)))


# ---------- things ----------

def skyline(x, y, w, h, seed=4, colors=("#e9a94e", "#dd9440", "#f0b860"), low=.2, high=.55, step=(26, 54)):
    rnd, s, X = random.Random(seed), "", x
    while X < x + w - 4:
        bw = min(rnd.randint(*step), x + w - X)
        bh = rnd.randint(int(h * low), int(h * high))
        s += rect(X, y + h - bh, bw, bh, rnd.choice(colors))
        X += bw
    return s


def window(x, y, w, h, seed=4, night=False, bars=2):
    sky, sun, cols = (C["navy"], C["glow"], ("#1c3f7c", "#23498c", "#183668")) if night else (C["warm"], C["glow"], ("#e9a94e", "#dd9440", "#f0b860"))
    s = rect(x, y, w, h, sky) + circ(round(x + w * .72), round(y + h * .4), round(h * (.11 if night else .17)), sun) + skyline(x, y, w, h, seed, cols)
    if night:
        rnd = random.Random(seed + 1)
        s += "".join(rect(rnd.randint(x + 8, x + w - 16), rnd.randint(int(y + h * .62), y + h - 14), 6, 8, C["sun"]) for _ in range(22))
    s += "".join(rect(round(x + w * k / (bars + 1) - 4), y, 8, h, C["navy"]) for k in range(1, bars + 1))
    return s + rect(x, y, w, h, "none", 0, f' stroke="{C["night"] if night else C["navy"]}" stroke-width="10"')


def lamp(x, drop=96, s=1, beam=380):
    a = 62 * s
    b = path(f"M{x - 51 * s} {drop + 44 * s}L{x - 51 * s - beam * .35} {drop + 44 * s + beam}H{x + 51 * s + beam * .35}L{x + 51 * s} {drop + 44 * s}z", C["sun"], ' opacity=".14"') if beam else ""
    return rect(x - 2.5, 0, 5, drop, C["navy"]) + b + path(f"M{x - 51 * s} {drop + 44 * s}C{x - 51 * s} {drop + 44 * s - a} {x + 51 * s} {drop + 44 * s - a} {x + 51 * s} {drop + 44 * s}z", C["sun"])


def mug(x, y, s=1, c=None, steam="#dbe4f1"):
    c = c or C["sun"]
    return at(x, y, s, rect(0, -44, 48, 44, c) + line("M48 -34h11a11 11 0 0 1 0 23h-11", c, 7) + line("M15 -56q-8 -12 0 -22M33 -56q-8 -12 0 -22", steam, 5, ' class="steam"'))


def papers(x, y, s=1):
    return at(x, y, s, rect(-4, -34, 112, 9, "#dbe4f1", 4, ' transform="rotate(-3 50 -30)"') + rect(4, -20, 112, 20, C["white"], 4))


def plant(x, y, s=1, pot=None):
    return at(x, y, s, "".join(path(f"M0 -44C{a} -70 {b} -104 {c} -126C{c + 14} -96 {a + 18} -62 0 -44z", f) for a, b, c, f in ((-34, -44, -52, C["leaf"]), (14, 34, 40, C["leaf"]), (-10, -12, -6, "#3fae72"))) + path("M-26 -46H26L19 0H-19z", pot or C["clay"]))


def books(x, y, colors, s=1):
    b, X = "", 0
    for i, c in enumerate(colors):
        h = (66, 78, 58, 72, 62)[i % 5]
        b += rect(X, -h, 18, h, c, 2) + rect(X, -h + 10, 18, 5, "#fff", 0, ' opacity=".5"')
        X += 21
    return at(x, y, s, b)


def laptop(x, y, s=1, screen=""):
    """Open laptop seen from the front. (x, y) is the middle of its base."""
    return at(x, y, s, rect(-70, -102, 140, 98, C["night"], 8) + rect(-62, -94, 124, 82, C["white"], 3) + screen + path("M-90 0H90L80 14H-80z", C["steel"]))


def lid(x, y, s=1):
    """The back of someone's laptop."""
    return at(x, y, s, rect(-70, -92, 140, 92, C["mist"], 9) + circ(0, -48, 8, C["white"]) + rect(-84, -4, 168, 9, "#93a7c4", 4))


def phone(x, y, s=1, turn=8, body="", screen=None):
    return at(x, y, s, rect(-44, -76, 88, 152, C["night"], 16) + rect(-37, -68, 74, 136, screen or C["pale"], 10) + body, turn)


def bell(x, y, s=1, c=None):
    c = c or C["sun"]
    return at(x, y, s, circ(0, 26, 8, c) + path("M-30 20C-22 10 -24 -4 -22 -14C-18 -36 18 -36 22 -14C24 -4 22 10 30 20z", c) + circ(0, -32, 5, c))


def resume(x, y, s=1, turn=0, face=True, more=""):
    b = rect(-42, -56, 84, 112, C["white"], 6) + (circ(-22, -34, 11, C["sun"]) if face else "") + rect(-4, -42, 36, 7, C["night"], 3) + rect(-4, -30, 24, 6, C["mist"], 3)
    b += "".join(rect(-32, -12 + 13 * i, w, 6, C["mist"], 3) for i, w in enumerate((64, 52, 64, 40)))
    return at(x, y, s, b + more, turn)


def envelope(x, y, s=1, c=None, seal=True, turn=0):
    return at(x, y, s, rect(-60, -40, 120, 80, c or C["white"], 8) + line("M-56 -34L0 10L56 -34", C["mist"], 6) + (circ(0, 10, 13, C["sun"]) if seal else ""), turn)


def tick(x, y, s=1, c=None, on=None):
    return at(x, y, s, circ(0, 0, 18, c or C["green"]) + line("M-8 0L-2 7L9 -7", on or C["white"], 5))


def tree(x, y, s, c, trunk=None, bare=False):
    t = rect(-6, -60, 12, 60, trunk or C["wood"])
    if bare:
        return at(x, y, s, t + line("M0 -58V-110M0 -70L-26 -98M0 -78L24 -108", trunk or C["wood"], 7))
    return at(x, y, s, t + circ(0, -92, 44, c) + circ(-28, -70, 28, c) + circ(28, -70, 28, c))


def office(x, base, w, h, c, lit, seed, off="#163a75", cols=None, door=None):
    """A block of offices; `lit` is the share of windows with a light on."""
    rnd, s = random.Random(seed), rect(x, base - h, w, h, c)
    cols = cols or max(2, w // 44)
    gap = w / cols
    for r in range(int((h - 60) // 40)):
        for k in range(cols):
            s += rect(round(x + gap * k + gap * .24), base - h + 20 + 40 * r, round(gap * .52), 22, C["sun"] if rnd.random() < lit else off, 2)
    return s + (rect(x + w / 2 - 19, base - 44, 38, 44, door, 3) if door else "")


def svg(w, h, body, css="", pos="xMaxYMax"):
    style = f"<style>{css}@media(prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>" if css else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="{pos} slice">{style}{body}</svg>'


OPEN_LIGHT = ' opacity=".55"'
STEAM = ".steam{animation:s 2s ease-in-out 2 both}@keyframes s{0%,100%{opacity:1;transform:none}50%{opacity:.35;transform:translateY(-6px)}}"
WAVE = ".wave{animation:w .5s ease-in-out 1.4s 4 alternate}@keyframes w{to{transform:rotate(14deg)}}"
RING = ".ring{transform-box:fill-box;transform-origin:center;animation:r .12s linear 6 alternate}@keyframes r{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}"


# ---------- big scenes ----------

def hero_door():
    """Home. The door opens and someone waves the student in."""
    b = rect(0, 0, 1280, 520, C["room"]) + rect(0, 436, 1280, 84, "#143a78")
    # a second door, still shut
    b += rect(1150, 92, 150, 344, C["navy"]) + rect(1160, 102, 140, 334, "#17407f") + rect(1182, 126, 118, 120, "#1c4b96", 4) + circ(1178, 280, 7, C["mist"])
    b += lamp(604, 70, .9, 0)
    b += f'<g class="light">{path("M872 436H1076L1236 520H742z", C["sun"], OPEN_LIGHT)}</g>'
    b += rect(862, 78, 224, 358, C["navy"])
    b += f'<svg x="874" y="90" width="200" height="346" viewBox="874 90 200 346">{rect(874, 90, 200, 346, C["warm"])}{circ(1020, 170, 34, C["glow"])}{skyline(874, 90, 200, 260, 9, low=.25, high=.6)}{rect(874, 350, 200, 86, "#e9a94e")}</svg>'
    b += standing(976, 432, .93, SKIN[1], HAIR[1], C["paper"], C["navy"], "bob", True)
    b += f'<g class="shut">{rect(874, 90, 200, 346, C["wood"])}{rect(898, 116, 152, 130, C["plank"], 4)}{rect(898, 268, 152, 140, C["plank"], 4)}{circ(1050, 258, 9, C["sun"])}</g>'
    b += f'<g class="leaf">{path("M874 90L786 52V482L874 436z", C["wood"])}{path("M862 116L798 90V250L862 246z", C["plank"])}{path("M862 270L798 278V446L862 414z", C["plank"])}{circ(798, 266, 8, C["sun"])}</g>'
    b += from_behind(664, 318, 1.12, SKIN[3], HAIR[3], C["night"], C["blue"])
    css = (".shut{transform:scaleX(0);transform-origin:874px 0;animation:o .5s .35s ease-in backwards}@keyframes o{from{transform:none}}"
           ".leaf{transform-origin:874px 0;animation:l .45s .85s ease-out backwards}@keyframes l{from{transform:scaleX(0)}}"
           ".light{animation:f .7s .7s ease-out backwards}@keyframes f{from{opacity:0}}" + WAVE)
    return svg(1280, 520, b, css)


def hero_interview():
    """Skills. The scene Gabe picked on Dec 24, 2026."""
    b = rect(0, 0, 1280, 520, C["room"]) + window(820, 50, 410, 220) + lamp(592)
    b += person(972, 206, 1.28, SKIN[1], HAIR[1], C["paper"], "bob", collar())
    b += rect(720, 404, 560, 116, C["wood"]) + rect(720, 404, 560, 13, C["plank"]) + papers(1050, 404) + mug(1184, 404)
    b += from_behind(654, 288, 1.0, SKIN[3], HAIR[3], C["night"])
    return svg(1280, 520, b, STEAM)


def hero_playbook():
    """Playbook. Reading under the lamp."""
    b = rect(0, 0, 1280, 520, C["warm"])
    b += rect(650, 128, 230, 12, C["wood"]) + books(662, 128, [C["blue"], C["clay"], C["navy"], C["white"], C["leaf"]]) + books(782, 128, [C["navy"], C["blue"]]) + plant(850, 128, .62)
    b += window(1040, 50, 200, 230, 7, bars=1)
    b += person(930, 236, 1.18, SKIN[2], HAIR[2], C["blue"], "curly")
    b += rect(560, 420, 720, 100, C["wood"]) + rect(560, 420, 720, 13, C["plank"])
    b += path("M930 330C880 300 810 302 780 314V430C814 418 884 418 930 440C976 418 1046 418 1080 430V314C1050 302 980 300 930 330z", C["navy"])
    b += path("M930 334C886 312 822 312 790 322V326C820 316 886 318 930 340C974 318 1040 316 1070 326V322C1038 312 974 312 930 334z", C["white"])
    b += circ(790, 408, 15, SKIN[2]) + circ(1070, 408, 15, SKIN[2])
    b += mug(1150, 420, 1, C["white"], "#fff")
    # desk lamp
    b += line("M640 414L620 330L676 262", C["navy"], 9) + rect(604, 408, 74, 14, C["navy"], 6) + path("M652 236L712 276L664 304C642 292 638 258 652 236z", C["clay"])
    return svg(1280, 520, b, STEAM)


def hero_desk():
    """Account. The student at a laptop with a match on the wall behind them."""
    b = rect(0, 0, 1280, 520, C["room"]) + window(640, 56, 250, 210, 12, True, 1)
    b += rect(1060, 60, 160, 190, C["navy"], 6) + rect(1070, 70, 140, 170, C["paper"], 4) + line("M1098 200L1128 164L1152 184L1186 120", C["blue"], 9) + circ(1186, 120, 10, C["sun"])
    b += person(960, 214, 1.24, SKIN[0], HAIR[4], C["sun"], "long")
    b += rect(580, 410, 700, 110, C["wood"]) + rect(580, 410, 700, 13, C["plank"]) + lid(960, 412, 1.3) + mug(1130, 410, 1, C["white"]) + plant(700, 410, .9) + papers(1200, 410, .8)
    return svg(1280, 520, b, STEAM)


# ---------- page tops ----------

def street(sky, ground, builds, extra="", sun=None):
    return svg(1280, 360, rect(0, 0, 1280, 360, sky) + (sun or "") + builds + rect(0, 316, 1280, 44, ground) + extra)


def wide_company(is_open):
    if is_open:
        b = office(640, 316, 130, 170, "#2a5fb4", .3, 1) + office(1120, 316, 160, 200, "#2a5fb4", .35, 2) + office(790, 316, 300, 270, C["navy"], .75, 3, door=C["warm"])
        return svg(1280, 360, rect(0, 0, 1280, 360, C["room"]) + circ(1200, 64, 30, C["glow"]) + b + rect(0, 316, 1280, 44, "#143a78") + path("M921 316H959L1010 360H850z", C["sun"], ' opacity=".6"') + standing(1050, 338, .42, SKIN[0], HAIR[0], C["sun"], C["night"], "short", True) + tree(720, 322, .8, C["leaf"]), WAVE)
    b = office(640, 316, 130, 170, "#1b3970", 0, 1, "#142c58") + office(1120, 316, 160, 200, "#1b3970", 0, 2, "#142c58") + office(790, 316, 300, 270, "#0b1f42", .04, 3, "#142c58", door="#142c58")
    stars = "".join(circ(x, y, 2.6, C["glow"]) for x, y in ((610, 60), (700, 34), (760, 92), (1110, 50), (1250, 96), (1170, 30)))
    return svg(1280, 360, rect(0, 0, 1280, 360, C["navy"]) + stars + path("M1216 40a34 34 0 1 0 26 56a30 30 0 0 1 -26 -56z", C["glow"]) + b + rect(0, 316, 1280, 44, "#091a38"))


def wide_all():
    b = "".join(office(x, 316, w, h, c, .55, i, door=d) for i, (x, w, h, c, d) in enumerate(((560, 110, 150, "#2a5fb4", None), (680, 130, 226, C["navy"], C["warm"]), (820, 170, 170, "#2a5fb4", C["warm"]), (1000, 120, 272, C["navy"], C["warm"]), (1130, 150, 200, "#2a5fb4", C["warm"]))))
    return svg(1280, 360, rect(0, 0, 1280, 360, C["room"]) + circ(900, 76, 32, C["glow"]) + b + rect(0, 316, 1280, 44, "#143a78") + tree(664, 324, .7, C["leaf"]) + standing(790, 344, .4, SKIN[2], HAIR[2], C["sun"], C["night"], "curly") + standing(1106, 344, .4, SKIN[0], HAIR[0], C["white"], C["night"], "bun"))


SEASON = {"summer": (C["room"], "#2f8f5b"), "spring": ("#2a6bcb", "#3fae72"), "fall": ("#1c4b96", "#b5622b"), "winter": ("#123769", "#e8f0fb")}


def wide_season(s):
    sky, ground = SEASON[s]
    b = office(760, 316, 150, 190, C["navy"], .55, 3, door=C["warm"]) + office(930, 316, 210, 240, "#2a5fb4", .55, 5, door=C["warm"])
    tops = {"summer": [C["leaf"]] * 3, "spring": ["#f3a9bd", "#f7c3d0", "#f3a9bd"], "fall": [C["clay"], C["sun"], "#d9822b"], "winter": [None] * 3}[s]
    t = "".join(tree(x, 324, k, c or "", bare=c is None) for (x, k), c in zip(((660, 1.25), (1180, 1.35), (728, .8)), tops))
    more, rnd = "", random.Random(5)
    if s == "winter":
        more = rect(752, 122, 166, 10, C["white"], 5) + rect(922, 72, 226, 10, C["white"], 5) + "".join(circ(rnd.randint(560, 1270), rnd.randint(10, 300), rnd.choice((3, 4, 5)), C["white"], ' opacity=".9"') for _ in range(46))
    if s == "fall":
        more = "".join(f'<ellipse cx="{rnd.randint(590, 1270)}" cy="{rnd.randint(180, 345)}" rx="7" ry="4" fill="{rnd.choice((C["clay"], C["sun"]))}"/>' for _ in range(24))
    if s == "spring":
        more = "".join(circ(rnd.randint(600, 1270), rnd.randint(326, 352), 4, rnd.choice((C["sun"], "#fff", "#f7c3d0"))) for _ in range(26))
    sun = circ(1220, 70, 40 if s == "summer" else 28, C["sun"] if s == "summer" else C["glow"])
    coat = {"summer": C["sun"], "spring": C["white"], "fall": C["sun"], "winter": C["red"]}[s]
    return street(sky, ground, b, t + standing(1062, 346, .5, SKIN[3], HAIR[3], coat, C["night"], "bun" if s != "winter" else "scarf") + more, sun)


def wide_state():
    """Any US state: a map with a pin, a road and a bus window's view of the city."""
    b = rect(0, 0, 1280, 360, C["room"]) + circ(1180, 78, 36, C["glow"]) + skyline(620, 60, 660, 200, 8, ("#2a5fb4", "#22529f", "#3169c2"), .3, .8, (40, 84))
    b += path("M430 360C560 262 860 220 1280 250V360z", C["leaf"]) + path("M500 360C680 290 1000 262 1280 300V360z", "#3fae72")
    b += path("M820 360C840 316 900 292 960 262L974 262C940 300 930 326 960 360z", C["navy"]) + line("M884 346C894 322 914 302 936 284", C["sun"], 5, ' stroke-dasharray="14 14"')
    b += path("M1040 262C1000 206 984 186 984 156a56 56 0 1 1 112 0C1096 186 1080 206 1040 262z", C["sun"]) + circ(1040, 156, 22, C["room"])
    return svg(1280, 360, b + tree(700, 316, .8, "#26794c") + tree(1180, 318, .95, "#26794c") + tree(780, 300, .5, "#26794c"))


def bench(c1=None, c2=None):
    return rect(540, 296, 740, 64, c1 or C["wood"]) + rect(540, 296, 740, 10, c2 or C["plank"])


def wide_group(g):
    if g == "engineering":
        b = rect(0, 0, 1280, 360, C["room"]) + rect(640, 40, 260, 160, C["white"], 8) + line("M672 164L716 92H812L856 164zM716 92L746 164L764 92L794 164L812 92", C["blue"], 7) + rect(640, 200, 260, 8, C["mist"], 4)
        b += person(1010, 146, .98, SKIN[1], HAIR[1], C["sun"], "bun") + bench()
        b += at(1180, 296, 1, path("M-26 0V-96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96V0z", C["white"]) + path("M-26 -96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96z", C["red"]) + circ(0, -70, 12, C["blue"]) + path("M-26 -44L-50 0H-26zM26 -44L50 0H26z", C["red"]))
        gear = "".join(rect(-7, -46, 14, 20, C["mist"], 3, f' transform="rotate({k * 45})"') for k in range(8)) + circ(0, 0, 34, C["mist"]) + circ(0, 0, 14, C["wood"])
        b += at(720, 254, .9, gear) + laptop(860, 288, .8, line("M-44 -30L-14 -58L8 -42L42 -76", C["blue"], 6))
    elif g == "business":
        b = rect(0, 0, 1280, 360, C["room"]) + window(960, 36, 270, 150, 6) + rect(610, 36, 230, 160, C["white"], 8) + "".join(rect(640 + 44 * i, 176 - h, 28, h, c, 3) for i, (h, c) in enumerate(((40, C["sky"]), (64, C["sky"]), (86, C["blue"]), (118, C["sun"]))))
        b += person(900, 160, .86, SKIN[4], HAIR[2], C["paper"], "short", collar(C["blue"])) + person(1090, 160, .86, SKIN[0], HAIR[4], C["clay"], "long") + bench()
        b += laptop(720, 288, .78, "".join(rect(-46, -80 + 18 * i, w, 9, C["sky"] if i else C["blue"], 4) for i, w in enumerate((60, 92, 76)))) + papers(970, 296, .8) + mug(1200, 296, .9)
    elif g == "creative":
        b = rect(0, 0, 1280, 360, C["warm"]) + line("M700 60L650 330M860 60L910 330", C["wood"], 10) + rect(660, 40, 240, 180, C["white"], 6) + circ(740, 110, 40, C["blue"]) + path("M700 200L790 90L880 200z", C["clay"]) + circ(850, 80, 18, C["sun"])
        b += person(1010, 150, .98, SKIN[2], HAIR[2], C["navy"], "curly") + rect(540, 296, 740, 64, C["wood"]) + rect(540, 296, 740, 10, C["plank"])
        b += at(1180, 296, 1, rect(-52, -70, 104, 70, C["night"], 10) + rect(-20, -84, 40, 18, C["night"], 4) + circ(0, -34, 25, C["steel"]) + circ(0, -34, 14, C["sky"]) + circ(38, -56, 5, C["red"]))
        b += at(610, 296, 1, rect(-20, -44, 40, 44, C["blue"], 4) + line("M-10 -44L-18 -84M2 -44V-92M12 -44L22 -80", C["clay"], 7)) + "".join(rect(796 + 30 * i, 280, 24, 16, c, 3) for i, c in enumerate((C["red"], C["blue"], C["leaf"], C["navy"])))
    elif g == "science":
        b = rect(0, 0, 1280, 360, C["room"]) + rect(600, 96, 260, 10, C["navy"]) + books(614, 96, [C["sun"], C["white"], C["clay"]], .8) + plant(720, 96, .55) + plant(800, 96, .6, C["blue"])
        b += person(980, 148, .98, SKIN[0], HAIR[0], C["white"], "short", path("M-19 74L0 104L19 74z", C["blue"])) + bench(C["steel"], C["mist"])
        flask = lambda x, c, s=1: at(x, 296, s, path("M-12 -96H12V-60L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10L-12 -60z", C["white"], ' opacity=".5"') + path("M-24 -36H24L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10z", c) + rect(-17, -102, 34, 9, C["white"], 4))
        b += flask(660, C["green"], 1.1) + flask(770, C["clay"], .85)
        b += at(1170, 296, 1.1, rect(-46, -12, 92, 12, C["night"], 5) + line("M22 -12C52 -44 44 -92 8 -100", C["night"], 11) + rect(-17, -120, 26, 62, C["night"], 6, ' transform="rotate(-14 -4 -90)"') + rect(-34, -44, 50, 8, C["night"], 3))
    else:  # people
        b = rect(0, 0, 1280, 360, C["room"]) + rect(640, 34, 300, 150, "#134e3a", 8) + rect(640, 180, 300, 10, C["plank"], 4) + line("M676 78H790M676 108H850M676 138H760", "#d7efe2", 6) + line("M880 146V104M906 146V84", C["sun"], 9)
        b += standing(1040, 330, .86, SKIN[4], C["clay"], C["sun"], C["navy"], "scarf", True)
        b += rect(0, 330, 1280, 30, "#143a78") + person(700, 262, .62, SKIN[0], HAIR[0], C["blue"], "short") + person(840, 262, .62, SKIN[2], HAIR[2], C["white"], "curly") + person(1190, 262, .62, SKIN[1], HAIR[1], C["clay"], "bob")
        return svg(1280, 360, b, WAVE)
    return svg(1280, 360, b)


def wide_mail():
    b = rect(0, 0, 1280, 360, C["room"]) + circ(1010, 56, 30, C["glow"]) + rect(0, 300, 1280, 60, "#2f8f5b") + office(620, 300, 120, 130, "#2a5fb4", .5, 4) + tree(780, 306, .9, "#26794c")
    b += rect(952, 210, 20, 100, C["wood"]) + path("M850 214V150a42 42 0 0 1 42 -42H1040a42 42 0 0 1 42 42V214z", C["blue"]) + path("M850 214V150a42 42 0 0 1 84 0V214z", C["navy"]) + rect(1050, 92, 10, 60, C["red"], 3) + rect(1050, 92, 40, 24, C["red"], 4)
    return svg(1280, 360, b + envelope(858, 176, .74, turn=-10) + tick(910, 146, .8) + standing(1180, 336, .74, SKIN[3], HAIR[3], C["sun"], C["night"], "bun", True), WAVE)


def wide_friends():
    b = rect(0, 0, 1280, 360, C["room"]) + window(610, 30, 220, 130, 3, bars=1) + lamp(1080, 30, .8, 260)
    b += person(720, 178, .84, SKIN[0], HAIR[0], C["sun"], "short") + person(900, 160, .9, SKIN[2], HAIR[2], C["paper"], "curly") + person(1080, 176, .84, SKIN[1], C["clay"], C["navy"], "scarf") + bench()
    return svg(1280, 360, b + mug(780, 296, .9) + mug(980, 296, .9, C["white"]) + phone(1190, 256, .5, 12, bell(0, 0, .9, C["blue"])), STEAM)


def wide_me():
    """Account, Matches: the student at a laptop."""
    b = rect(0, 0, 1280, 360, C["room"]) + window(620, 34, 200, 150, 12, True, 1) + rect(1070, 40, 130, 140, C["navy"], 6) + rect(1079, 49, 112, 122, C["paper"], 4) + line("M1096 146L1120 118L1138 132L1168 84", C["blue"], 8) + circ(1168, 84, 9, C["sun"])
    b += person(950, 148, .98, SKIN[0], HAIR[4], C["sun"], "long") + bench() + lid(950, 298, 1.04) + mug(1090, 296, .9, C["white"]) + plant(690, 296, .8) + papers(1170, 296, .7)
    return svg(1280, 360, b, STEAM)


def wide_book():
    """Account, Playbook."""
    b = rect(0, 0, 1280, 360, C["room"]) + rect(620, 110, 220, 10, C["navy"]) + books(632, 110, [C["sun"], C["clay"], C["white"], C["leaf"]], .95) + plant(780, 110, .6) + window(1080, 34, 160, 170, 7, bars=1)
    b += person(950, 148, .98, SKIN[2], HAIR[2], C["sun"], "curly") + bench()
    b += path("M950 232C908 208 854 210 828 220V310C858 300 912 300 950 318C988 300 1042 300 1072 310V220C1046 210 992 208 950 232z", C["navy"]) + path("M950 236C914 218 864 217 836 226V230C862 224 914 222 950 242C986 222 1038 224 1064 230V226C1036 217 986 218 950 236z", C["white"])
    b += circ(836, 292, 12, SKIN[2]) + circ(1064, 292, 12, SKIN[2]) + mug(1130, 296, .9, C["white"])
    return svg(1280, 360, b, STEAM)


def wide_interview():
    """Skills, once a session or a report is open."""
    b = rect(0, 0, 1280, 360, C["room"]) + window(870, 30, 360, 160) + lamp(650, 30, .8, 300)
    b += person(1010, 142, .98, SKIN[1], HAIR[1], C["paper"], "bob", collar()) + rect(740, 290, 540, 70, C["wood"]) + rect(740, 290, 540, 10, C["plank"]) + papers(1080, 290, .8) + mug(1196, 290, .9)
    return svg(1280, 360, b + from_behind(710, 204, .78, SKIN[3], HAIR[3], C["night"]), STEAM)


def wide_desk():
    b = rect(0, 0, 1280, 360, C["room"]) + window(950, 34, 270, 160, 6) + bench() + laptop(820, 288, 1.2, tick(0, -52, 1.1)) + resume(1010, 250, .8, 8) + mug(1120, 296) + plant(660, 296)
    return svg(1280, 360, b, STEAM)


# ---------- tiles ----------

def tile(bg, *parts, css=""):
    return svg(220, 170, rect(0, 0, 220, 170, bg) + "".join(parts), css, "xMidYMid")


DESK = rect(0, 134, 220, 36, C["wood"])
WAVES = line("M44 58q-14 28 0 58M26 46q-20 40 0 82M178 58q14 28 0 58M196 46q20 40 0 82", C["white"], 7)


def tiles():
    sky, warm, blue, navy, pale = C["sky"], C["warm"], C["blue"], C["navy"], C["pale"]
    call = person(0, -20, .36, SKIN[2], HAIR[2], C["night"]) + rect(-37, 26, 74, 42, pale) + circ(-17, 46, 11, C["red"]) + circ(17, 46, 11, C["green"])
    clip = lambda n, body: f'<clipPath id="{n}"><rect x="-37" y="-68" width="74" height="136" rx="10"/></clipPath><g clip-path="url(#{n})">{body}</g>'
    return {
        "interview": tile(sky, person(110, 64, .62, SKIN[0], HAIR[0], blue), DESK, rect(140, 124, 46, 10, C["white"], 2)),
        "coffee": tile(warm, rect(0, 128, 220, 42, C["wood"]), at(0, 0, 1, path("M34 76h64v36a20 20 0 0 1-20 20H54a20 20 0 0 1-20-20z", C["white"]) + line("M98 86h8a13 13 0 0 1 0 27h-8", C["white"], 8) + path("M126 76h64v36a20 20 0 0 1-20 20h-24a20 20 0 0 1-20-20z", blue) + line("M190 86h4a13 13 0 0 1 0 27h-4", blue, 8)), line("M54 62q-9-12 0-24M76 62q-9-12 0-24M146 62q-9-12 0-24M168 62q-9-12 0-24", C["white"], 6)),
        "call": tile(blue, WAVES, phone(108, 104, 1, 8, clip("c", call))),
        "project": tile(navy, line("M50 132L38 170M170 132L182 170", "#8fb4ee", 7), rect(22, 20, 176, 112, C["white"], 6), line("M44 106L76 52H144L176 106zM76 52L98 106L110 52L132 106L144 52", blue, 6), line("M150 84a18 18 0 1 0 20 12", C["clay"], 5), rect(60, 134, 46, 8, C["sun"], 4)),
        "note": tile(pale, laptop(110, 128, 1, circ(-42, -72, 11, C["sun"]) + rect(-24, -80, 70, 16, C["mist"], 8) + path("M-44 -52h92v28H-34l-10 9z", blue) + line("M-32 -42h66M-32 -33h42", C["white"], 4))),
        "alert": tile(blue, WAVES, f'<g class="ring">{phone(110, 96, 1, 0, circ(0, -14, 29, blue) + bell(0, -14, .62) + rect(-26, 28, 52, 8, C["mist"], 4) + rect(-18, 42, 36, 8, C["mist"], 4))}</g>', css=RING),
        "majors": tile(warm, rect(0, 134, 220, 36, C["wood"]), at(46, 134, .78, path("M-12 -96H12V-60L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10L-12 -60z", C["white"]) + path("M-24 -36H24L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10z", C["green"])),
                       "".join(rect(88 + 17 * i, 134 - h, 13, h, c, 2) for i, (h, c) in enumerate(((30, blue), (48, blue), (70, navy)))), at(172, 134, .78, rect(-22, -46, 44, 46, C["clay"], 4) + line("M-10 -46L-18 -92M2 -46V-104M12 -46L24 -88", navy, 8)), path("M110 22L160 42L110 62L60 42z", navy) + path("M82 54V72C96 84 124 84 138 72V54L110 65z", navy) + line("M152 45V70", C["clay"], 4)),
        "slider": tile(navy, path("M20 112C60 112 70 40 106 40C142 40 150 112 200 112z", "#2a5fb4"), f'<clipPath id="k"><rect x="128" width="92" height="170"/></clipPath><g clip-path="url(#k)">{path("M20 112C60 112 70 40 106 40C142 40 150 112 200 112z", C["sun"])}</g>', rect(20, 122, 180, 8, "#2a5fb4", 4), rect(128, 122, 72, 8, C["sun"], 4), circ(128, 126, 15, C["white"])),
        "fix": tile(sky, resume(92, 88, 1.08, -5), at(158, 92, 1, rect(-9, -52, 18, 74, C["sun"], 3) + path("M-9 22H9L0 42z", C["glow"]) + path("M-4 33H4L0 42z", C["night"]) + rect(-9, -60, 18, 12, C["clay"], 3), 28), line("M58 118H112", C["clay"], 6)),
        "learn": tile(warm, rect(34, 44, 74, 92, C["white"], 10, ' transform="rotate(-9 71 90)"'), rect(112, 44, 74, 92, blue, 10, ' transform="rotate(9 149 90)"'), at(70, 88, 1, line("M-13 -13L13 13M13 -13L-13 13", C["mist"], 9), -9), at(149, 88, 1, path("M0 22C-42 -8 -22 -34 0 -14C22 -34 42 -8 0 22z", C["sun"]), 9)),
        "book": tile(blue, rect(0, 134, 220, 36, C["wood"]), path("M110 58C82 42 46 42 26 50V134C46 126 82 126 110 140C138 126 174 126 194 134V50C174 42 138 42 110 58z", C["night"]), path("M110 54C84 38 50 38 34 44V122C52 116 84 116 110 130C136 116 168 116 186 122V44C170 38 136 38 110 54z", C["white"]), line("M50 62H88M50 78H92M50 94H80M130 62H170M128 78H160", C["mist"], 6), path("M150 40h20v44l-10 -9l-10 9z", C["sun"])),
        "grant": tile(C["leaf"], rect(0, 134, 220, 36, "#26794c"), rect(66, 26, 88, 66, "#d7efe2", 5), circ(110, 58, 17, C["green"]), line("M115 51C104 46 101 57 110 58C119 59 116 70 105 65M110 46V70", C["white"], 3.6), path("M42 66L110 112L178 66V146H42z", C["white"]), line("M42 146L92 102M178 146L128 102", C["mist"], 5)),
        "people": tile(pale, person(46, 92, .44, SKIN[2], HAIR[2], navy, "curly"), person(174, 92, .44, SKIN[0], HAIR[4], C["clay"], "long"), rect(0, 154, 220, 16, pale), circ(110, 80, 48, C["white"]), f'<clipPath id="p"><circle cx="110" cy="80" r="42"/></clipPath><g clip-path="url(#p)">{rect(60, 30, 100, 100, C["sun"])}{person(110, 74, .52, SKIN[1], HAIR[1], blue, "bob")}</g>', line("M146 116L172 144", C["night"], 13)),
        "early": tile(C["warm"], circ(110, 150, 70, C["glow"]), rect(0, 142, 220, 28, C["clay"]), line("M76 132L66 146M144 132L154 146", C["night"], 9), circ(72, 46, 17, blue), circ(148, 46, 17, blue), circ(110, 92, 53, blue), circ(110, 92, 40, C["white"]), line("M110 92V66M110 92L128 100", C["night"], 6), circ(110, 92, 5, C["clay"])),
        "stairs": tile(sky, "".join(rect(14 + 48 * i, 134 - 26 * i, 206 - 48 * i, 170, c) for i, c in enumerate((navy, C["room"], blue, "#5b9bff"))), standing(134, 82, .24, SKIN[3], HAIR[3], C["clay"], C["night"]), line("M192 56V14", C["night"], 5), path("M192 14L164 24L192 36z", C["sun"])),
        "resume": tile(blue, resume(128, 92, 1.04, 7, False), resume(96, 90, 1.12, -4)),
        "signpost": tile(sky, circ(180, 36, 18, C["glow"]), rect(0, 142, 220, 28, C["leaf"]), rect(104, 20, 12, 128, C["wood"]), path("M58 30H150L166 45L150 60H58z", blue), path("M162 66H72L56 81L72 96H162z", C["sun"]), path("M66 102H140L154 115L140 128H66z", C["clay"])),
        "jobs": tile(C["wood"], rect(16, 14, 188, 142, "#d9a066", 6), at(66, 58, 1, rect(-34, -28, 68, 58, C["white"], 4) + circ(0, -26, 6, C["red"]) + line("M-20 -4H20M-20 10H8", C["mist"], 6), -4), at(148, 54, 1, rect(-34, -26, 68, 52, C["sun"], 4) + circ(0, -24, 6, blue) + line("M-20 -2H20M-20 11H4", C["clay"], 6), 3), at(74, 122, 1, rect(-34, -22, 68, 46, pale, 4) + circ(0, -20, 6, C["clay"]) + line("M-20 0H20", C["mist"], 6), 3), at(150, 116, 1, rect(-32, -26, 64, 54, blue, 4) + circ(0, -24, 6, C["sun"]) + line("M-10 3L-2 11L13 -7", C["white"], 7), -4)),
        "calendar": tile(blue, rect(48, 34, 124, 110, C["white"], 10), path("M48 62V44a10 10 0 0 1 10-10H162a10 10 0 0 1 10 10V62z", C["clay"]), line("M78 26V42M142 26V42", C["night"], 8), "".join(rect(62 + 26 * (i % 4), 74 + 22 * (i // 4), 18, 15, C["sun"] if i in (6, 7) else pale, 3) for i in range(12)), tick(162, 134, .95)),
        "map": tile(sky, path("M24 44L82 28L138 44L196 28V130L138 146L82 130L24 146z", C["white"]), path("M82 28L138 44V146L82 130z", pale), path("M24 100C60 84 90 112 138 96L196 104V130L138 146L82 130L24 146z", "#8ad0a8"), line("M46 122C70 84 100 116 124 92", C["clay"], 5, ' stroke-dasharray="9 10"'), path("M136 92C118 66 110 58 110 46a26 26 0 1 1 52 0C162 58 154 66 136 92z", blue), circ(136, 46, 10, C["white"])),
        "check": tile(warm, resume(92, 86, 1.14), circ(136, 92, 34, navy), circ(136, 92, 26, sky), line("M124 92L133 101L149 83", blue, 7), line("M160 118L182 144", navy, 13)),
        "badge": tile(navy, line("M84 0L108 44M136 0L112 44", C["sun"], 9), rect(62, 40, 96, 118, C["white"], 10), rect(94, 48, 32, 8, C["mist"], 4), f'<clipPath id="b"><rect x="78" y="64" width="64" height="58" rx="6"/></clipPath><g clip-path="url(#b)">{rect(78, 64, 64, 58, sky)}{person(110, 88, .4, SKIN[1], HAIR[1], blue, "bun")}</g>', rect(80, 130, 60, 8, navy, 4), rect(90, 143, 40, 6, C["mist"], 3)),
        "dream": tile(blue, person(66, 116, .5, SKIN[2], HAIR[2], C["sun"], "curly"), circ(106, 92, 6, C["white"]), circ(118, 78, 9, C["white"]), circ(142, 54, 26, C["white"]), circ(172, 48, 30, C["white"]), circ(160, 72, 24, C["white"]), at(160, 82, .4, path("M-26 0V-96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96V0z", sky) + path("M-26 -96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96z", C["red"]) + path("M-26 -44L-50 0H-26zM26 -44L50 0H26z", C["red"]), 14)),
        "door": tile(C["room"], rect(0, 138, 220, 32, "#143a78"), path("M88 138H158L204 170H50z", C["sun"], ' opacity=".55"'), rect(82, 18, 82, 120, navy), rect(88, 24, 70, 114, warm), circ(140, 50, 12, C["glow"]), standing(124, 137, .32, SKIN[1], HAIR[1], C["paper"], navy, "bob", True), path("M88 24L52 10V156L88 138z", C["wood"]), circ(60, 84, 4, C["sun"])),
        "mail": tile(C["clay"], envelope(110, 90, 1.22), at(170, 46, 1, circ(0, 0, 20, blue) + line("M-8 0L-2 7L9 -7", C["white"], 5))),
        "friends": tile(warm, person(48, 84, .5, SKIN[0], HAIR[0], blue), person(172, 84, .5, SKIN[1], C["clay"], navy, "scarf"), person(110, 76, .58, SKIN[2], HAIR[2], C["white"], "curly"), DESK),
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    art = {"hero-door": hero_door(), "hero-interview": hero_interview(), "hero-playbook": hero_playbook(), "hero-desk": hero_desk(),
           "wide-company": wide_company(True), "wide-quiet": wide_company(False), "wide-all": wide_all(), "wide-state": wide_state(),
           "wide-mail": wide_mail(), "wide-friends": wide_friends(), "wide-desk": wide_desk(),
           "wide-me": wide_me(), "wide-book": wide_book(), "wide-interview": wide_interview()}
    art.update({f"wide-{s}": wide_season(s) for s in SEASON})
    art.update({f"wide-{g}": wide_group(g) for g in ("engineering", "business", "creative", "science", "people")})
    art.update({f"t-{k}": v for k, v in tiles().items()})
    for name, text in art.items():
        with open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8") as fh:
            fh.write(text + "\n")
    print(f"art: {len(art)} pictures")


if __name__ == "__main__":
    main()
