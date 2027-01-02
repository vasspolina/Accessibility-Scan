"""Draws the stickers of the packaging site: python3 docs/barrierfreeweb-pack/draw.py (needs fontTools and brotli).
Objects and packages, with no cartoon faces, arms or legs; the mouth on Brand, the eyes in the glasses and the robot are wanted. The words on them, small print included, are taken from the page. Lettering is outlined, so the files need no font."""
import math, os
from kit import *
OUT = os.path.join(HERE, "../../backend/public/barrierfreeweb-pack/art"); os.makedirs(OUT, exist_ok=True)
S = lambda *a, **k: save(*a, OUT, **k)

def ajar(x, y, h, ink=K, paper=W):
    """A door standing open in its frame, seen from the front."""
    w = h * .52
    return R(x - w / 2, y - h / 2, w, h, ink) + R(x - w / 2 + h * .05, y - h / 2 + h * .05, w - h * .1, h * .95, paper) + P(f"M{n(x-w/2+h*.05)} {n(y-h/2+h*.05)}L{n(x+w*.12)} {n(y-h*.36)}V{n(y+h*.64)}L{n(x-w/2+h*.05)} {n(y+h/2)}Z", ink, paper, h * .022) + C(x + w * .01, y + h * .1, h * .032, paper)

# The door in its stone arch: fanlight, six panels, a mat
arch = "M52 474V186A158 158 0 0 1 368 186V474Z"
a = P(arch, W, K, 6) + "".join(P(f"M{n(210+126*math.cos(t))} {n(186+126*math.sin(t))}L{n(210+158*math.cos(t))} {n(186+158*math.sin(t))}", s=K, w=4) for t in (math.pi * (1 + i / 13) for i in range(14)))
a += "".join(P(f"M{x} {186+i*36}h32", s=K, w=4) + (P(f"M{x+(10 if i%2 else 22)} {186+i*36}v36", s=K, w=3)) for x in (52, 336) for i in range(8)) + hatch(R(338, 188, 28, 284), 338, 188, 30, 284, 9, wd=1.6) + P("M190 27L196 62H224L230 27Z", K)
a += P("M84 474V186A126 126 0 0 1 336 186V474Z", K) + P("M100 474V186A110 110 0 0 1 320 186V474Z", W) + P("M110 474V186A100 100 0 0 1 310 186V474Z", K)
a += clip(P("M126 184A84 84 0 0 1 294 184Z"), R(120, 90, 180, 100, W) + "".join(P(f"M210 190L{n(210+120*math.cos(math.radians(t)))} {n(190+120*math.sin(math.radians(t)))}", s=K, w=6) for t in range(204, 340, 22)) + P("M164 184A46 46 0 0 1 256 184", s=K, w=5) + C(210, 190, 24, K) + C(210, 190, 15, W))
for x in (128, 222):
    for y, h in ((206, 84), (350, 108)):
        a += R(x, y, 70, h, K, 3, W, 3.5) + R(x + 9, y + 9, 52, h - 18, W, 2) + R(x + 17, y + 17, 36, h - 34, W, 0, K, 3) + hatch(R(x + 17, y + 17, 36, h - 34), x + 17, y + 17, 36, h - 34, 6, wd=1.8)
a += R(156, 306, 86, 26, W, 5) + R(165, 315, 68, 8, K, 3) + C(290, 319, 11, W) + C(290, 319, 5, K) + R(104, 226, 9, 30, W) + R(104, 400, 9, 30, W)
a += R(40, 474, 340, 22, W, 3, K, 6) + P("M60 485H360", s=K, w=2) + P("M76 500H344L372 540H48Z", K, K, 6) + P("M84 506H336L358 534H62Z", "none", W, 2.5) + fit("everyone needs a way in", 88, 511, 244, 18, fill=W)
S("door", 420, 570, a, [arch, rr(40, 474, 340, 22, 3), "M76 496H344L372 540H48Z"], y=8)

# Round tin, its side showing under the lid
side = "M14 200V236A186 186 0 0 0 386 236V200Z"
a = P(side, K) + "".join(P(f"M{n(200+186*math.cos(t))} {n(206+186*math.sin(t))}v24", s=W, w=3) for t in (math.pi * i / 60 for i in range(2, 59)))
a += C(200, 200, 186, W, K, 6) + C(200, 200, 176, K) + C(200, 200, 168, W) + C(200, 200, 163, K) + C(200, 200, 112, W) + C(200, 200, 107, K) + C(200, 200, 101, W)
a += ring("Accessibility is a human right", 200, 200, 127, 30, fill=W, track=-.01, mid=-92) + ring("No exceptions", 200, 200, 149, 30, fill=W, mid=90, track=0, inside=True) + "".join(at(star(0, 0, 9, 4, 5, W), 200 + 138 * math.cos(math.radians(t)), 200 + 138 * math.sin(math.radians(t))) for t in (41, 139))
a += clip(C(200, 200, 96), "".join(P(f"M200 205L{n(200+150*math.cos(math.radians(t)))} {n(205+150*math.sin(math.radians(t)))}L{n(200+150*math.cos(math.radians(t+6)))} {n(205+150*math.sin(math.radians(t+6)))}Z", K) for t in range(180, 360, 12)) + R(90, 258, 220, 60, K) + "".join(P(f"M{110+i*6} {266+i*9}H{290-i*6}", s=W, w=2) for i in range(4))) + R(158, 124, 84, 138, W) + ajar(200, 194, 126) + hatch(P("M167 137L208 149V274L167 257Z"), 167, 137, 42, 137, 6, W, 1.6, .2)
S("tin", 440, 476, a, [cc(200, 200, 186), side], x=-20, y=-20)

