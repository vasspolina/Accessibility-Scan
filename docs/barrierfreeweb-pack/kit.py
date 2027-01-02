"""Parts shared by the drawings of the packaging site: lettering set as outlines, boxes in parallel perspective, faces,
gloves, hoses and shoes. Two inks only, black and white. A drawing is a string of SVG; y runs down."""
import math, os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "../../backend/public/fonts/")
FILES = {"G": "PPNeueGstaad-CompactBold.woff2", "P": "PanellCompressed-TRIAL-Bold.woff2", "T": "PPTelegraf-Medium.otf"}
_f = {}
K, W = "#000", "#fff"
n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".") if "." in f"{v:.1f}" else f"{v:.1f}"

def font(k):
    if k not in _f:
        t = TTFont(FONTS + FILES[k]); _f[k] = (t, t.getGlyphSet(), t.getBestCmap(), t["hmtx"])
    return _f[k]
def outline(text, k, track=0):
    """Every glyph's commands in font units with its pen position."""
    t, gs, cm, hm = font(k); x = 0; out = []; lo = [1e9, 1e9]; hi = [-1e9, -1e9]
    for ch in text:
        g = cm[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[g].draw(pen); b = BoundsPen(gs); gs[g].draw(b)
        if b.bounds:
            x0, y0, x1, y1 = b.bounds; lo = [min(lo[0], x0 + x), min(lo[1], y0)]; hi = [max(hi[0], x1 + x), max(hi[1], y1)]
        out.append((x, pen.value, hm[g][0])); x += hm[g][0] + track * t["head"].unitsPerEm
    return out, lo, hi
def path(glyphs, fn):
    d = []
    for x, val, _ in glyphs:
        for op, pts in val:
            p = [fn(a[0] + x, a[1]) for a in pts if a]
            if op == "moveTo": d.append("M%s %s" % (n(p[0][0]), n(p[0][1])))
            elif op == "lineTo": d.append("L%s %s" % (n(p[0][0]), n(p[0][1])))
            elif op == "curveTo": d.append("C" + " ".join(f"{n(a)} {n(b)}" for a, b in p))
            elif op == "qCurveTo":
                for i in range(len(p) - 1):
                    c = p[i]; e = p[i + 1] if i == len(p) - 2 else ((c[0] + p[i + 1][0]) / 2, (c[1] + p[i + 1][1]) / 2)
                    d.append(f"Q{n(c[0])} {n(c[1])} {n(e[0])} {n(e[1])}")
            else: d.append("Z")
    return "".join(d)
def fit(text, x, y, w, h, k="G", fill=K, arch=0, lean=0, track=0):
    """Lettering stretched to fill a box. arch lifts the middle, lean slants it."""
    g, lo, hi = outline(text, k, track)
    def fn(a, b):
        u = (a - lo[0]) / (hi[0] - lo[0]); v = (hi[1] - b) / (hi[1] - lo[1])
        return x + u * w + lean * (1 - v) * h, y + v * h - arch * (1 - (2 * u - 1) ** 2)
    return f'<path fill="{fill}" d="{path(g, fn)}"/>'
def line(text, x, y, size, k="T", fill=K, mid=False, track=0):
    """Lettering at its own proportions, its baseline at y."""
    g, lo, hi = outline(text, k, track); s = size / font(k)[0]["head"].unitsPerEm; x -= (hi[0] + lo[0]) / 2 * s if mid else 0
    return f'<path fill="{fill}" d="{path(g, lambda a, b: (x + a * s, y - b * s))}"/>'
def ring(text, cx, cy, r, size, k="G", fill=K, mid=-90, track=0, inside=False):
    """Lettering round a circle, centred on the angle mid. inside reads from below."""
    g, lo, hi = outline(text, k, track); s = size / font(k)[0]["head"].unitsPerEm; L = hi[0] * s; d = ""
    for x, val, adv in g:
        c = (x + adv / 2) * s - L / 2; a = math.radians(mid) + (-c if inside else c) / r
        def fn(px, py, a=a, x=x, adv=adv):
            ox = (px - x - adv / 2) * s; oy = py * s; rr = r - oy if inside else r + oy; sg = -1 if inside else 1
            return cx + rr * math.cos(a) - sg * ox * math.sin(a), cy + rr * math.sin(a) + sg * ox * math.cos(a)
        d += path([(x, val, adv)], fn)
    return f'<path fill="{fill}" d="{d}"/>'

def P(d, fill="none", s=None, w=5): return f'<path d="{d}" fill="{fill}"' + (f' stroke="{s}" stroke-width="{n(w)}"' if s else "") + "/>"
def C(x, y, r, fill=W, s=None, w=5): return f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r)}" fill="{fill}"' + (f' stroke="{s}" stroke-width="{n(w)}"' if s else "") + "/>"
def E(x, y, a, b, fill=W, s=None, w=5, t=0): return f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="{n(a)}" ry="{n(b)}" fill="{fill}"' + (f' stroke="{s}" stroke-width="{n(w)}"' if s else "") + (f' transform="rotate({t} {n(x)} {n(y)})"' if t else "") + "/>"
def R(x, y, w_, h, fill=W, r=0, s=None, w=5): return f'<rect x="{n(x)}" y="{n(y)}" width="{n(w_)}" height="{n(h)}" fill="{fill}"' + (f' rx="{n(r)}"' if r else "") + (f' stroke="{s}" stroke-width="{n(w)}"' if s else "") + "/>"
def G(s, t): return f'<g transform="{t}">{s}</g>'
def at(s, x, y, rot=0, k=1, kx=None): return G(s, f"translate({n(x)} {n(y)}) rotate({rot}) scale({kx if kx else k} {k})")
def star(x, y, r, q, k=16, fill=K, t=0):
    return P("M" + "L".join(f"{n(x + (r if i % 2 == 0 else q) * math.cos(math.pi * i / k + t))} {n(y + (r if i % 2 == 0 else q) * math.sin(math.pi * i / k + t))}" for i in range(2 * k)) + "Z", fill)
