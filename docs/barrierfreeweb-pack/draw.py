"""Draws the stickers of the packaging site: python3 docs/barrierfreeweb-pack/draw.py (needs fontTools and brotli).
Objects and packages, with no cartoon faces, arms or legs; the mouth on Brand, the eyes in the glasses and the robot are wanted. Lettering is outlined, so the files need no font."""
import math, os
from kit import *
OUT = os.path.join(HERE, "../../backend/public/barrierfreeweb-pack/art"); os.makedirs(OUT, exist_ok=True)
S = lambda *a, **k: save(*a, OUT, **k)

def ajar(x, y, h, ink=K, paper=W):
    """A door standing open in its frame, seen from the front."""
    w = h * .52
    return R(x - w / 2, y - h / 2, w, h, ink) + R(x - w / 2 + h * .05, y - h / 2 + h * .05, w - h * .1, h * .95, paper) + P(f"M{n(x-w/2+h*.05)} {n(y-h/2+h*.05)}L{n(x+w*.12)} {n(y-h*.36)}V{n(y+h*.64)}L{n(x-w/2+h*.05)} {n(y+h/2)}Z", ink, paper, h * .022) + C(x + w * .01, y + h * .1, h * .032, paper)

# The door: a fanlight over six panels, on its step
arch = "M84 474V186A126 126 0 0 1 336 186V474Z"
a = P(arch, K) + P("M100 474V186A110 110 0 0 1 320 186V474Z", W) + P("M112 474V186A98 98 0 0 1 308 186V474Z", K)
a += clip(P("M128 184A82 82 0 0 1 292 184Z"), R(120, 90, 180, 100, W) + "".join(P(f"M210 190L{n(210+120*math.cos(math.radians(t)))} {n(190+120*math.sin(math.radians(t)))}", s=K, w=7) for t in range(210, 340, 30)) + C(210, 190, 27, K) + C(210, 190, 18, W))
a += "".join(R(x, y, 66, h, K, 3, W, 4.5) + R(x + 12, y + 12, 42, h - 24, W, 2) for x in (132, 222) for y, h in ((208, 78), (350, 104)))
a += R(160, 308, 100, 22, W, 5) + R(170, 316, 80, 6, K, 3) + C(290, 319, 10, W) + R(62, 474, 296, 24, W, 3, K, 7) + R(38, 498, 344, 28, K, 4) + R(50, 508, 320, 7, W)
S("door", 420, 560, a, [arch, rr(62, 474, 296, 24, 3), rr(38, 498, 344, 28, 4)], y=20)

# Round tin
a = C(200, 200, 186, K) + C(200, 200, 174, W) + C(200, 200, 166, K) + C(200, 200, 104, W) + C(200, 200, 97, W, K, 4)
a += ring("ACCESSIBILITY IS A HUMAN RIGHT", 200, 200, 124, 27, fill=W, track=.05) + ring("NO EXCEPTIONS", 200, 200, 144, 27, fill=W, mid=90, track=.05, inside=True)
a += clip(C(200, 200, 92), "".join(P(f"M200 205L{n(200+150*math.cos(math.radians(t)))} {n(205+150*math.sin(math.radians(t)))}L{n(200+150*math.cos(math.radians(t+9)))} {n(205+150*math.sin(math.radians(t+9)))}Z", K) for t in range(180, 360, 18)) + R(90, 262, 220, 60, K)) + R(160, 128, 80, 136, W) + ajar(200, 196, 124)
S("tin", 440, 440, a, cc(200, 200, 186), x=-20, y=-20)

# Box of the studio
f = bars(0, 0, 300, 190, 7, across=True) + scallop(88, 95, 66, 20) + C(88, 95, 62, K) + C(88, 95, 54, W) + ajar(88, 90, 76)
f += R(166, 36, 116, 118, W, 0, K, 5) + fit("BARRIER", 176, 47, 96, 26) + fit("FREE", 176, 80, 96, 30) + fit("WEB", 176, 117, 96, 28)
b, sil = box(300, 190, 90, f, R(0, 0, 90, 190, K) + at(fit("BERLIN", 0, 0, 150, 48, fill=W), 70, 20, 90), R(0, 0, 300, 90, W) + fit("BARRIERFREEWEB", 22, 24, 256, 44), yaw=-26, pitch=20)
S("box", 400, 320, b, sil, x=-25, y=-60)