# Box of the studio
f = bars(0, 0, 300, 190, 8, across=True) + scallop(80, 84, 64, 20) + C(80, 84, 55, W) + C(80, 84, 50, K) + C(80, 84, 46, W) + "".join(P(f"M{n(80+22*math.cos(t))} {n(84+22*math.sin(t))}L{n(80+44*math.cos(t))} {n(84+44*math.sin(t))}", s=K, w=2.4) for t in (math.pi * i / 16 for i in range(32))) + R(60, 50, 40, 74, W) + ajar(80, 80, 62)
f += plate(160, 22, 126, 124, 18) + plate(167, 29, 112, 110, 15, W, K, 1.8) + fit("Barrier", 176, 42, 94, 28) + fit("Free", 176, 74, 94, 27) + fit("Web", 176, 105, 94, 25) + R(0, 158, 300, 32, W) + P("M0 158H300", s=K, w=3) + small("accessible web design, brand development, and content strategy", 12, 163, 280, 10.5, mid=True)
sd = R(0, 0, 90, 190, K) + at(fit("Berlin", 0, 0, 122, 40, fill=W, side=-1), 84, 12, 90) + barcode(14, 148, 60, 28, K, W) + at(small("We’re a design studio in", 0, 0, 130, 9.5, fill=W), 32, 14, 90)
b, sil = box(300, 190, 90, f, sd, R(0, 0, 300, 90, W) + R(8, 8, 284, 74, W, 0, K, 2) + fit("BarrierFreeWeb", 20, 16, 260, 36) + small("websites that everyone can use", 20, 60, 260, 13, mid=True), yaw=-26, pitch=24)
S("box", 400, 330, b, sil, x=-25, y=-66)

# Carton of juice
wave = lambda y, d=0: f"M-20 {y}" + "".join(f"q20 {-24+d} 40 0t40 0" for _ in range(3))
f = R(0, 0, 170, 250, K) + clip(R(0, 0, 170, 104), dots(170, 100, 15, 4, lo=2.5, hi=9, keep=lambda x, y, r: y + r < 24)) + fit("Fluid", 12, 20, 146, 50, fill=W, lean=.1) + fit("design", 12, 74, 146, 38, fill=W, lean=.1)
f += P(wave(150) + "V260H-20Z", W) + "".join(P(wave(160 + i * 13), s=K, w=6.5 - i) for i in range(4)) + R(0, 212, 170, 38, W) + P("M0 212H170", s=K, w=3) + small("Flexible layouts that adapt", 8, 219, 154, 12.5, mid=True)
sd = R(0, 0, 100, 250, W) + R(8, 10, 84, 20, K) + fit("Text reflow", 12, 13, 76, 14, fill=W) + small("Content resizes smoothly across all screen sizes", 9, 37, 84, 10.5) + P("M8 92H92", s=K, w=3) + P("M50 102C66 126 72 138 72 150A22 22 0 0 1 28 150C28 138 34 126 50 102Z", K) + P("M38 152a11 11 0 0 0 10 11", s=W, w=4) + P("M8 184H92", s=K, w=3) + barcode(14, 196, 72, 42)
b, sil = box(170, 250, 100, f, sd, R(0, 0, 170, 100, W) + P("M0 50H170M0 0L36 50L0 100M170 0L134 50L170 100", s=K, w=2.5) + C(118, 30, 12, K), yaw=-34, pitch=24)
tube = "M136-2V-96L186-120"
straw = P(tube, s=K, w=21) + P(tube, s=W, w=13) + clip(P("M129 2V-100L183-127L190-114L143-92V2Z"), "".join(P(f"M124 {-8-i*17}l26-11v8l-26 11Z", K) for i in range(9)) + "".join(P(f"M{150+i*13}-132l8 30h6l-8-30Z", K) for i in range(3)))
S("juice", 280, 440, b + straw, [sil, "M128 0V-102L182-128L192-112L146-90V0Z"], x=-25, y=-152)

# Pack of gum
f = R(0, 0, 340, 116, K) + dots(340, 116, 70, 7, (W,), 2.5, 11, lambda x, y, r: y + r < 30 or y - r > 86 or x < 0) + R(14, 29, 312, 58, W) + P("M14 35H326M14 81H326", s=K, w=2) + fit("UX/UI design", 24, 40, 292, 36)
sd = R(0, 0, 70, 116, W) + bars(0, 0, 70, 12, 9) + bars(0, 104, 70, 12, 9) + R(12, 22, 46, 46, K, 23) + P("M22 45l9 10 17-21", s=W, w=6) + small("Robust code", 6, 77, 58, 11, mid=True)
b, sil = box(340, 116, 70, f, sd, R(0, 0, 340, 70, W) + R(0, 0, 340, 9, K) + fit("Interfaces that actually work", 16, 16, 308, 25) + small("clear names, roles, and states", 16, 49, 308, 13, mid=True), yaw=-20, pitch=28)
S("gum", 420, 290, b, sil, x=-22, y=-58)

# Carton of pencils
def pencil(x, y, t, h=190, dark=False):
    c, o = (K, W) if dark else (W, K)
    s = R(-15, 0, 30, h, c, 0, K, 4.5) + P(f"M-5 2V{h}M5 2V{h}", s=o, w=2.5) + P("M-15 0q5-9 10 0q5-9 10 0q5-9 10 0L0-42Z", W, K, 4.5) + P("M-5.500-26L0-42L5.500-26Z", K, K, 3.5) + P("M-7-9l4-12M4-8l-2-12", s=K, w=1.6)
    return at(s, x, y, t)
