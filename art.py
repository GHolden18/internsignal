"""Draw the site's illustrations (docs/art/*.svg). One place for every scene, so they stay in one style.

  hero-*.svg    1280 x 520, empty on the left for the headline (home, playbook, account, Skills)
  wide-*.svg    1280 x 360, the same for the shorter page tops (/internships/, small pages)
  t-*.svg       220 x 170 tiles

Every room is a corporate office (Gabe, Dec 24, 2026): floor-to-ceiling glass, ceiling lights, laminate
desks, blazers and badges. No wooden doors, no living rooms. A lamp always hangs right over the person.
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


def blazer(tie=None):
    """Shirt and lapels, drawn over a dark top."""
    b = path("M-27 70L0 164L27 70C14 92 -14 92 -27 70z", C["white"]) + (path("M-7 92H7L11 136L0 158L-11 136z", tie) if tie else "")
    return b + path("M-26 68L-47 77L-38 108L-50 116L0 190V164z", "#2a5fb4") + path("M26 68L47 77L38 108L50 116L0 190V164z", "#2a5fb4")


def badge():
    """A visitor badge on a lanyard."""
    return line("M-23 72L0 116L23 72", C["blue"], 6) + rect(-15, 112, 30, 36, C["white"], 4) + circ(0, 125, 6, C["sun"]) + rect(-9, 136, 18, 5, C["mist"], 2)


def from_behind(x, y, s, skin, hair, top, chair=None):
    """Head and shoulders from behind: the student whose seat we're looking from. (x, y) is the middle of the head."""
    b = path("M-164 232C-164 108 -104 78 -42 66H42C104 78 162 112 162 232z", top)
    b += path("M-22 12H22V78C12 92 -12 92 -22 78z", skin)
    b += path("M-31 62C-16 76 16 76 31 62L36 76C16 92 -16 92 -36 76z", C["white"])
    if chair:
        b += path("M-92 232V150C-92 128 -80 118 -60 118H60C80 118 92 128 92 150V232z", chair) + rect(-70, 140, 140, 92, "#000", 12, ' opacity=".14"')
    b += path("M-52 -26C-56 -108 56 -108 52 -26C52 16 36 46 0 46C-36 46 -52 16 -52 -26z", hair)
    return at(x, y, s, b)


