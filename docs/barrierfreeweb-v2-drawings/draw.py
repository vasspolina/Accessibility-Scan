"""Draws the website drafts and the small element pictures of the studio site v2, as flat vectors:
python3 docs/barrierfreeweb-v2-drawings/draw.py

Flat colour, no outline on a coloured shape, hairlines for the grid and for text, no words inside a drawing. Green is a
picture or a block of content, yellow a control, pink the thing the sentence beside the drawing is about, grey the parts
round it. In dark mode the small pictures take the page's dark ground and light hairlines;
the map keeps its light paper. One unit is one CSS pixel.
"""
import os, math
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../backend/public/barrierfreeweb-v2/drawings/")
os.makedirs(OUT, exist_ok=True)
CSS = (".p{fill:#fffff4;stroke:#111;stroke-width:.8}.l{fill:none;stroke:#111;stroke-width:.8}.k{fill:#1b2024}.g{fill:#54b447}.y{fill:#f8ee16}"
       ".d{fill:#1c5122}.s{fill:#cdcbcc}.m{fill:#e984b1}.c{fill:none;stroke:#8d9b4f;stroke-width:.6}.b{fill:none;stroke:#1b2024;stroke-width:1.3}"
       ".r{fill:none;stroke:#e984b1;stroke-width:4}.w{fill:#fffff4}"
       "@media (prefers-color-scheme:dark){.p{fill:#171514;stroke:#fffff4}.l{stroke:#fffff4}.k2{fill:#fffff4}}")
n = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")
def rect(x, y, w, h, c="p", r=0): return f'<rect class="{c}" x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}"' + (f' rx="{n(r)}"' if r else "") + "/>"
def line(*P, c="l"): return f'<path class="{c}" d="M' + "L".join(f"{n(x)} {n(y)}" for x, y in P) + '"/>'
def circ(x, y, r, c): return f'<circle class="{c}" cx="{n(x)}" cy="{n(y)}" r="{n(r)}"/>'
def at(x, y, s, turn=0): return f'<g transform="translate({n(x)} {n(y)})' + (f" rotate({n(turn)})" if turn else "") + f'">{s}</g>'
RAG = (1, .94, .98, .9, .97, .93, 1, .91)
def text(x, y, w, rows, gap=7, c="l", last=.55):
    return "".join(line((x, y+i*gap), (x+w*(last if i == rows-1 and rows > 1 else RAG[i % 8]), y+i*gap), c=c) for i in range(rows))
def blob(cx, cy, rx, ry, k, seed):
    P = []
    for i in range(40):
        a = i/40*2*math.pi; q = k*(1+.13*math.sin(3*a+seed)+.08*math.sin(5*a+seed*2.3)+.03*math.sin(11*a+seed))
        P.append((cx+rx*q*math.cos(a), cy+ry*q*math.sin(a)))
    return "M"+"L".join(f"{n(x)} {n(y)}" for x, y in P)+"Z"
def hill(x, y, w, h, seed=1, ground="g"):
    """A picture: a dark height with its contour lines on a green field."""
    s = rect(x, y, w, h, ground) if ground else ""
    cx, cy, rx, ry = x+w*.54, y+h*.52, w*.34, h*.36
    return s + f'<path class="d" d="{blob(cx, cy, rx, ry, 1, seed)}"/>' + "".join(f'<path class="c" d="{blob(cx+rx*.1*i/6, cy, rx, ry, 1-i*.15, seed+i*.12)}"/>' for i in range(1, 6))
def nav(x, y, w, k=3, c="s"): return rect(x, y, 34, 8, "k k2") + "".join(rect(x+w-(k-i)*28+4, y+1, 24, 6, c) for i in range(k))

def home(w=290, h=370):
    s = rect(0, 0, w, h) + nav(16, 14, w-32) + rect(16, 44, w*.62, 14, "s") + rect(16, 63, w*.44, 14, "s") + hill(16, 96, w-32, 116, 2)
    c = (w-32-24)/3
    for i in range(3): s += rect(16+i*(c+12), 230, c, 8, "y") + text(16+i*(c+12), 250, c, 6)
    return s + rect(0, h-46, w, 46, "s")
