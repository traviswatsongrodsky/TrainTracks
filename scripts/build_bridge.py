"""Cut the lift span out of the rendered view, so scene life (life.js) can raise a 3D one in its place.

Reads   img/scene-{day,dusk,night}.webp (2880 x 1520, drawn on a 1440 x 760 stage)
Writes  img/open-{day,dusk,night}.webp  the piece of each view around the channel, with the span gone
        img/mask-front.webp             what stands in front of a boat or the raised span
Run it again whenever the scene renders change:  python3 scripts/build_bridge.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

IMG = Path(__file__).resolve().parent.parent / 'img'
BOX = (1060, 455, 1260, 575)  # stage units; life.js holds the same numbers
K = 2                         # scene pixels per stage unit
SS = 4                        # polygon supersampling


def poly(size, k, *shapes):
    """Antialiased coverage (0..1) of polygons given in stage units."""
    im = Image.new('L', (size[0] * SS, size[1] * SS))
    d = ImageDraw.Draw(im)
    for s in shapes:
        d.polygon([(x * k * SS, y * k * SS) for x, y in s], fill=255)
    return np.asarray(im.resize(size, Image.BOX), float) / 255


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def line(x0, y0, x1, y1, w):
    n = np.hypot(x1 - x0, y1 - y0)
    a, b = -(y1 - y0) / n * w / 2, (x1 - x0) / n * w / 2
    return [(x0 + a, y0 + b), (x1 + a, y1 + b), (x1 - a, y1 - b), (x0 - a, y0 - b)]


# the lift span as rendered: both girders with their counterweights, and all that shows between them
LEAF = [
    [(1083.4, 475), (1101, 476), (1102.5, 472), (1106, 469), (1111, 470), (1113.6, 473), (1117, 481), (1120.5, 488),
     (1125, 492.8), (1130, 495), (1147, 499), (1194.3, 508), (1194.3, 527.5), (1165, 520.5), (1145, 515.5), (1130, 513),
     (1110, 509.5), (1100, 503.5), (1100, 499.5), (1096, 497.5), (1083.4, 495.5)],
    [(1134.4, 475), (1147, 476), (1149, 471.5), (1152, 469.6), (1157, 469.8), (1161, 473), (1165.5, 473.5), (1166.2, 482),
     (1168.5, 487), (1172, 492), (1178, 494.8), (1212.6, 501), (1252.2, 508.8), (1252.2, 517.5), (1194, 505.8), (1194, 509), (1147, 499.6),
     (1147, 497.2), (1134.4, 495.2)],
]
# fixed things standing in front of it: catenary poles, and the fixed span from its first stiffener on
KEEP = [rect(1107.9, 460, 1110.2, 512), rect(1106, 508, 1110.6, 575), rect(1161.9, 464.6, 1164.4, 519.6),
        rect(1233.9, 471, 1236.6, 526),
        [(1194.2, 506.4), (1252.4, 516.8), (1252.4, 560), (1194.2, 560)], [(1251.7, 505.8), (1262, 506.5), (1262, 560), (1251.7, 560)]]


def open_view(sky):
    im = Image.open(IMG / f'scene-{sky}.webp').convert('RGBA')
    a = np.asarray(im.crop([v * K for v in BOX]), float)
    h, w = a.shape[:2]
    at = lambda *s: poly((w, h), K, *[[(x - BOX[0], y - BOX[1]) for x, y in p] for p in s])[..., None]
    px = lambda x, y: (int((x - BOX[0]) * K), int((y - BOX[1]) * K))
    pick = lambda x0, y0, x1, y1: np.median(a[px(0, y0)[1]:px(0, y1)[1], px(x0, 0)[0]:px(x1, 0)[0]].reshape(-1, 4), 0)

    # open water, row by row from the clear stretch right of the house
    x0, x1 = px(1214, 0)[0], px(1231, 0)[0]
    rows = np.median(a[:, x0:x1], 1)
    lo, hi = px(0, 473)[1], px(0, 499)[1]
    rows[:lo] = rows[lo]
    rows[hi:] = rows[hi]
    soft = np.pad(rows, ((6, 6), (0, 0)), 'edge')
    rows = np.stack([np.convolve(soft[:, i], np.ones(13) / 13, 'valid') for i in range(4)], 1)
    out = np.repeat(rows[:, None], w, 1)

    def put(color, *shape):
        nonlocal out
        m = at(*shape)
        c = np.array(color, float)
        out = out * (1 - m) + c * m

    dark = pick(1125, 516, 1140, 522)
    cap = pick(1088, 514.5, 1098, 515.5)
    deck = pick(1070, 494.5, 1080, 495.5)
    edge = pick(1072, 501.5, 1086, 503)
    # operator's house, carried down to the pier
    hx0, hx1, wall = px(1171.2, 0)[0], px(1212.4, 0)[0], px(0, 499.5)[1]
    left = pick(1177, 485, 1180, 487.5)
    right = pick(1192, 497, 1200, 498.5)
    house = at(rect(1171.2, 486, 1212.4, 510))
    face = np.repeat(np.where(np.arange(w)[:, None] < px(1181, 0)[0], left, right)[None], h, 0)
    known = a.copy()
    ys = np.arange(h)[:, None, None]
    out = out * (1 - house) + np.where(ys < wall, face, face * [.92, .92, .92, 1]) * house
    # pier top and face, then the end of the approach deck
    put(cap * [.86, .86, .86, 1], [(1097, 507.4), (1236, 507.4), (1240, 512), (1090, 512)])
    put(dark, rect(1100, 512, 1262, 548))
    put(deck, [(1080, 494), (1131, 493), (1149, 499.2), (1096, 499.2)])
    put(edge, rect(1096, 499.2, 1149, 507.6))

    m = np.clip(at(*LEAF) - at(*KEEP), 0, 1)
    # mix premultiplied, so see-through water does not pick up a rim
    pa, pb = known.copy(), out.copy()
    pa[..., :3] *= pa[..., 3:] / 255
    pb[..., :3] *= pb[..., 3:] / 255
    r = pa * (1 - m) + pb * m
    r[..., :3] = r[..., :3] / np.maximum(r[..., 3:], 1e-3) * 255
    Image.fromarray(r.clip(0, 255).round().astype('uint8'), 'RGBA').save(IMG / f'open-{sky}.webp', lossless=True, exact=True)


def front():
    im = Image.open(IMG / 'scene-day.webp').convert('RGBA')
    size = (2160, 1140)
    alpha = np.asarray(im.getchannel('A').resize(size, Image.LANCZOS), float) / 255
    solid = np.clip((alpha - .45) / .45, 0, 1)
    # everything seaward of the far shore: poles, wires, the railway itself
    near = [(-2, 500), (470, 502), (640, 505), (850, 512), (1010, 521), (1060, 535.5), (1080, 545), (1100, 549), (1181, 549), (1181, 527),
            (1194.2, 527), (1194.2, 506.4), (1251.7, 516.8), (1251.7, 505.8), (1300, 476.5), (1442, 476.5), (1442, 762), (-2, 762)]
    k = 1.5
    m = solid * poly(size, k, near)
    yacht = rect(1315.5, 477, 1326.2, 493.2), rect(1329.2, 477, 1348.5, 493.2)
    m *= 1 - poly(size, k, *yacht)
    # single items in front of the span or the channel
    m = np.maximum(m, poly(size, k, rect(1107.9, 460, 1110.2, 512), rect(1106, 508, 1110.6, 640), rect(1161.9, 464.6, 1164.4, 519.6),
                           rect(1233.9, 471, 1236.6, 526), rect(1242.6, 463, 1244.4, 508), rect(1326.3, 470.5, 1329, 516), rect(1354.6, 480, 1357.4, 520),
                           line(1110, 528.7, 1146, 537.2, 1.1), line(1110, 551.8, 1139, 536.4, 1.1), rect(1144, 537.3, 1181, 548.8)))
    out = np.zeros((*size[::-1], 4), 'uint8')
    out[..., 3] = (m * 255).round()
    Image.fromarray(out, 'RGBA').save(IMG / 'mask-front.webp', quality=60, method=6)


for s in ('day', 'dusk', 'night'):
    open_view(s)
front()