a = "".join(pencil(*q) for q in [(92, 120, -13, 190), (252, 118, 14, 190, True), (134, 84, -7, 200, True), (214, 76, 7, 210), (172, 58, -1, 220), (112, 150, -10, 160, True), (238, 152, 10, 160), (192, 112, 3, 190, True), (152, 128, -3, 180)])
body = "M58 196Q170 262 286 196L260 430H84Z"
a += P(body, W) + clip(P(body), "".join(P(f"M{58+i*29-4} 180L{84+i*22.300-3} 436h11L{58+i*29+10} 180Z", K) for i in range(9)) + "".join(P(f"M{58+i*29+17} 180L{84+i*22.300+13} 436", s=K, w=1.8) for i in range(9))) + P("M58 196Q170 262 286 196", s=W, w=16) + P(body, s=K, w=5) + P("M62 206Q170 272 282 206", s=K, w=3)
a += plate(78, 268, 188, 112, 20) + plate(86, 276, 172, 96, 16, K, K, 1) + fit("Copy", 96, 284, 152, 42, fill=W) + fit("writing", 96, 329, 152, 36, fill=W) + R(92, 392, 160, 24, W, 0, K, 3) + small("We believe in simplicity.", 92, 398, 160, 12.5, mid=True)
S("pencils", 350, 474, a, [body, "M58 196L40 92L66 70L106 60L150 10L190 8L238 34L282 62L306 90L286 196Z"])

# Sardines in order, the lid rolled back
fish = P("M-78 0C-50-26 20-26 54-4L84-22V22L54 4C20 26-50 26-78 0Z", W, K, 4.5) + P("M-76-2C-50-26 20-26 54-4L40-3C10-12-40-12-76-2Z", K) + C(-54, 2, 5.5, W, K, 3) + C(-54, 2, 2, K) + P("M-36-15q10 15 0 30", s=K, w=3.5) + "".join(P(f"M{-22+i*12} {1-(i%2)*0}q5 5 0 11M{-16+i*12} 5q5 4 0 8", s=K, w=2.2) for i in range(5)) + P("M62-6L80-15M62 6L80 15M64 0H80", s=K, w=2)
a = R(24, 104, 352, 262, K, 66) + R(32, 112, 336, 246, W, 60) + R(40, 120, 320, 230, K, 54) + R(50, 130, 300, 210, W, 46) + R(56, 136, 288, 198, K, 42)
a += "".join(at(fish, 140 + (i % 2) * 4, 158 + i * 38, 0, .86) + at(fish, 268 + (i % 2) * 4, 158 + i * 38, 0, .74) for i in range(5))
lid = "M34 118Q30 22 92 14H310Q372 22 366 118Q200 84 34 118Z"
a += P(lid, W, K, 6) + P("M46 102Q46 32 98 26H304Q354 32 354 102Q200 72 46 102Z", K) + fit("Content strategy", 70, 34, 260, 32, fill=W) + small("Clear, logical structure", 90, 72, 220, 11.5, fill=W, mid=True) + C(200, 100, 17, W, K, 5) + C(200, 100, 7, K) + "".join(P(f"M{60+i*14} {n(112-9*(1-((i-10)/10)**2)-8)}v6", s=K, w=2) for i in range(21) if not 7 < i < 13)
S("sardines", 400, 392, a, [rr(24, 104, 352, 262, 66), lid])

# Box of Brand: an open mouth
f = R(0, 0, 220, 300, W) + star(110, 176, 200, 86, 24) + C(110, 178, 84, W) + C(110, 178, 79, W, K, 2)
f += P("M42 168C58 118 92 128 110 142C128 128 162 118 178 168C172 244 48 244 42 168Z", K) + P("M62 166Q110 146 158 166L152 182Q110 166 68 182Z", W) + P("M84 161v17M97 158v16M110 157v15M123 158v16M136 161v17", s=K, w=2) + P("M76 218Q110 182 144 218Q110 238 76 218Z", W) + P("M110 200V226M94 212l-6 8M126 212l6 8", s=K, w=2) + P("M58 156Q74 130 94 138M126 138Q146 130 162 156M70 214Q84 228 104 230", s=W, w=3)
f += R(0, 0, 220, 74, K) + fit("Brand", 12, 8, 196, 54, fill=W) + R(0, 66, 220, 3, W) + R(0, 250, 220, 50, K) + fit("voice", 12, 254, 104, 36, fill=W, side=-1) + small("Tone and language that’s authentic", 124, 259, 90, 11, fill=W) + "".join(at(star(0, 0, 9, 4, 5), x, y) for x, y in ((18, 92), (202, 92), (18, 234), (202, 234)))
sd = R(0, 0, 76, 300, W) + bars(0, 0, 76, 16, 8) + R(8, 24, 60, 22, K) + fit("Clear", 12, 27, 52, 16, fill=W) + small("Brand identities that are clear, memorable, and work for everyone.", 8, 54, 64, 10) + P("M8 144H68M8 210H68", s=K, w=2.5) + small("Logo and visual identity", 8, 150, 62, 10) + small("Art direction", 8, 190, 62, 10) + barcode(12, 222, 52, 40) + bars(0, 284, 76, 16, 8)
b, sil = box(220, 300, 76, f, sd, R(0, 0, 220, 76, W) + bars(0, 0, 220, 76, 11) + R(34, 16, 152, 44, W) + fit("Brand", 42, 23, 136, 30), yaw=26, pitch=20)
S("brand", 310, 410, b, sil, x=-64, y=-58)