# Carton of juice
f = R(0, 0, 160, 240, K) + P("M0 150C30 120 50 180 80 150S130 120 160 150V240H0Z", W) + P("M0 176C30 146 50 206 80 176S130 146 160 176M0 202C30 172 50 232 80 202S130 172 160 202", s=K, w=8)
f += fit("FLUID", 14, 22, 132, 56, fill=W, lean=.12) + fit("DESIGN", 14, 88, 132, 36, fill=W, lean=.12)
sd = bars(0, 0, 100, 240, 5) + R(14, 60, 72, 120, W, 36) + P("M50 78C68 106 76 122 76 138A26 26 0 0 1 24 138C24 122 32 106 50 78Z", K) + P("M36 140a14 14 0 0 0 12 13", s=W, w=5)
b, sil = box(160, 240, 100, f, sd, R(0, 0, 160, 100, W) + C(118, 40, 12, K), yaw=-34, pitch=24)
straw = P("M131 6V-92L181-116", s=K, w=20) + P("M131 4V-92L181-116", s=W, w=11) + P("M131-60V-58M131-76V-74M145-99l3-1M163-107l3-1", s=K, w=10)
S("juice", 260, 420, b + straw, [sil, "M123 0V-98L177-124L187-108L141-88V0Z"], x=-25, y=-145)

# Pack of gum
f = R(0, 0, 320, 100, W) + P("M0 0H130L96 100H0Z", K) + "".join(P(f"M{150+i*12} 0h5l-34 100h-5Z", K) for i in range(3)) + fit("UX/UI", 14, 20, 84, 60, fill=W) + fit("DESIGN", 168, 24, 138, 54)
b, sil = box(320, 100, 66, f, R(0, 0, 66, 100, K) + "".join(R(10, 14 + i * 20, 46, 12, W, 6) for i in range(4)), R(0, 0, 320, 66, K) + fit("INTERFACES THAT ACTUALLY WORK", 16, 21, 288, 24, "P", W), yaw=-20, pitch=26)
S("gum", 400, 260, b, sil, x=-22, y=-52)

# Carton of pencils
def pencil(x, y, t, h=190, dark=False):
    s = R(-15, 0, 30, h, K if dark else W, 0, K, 5) + (P(f"M-5 0V{h}M5 0V{h}", s=W if dark else K, w=3)) + P("M-15 0L0-40L15 0Z", W, K, 5) + P("M-5.500-25L0-40L5.500-25Z", K, K, 4)
    return at(s, x, y, t)
a = "".join(pencil(*q) for q in [(92, 120, -13, 190), (252, 118, 14, 190, True), (134, 84, -7, 200, True), (214, 76, 7, 210), (172, 58, -1, 220), (112, 150, -10, 160, True), (238, 152, 10, 160), (192, 112, 3, 190, True), (152, 128, -3, 180)])
body = "M62 196Q170 262 282 196L256 420H88Z"
a += P(body, W) + clip(P(body), "".join(P(f"M{62+i*40-6} 180L{88+i*30.500-4} 420h15L{62+i*40+14} 180Z", K) for i in range(6))) + P(body, s=K, w=5)
a += E(171, 320, 82, 54, W, K, 5) + fit("COPY", 114, 290, 114, 34, arch=10) + fit("WRITING", 112, 328, 118, 22)
S("pencils", 340, 460, a, [body, "M62 196L40 92L66 70L106 60L150 10L190 8L238 34L282 62L306 90L282 196Z"])