def standing(x, y, s, skin, hair, top, legs, style="short", wave=False, extra=""):
    """A whole person. (x, y) is between their feet."""
    b = rect(-30, -132, 25, 126, legs, 4) + rect(5, -132, 25, 126, legs, 4) + path("M-38 0C-38 -12 -22 -14 -5 -12V0z", C["night"]) + path("M38 0C38 -12 22 -14 5 -12V0z", C["night"])
    b += line("M-40 -224C-56 -190 -56 -160 -50 -134", top, 21) + circ(-49, -124, 11, skin)
    if wave:
        b += f'<g class="wave" style="transform-origin:42px -224px">{line("M42 -224C70 -232 78 -262 78 -292", top, 21)}{circ(78, -304, 12, skin)}</g>'
    else:
        b += line("M40 -224C56 -190 56 -160 50 -134", top, 21) + circ(49, -124, 11, skin)
    b += path("M-46 -120V-222C-46 -242 -24 -246 0 -246C24 -246 46 -242 46 -222V-120z", top)
    return at(x, y, s, b + at(0, -296, .74, (path(BACK_HAIR[style], hair) if style in BACK_HAIR else "") + extra + head(skin, hair, style)))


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
    """A wall of glass with the city below, as seen from a high floor."""
    sky, sun, cols = (C["navy"], C["glow"], ("#1c3f7c", "#23498c", "#183668")) if night else (C["warm"], C["glow"], ("#e9a94e", "#dd9440", "#f0b860"))
    s = rect(x, y, w, h, sky) + circ(round(x + w * .84), round(y + h * .3), round(min(w, h) * (.08 if night else .12)), sun) + skyline(x, y, w, h, seed, cols, .2, .6)
    if night:
        rnd = random.Random(seed + 1)
        s += "".join(rect(rnd.randint(x + 8, x + w - 16), rnd.randint(int(y + h * .55), y + h - 14), 6, 8, C["sun"]) for _ in range(w // 10))
    frame = C["night"] if night else C["navy"]
    s += "".join(rect(round(x + w * k / (bars + 1) - 3), y, 6, h, frame) for k in range(1, bars + 1)) + rect(x, y + round(h * .16), w, 5, frame)
    return s + rect(x, y, w, h, "none", 0, f' stroke="{frame}" stroke-width="8"')


def ceiling(h=24):
    """A row of recessed ceiling lights, over the picture side only: the headline sits on the left, and on
    phones the picture sits under the words, so a full-width strip would cut the panel in two."""
    return "".join(rect(x, h - 11, 96, 6, C["glow"], 3) for x in range(568, 1280, 176))


def desk(x, y, w, h):
    """A laminate desk or counter: pale top, dark front."""
    return rect(x, y, w, h, C["navy"]) + "".join(rect(X, y + 12, 3, h - 12, "#17407f") for X in range(x + 180, x + w - 20, 180)) + rect(x, y, w, 12, C["mist"])


def monitor(x, y, s=1, body="", back=False):
    return at(x, y, s, rect(-8, -26, 16, 22, C["steel"]) + rect(-30, -6, 60, 6, C["steel"], 3) + rect(-62, -104, 124, 80, C["steel"] if back else C["night"], 6) + ("" if back else rect(-55, -97, 110, 66, C["white"], 2) + body))


def lamp(x, drop=96, s=1, beam=380):
    """A slim office pendant, centered on x."""
    w, y = 84 * s, drop + 26 * s
    b = path(f"M{x - w} {y}L{x - w - beam * .22} {y + beam}H{x + w + beam * .22}L{x + w} {y}z", C["sun"], ' opacity=".14"') if beam else ""
    return rect(x - w * .7 - 1.5, 0, 3, drop + 4, C["navy"]) + rect(x + w * .7 - 1.5, 0, 3, drop + 4, C["navy"]) + b + rect(x - w, drop, 2 * w, 16 * s, C["navy"], 4) + rect(x - w, drop + 14 * s, 2 * w, 12 * s, C["sun"], 4)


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
    """Home. A glass-walled office; the door opens and someone waves the student in from the lobby."""
    b = rect(0, 0, 1280, 520, C["room"]) + rect(0, 436, 1280, 84, "#143a78") + ceiling(26)
    # the office behind the glass: windows, then desks
    b += window(748, 26, 540, 330, 9, bars=5) + rect(744, 356, 536, 80, "#2a5fb4")
    b += person(1180, 262, .5, SKIN[0], HAIR[4], C["clay"], "long") + desk(1090, 330, 200, 106) + monitor(1252, 330, .8, back=True)
    b += monitor(816, 330, .8, back=True) + desk(744, 330, 122, 106)
    # the glass wall, with a frosted band
    for x, w in ((748, 126), (1074, 206)):
        b += rect(x, 26, w, 410, C["white"], 0, ' opacity=".16"') + rect(x, 304, w, 20, C["white"], 0, ' opacity=".5"')
    b += f'<g class="light">{path("M880 436H1068L1220 520H760z", C["sun"], ' opacity=".4"')}</g>'
    b += standing(974, 434, .98, SKIN[1], HAIR[1], C["navy"], C["night"], "bob", True, blazer())
    b += f'<g class="shut">{rect(874, 66, 200, 370, C["pale"], 0, ' opacity=".55"')}{rect(1046, 210, 7, 120, C["navy"], 3)}</g>'
    b += "".join(rect(x, 26, 8, 410, C["navy"]) for x in (742, 866, 1074)) + rect(742, 60, 538, 8, C["navy"]) + rect(742, 430, 126, 8, C["navy"]) + rect(1074, 430, 206, 8, C["navy"])
    b += f'<g class="leaf">{path("M870 68L786 36V486L870 436z", C["pale"], ' opacity=".5"')}{path("M844 64L800 46V466L822 452z", C["white"], ' opacity=".28"')}<path d="M870 68L786 36V486L870 436z" fill="none" stroke="{C["navy"]}" stroke-width="7" stroke-linejoin="round"/>{line("M802 216V316", C["sun"], 8)}</g>'
    b += plant(1206, 474, 1.15, C["white"])
    b += lamp(664, 84, .74, 0)
    b += from_behind(664, 318, 1.12, SKIN[3], HAIR[3], C["night"], C["blue"])
    css = (".shut{transform:scaleX(0);transform-origin:874px 0;animation:o .5s .35s ease-in backwards}@keyframes o{from{transform:none}}"
           ".leaf{transform-origin:870px 0;animation:l .45s .85s ease-out backwards}@keyframes l{from{transform:scaleX(0)}}"
           ".light{animation:f .7s .7s ease-out backwards}@keyframes f{from{opacity:0}}" + WAVE)
    return svg(1280, 520, b, css)


def hero_interview():
    """Skills. The scene Gabe picked on Dec 24, 2026, in a corner meeting room."""
    b = rect(0, 0, 1280, 520, C["room"]) + ceiling() + window(806, 24, 482, 382, bars=3) + lamp(654, 92)
    b += person(1010, 206, 1.28, SKIN[1], HAIR[1], C["navy"], "bob", blazer())
    b += desk(720, 404, 560, 116) + papers(1066, 404) + mug(1196, 404, .9, C["white"])
    b += from_behind(654, 288, 1.0, SKIN[3], HAIR[3], C["night"])
    return svg(1280, 520, b, STEAM)


def hero_playbook():
    """Playbook. Reading at a desk on a high floor."""
    b = rect(0, 0, 1280, 520, C["warm"]) + ceiling() + window(1010, 24, 278, 400, 7, bars=1)
    # a storage wall
    b += rect(640, 84, 260, 340, C["white"]) + "".join(rect(640, y, 260, 8, C["mist"]) for y in (84, 184, 284)) + "".join(rect(x, 84, 8, 340, C["mist"]) for x in (640, 766, 892))
    b += books(658, 184, [C["blue"], C["clay"], C["navy"], C["leaf"]]) + plant(832, 184, .62, C["blue"]) + books(790, 284, [C["navy"], C["blue"], C["sun"]]) + rect(664, 232, 84, 52, C["sky"], 4) + rect(692, 246, 28, 7, C["white"], 3)
    b += person(930, 236, 1.18, SKIN[2], HAIR[2], C["blue"], "curly", collar(C["white"]))
    b += desk(560, 420, 720, 100)
    b += path("M930 330C880 300 810 302 780 314V430C814 418 884 418 930 440C976 418 1046 418 1080 430V314C1050 302 980 300 930 330z", C["night"])
    b += path("M930 334C886 312 822 312 790 322V326C820 316 886 318 930 340C974 318 1040 316 1070 326V322C1038 312 974 312 930 334z", C["white"])
    b += circ(790, 408, 15, SKIN[2]) + circ(1070, 408, 15, SKIN[2])
    b += mug(1160, 420, 1, C["white"], "#fff") + monitor(654, 420, 1.1, "".join(rect(-44, -86 + 16 * i, w, 8, C["blue"] if not i else C["mist"], 3) for i, w in enumerate((50, 84, 70))))
    return svg(1280, 520, b, STEAM)


def hero_desk():
    """Account. The student at a laptop, with a match on the screen beside them."""
    b = rect(0, 0, 1280, 520, C["room"]) + ceiling() + window(600, 24, 688, 390, 12, True, 4)
    b += person(930, 214, 1.24, SKIN[0], HAIR[4], C["sun"], "long", badge())
    b += desk(580, 410, 700, 110) + monitor(1144, 410, 1.5, line("M-40 -46L-14 -70L4 -56L36 -84", C["blue"], 6) + circ(36, -84, 7, C["sun"])) + lid(930, 412, 1.3) + mug(766, 410, .9, C["white"]) + plant(680, 410, .9, C["white"])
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
    """Any US state: a pin over a business district."""
    b = rect(0, 0, 1280, 360, C["room"]) + circ(1220, 62, 30, C["glow"]) + skyline(600, 60, 680, 256, 8, ("#22529f", "#2458ab", "#1f4d99"), .4, .85, (40, 84))
    b += "".join(office(x, 316, w, h, c, .5, i, door=C["warm"]) for i, (x, w, h, c) in enumerate(((640, 120, 150, "#2a5fb4"), (770, 130, 214, C["navy"]), (1080, 180, 190, C["navy"]))))
    b += rect(0, 316, 1280, 44, "#143a78") + line("M560 340H1280", C["sun"], 5, ' stroke-dasharray="26 22"')
    b += rect(910, 262, 160, 54, C["navy"]) + rect(918, 270, 144, 46, C["warm"]) + "".join(rect(x, 270, 5, 46, C["navy"]) for x in (952, 988, 1024))
    b += path("M990 258C950 202 934 182 934 152a56 56 0 1 1 112 0C1046 182 1030 202 990 258z", C["sun"]) + circ(990, 152, 22, C["room"])
    return svg(1280, 360, b + tree(620, 324, .7, C["leaf"]) + tree(1254, 324, .8, C["leaf"]))


def bench():
    return desk(540, 296, 740, 64)


def wide_group(g):
    if g == "engineering":
        b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(930, 18, 358, 280, 6, bars=2) + rect(640, 40, 260, 160, C["white"], 8) + line("M672 164L716 92H812L856 164zM716 92L746 164L764 92L794 164L812 92", C["blue"], 7) + rect(640, 200, 260, 8, C["mist"], 4)
        b += person(1010, 146, .98, SKIN[1], HAIR[1], C["blue"], "bun", badge().replace(C["blue"], C["sun"])) + bench()
        b += at(1180, 296, 1, path("M-26 0V-96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96V0z", C["white"]) + path("M-26 -96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96z", C["red"]) + circ(0, -70, 12, C["blue"]) + path("M-26 -44L-50 0H-26zM26 -44L50 0H26z", C["red"]))
        gear = "".join(rect(-7, -46, 14, 20, C["mist"], 3, f' transform="rotate({k * 45})"') for k in range(8)) + circ(0, 0, 34, C["mist"]) + circ(0, 0, 14, C["room"])
        b += at(720, 254, .9, gear) + laptop(860, 288, .8, line("M-44 -30L-14 -58L8 -42L42 -76", C["blue"], 6))
    elif g == "business":
        b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(860, 18, 428, 280, 6, bars=3) + rect(610, 36, 230, 160, C["white"], 8) + "".join(rect(640 + 44 * i, 176 - h, 28, h, c, 3) for i, (h, c) in enumerate(((40, C["sky"]), (64, C["sky"]), (86, C["blue"]), (118, C["sun"]))))
        b += person(900, 160, .86, SKIN[4], HAIR[2], C["navy"], "short", blazer(C["clay"])) + person(1090, 160, .86, SKIN[0], HAIR[4], C["blue"], "long", collar(C["white"])) + bench()
        b += laptop(720, 288, .78, "".join(rect(-46, -80 + 18 * i, w, 9, C["sky"] if i else C["blue"], 4) for i, w in enumerate((60, 92, 76)))) + papers(970, 296, .8) + mug(1200, 296, .9)
    elif g == "creative":
        b = rect(0, 0, 1280, 360, C["warm"]) + ceiling(18) + window(1100, 18, 188, 280, 6, bars=1) + rect(652, 34, 256, 188, C["navy"], 8) + rect(660, 42, 240, 172, C["white"], 4) + circ(740, 110, 40, C["blue"]) + path("M700 196L790 90L880 196z", C["clay"]) + circ(850, 80, 18, C["sun"])
        b += person(1010, 150, .98, SKIN[2], HAIR[2], C["navy"], "curly", blazer()) + bench()
        b += at(1180, 296, 1, rect(-52, -70, 104, 70, C["night"], 10) + rect(-20, -84, 40, 18, C["night"], 4) + circ(0, -34, 25, C["steel"]) + circ(0, -34, 14, C["sky"]) + circ(38, -56, 5, C["red"]))
        b += at(610, 296, 1, rect(-20, -44, 40, 44, C["blue"], 4) + line("M-10 -44L-18 -84M2 -44V-92M12 -44L22 -80", C["clay"], 7)) + "".join(rect(796 + 30 * i, 280, 24, 16, c, 3) for i, c in enumerate((C["red"], C["blue"], C["leaf"], C["navy"])))
    elif g == "science":
        b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(890, 18, 398, 280, 6, bars=2) + rect(600, 96, 260, 10, C["navy"]) + books(614, 96, [C["sun"], C["white"], C["clay"]], .8) + plant(720, 96, .55) + plant(800, 96, .6, C["blue"])
        b += person(980, 148, .98, SKIN[0], HAIR[0], C["white"], "short", path("M-19 74L0 104L19 74z", C["blue"])) + bench()
        flask = lambda x, c, s=1: at(x, 296, s, path("M-12 -96H12V-60L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10L-12 -60z", C["white"], ' opacity=".5"') + path("M-24 -36H24L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10z", c) + rect(-17, -102, 34, 9, C["white"], 4))
        b += flask(660, C["green"], 1.1) + flask(770, C["clay"], .85)
        b += at(1170, 296, 1.1, rect(-46, -12, 92, 12, C["night"], 5) + line("M22 -12C52 -44 44 -92 8 -100", C["night"], 11) + rect(-17, -120, 26, 62, C["night"], 6, ' transform="rotate(-14 -4 -90)"') + rect(-34, -44, 50, 8, C["night"], 3))
    else:  # people
        b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(968, 18, 320, 312, 6, bars=2) + rect(632, 36, 308, 160, C["navy"], 8) + rect(642, 46, 288, 140, C["white"], 3) + line("M676 78H790M676 108H850M676 138H760", C["mist"], 7) + line("M880 146V104M906 146V84", C["sun"], 9)
        b += standing(1040, 330, .86, SKIN[4], C["clay"], C["blue"], C["navy"], "scarf", True)
        b += rect(0, 330, 1280, 30, "#143a78") + person(700, 262, .62, SKIN[0], HAIR[0], C["navy"], "short", blazer(C["blue"])) + person(840, 262, .62, SKIN[2], HAIR[2], C["white"], "curly") + person(1190, 262, .62, SKIN[1], HAIR[1], C["navy"], "bob", blazer())
        return svg(1280, 360, b, WAVE)
    return svg(1280, 360, b)


def wide_mail():
    """The front desk, with your mail on it."""
    b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(860, 18, 428, 262, 6, bars=3) + rect(610, 74, 200, 96, "#17407f", 8) + envelope(710, 122, .8)
    b += person(1080, 142, .9, SKIN[3], HAIR[3], C["navy"], "bun", blazer()) + desk(600, 276, 680, 84)
    b += monitor(1200, 276, .9, back=True) + plant(660, 276, .8, C["white"]) + rect(770, 262, 190, 14, C["steel"], 4) + envelope(864, 206, 1.4, C["white"], turn=-5) + tick(944, 154, 1.35)
    return svg(1280, 360, b)


def wide_friends():
    b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(600, 18, 688, 280, 3, bars=4) + lamp(900, 38, .9, 0)
    b += person(720, 178, .84, SKIN[0], HAIR[0], C["blue"], "short", badge().replace(C["blue"], C["sun"])) + person(900, 160, .9, SKIN[2], HAIR[2], C["paper"], "curly", badge()) + person(1080, 176, .84, SKIN[1], C["clay"], C["navy"], "scarf") + bench()
    return svg(1280, 360, b + mug(780, 296, .9) + mug(980, 296, .9, C["white"]) + phone(1190, 256, .5, 12, bell(0, 0, .9, C["blue"])), STEAM)


def wide_me():
    """Account, Matches: the student at a laptop."""
    b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(600, 18, 688, 280, 12, True, 4)
    b += person(950, 148, .98, SKIN[0], HAIR[4], C["sun"], "long", badge()) + bench() + monitor(1150, 296, 1.25, line("M-40 -46L-14 -70L4 -56L36 -84", C["blue"], 6) + circ(36, -84, 7, C["sun"])) + lid(950, 298, 1.04) + mug(790, 296, .9, C["white"]) + plant(690, 296, .8, C["white"])
    return svg(1280, 360, b, STEAM)


def wide_book():
    """Account, Playbook."""
    b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + rect(620, 110, 220, 10, C["navy"]) + books(632, 110, [C["sun"], C["clay"], C["white"], C["leaf"]], .95) + plant(780, 110, .6) + window(900, 18, 388, 280, 7, bars=2)
    b += person(950, 148, .98, SKIN[2], HAIR[2], C["blue"], "curly", collar(C["white"])) + bench()
    b += path("M950 232C908 208 854 210 828 220V310C858 300 912 300 950 318C988 300 1042 300 1072 310V220C1046 210 992 208 950 232z", C["navy"]) + path("M950 236C914 218 864 217 836 226V230C862 224 914 222 950 242C986 222 1038 224 1064 230V226C1036 217 986 218 950 236z", C["white"])
    b += circ(836, 292, 12, SKIN[2]) + circ(1064, 292, 12, SKIN[2]) + mug(1130, 296, .9, C["white"])
    return svg(1280, 360, b, STEAM)


def wide_interview():
    """Skills, once a session or a report is open."""
    b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(830, 18, 458, 276, bars=3) + lamp(710, 44, .75, 300)
    b += person(1010, 142, .98, SKIN[1], HAIR[1], C["navy"], "bob", blazer()) + desk(740, 290, 540, 70) + papers(1080, 290, .8) + mug(1196, 290, .9)
    return svg(1280, 360, b + from_behind(710, 204, .78, SKIN[3], HAIR[3], C["night"]), STEAM)


def wide_desk():
    b = rect(0, 0, 1280, 360, C["room"]) + ceiling(18) + window(600, 18, 688, 280, 6, bars=4) + bench() + laptop(820, 288, 1.2, tick(0, -52, 1.1)) + resume(1010, 250, .8, 8) + mug(1120, 296) + plant(660, 296)
    return svg(1280, 360, b, STEAM)


# ---------- tiles ----------

def tile(bg, *parts, css=""):
    return svg(220, 170, rect(0, 0, 220, 170, bg) + "".join(parts), css, "xMidYMid")


DESK = rect(0, 134, 220, 36, C["navy"]) + rect(0, 134, 220, 8, C["mist"])
WAVES = line("M44 58q-14 28 0 58M26 46q-20 40 0 82M178 58q14 28 0 58M196 46q20 40 0 82", C["white"], 7)


def tiles():
    sky, warm, blue, navy, pale = C["sky"], C["warm"], C["blue"], C["navy"], C["pale"]
    call = person(0, -20, .36, SKIN[2], HAIR[2], C["night"]) + rect(-37, 26, 74, 42, pale) + circ(-17, 46, 11, C["red"]) + circ(17, 46, 11, C["green"])
    clip = lambda n, body: f'<clipPath id="{n}"><rect x="-37" y="-68" width="74" height="136" rx="10"/></clipPath><g clip-path="url(#{n})">{body}</g>'
    return {
        "interview": tile(sky, rect(0, 0, 220, 134, warm), skyline(0, 0, 220, 134, 5), "".join(rect(x, 0, 5, 134, navy) for x in (52, 163)), person(110, 64, .62, SKIN[0], HAIR[0], navy, "short", blazer(blue)), DESK, rect(140, 124, 46, 10, C["white"], 2)),
        "coffee": tile(warm, DESK, at(-11, 2, 1, path("M34 76h64v36a20 20 0 0 1-20 20H54a20 20 0 0 1-20-20z", C["white"]) + line("M98 86h8a13 13 0 0 1 0 27h-8", C["white"], 8) + path("M126 76h64v36a20 20 0 0 1-20 20h-24a20 20 0 0 1-20-20z", blue) + line("M190 86h4a13 13 0 0 1 0 27h-4", blue, 8) + line("M54 62q-9-12 0-24M76 62q-9-12 0-24M146 62q-9-12 0-24M168 62q-9-12 0-24", C["white"], 6))),
        "call": tile(blue, WAVES, phone(108, 104, 1, 8, clip("c", call))),
        "project": tile(navy, line("M50 132L38 170M170 132L182 170", "#8fb4ee", 7), rect(22, 20, 176, 112, C["white"], 6), line("M44 106L76 52H144L176 106zM76 52L98 106L110 52L132 106L144 52", blue, 6), line("M150 84a18 18 0 1 0 20 12", C["clay"], 5), rect(60, 134, 46, 8, C["sun"], 4)),
        "note": tile(pale, laptop(110, 128, 1, circ(-42, -72, 11, C["sun"]) + rect(-24, -80, 70, 16, C["mist"], 8) + path("M-44 -52h92v28H-34l-10 9z", blue) + line("M-32 -42h66M-32 -33h42", C["white"], 4))),
        "alert": tile(blue, WAVES, f'<g class="ring">{phone(110, 96, 1, 0, circ(0, -14, 29, blue) + bell(0, -14, .62) + rect(-26, 28, 52, 8, C["mist"], 4) + rect(-18, 42, 36, 8, C["mist"], 4))}</g>', css=RING),
        # three things on a desk and the cap above them, with the same gap at both sides and nothing touching
        "majors": tile(warm, DESK, at(46, 134, .62, path("M-12 -96H12V-60L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10L-12 -60z", C["white"]) + path("M-24 -36H24L38 -10C42 -2 36 0 30 0H-30C-36 0 -42 -2 -38 -10z", C["green"])),
                       "".join(rect(86 + 18 * i, 134 - h, 14, h, c, 2) for i, (h, c) in enumerate(((20, blue), (32, blue), (44, navy)))), at(175, 134, .62, rect(-38, -46, 76, 46, C["clay"], 5) + line("M-22 -46L-28 -82M-7 -46V-94M8 -46V-80M22 -46L29 -90", navy, 8)), at(110, 45, .84, path("M0 -28L56 -4L0 20L-56 -4z", navy) + path("M-30 13V29C-16 40 16 40 30 29V13L0 26z", navy) + line("M46 0V24", C["clay"], 5))),
        "slider": tile(navy, path("M20 112C60 112 70 40 106 40C142 40 150 112 200 112z", "#2a5fb4"), f'<clipPath id="k"><rect x="128" width="92" height="170"/></clipPath><g clip-path="url(#k)">{path("M20 112C60 112 70 40 106 40C142 40 150 112 200 112z", C["sun"])}</g>', rect(20, 122, 180, 8, "#2a5fb4", 4), rect(128, 122, 72, 8, C["sun"], 4), circ(128, 126, 15, C["white"])),
        "fix": tile(sky, resume(92, 88, 1.08, -5), at(158, 92, 1, rect(-9, -52, 18, 74, C["sun"], 3) + path("M-9 22H9L0 42z", C["glow"]) + path("M-4 33H4L0 42z", C["night"]) + rect(-9, -60, 18, 12, C["clay"], 3), 28), line("M58 118H112", C["clay"], 6)),
        "learn": tile(warm, rect(34, 44, 74, 92, C["white"], 10, ' transform="rotate(-9 71 90)"'), rect(112, 44, 74, 92, blue, 10, ' transform="rotate(9 149 90)"'), at(70, 88, 1, line("M-13 -13L13 13M13 -13L-13 13", C["mist"], 9), -9), at(149, 88, 1, path("M0 22C-42 -8 -22 -34 0 -14C22 -34 42 -8 0 22z", C["sun"]), 9)),
        "book": tile(blue, DESK, path("M110 58C82 42 46 42 26 50V134C46 126 82 126 110 140C138 126 174 126 194 134V50C174 42 138 42 110 58z", C["night"]), path("M110 54C84 38 50 38 34 44V122C52 116 84 116 110 130C136 116 168 116 186 122V44C170 38 136 38 110 54z", C["white"]), line("M50 62H88M50 78H92M50 94H80M130 62H170M128 78H160", C["mist"], 6), path("M150 40h20v44l-10 -9l-10 9z", C["sun"])),
        "grant": tile(C["leaf"], rect(0, 134, 220, 36, "#26794c"), rect(66, 26, 88, 66, "#d7efe2", 5), circ(110, 58, 17, C["green"]), line("M115 51C104 46 101 57 110 58C119 59 116 70 105 65M110 46V70", C["white"], 3.6), path("M42 66L110 112L178 66V146H42z", C["white"]), line("M42 146L92 102M178 146L128 102", C["mist"], 5)),
        "people": tile(pale, person(46, 92, .44, SKIN[2], HAIR[2], navy, "curly"), person(174, 92, .44, SKIN[0], HAIR[4], C["clay"], "long"), rect(0, 154, 220, 16, pale), circ(110, 80, 48, C["white"]), f'<clipPath id="p"><circle cx="110" cy="80" r="42"/></clipPath><g clip-path="url(#p)">{rect(60, 30, 100, 100, C["sun"])}{person(110, 74, .52, SKIN[1], HAIR[1], blue, "bob")}</g>', line("M146 116L172 144", C["night"], 13)),
        "early": tile(C["warm"], circ(110, 150, 70, C["glow"]), rect(0, 142, 220, 28, C["clay"]), line("M76 132L66 146M144 132L154 146", C["night"], 9), circ(72, 46, 17, blue), circ(148, 46, 17, blue), circ(110, 92, 53, blue), circ(110, 92, 40, C["white"]), line("M110 92V66M110 92L128 100", C["night"], 6), circ(110, 92, 5, C["clay"])),
        "stairs": tile(sky, "".join(rect(14 + 48 * i, 134 - 26 * i, 206 - 48 * i, 170, c) for i, c in enumerate((navy, C["room"], blue, "#5b9bff"))), standing(134, 82, .24, SKIN[3], HAIR[3], C["clay"], C["night"]), line("M192 56V14", C["night"], 5), path("M192 14L164 24L192 36z", C["sun"])),
        "resume": tile(blue, resume(128, 92, 1.04, 7, False), resume(96, 90, 1.12, -4)),
        "signpost": tile(sky, circ(180, 36, 18, C["glow"]), rect(0, 142, 220, 28, C["leaf"]), rect(104, 20, 12, 128, C["steel"]), path("M58 30H150L166 45L150 60H58z", blue), path("M162 66H72L56 81L72 96H162z", C["sun"]), path("M66 102H140L154 115L140 128H66z", C["clay"])),
        "jobs": tile(C["room"], rect(16, 14, 188, 142, C["navy"], 8), rect(23, 21, 174, 128, sky, 4), at(66, 58, 1, rect(-34, -28, 68, 58, C["white"], 4) + circ(0, -26, 6, C["red"]) + line("M-20 -4H20M-20 10H8", C["mist"], 6), -4), at(148, 54, 1, rect(-34, -26, 68, 52, C["sun"], 4) + circ(0, -24, 6, blue) + line("M-20 -2H20M-20 11H4", C["clay"], 6), 3), at(74, 122, 1, rect(-34, -22, 68, 46, pale, 4) + circ(0, -20, 6, C["clay"]) + line("M-20 0H20", C["mist"], 6), 3), at(150, 116, 1, rect(-32, -26, 64, 54, blue, 4) + circ(0, -24, 6, C["sun"]) + line("M-10 3L-2 11L13 -7", C["white"], 7), -4)),
        "calendar": tile(blue, rect(48, 34, 124, 110, C["white"], 10), path("M48 62V44a10 10 0 0 1 10-10H162a10 10 0 0 1 10 10V62z", C["clay"]), line("M78 26V42M142 26V42", C["night"], 8), "".join(rect(62 + 26 * (i % 4), 74 + 22 * (i // 4), 18, 15, C["sun"] if i in (6, 7) else pale, 3) for i in range(12)), tick(162, 134, .95)),
        "map": tile(sky, path("M24 44L82 28L138 44L196 28V130L138 146L82 130L24 146z", C["white"]), path("M82 28L138 44V146L82 130z", pale), path("M24 100C60 84 90 112 138 96L196 104V130L138 146L82 130L24 146z", "#8ad0a8"), line("M46 122C70 84 100 116 124 92", C["clay"], 5, ' stroke-dasharray="9 10"'), path("M136 92C118 66 110 58 110 46a26 26 0 1 1 52 0C162 58 154 66 136 92z", blue), circ(136, 46, 10, C["white"])),
        "check": tile(warm, at(-7, 0, 1, resume(92, 86, 1.14) + circ(136, 92, 34, navy) + circ(136, 92, 26, sky) + line("M124 92L133 101L149 83", blue, 7) + line("M160 118L182 144", navy, 13))),
        "badge": tile(navy, line("M84 0L108 44M136 0L112 44", C["sun"], 9), rect(62, 40, 96, 118, C["white"], 10), rect(94, 48, 32, 8, C["mist"], 4), f'<clipPath id="b"><rect x="78" y="64" width="64" height="58" rx="6"/></clipPath><g clip-path="url(#b)">{rect(78, 64, 64, 58, sky)}{person(110, 88, .4, SKIN[1], HAIR[1], blue, "bun")}</g>', rect(80, 130, 60, 8, navy, 4), rect(90, 143, 40, 6, C["mist"], 3)),
        "dream": tile(blue, person(66, 116, .5, SKIN[2], HAIR[2], C["sun"], "curly"), circ(106, 92, 6, C["white"]), circ(118, 78, 9, C["white"]), circ(142, 54, 26, C["white"]), circ(172, 48, 30, C["white"]), circ(160, 72, 24, C["white"]), at(160, 82, .4, path("M-26 0V-96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96V0z", sky) + path("M-26 -96C-26 -140 0 -166 0 -166C0 -166 26 -140 26 -96z", C["red"]) + path("M-26 -44L-50 0H-26zM26 -44L50 0H26z", C["red"]), 14)),
        "door": tile(C["room"], rect(0, 138, 220, 32, "#143a78"), path("M88 138H158L204 170H50z", C["sun"], ' opacity=".4"'), rect(88, 18, 132, 120, warm), skyline(88, 18, 132, 120, 5), rect(162, 18, 58, 120, C["white"], 0, ' opacity=".35"'), "".join(rect(x, 14, 6, 124, navy) for x in (82, 158)), rect(82, 14, 138, 6, navy), standing(122, 137, .34, SKIN[1], HAIR[1], navy, C["night"], "bob", True, blazer()), path("M85 18L48 4V160L85 138z", pale, f' fill-opacity=".6" stroke="{navy}" stroke-width="5" stroke-linejoin="round"'), line("M57 66V100", C["sun"], 5)),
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