def scallop(x, y, r, k=18, b=.16, fill=K):
    q = [(x + r * math.cos(2 * math.pi * i / k), y + r * math.sin(2 * math.pi * i / k)) for i in range(k)]; a = r * math.sin(math.pi / k) * 1.05
    return P(f"M{n(q[0][0])} {n(q[0][1])}" + "".join(f"A{n(a)} {n(a)} 0 0 1 {n(q[(i + 1) % k][0])} {n(q[(i + 1) % k][1])}" for i in range(k)) + "Z", fill)
def bars(x, y, w, h, k, fill=K, across=False):
    """k stripes of ink with k - 1 gaps of the same width."""
    b = (h if across else w) / (2 * k - 1)
    return "".join(R(x, y + 2 * i * b, w, b, fill) if across else R(x + 2 * i * b, y, b, h, fill) for i in range(k))

_id = [0]
def clip(shape, inner):
    _id[0] += 1; return f'<clipPath id="c{_id[0]}">{shape}</clipPath><g clip-path="url(#c{_id[0]})">{inner}</g>'
def box(w, h, d, front, side, top, yaw=-30, pitch=22):
    """A carton turned by yaw and seen from above by pitch. Faces are drawn flat in their own sizes: front w x h, side d x h, top w x d. Returns the drawing and its outline."""
    a, p = math.radians(yaw), math.radians(pitch); right = yaw < 0
    def pr(X, Y, Z):
        x = X * math.cos(a) + Z * math.sin(a); z = -X * math.sin(a) + Z * math.cos(a); return x, Y * math.cos(p) + z * math.sin(p)
    def face(o, u, v, s):
        O, U, V = pr(*o), pr(*u), pr(*v); return f'<g transform="matrix({U[0]-O[0]:.4f} {U[1]-O[1]:.4f} {V[0]-O[0]:.4f} {V[1]-O[1]:.4f} {O[0]:.2f} {O[1]:.2f})">{s}</g>'
    fr = face((0, 0, 0), (1, 0, 0), (0, 1, 0), clip(R(0, 0, w, h), front))
    sd = face((w, 0, 0), (w, 0, -1), (w, 1, 0), clip(R(0, 0, d, h), side)) if right else face((0, 0, -d), (0, 0, -d + 1), (0, 1, -d), clip(R(0, 0, d, h), side))
    tp = face((0, 0, -d), (1, 0, -d), (0, 0, -d + 1), clip(R(0, 0, w, d), top))
    c = [(0, 0, -d), (w, 0, -d), (w, h, -d), (w, h, 0), (0, h, 0), (0, 0, 0)] if right else [(0, 0, -d), (w, 0, -d), (w, 0, 0), (w, h, 0), (0, h, 0), (0, h, -d)]
    sil = "M" + "L".join(f"{n(x)} {n(y)}" for x, y in (pr(*q) for q in c)) + "Z"
    edge = [pr(*q) for q in ([(0, 0, 0), (w, 0, 0), (w, h, 0), (w, 0, 0), (w, 0, -d)] if right else [(w, 0, 0), (0, 0, 0), (0, h, 0), (0, 0, 0), (0, 0, -d)])]
    ed = P("M" + "L".join(f"{n(x)} {n(y)}" for x, y in edge), s=K, w=4) + P(sil, s=K, w=4)
    return tp + sd + fr + ed, sil