# Sardines in order
fish = P("M-78 0C-50-26 20-26 54-4L84-22V22L54 4C20 26-50 26-78 0Z", W, K, 5) + C(-52, -4, 5, K) + P("M-32-16q10 16 0 32", s=K, w=4) + "".join(P(f"M{-14+i*18}-9q8 9 0 18", s=K, w=3.5) for i in range(4))
a = R(30, 96, 340, 250, K, 62) + R(44, 110, 312, 222, W, 50) + R(54, 120, 292, 202, K, 42)
a += "".join(at(fish, 148 + (i % 2) * 3, 150 + i * 36, 0, .92) for i in range(5)) + "".join(at(fish, 276 + (i % 2) * 3, 150 + i * 36, 0, .78) for i in range(5)) 
a += P("M44 100Q40 30 100 22H306Q362 30 358 100Q200 70 44 100Z", K, K, 5) + P("M58 84Q62 42 104 36H300Q340 42 344 84Q200 58 58 84Z", W) + fit("CONTENT STRATEGY", 92, 48, 218, 19, arch=4) + R(188, 84, 26, 26, W, 13, K, 6)
S("sardines", 400, 370, a, [rr(30, 96, 340, 250, 62), "M44 110Q40 30 100 22H306Q362 30 358 110Z"])

# Box of Brand: an open mouth
f = R(0, 0, 220, 300, W) + star(110, 176, 190, 74, 18) + C(110, 178, 78, W) + P("M44 168C60 120 92 128 110 142C128 128 160 120 176 168C170 240 50 240 44 168Z", K) + P("M62 166Q110 146 158 166L154 178Q110 162 66 178Z", W) + P("M78 216Q110 182 142 216Q110 236 78 216Z", W)
f += R(0, 0, 220, 76, K) + fit("BRAND", 14, 15, 192, 48, fill=W) + R(0, 262, 220, 38, K) + fit("VOICE", 62, 269, 96, 24, fill=W)
b, sil = box(220, 300, 70, f, R(0, 0, 70, 300, K) + "".join(R(12, 20 + i * 15, 46 if i % 4 else 30, 6, W) for i in range(18)), bars(0, 0, 220, 70, 8), yaw=26, pitch=18)
S("brand", 300, 400, b, sil, x=-60, y=-52)

# Thumb up
a = R(20, 150, 92, 168, K, 8) + fit("REAL", 0, 0, 136, 30, fill=W).replace("<path", '<path transform="translate(50 302) rotate(-90)"') + fit("PEOPLE", 0, 0, 136, 20, fill=W).replace("<path", '<path transform="translate(84 302) rotate(-90)"')
h = "M112 176C150 164 170 120 172 70C174 30 222 34 226 76C228 104 218 130 212 148H314C350 148 350 192 318 194C348 198 344 236 312 236C338 242 330 276 302 276C322 284 312 312 286 312H170C140 312 130 300 112 298Z"
a += P(h, W, K, 9) + P("M262 194H318M262 236H312M258 276H302", s=K, w=7) + P("M262 194q-14 4-10 20M262 236q-14 4-10 18M258 276q-12 3-8 16", s=K, w=7) + P("M186 74q2-18 14-18", s=K, w=5) + "".join(P(q, s=K, w=8) for q in ["M140 44L122 24", "M256 42L274 22", "M200 14V-8"])
S("thumb", 400, 370, a, [h, rr(20, 150, 92, 168, 8), "M116 18L200-12L280 18L240 90L160 90Z"], x=0, y=-34)