def shop(w=250, h=300):
    s = rect(0, 0, w, h) + nav(16, 14, w-32); c = (w-32-20)/3
    for j in range(2):
        for i in range(3):
            x, y = 16+i*(c+10), 42+j*124; hot = (i, j) == (1, 1)
            s += (hill(x, y, c, 78, i+3*j, "m" if hot else "g") if (i+j) % 2 or hot else rect(x, y, c, 78, "g")) + text(x, y+88, c, 2) + rect(x, y+102, c*.7, 11, "y")
    return s
def form(w=200, h=280):
    s = rect(0, 0, w, h) + rect(16, 18, w*.5, 12, "s")
    for i in range(4): y = 52+i*44; s += text(16, y, 60+i*7, 1) + rect(16, y+8, w-32, 20, "m" if i == 2 else "s")
    return s + rect(16, h-44, 76, 24, "y")
def article(w=230, h=340):
    s = rect(0, 0, w, h) + nav(16, 14, w-32) + rect(16, 44, w*.7, 13, "s") + text(16, 74, w-32, 6) + hill(16, 126, w*.44, 72, 5) + text(28+w*.44, 130, w-44-w*.44, 10)
    return s + rect(16, 216, w*.4, 9, "y") + text(16, 240, w-32, 11)
def phone(w=118, h=244): return rect(0, 0, w, h, "k", 15) + rect(5, 5, w-10, h-10, "w", 11) + at(0, 0, rect(15, 22, 26, 7, "k") + rect(w-29, 22, 14, 7, "s") + rect(15, 42, w-44, 10, "s") + rect(15, 56, w-60, 10, "s") + hill(5, 78, w-10, 66, 4) + "".join(line((15, 158+i*7), (15+(88, 80, 86, 50)[i], 158+i*7), c="b") for i in range(4)).replace('class="b"', 'class="b" style="stroke-width:.8"') + rect(15, 194, w-30, 24, "y"))
def video(w=230, h=150): return hill(0, 0, w, h, 6) + rect(w*.16, h-42, w*.68, 24, "k") + "".join(f'<path d="M{n(w*.16+12)} {n(h-34+i*8)}h{n((w*.68-24)*(1,.7)[i])}" stroke="#fffff4" fill="none"/>' for i in range(2)) + f'<path class="w" d="M{w/2-9} {h/2-26}v26l22-13z"/>'
def booking(w=210, h=190):
    s = rect(0, 0, w, h) + rect(14, 14, 70, 9, "s"); c = (w-28)/7
    for d in range(30):
        i = d+2; s += rect(14+(i % 7)*c+1.5, 36+(i//7)*22, c-3, 19, "m" if d == 16 else "y" if d in (3, 4, 10, 11, 18, 24, 25) else "s")
    return s + rect(14, h-34, 74, 20, "y")

def save(name, w, h, body, pad=1, css=CSS):
    open(OUT+name+".svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad} {-pad} {n(w+2*pad)} {n(h+2*pad)}"><style>{css}</style>{body}</svg>\n'); print(name, w+2*pad, h+2*pad)

# ---------- the map: drafts laid out on a ruled ground, the grid running over them ----------
W, H, step = 1296, 648, 108
grid = "".join(line((x*step, 0), (x*step, H)) for x in range(1, W//step)) + "".join(line((0, y*step), (W, y*step)) for y in range(1, H//step))
edge = "".join(line((x, 0), (x, H)) for i in range(5) for x in (i*4, W-i*4))
body = (at(66, 118, home(), -9) + at(384, -70, shop(), 12) + at(430, 296, form(), -6) + at(700, 84, article(), 7) + at(930, 420, video(), -7) + at(1010, -40, booking(), 5)
        + at(1118, 205, phone(), 8) + at(250, 548, video(150, 130), 6) + at(690, 500, shop(), -10) + at(-90, 480, form(), 10))
save("map", W, H, f'<defs><clipPath id="v"><rect width="{W}" height="{H}"/></clipPath></defs><g clip-path="url(#v)">' + rect(0, 0, W, H).replace('class="p"', 'class="p" style="stroke:none"') + body + grid + edge + "</g>", css=CSS.split("@media")[0], pad=0)

# ---------- small pictures of one element ----------
save("contrast", 132, 60, rect(0, 0, 62, 60, "s") + "".join(f'<path d="M12 {y}h{w}" stroke="#b4b2b3" stroke-width="5"/>' for y, w in ((20, 38), (31, 32), (42, 20))) + rect(70, 0, 62, 60, "y") + "".join(f'<path d="M82 {y}h{w}" stroke="#1b2024" stroke-width="5"/>' for y, w in ((20, 38), (31, 32), (42, 20))))
save("focus", 126, 44, rect(0, 7, 54, 30, "y") + rect(69, 7, 50, 30, "y") + '<rect class="r" x="64" y="2" width="60" height="40"/>')
save("alt", 132, 74, hill(0, 0, 76, 74, 3) + line((76, 37), (92, 37)) + rect(92, 25, 40, 24, "m"))
save("reflow", 140, 84, rect(0, 0, 84, 84) + rect(6, 6, 34, 36, "g") + text(46, 9, 32, 5) + text(6, 51, 72, 5) + rect(100, 0, 40, 84) + rect(6+100, 6, 28, 20, "g") + text(106, 34, 28, 7))
save("target", 70, 128, rect(0, 0, 70, 128, "k", 10) + rect(4, 4, 62, 120, "w", 7) + rect(4, 18, 62, 34, "g") + "".join(f'<path d="M12 {y}h{w}" stroke="#111" stroke-width=".8"/>' for y, w in ((62, 46), (69, 42), (76, 26))) + rect(23, 90, 24, 24, "m") + f'<circle cx="35" cy="102" r="19" fill="none" stroke="#111" stroke-width=".8" stroke-dasharray="1.5 3"/>')
save("switch", 118, 28, rect(0, 0, 52, 28, "s", 14) + circ(14, 14, 10, "w") + rect(66, 0, 52, 28, "g", 14) + circ(104, 14, 10, "w"))
save("error", 140, 66, text(0, 4, 48, 1) + rect(0, 12, 140, 28, "s") + rect(0, 12, 4, 28, "m") + rect(0, 50, 11, 11, "m") + text(18, 53, 104, 2, 7, last=.7))
save("headings", 132, 82, rect(0, 0, 132, 12, "d") + rect(16, 20, 92, 9, "g") + rect(32, 37, 66, 7, "y") + rect(32, 51, 78, 7, "y") + rect(16, 66, 80, 9, "g") + line((5, 12), (5, 70.5), (16, 70.5)) + line((5, 24.5), (16, 24.5)) + line((22, 29), (22, 54.5), (32, 54.5)) + line((22, 40.5), (32, 40.5)))
save("link", 132, 44, text(0, 6, 132, 1) + text(0, 22, 26, 1) + rect(32, 13, 72, 15, "y") + f'<path class="l" d="M36 24h64"/>' + text(110, 22, 22, 1) + text(0, 38, 90, 1))
save("captions", 140, 84, video(140, 84))
save("voice", 140, 40, "".join(f'<path class="l" d="M{4+i*7} {20-h}v{2*h}"/>' for i, h in enumerate((3, 8, 14, 6, 11, 4, 2))) + line((54, 20), (74, 20)) + rect(82, 4, 58, 32, "y"))
P = [(14, 12), (52, 12), (90, 12), (14, 48), (52, 48)]
save("order", 132, 66, rect(0, 2, 28, 20, "y") + rect(38, 2, 28, 20, "y") + rect(76, 2, 28, 20, "y") + rect(0, 44, 66, 20, "s") + rect(76, 44, 40, 20, "m") + line((14, 12), (52, 12), (90, 12), (124, 12), (124, 33), (-0, 33), (14, 54), (96, 54)) + "".join(circ(x, y, 2.6, "k") for x, y in [(14, 12), (52, 12), (90, 12), (14, 54), (96, 54)]))
save("dates", 132, 74, "".join(rect((i % 6)*22, (i//6)*19, 19, 16, "m" if i == 14 else "y" if i in (3, 4, 9, 17, 20) else "s") for i in range(24)))