def hose(d, w=11): return P(d, s=K, w=w)
def glove(pose="wave", flip=False):
    """A white glove whose wrist sits at 0 0 and whose fingers point up."""
    F = {"wave": ["M-15-34L-31-66", "M-4-38L-8-78", "M8-37L16-75", "M17-26L42-50"], "point": ["M-2-36L-4-88", "M10-34Q24-44 16-24", "M17-26Q30-30 20-14", "M-14-26Q-30-42-8-38"],
         "thumb": ["M-6-36L-14-82", "M12-38L30-38", "M14-27L33-26", "M13-16L30-14"], "fist": ["M-14-36L-14-42", "M-4-38L-4-46", "M7-37L7-45", "M17-30L18-36"]}[pose]
    d = "".join(F); s = P(d, s=K, w=23) + E(0, -24, 23, 22, K) + P(d, s=W, w=14) + E(0, -24, 18.5, 17.5, W) + R(-16, -9, 32, 15, W, 7, K, 4.5) + P("M-6-30V-20M4-31V-21", s=K, w=3)
    return G(s, "scale(-1 1)") if flip else s
def shoe(flip=False):
    """A boot standing on y = 0, its leg coming in at 0 -34."""
    s = P("M-15-36H13V-20C26-20 46-16 46 0H-15Z", K) + P("M-8-10H36", s=W, w=3)
    return G(s, "scale(-1 1)") if flip else s
def eye(x, y, r=17, look=0, tall=1.35): return E(x, y, r, r * tall, W, K, 4.5) + E(x + look, y + r * .28, r * .55, r * .86, K) + P(f"M{n(x+look)} {n(y+r*.1)}l{n(r*.6)} {n(-r*.66)} {n(0)} {n(r*.72)}Z", W)
def grin(x, y, w, h, tongue=True):
    a = f"M{n(x-w)} {n(y)}Q{n(x)} {n(y+h*.35)} {n(x+w)} {n(y)}C{n(x+w*.8)} {n(y+h*1.25)} {n(x-w*.8)} {n(y+h*1.25)} {n(x-w)} {n(y)}Z"
    return P(a, K) + (clip(P(a), E(x, y + h * 1.02, w * .5, h * .38, W)) if tongue else "") + P(f"M{n(x-w-7)} {n(y+4)}q5-9 13-7M{n(x+w+7)} {n(y+4)}q-5-9-13-7", s=K, w=4)
def save(name, w, h, art, cut, out, edge=15, x=0, y=0):
    """cut is the outline of the drawing (shapes as path data); the sticker's white margin and its fine cut line are drawn round it."""
    c = "".join(cut if isinstance(cut, list) else [cut]); m = lambda col, wd: f'<g fill="{col}" stroke="{col}" stroke-width="{wd}">{"".join(f"<path d=%s/>" % chr(34).join(["", q, ""]) for q in (cut if isinstance(cut, list) else [cut]))}</g>'
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x-14} {y-14} {w+28} {h+28}" stroke-linejoin="round" stroke-linecap="round">{m(K, 2*edge+5)}{m(W, 2*edge)}{art}</svg>'
    open(os.path.join(out, name + ".svg"), "w").write(s)
def rr(x, y, w, h, r=0): return f"M{x+r} {y}H{x+w-r}Q{x+w} {y} {x+w} {y+r}V{y+h-r}Q{x+w} {y+h} {x+w-r} {y+h}H{x+r}Q{x} {y+h} {x} {y+h-r}V{y+r}Q{x} {y} {x+r} {y}Z"
def cc(x, y, r, b=None): b = b or r; return f"M{x-r} {y}A{r} {b} 0 1 1 {x+r} {y}A{r} {b} 0 1 1 {x-r} {y}Z"