# Thumb up
a = P("M14 146H116V322H14Z", K, K, 6) + P("M22 154V314M108 154V314", s=W, w=2.5) + at(fit("Real", 0, 0, 146, 34, fill=W), 28, 308, -90) + at(fit("people", 0, 0, 146, 30, fill=W), 68, 308, -90)
h = "M116 176C150 164 170 120 172 70C174 30 222 34 226 76C228 104 218 130 212 148H314C350 148 350 192 318 194C348 198 344 236 312 236C338 242 330 276 302 276C322 284 312 312 286 312H170C140 312 134 300 116 298Z"
a += P(h, W, K, 8) + hatch(P("M116 262C150 280 220 300 300 296L286 312H170C140 312 134 300 116 298Z"), 116, 262, 190, 50, 7, wd=2.2) + hatch(P("M206 60C222 70 222 100 206 148H212C218 130 228 104 226 76C224 50 212 44 206 60Z"), 200, 50, 30, 100, 7, wd=2)
a += P("M262 194H318M262 236H312M258 276H302", s=K, w=6) + P("M262 194q-14 4-10 20M262 236q-14 4-10 18M258 276q-12 3-8 16", s=K, w=6) + P("M180 82q0-32 22-32q16 2 15 24q-18-8-37 8Z", W, K, 3.5) + P("M176 112q16 8 34 2M174 122q16 8 34 2M132 184q22-8 32-28M136 196q14-4 22-14", s=K, w=2.6) + "".join(P(f"M{326} {160+i*6}h10", s=K, w=2) for i in range(4))
a += "".join(P(f"M{n(200+a_*math.cos(t))} {n(66+a_*math.sin(t))}L{n(200+b_*math.cos(t))} {n(66+b_*math.sin(t))}", s=K, w=6) for t, a_, b_ in ((math.radians(-160 + i * 20), 50, 82 if i % 2 == 0 else 68) for i in range(8)))
S("thumb", 400, 374, a, [h, "M14 146H116V322H14Z", "M116 30L160-16H240L284 30L240 100L160 100Z"], x=0, y=-38)