# Flip phone, a door on its screen
a = R(98, 40, 166, 204, K, 24) + R(114, 58, 134, 158, W, 10) + R(108, 238, 146, 26, W, 8, K, 5) + R(98, 256, 166, 200, K, 24) + R(246, 6, 14, 50, K, 6)
a += "".join(R(126 + i * 10, 84 - i * 5, 6, 6 + i * 5, K) for i in range(4)) + R(208, 70, 28, 15, W, 3, K, 4) + R(213, 75, 12, 5, K) + ajar(181, 146, 82)
a += "".join(R(118 + (i % 3) * 44, 300 + i // 3 * 35, 36, 23, W, 9) for i in range(12)) + R(156, 272, 50, 18, W, 9)
S("flip", 226, 490, a, [rr(98, 40, 166, 416, 24), rr(246, 6, 14, 50, 6)], x=68, y=-12)

# Book of matches
m = lambda x, h: R(x, 190 - h, 16, h + 40, W, 0, K, 4.500) + E(x + 8, 190 - h, 13, 17, K)
a = "".join(m(74 + i * 27, 70) for i in range(3)) + "".join(m(209 + i * 27, 70) for i in range(3)) + m(155, 92)
a += P("M163 24C196 60 204 84 196 108C190 128 138 128 131 104C124 78 146 72 163 24Z", K) + P("M165 66C178 84 180 94 176 104C172 112 152 112 150 100C148 88 158 86 165 66Z", W)
a += R(56, 190, 232, 210, K) + R(56, 352, 232, 48, W, 0, K, 5) + bars(66, 362, 212, 28, 24) + fit("€100,000", 72, 214, 200, 70, fill=W) + fit("FINES CAN REACH", 72, 300, 200, 26, "P", W)
S("matches", 344, 440, a, [rr(56, 190, 232, 210), rr(62, 100, 220, 110, 10), "M163 24C196 60 210 84 200 130H126C118 78 146 72 163 24Z"])

# Ice lolly in the shape of a phone
lolly = "M76 84A62 62 0 0 1 138 22H172C174 44 196 42 200 30C206 52 228 48 236 40Q262 60 262 90V350H76Z"
a = P("M146 350V440A23 23 0 0 0 192 440V350Z", W, K, 5) + P(lolly, K) + P("M92 128H246V318H92Z", W) + P("M92 250C110 230 126 268 146 250S184 232 204 250S234 262 246 246V318H92Z", K) + P("M110 74V60", s=W, w=9) + R(136, 62, 50, 9, W, 5) + C(169, 334, 9, W)
a += fit("MOBILE", 102, 142, 134, 44) + fit("FIRST", 102, 194, 134, 32) + P("M82 350v14a9 9 0 0 0 18 0v-14M226 350v32a10 10 0 0 0 20 0v-32", K)
S("lolly", 340, 490, a, [lolly, "M146 350V440A23 23 0 0 0 192 440V350Z", rr(80, 340, 22, 34, 9), rr(226, 340, 20, 52, 9)])

# Suitcase, its labels on it
a = R(142, 50, 110, 76, W, 18, K, 20) + R(142, 50, 110, 76, "none", 18, W, 7) + R(50, 106, 294, 232, K, 26) + P("M96 106V338M298 106V338", s=W, w=5) + R(58, 150, 26, 36, W, 4) + R(310, 150, 26, 36, W, 4) + R(72, 338, 44, 14, K, 5) + R(278, 338, 44, 14, K, 5)
a += at(R(-82, -36, 164, 72, W, 5) + R(-74, -28, 148, 56, "none", 2, K, 3) + fit("BERLIN", -62, -18, 124, 36), 196, 170, -7) + at(scallop(0, 0, 43, 16, fill=W) + C(0, 0, 33, K) + ajar(0, -3, 40, W, K), 148, 274) + at(E(0, 0, 50, 32, W) + E(0, 0, 42, 24, W, K, 3) + P("M-26 0H14M2-11L15 0L2 11", s=K, w=7), 238, 272, 12)
S("case", 354, 366, a, [rr(50, 106, 294, 232, 26), rr(132, 40, 130, 90, 20), rr(72, 330, 250, 22, 5)], x=20, y=14)

# Four everyday limitations: a full bag, broken glasses, a flat battery, a long day's coffee
bag = "M62 150H258L270 400H50Z"
a = E(112, 116, 24, 56, W, K, 5, -14) + P("M102 88l18 46M94 108l26 8", s=K, w=4) + P("M150 150C130 90 120 70 132 40C150 54 156 74 158 96C160 60 176 34 196 22C200 52 190 78 182 100C198 80 214 74 232 74C226 100 210 130 194 150Z", K) + P("M136 56q12 40 24 88M190 40q-14 50-18 104", s=W, w=4) + R(214, 78, 30, 90, W, 6, K, 5) + R(220, 62, 18, 20, K)
a += P(bag, W) + clip(P(bag), bars(40, 150, 240, 84, 9) + R(30, 322, 260, 90, K)) + P(bag, s=K, w=6) + fit("GROCERIES", 76, 256, 168, 44) + clip(P(bag), bars(40, 346, 240, 10, 1, W, True) + bars(40, 368, 240, 10, 1, W, True))
S("bag", 264, 430, a, [bag, "M84 160L80 76L132 36L196 20L244 62L250 160Z"], x=28)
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
a = R(122, 28, 78, 40, K, 8) + R(66, 58, 190, 340, W, 24, K, 9) + P("M138 104h46M161 81v46", s=K, w=11) + P("M138 372h46", s=K, w=11)
a += "".join(R(90, 148 + i * 50, 142, 38, K if i == 3 else W, 5, K, 5) for i in range(4)) + "".join(P(f"M{104+i*26} {186+r*50}l20-38", s=K, w=4) for r in range(3) for i in range(5))
S("battery", 230, 410, a, [rr(66, 58, 190, 340, 24), rr(122, 28, 78, 40, 8)], x=46, y=8)
a = P("M262 168H300Q344 172 336 214Q326 262 252 258", s=K, w=24) + P("M262 168H300Q344 172 336 214Q326 262 252 258", s=W, w=11) + P("M60 128H270L246 330Q240 346 222 346H108Q90 346 84 330Z", K, K, 7) + E(165, 128, 105, 26, K) + E(165, 132, 84, 15, W) + clip(E(165, 132, 84, 15), E(165, 140, 84, 15, K))
a += fit("LONG", 98, 190, 134, 50, fill=W, arch=-8) + fit("DAY", 110, 254, 110, 54, fill=W, arch=-8) + R(36, 352, 258, 18, K, 9) + "".join(P(f"M{q} 84q-16-18 0-34t0-34", s=K, w=9) for q in (122, 166, 210))
S("cup", 372, 400, a, ["M60 100H270L246 352H84Z", rr(36, 352, 258, 18, 9), rr(108, 12, 116, 100, 14), "M262 160H300Q350 168 344 214Q334 266 250 266Z"])

# Can that keeps
a = P("M70 74V376A112 34 0 0 0 294 376V74Z", W, K, 6) + clip(P("M70 74V376A112 34 0 0 0 294 376V74Z"), P("M60 120A122 34 0 0 0 304 120V300A122 34 0 0 1 60 300Z", K) + P("M60 318A122 34 0 0 0 304 318M60 334A122 34 0 0 0 304 334M60 350A122 34 0 0 0 304 350", s=K, w=5))
a += E(182, 74, 112, 34, W, K, 6) + E(182, 74, 94, 25, W, K, 4) + E(182, 66, 34, 11, W, K, 7) + E(182, 82, 10, 4, K) + fit("FUTURE", 92, 168, 180, 56, fill=W, arch=-16) + fit("PROOF", 92, 234, 180, 64, fill=W, arch=-16)
S("can", 364, 440, a, "M70 74A112 34 0 0 1 294 74V376A112 34 0 0 1 70 376Z", y=10)

# Tin robot
a = P("M150 396V440M220 396V440", s=K, w=24) + R(108, 436, 62, 30, K, 8) + R(200, 436, 62, 30, K, 8) + P("M98 270H56V330M272 270H314V226", s=K, w=20) + P("M38 356V338A18 18 0 0 1 74 338V356", s=K, w=12) + P("M296 200V218A18 18 0 0 0 332 218V200", s=K, w=12)
a += R(174, 26, 22, 44, K) + C(185, 24, 15, W, K, 6) + R(98, 64, 174, 148, W, 12, K, 7) + R(78, 112, 20, 48, K, 4) + R(272, 112, 20, 48, K, 4) + C(146, 122, 25, K) + C(224, 122, 25, K) + C(146, 122, 15, W) + C(224, 122, 15, W) + C(150, 124, 7, K) + C(228, 124, 7, K) + R(128, 168, 114, 26, W, 0, K, 5) + "".join(P(f"M{147+i*19} 168v26", s=K, w=5) for i in range(5)) + P("M128 181h114", s=K, w=4)
a += R(160, 212, 50, 16, K) + R(98, 226, 174, 172, K, 10)
for i in range(6):
    x, y = 120 + (i % 3) * 46, 250 + i // 3 * 66
    a += R(x, y, 36, 36, W, 4) + P(f"M{x+8} {y+19}l8 9 14-20", s=K, w=7)
S("robot", 370, 490, a, [rr(98, 64, 174, 334, 10), rr(78, 112, 214, 48, 4), rr(168, 10, 34, 60, 14), rr(108, 396, 154, 70, 8), rr(36, 258, 62, 102, 14), rr(272, 196, 62, 86, 14)])

# Letter, stamped
edge = "".join(P(f"M{20+i*40} 60h20l-30 260h-20Z", K) for i in range(12))
a = R(46, 76, 348, 232, W, 8) + clip(R(46, 76, 348, 232, r=8), edge) + R(64, 94, 312, 196, W, 2, K, 4) + P("M66 96L220 212L374 96", W, K, 7) + P("M66 288L176 180M374 288L264 180", s=K, w=6) + R(46, 76, 348, 232, "none", 8, K, 7)
a += scallop(220, 206, 46, 16) + C(220, 206, 36, W) + ajar(220, 203, 44)
S("letter", 384, 268, a, rr(46, 76, 348, 232, 8), x=28, y=58)

# Sweet
a = P("M96 110L20 46Q34 84 12 100Q34 118 10 142Q34 152 26 190ZM304 110L380 46Q366 84 388 100Q366 118 390 142Q366 152 374 190Z", W, K, 6) + P("M84 110L40 80M84 116L34 122M86 122L46 158M316 110L360 80M316 116L366 122M314 122L354 158", s=K, w=5)
a += E(200, 116, 118, 74, K) + clip(E(200, 116, 110, 66), "".join(P(f"M{i*44+20} 30Q{i*44+70} 116 {i*44+20} 210h20Q{i*44+90} 116 {i*44+40} 30Z", W) for i in range(7))) + R(108, 86, 184, 62, K, 8) + fit("ALT TEXT", 120, 98, 160, 38, fill=W)
S("sweet", 400, 240, a, [cc(200, 116, 118, 74), "M96 110L20 46L12 100L10 142L26 190ZM304 110L380 46L388 100L390 142L374 190Z"], y=-2)

# Bucket of keys
def key(x, y, t, k=1, dark=False, up=False):
    """A door key, its bow on top, or its teeth when up."""
    c, b = (K, W) if dark else (W, K)
    teeth = P("M-8 0H8V12H34V26H22V36H34V52H8V190H-8Z", c, K, 5)
    bow = P("M-8 24H8V44H16V54H8V190H-8V54H-16V44H-8Z", c, K, 5) + C(0, 0, 27, c, K, 5) + C(0, 0, 13, W, K, 5)
    return at(teeth if up else bow, x, y, t, k)
a = "".join(key(*q) for q in [(78, 70, -18, 1, True, True), (270, 84, 18, 1, False), (128, 38, -9, 1.1), (216, 24, 6, 1.1, True, True), (172, 66, 0, 1, True), (104, 118, -12, .9, True), (236, 122, 12, .9, True), (150, 118, -3, .9, False, True), (200, 124, 5, .9)])
body = "M48 176H298L264 430H82Z"
a += P(body, W) + clip(P(body), "".join(P(f"M{48+i*38.500} 176H{67+i*38.500}L{96+i*28} 430H{82+i*28}Z", K) for i in range(7))) + P(body, s=K, w=6) + P("M40 176q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0q13-22 26 0", W, K, 5)
a += R(82, 244, 184, 110, W, 0, K, 6) + fit("EVERYONE", 94, 258, 160, 42) + fit("NEEDS A WAY IN", 94, 312, 160, 26, "P")
S("keys", 346, 470, a, [body, "M40 180L66 66L96 62L112 14L150 8L200 20L262 30L300 70L306 180Z"])
print(len(os.listdir(OUT)), sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, "KB")