# Flip phone
a = R(94, 30, 176, 214, K, 24) + R(101, 37, 162, 200, "none", 18, W, 2) + R(114, 56, 136, 160, W, 8) + R(246, -12, 15, 52, K, 6) + P("M250-2h7M250 8h7M250 18h7", s=W, w=2.5) + "".join(R(160 + i * 9, 44, 5, 5, W, 2.5) for i in range(5)) + R(106, 238, 152, 28, W, 8, K, 5) + "".join(P(f"M{128+i*12} 242v20", s=K, w=2) for i in range(10)) + R(94, 258, 176, 236, K, 24) + R(101, 265, 162, 222, "none", 18, W, 2)
a += "".join(R(122 + i * 8, 80 - i * 4, 5, 5 + i * 4, K) for i in range(4)) + R(216, 66, 25, 14, W, 3, K, 3) + R(220, 70, 9, 6, K) + P("M120 91H244", s=K, w=2.5) + fit("Worth it?", 122, 100, 120, 24) + fit("No.", 122, 130, 120, 52) + P("M120 190H244", s=K, w=2.5) + small("Maybe.", 122, 197, 60, 12.5) + small("HTML 4", 186, 197, 60, 12.5)
a += R(154, 274, 56, 34, W, 17) + R(166, 283, 32, 16, W, 8, K, 3) + R(112, 280, 32, 20, W, 8) + R(220, 280, 32, 20, W, 8) + P("M120 290h16M228 290h16", s=K, w=3.5)
for i, t in enumerate("123456789*0#"): a += R(112 + (i % 3) * 49, 318 + i // 3 * 40, 42, 30, W, 9) + line(t, 133 + (i % 3) * 49, (341 if t != "*" else 346) + i // 3 * 40, 21, "B", K, True)
S("flip", 240, 548, a, [rr(94, 30, 176, 464, 24), rr(246, -12, 15, 52, 6)], x=62, y=-32)

# Book of matches
m = lambda x, h: R(x, 190 - h, 15, h + 40, W, 0, K, 4) + P(f"M{x+5} {204-h}V190", s=K, w=1.8) + E(x + 7.5, 190 - h, 13, 17, K) + P(f"M{x+2} {184-h}q0-6 5-8", s=W, w=3)
a = "".join(m(70 + i * 27, 70 if i % 2 else 64) for i in range(3)) + "".join(m(211 + i * 27, 70 if i % 2 else 64) for i in range(3)) + m(155, 92)
a += P("M163 14C200 56 208 84 199 110C192 132 136 132 128 106C120 78 144 68 163 14Z", K) + P("M164 52C184 80 188 96 181 108C175 120 150 120 146 104C142 88 156 82 164 52Z", W) + P("M164 82C172 94 174 100 171 106C168 112 158 112 156 104C154 96 160 94 164 82Z", K)
a += R(50, 190, 244, 226, K) + R(58, 198, 228, 150, "none", 0, W, 2) + P("M50 190h244", s=W, w=0) + small("Fines can reach", 66, 210, 212, 24, "B", W, mid=True) + fit("€100,000", 66, 240, 212, 52, fill=W, track=-.03) + P("M66 302H278", s=W, w=2) + small("take legal action if accessibility problems aren’t fixed", 66, 309, 212, 13, fill=W, mid=True) + R(50, 360, 244, 56, W, 0, K, 5) + "".join(C(62 + i * 10 + (j % 2) * 5, 369 + j * 9.500, 2.8, K) for j in range(5) for i in range(23 - j % 2)) + R(150, 352, 44, 7, W, 2, K, 2.5)
S("matches", 344, 456, a, [rr(50, 190, 244, 226), rr(56, 100, 232, 110, 10), "M163 14C200 56 214 84 204 132H122C114 78 144 68 163 14Z"], y=-4)

# Ice lolly in the shape of a phone
lolly = "M66 84A66 62 0 0 1 132 18H176C178 42 200 40 204 26C210 50 234 46 242 38Q272 58 272 90V356H66Z"
a = P("M144 350V452A25 25 0 0 0 194 452V350Z", W, K, 5) + P("M154 372V446M164 372V458M176 372V440M186 372V450", s=K, w=1.8) + P(lolly, K) + P("M74 92A60 60 0 0 1 132 27H168", s=W, w=3) + R(84, 86, 170, 236, W, 6) + R(126, 54, 52, 8, W, 4) + C(112, 58, 5, W)
a += P("M84 96H254", s=K, w=2.5) + fit("Mobile-", 94, 104, 150, 42) + fit("first", 94, 148, 150, 46) + P(wave(214).replace("M-20", "M70"), s=K, w=0) + clip(R(84, 86, 170, 236, r=6), P("M60 232" + "q21-26 42 0t42 0" * 3 + "V330H60Z", K) + P("M60 218" + "q21-26 42 0t42 0" * 3, s=K, w=4) + small("Most EU residents visit websites on their phones first.", 98, 252, 142, 14, fill=W, mid=True)) + C(169, 339, 9, W) + C(169, 339, 4, K)
a += P("M72 354v22a11 11 0 0 0 22 0v-22M232 354v40a11 11 0 0 0 22 0v-40M112 354v8a8 8 0 0 0 16 0v-8", K) + P("M79 362v12M239 362v28", s=W, w=3)
S("lolly", 340, 496, a, [lolly, "M144 350V452A25 25 0 0 0 194 452V350Z", rr(72, 340, 22, 46, 11), rr(232, 340, 22, 64, 11), rr(112, 340, 16, 30, 8)], y=2)

# Suitcase, its labels on it
a = R(142, 50, 110, 76, W, 18, K, 20) + R(142, 50, 110, 76, "none", 18, W, 7) + R(40, 106, 314, 246, K, 26) + clip(R(40, 106, 314, 246, r=26), "".join(P(f"M{56+i*9} 106V352", s=W, w=1) for i in range(33))) + R(48, 114, 298, 230, "none", 20, W, 2)
a += R(80, 106, 18, 246, K) + R(296, 106, 18, 246, K) + P("M80 106V352M98 106V352M296 106V352M314 106V352", s=W, w=3) + P("M89 112V348M305 112V348", s=W, w=2) .replace("/>", ' stroke-dasharray="7 7"/>') + R(74, 148, 30, 38, W, 4, K, 4) + R(290, 148, 30, 38, W, 4, K, 4) + C(89, 167, 5, K) + C(305, 167, 5, K) + "".join(P(q, W) for q in ("M40 150V132A26 26 0 0 1 66 106H74Z", "M354 150V132A26 26 0 0 0 328 106H320Z", "M40 308V326A26 26 0 0 0 66 352H74Z", "M354 308V326A26 26 0 0 1 328 352H320Z")) + "".join(C(x, y, 3, K) for x, y in ((52, 120), (342, 120), (52, 338), (342, 338))) + R(40, 106, 314, 246, "none", 26, K, 5) + R(66, 352, 44, 14, K, 5) + R(284, 352, 44, 14, K, 5)
a += at(R(-88, -40, 176, 80, W, 5, K, 4) + bars(-82, -34, 164, 10, 14) + fit("Berlin", -72, -20, 144, 40) + small("travelers with luggage", -72, 23, 144, 11.500, mid=True), 200, 176, -7) + at(scallop(0, 0, 50, 18, fill=W) + C(0, 0, 41, K) + C(0, 0, 37, W) + C(0, 0, 34, K) + ajar(0, -4, 44, W, K), 150, 284, 8) + at(E(0, 0, 60, 36, W, K, 4) + E(0, 0, 53, 29, W, K, 2) + fit("everyone", -42, -13, 84, 20) + P("M-14 15H12M4 9l9 6-9 6", s=K, w=3), 250, 282, 12)
S("case", 374, 380, a, [rr(40, 106, 314, 246, 26), rr(132, 40, 130, 90, 20), rr(66, 344, 262, 22, 5)], x=10, y=14)

# Four everyday limitations: a full bag, broken glasses, a flat battery, a long day's coffee
bag = "M58 150H262L274 412H46Z"
a = E(112, 112, 26, 62, W, K, 5, -14) + "".join(P(f"M{92+i*3} {72+i*18}q14 2 24-8", s=K, w=3.5) for i in range(5)) + P("M150 150C130 90 120 70 132 40C150 54 156 74 158 96C160 60 176 34 196 22C200 52 190 78 182 100C198 80 214 74 232 74C226 100 210 130 194 150Z", K) + P("M136 56q12 40 24 88M190 36q-14 54-18 108M224 82q-24 24-36 58M142 84l-6-8M150 108l-12-10M178 78l12-16M174 100l14-14", s=W, w=3) + R(212, 72, 34, 90, W, 6, K, 5) + R(219, 54, 20, 20, K) + R(216, 92, 26, 34, K) + fit("Clear", 218, 102, 22, 12, fill=W)
a += P(bag, W) + clip(P(bag), bars(40, 140, 240, 76, 12) + P("M40 216H280", s=K, w=5) + P("M40 224H280", s=K, w=2) + R(30, 352, 260, 70, K) + P("M40 344H280", s=K, w=2) + hatch(P("M236 224L262 150L274 412H240Z"), 236, 224, 40, 122, 7, wd=1.6)) + P("M58 150l10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 10 8 10-8 4 0", W, K, 4) + P(bag, s=K, w=6)
a += fit("Groceries", 66, 236, 176, 40) + small("Broken arms, carrying groceries, holding a baby", 70, 284, 122, 12.5) + barcode(196, 292, 48, 40, K, W) + small("Accessible design helps all of us.", 60, 366, 200, 15, fill=W, mid=True)
S("bag", 276, 444, a, [bag, "M78 160L76 70L132 34L196 18L250 50L256 160Z"], x=22)
def gaze(x, y, flip=1):
    """An eye as an engraving has it: lids, lashes, a rayed iris, hatching in the corners."""
    lid = f"M{x-62} {y+6}C{x-40} {y-34} {x+34} {y-42} {x+62} {y+2}C{x+34} {y+36} {x-34} {y+36} {x-62} {y+6}Z"
    ix, iy = x + 4 * flip, y - 2
    e = P(lid, W) + clip(P(lid), "".join(P(f"M{x-64+i*6} {y+40}L{x-50+i*6} {y-34+i*3}", s=K, w=2) for i in range(5)) + "".join(P(f"M{x+64-i*6} {y+40}L{x+50-i*6} {y-34+i*3}", s=K, w=2) for i in range(5))
        + C(ix, iy, 31, W, K, 5) + "".join(P(f"M{n(ix+r*math.cos(t))} {n(iy+r*math.sin(t))}L{n(ix+29*math.cos(t))} {n(iy+29*math.sin(t))}", s=K, w=2.6) for t, r in ((math.pi * k / 18, 17 if k % 2 else 21) for k in range(36)))
        + C(ix, iy, 15, K) + C(ix + 9, iy - 10, 7, W) + P(f"M{x-60} {y-4}C{x-36} {y-34} {x+34} {y-40} {x+60} {y-4}", s=K, w=9))
    e += P(lid, s=K, w=5) + P(f"M{x-52} {y-20}C{x-30} {y-48} {x+28} {y-54} {x+54} {y-24}", s=K, w=3.5)
    e += "".join(P(f"M{x+a} {y+b}l{c} {d}", s=K, w=3) for a, b, c, d in ((-38, 24, -4, 9), (-22, 30, -3, 10), (-4, 32, 0, 10), (14, 31, 3, 10), (30, 26, 5, 9)))
    return e + "".join(P(f"M{x-34+i*4} {y+46+i*5}H{x+34-i*4}", s=K, w=2.2) for i in range(4))
a = P("M44 116L14 88M360 116L390 88", s=K, w=22) + P("M40 104L22 88M364 104L382 88", s=W, w=3) + C(112, 150, 90, K) + C(112, 150, 68, W) + C(292, 150, 90, K) + C(292, 150, 68, W)
a += P("M186 134Q202 112 218 134", s=K, w=20) + P("M188 129Q202 110 216 129", s=W, w=3)
for cx in (112, 292):
    a += "".join(P(f"M{n(cx+73*math.cos(t))} {n(150+73*math.sin(t))}L{n(cx+84*math.cos(t))} {n(150+84*math.sin(t))}", s=W, w=2.4) for t in (math.radians(20 + k * 5) for k in range(19))) + P(f"M{n(cx-79*math.cos(.5))} {n(150-79*math.sin(.5))}A79 79 0 0 1 {n(cx+79*math.cos(1.2))} {n(150-79*math.sin(1.2))}", s=W, w=4)
a += clip(C(112, 150, 66), gaze(112, 154)) + clip(C(292, 150, 66), gaze(292, 154, -1) + P("M262 76L284 116L258 142L300 172L284 224M284 116L330 98L364 112M300 172L362 190M258 142L218 132", s=W, w=11) + P("M262 76L284 116L258 142L300 172L284 224M284 116L330 98L364 112M300 172L362 190M258 142L218 132", s=K, w=5) + P("M284 116L312 128L300 172M330 98L324 84", s=K, w=3))
S("glasses", 404, 210, a, [cc(112, 150, 90), cc(292, 150, 90), "M14 88L44 150H360L390 88L340 80H60Z"], y=42)
a = R(118, 22, 86, 44, K, 8) + P("M130 32V58M142 32V58M154 32V58M166 32V58M178 32V58M190 32V58", s=W, w=3) + R(56, 56, 210, 356, W, 24, K, 9) + R(68, 68, 186, 332, W, 15, K, 2.5) + P("M138 98h46M161 75v46", s=K, w=12)
a += "".join(R(82, 136 + i * 40, 158, 30, W, 5, K, 4) + hatch(R(82, 136 + i * 40, 158, 30), 82, 136 + i * 40, 158, 30, 9, wd=2) for i in range(3)) + R(82, 256, 158, 30, K, 5) + R(56, 300, 210, 72, K) + P("M56 307H266M56 365H266", s=W, w=2) + fit("Dead", 70, 312, 84, 30, fill=W, side=-1) + small("headphone battery", 70, 346, 184, 15, fill=W) + P("M214 314l-16 20h14l-6 20 22-24h-14l8-16Z", W) + P("M140 386h42", s=K, w=8)
S("battery", 250, 432, a, [rr(56, 56, 210, 356, 24), rr(118, 22, 86, 44, 8)], x=36, y=2)
a = P("M262 168H300Q344 172 336 214Q326 262 252 258", s=K, w=26) + P("M262 168H300Q344 172 336 214Q326 262 252 258", s=W, w=13) + P("M276 168H300Q336 172 330 208", s=K, w=2.2) + P("M60 128H270L246 330Q240 346 222 346H108Q90 346 84 330Z", K, K, 7) + E(165, 128, 105, 26, K) + E(165, 131, 94, 19, W) + E(165, 133, 86, 14, K) + P("M110 134q22-9 44 0t44 0M130 140q18-6 36 0t36 0", s=W, w=2.4)
a += clip(P("M60 128H270L246 330Q240 346 222 346H108Q90 346 84 330Z"), P("M64 168A105 26 0 0 0 266 168", s=W, w=3) + P("M65 176A104 26 0 0 0 265 176", s=W, w=1.6) + P("M80 300A88 24 0 0 0 250 300M82 309A86 24 0 0 0 248 309", s=W, w=2.4)) + fit("long", 92, 204, 146, 46, fill=W, arch=-6) + fit("day", 92, 256, 146, 48, fill=W, arch=-6)
a += E(165, 364, 140, 18, W, K, 6) + E(165, 360, 96, 9, K) + P("M48 372q20 10 50 12M282 372q-20 10-50 12", s=K, w=2.4) + "".join(P(f"M{q} 88q-16-18 0-36t0-36", s=K, w=8) + P(f"M{q+11} 84q-14-16 0-32", s=K, w=2.4) for q in (118, 162, 206))
S("cup", 378, 410, a, ["M60 100H270L246 352H84Z", "M25 364A140 18 0 1 1 305 364A140 18 0 1 1 25 364Z", rr(102, 12, 124, 100, 14), "M262 158H300Q352 168 346 214Q334 268 250 268Z"])

# Can that keeps
body = "M62 74V388A120 34 0 0 0 302 388V74Z"
arc = lambda y, w_, c=K: P(f"M62 {y}A120 34 0 0 0 302 {y}", s=c, w=w_)
a = P(body, W, K, 6) + clip(P(body), arc(84, 3) + arc(91, 3) + P("M50 108A132 36 0 0 0 314 108V290A132 36 0 0 1 50 290Z", K) + arc(116, 3, W) + arc(278, 3, W) + "".join(C(62 + 120 - 120 * math.cos(t), 132 + 34 * math.sin(t), 5.5 * max(.35, math.sin(t)), W) for t in (math.pi * i / 16 for i in range(1, 16))) + arc(296, 4) + arc(370, 4) + arc(376, 2) + arc(382, 2) + hatch(P("M276 320V400H302V300Z"), 272, 300, 34, 110, 6, wd=1.6))
a += fit("Future-", 82, 180, 200, 48, fill=W, arch=-14) + fit("proof", 82, 232, 200, 54, fill=W, arch=-14) + small("Content is purposeful, adaptable, and cost-effective", 98, 342, 108, 11.500) + barcode(216, 340, 50, 34)
a += E(182, 74, 120, 34, W, K, 6) + E(182, 74, 106, 27, W, K, 3) + E(182, 74, 98, 23, W, K, 1.8) + E(182, 64, 36, 11, W, K, 6) + E(182, 82, 11, 5, K) + P("M108 84q30 12 60 13M214 97q20-2 40-9", s=K, w=2)
S("can", 364, 450, a, "M62 74A120 34 0 0 1 302 74V388A120 34 0 0 1 62 388Z", y=10)

# Tin robot
a = P("M150 396V440M220 396V440", s=K, w=24) + P("M142 404h16M142 414h16M142 424h16M212 404h16M212 414h16M212 424h16", s=W, w=2.5) + R(104, 436, 68, 32, K, 8) + R(198, 436, 68, 32, K, 8) + P("M112 458H164M206 458H258", s=W, w=2.5) + P("M98 270H56V330M272 270H314V226", s=K, w=20) + P("M88 262v16M78 262v16M68 262v16M282 262v16M292 262v16M302 262v16M48 292h16M48 302h16M48 312h16M306 252h16M306 242h16", s=W, w=2.5) + P("M38 356V338A18 18 0 0 1 74 338V356M296 200V218A18 18 0 0 0 332 218V200", s=K, w=12)
a += R(176, 26, 18, 44, K) + C(185, 24, 15, W, K, 6) + C(185, 24, 5, K) + P("M158 10q-10 14 0 28M212 10q10 14 0 28M146 4q-14 20 0 40M224 4q14 20 0 40", s=K, w=3.5) + R(98, 64, 174, 148, W, 12, K, 7) + R(108, 74, 154, 128, W, 6, K, 2.2) + R(76, 108, 22, 56, K, 4) + R(272, 108, 22, 56, K, 4) + P("M82 120h10M82 130h10M82 140h10M82 150h10M278 120h10M278 130h10M278 140h10M278 150h10", s=W, w=2.5) + "".join(C(x, y, 3, K) for x in (117, 253) for y in (83, 193))
for x in (146, 224): a += C(x, 122, 28, K) + C(x, 122, 19, W) + "".join(P(f"M{n(x+10*math.cos(t))} {n(122+10*math.sin(t))}L{n(x+18*math.cos(t))} {n(122+18*math.sin(t))}", s=K, w=2) for t in (math.pi * i / 9 for i in range(18))) + C(x, 122, 8, K)
a += P("M178 150h14l-7-14Z", K) + R(126, 164, 118, 28, W, 0, K, 4.5) + "".join(P(f"M{145.700+i*19.700} 164v28", s=K, w=4) for i in range(5)) + P("M126 178h118", s=K, w=3.5) + R(160, 212, 50, 16, K) + P("M166 220h38", s=W, w=2.5) + R(98, 226, 174, 172, K, 10) + R(105, 233, 160, 158, "none", 6, W, 2)
for i in range(6):
    x, y = 118 + (i % 3) * 47, 244 + i // 3 * 46
    a += R(x, y, 38, 36, W, 4) + P(f"M{x+9} {y+19}l8 9 14-20", s=K, w=6.500)
a += R(118, 340, 132, 42, W, 4) + small("how many boxes a machine ticks", 122, 348, 124, 13, mid=True)
S("robot", 380, 500, a, [rr(98, 64, 174, 334, 10), rr(76, 108, 218, 56, 4), rr(138, 2, 94, 70, 14), rr(104, 396, 162, 72, 8), rr(36, 258, 62, 102, 14), rr(272, 196, 62, 86, 14)], x=-5, y=-8)

# Letter, stamped and addressed
edge = "".join(P(f"M{10+i*26} 50h13l-26 290h-13Z", K) for i in range(20))
a = R(36, 66, 388, 262, W, 8) + clip(R(36, 66, 388, 262, r=8), edge) + R(54, 84, 352, 226, W, 2, K, 3.5)
stamp = "M0 0" + "a5 5 0 0 0 10 0" * 9 + "a5 5 0 0 0 0 10" * 11 + "a5 5 0 0 0-10 0" * 9 + "a5 5 0 0 0 0-10" * 11 + "Z"
a += at(P(stamp, K) + R(7, 7, 76, 96, W) + R(12, 12, 66, 86, K) + "".join(P(f"M45 60L{n(45+60*math.cos(math.radians(t)))} {n(60+60*math.sin(math.radians(t)))}", s=W, w=1.8) for t in range(190, 360, 14)).replace("/>", ' opacity="1"/>') + R(28, 24, 34, 60, K) + ajar(45, 50, 50, W, K) + R(12, 86, 66, 12, W) + fit("Berlin", 16, 88, 58, 9), 298, 100)
a += C(262, 136, 40, "none", K, 3) + C(262, 136, 28, "none", K, 2) + ring("BarrierFreeWeb", 262, 136, 30.500, 8, fill=K, track=.02) + small("Berlin", 242, 131, 40, 12, "B", mid=True) + "".join(P(f"M304 {112+i*12}q12-8 24 0t24 0t24 0t16 0", s=K, w=2.6) for i in range(5)).replace("M304", "M222", 0)
a += fit("BarrierFreeWeb", 70, 102, 138, 24, side=-1) + small("a design studio in Berlin", 70, 128, 140, 11.500) + fit("gf@barrierfreeweb.de", 70, 216, 312, 30, side=-1) + P("M70 252H382M70 276H330", s=K, w=2.5) + small("You may reply to me about this message.", 70, 262, 300, 12)
S("letter", 428, 302, a, rr(36, 66, 388, 262, 8), x=16, y=46)

# Sweet
a = P("M96 110L20 46Q34 84 12 100Q34 118 10 142Q34 152 26 190ZM304 110L380 46Q366 84 388 100Q366 118 390 142Q366 152 374 190Z", W, K, 5.5) + "".join(P(q, K) for q in ("M90 110L26 62Q32 84 20 96Z", "M90 116L20 140Q34 152 30 176Z", "M310 110L374 62Q368 84 380 96Z", "M310 116L380 140Q366 152 370 176Z")) + P("M84 112L36 104M84 113L34 116M84 112L30 92M316 112L364 104M316 113L366 116M316 112L370 92", s=K, w=2.4)
a += R(84, 92, 12, 44, W, 5, K, 4) + R(304, 92, 12, 44, W, 5, K, 4) + E(200, 116, 116, 78, K) + E(200, 116, 110, 72, "none", W, 2.2) + clip(E(200, 116, 106, 68), G(dots(212, 136, 60, 11, (W,), 2.5, 10, lambda x, y, r: y + r < 36 or y - r > 100), "translate(94 48)")) + R(100, 84, 200, 64, W) + P("M100 90H300M100 142H300", s=K, w=2) + fit("Alt text", 112, 97, 176, 38)
a += P("M84 84q24-44 76-50", s=K, w=0)
S("sweet", 400, 240, a, [cc(200, 116, 116, 78), "M96 110L20 46L12 100L10 142L26 190ZM304 110L380 46L388 100L390 142L374 190Z"], y=-2)

# Bucket of keys
def key(x, y, t, k=1, dark=False, up=False):
    """A door key, its bow on top, or its teeth when up."""
    c, b = (K, W) if dark else (W, K)
    teeth = P("M-8 0H8V12H34V26H22V36H34V52H8V190H-8Z", c, K, 5)
    bow = P("M-8 24H8V44H16V54H8V190H-8V54H-16V44H-8Z", c, K, 5) + C(0, 0, 27, c, K, 5) + C(0, 0, 13, W, K, 5)
    return at(teeth if up else bow, x, y, t, k)
a = "".join(key(*q) for q in [(78, 70, -18, 1, True, True), (270, 84, 18, 1, False), (128, 38, -9, 1.1), (216, 24, 6, 1.1, True, True), (172, 66, 0, 1, True), (104, 118, -12, .9, True), (236, 122, 12, .9, True), (150, 118, -3, .9, False, True), (200, 124, 5, .9)])
body = "M42 176H304L270 452H76Z"
a += P(body, W) + clip(P(body), "".join(P(f"M{42+i*30.800} 176H{56+i*30.800}L{86.500+i*22.800} 452H{76+i*22.800}Z", K) for i in range(9)) + "".join(P(f"M{65+i*30.800} 176L{93+i*22.800} 452", s=K, w=1.8) for i in range(9))) + P(body, s=K, w=6) + P("M34 178" + "q14-24 28 0" * 10, W, K, 5) + "".join(P(f"M{42+i*28} 174q6-8 12 0", s=K, w=2) for i in range(10))
a += plate(74, 206, 198, 78, 16) + plate(81, 213, 184, 64, 13, W, K, 1.8) + fit("everyone", 92, 222, 162, 30) + small("needs a way in", 92, 256, 162, 17, "B", mid=True) + scallop(173, 340, 48, 18) + C(173, 340, 40, W) + C(173, 340, 36, K) + ajar(173, 336, 48, W, K) + R(94, 400, 158, 34, W, 0, K, 4) + small("Everyone needs to be able to use it.", 98, 405, 150, 11.500, mid=True)
S("keys", 346, 490, a, [body, "M34 180L66 66L96 62L112 14L150 8L200 20L262 30L300 70L314 180Z"])
print(len(os.listdir(OUT)), sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, "KB")
