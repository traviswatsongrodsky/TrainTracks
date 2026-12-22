"""Retouch the town in the rendered views: house colours, grass, trees, siding grain and haze.

The day, dusk and night renders line up pixel for pixel, so every mask is found on the day view
and applied to all three; tree texture comes from the hillside of the same view, so it is lit correctly.
Run it once on untouched renders:  python3 scripts/retouch_town.py IN_DIR OUT_DIR
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

X0, Y0, X1, Y1 = 1440, 790, 2880, 930   # the town, in pixels of the 2880 x 1520 view
Z = 3.958                               # points below were read off a 3.958x enlargement, 480 px per row


def at(row, x, y):
    return x / Z + 480 * row, y / Z + 10


# Multipliers on the pale walls. Each house lists one seed per visible wall.
SHINGLE, NAVY, SAGE, BARN, BUTTER, SLATE, BRICK = (
    (.74, .70, .66), (.60, .67, .77), (.76, .82, .74), (.70, .47, .43), (.98, .93, .80), (.72, .78, .84), (.76, .60, .54))
HOUSES = [
    (SHINGLE, [(0, 700, 290), (0, 920, 290), (0, 1130, 310)]),
    (NAVY, [(0, 1000, 420)]),
    (BUTTER, [(0, 1440, 440)]),
    (BARN, [(0, 1790, 400)]),
    (SAGE, [(0, 1540, 300)]),
    (SHINGLE, [(1, 730, 320), (1, 790, 330)]),
    (SLATE, [(1, 140, 380), (1, 240, 385)]),
    (NAVY, [(1, 940, 270), (1, 1060, 280)]),
    (BARN, [(1, 870, 300)]),
    (BRICK, [(1, 1170, 350), (1, 1300, 335)]),
    (SHINGLE, [(1, 1420, 310), (1, 1650, 310)]),
    (BUTTER, [(1, 800, 240)]),
    (SLATE, [(1, 1080, 370)]),
    (SAGE, [(1, 320, 235)]),
    (BARN, [(2, 200, 390), (2, 270, 390)]),
    (SHINGLE, [(2, 520, 320), (2, 600, 320)]),
    (SLATE, [(2, 690, 320), (2, 810, 310)]),
    (BRICK, [(2, 890, 340), (2, 960, 330)]),
    (NAVY, [(2, 1030, 340), (2, 1180, 330)]),
    (BUTTER, [(2, 1290, 355), (2, 1460, 340)]),
    (SAGE, [(2, 205, 205), (2, 240, 205)]),
    (SHINGLE, [(2, 150, 280)]),
    (SHINGLE, [(2, 1590, 380)]),
]
# Bare sand that becomes grass; the tide line by the marina stays sandy.
LAWNS = [[(1, 520, 385), (1, 840, 310), (1, 1020, 325), (1, 1150, 420), (1, 540, 412)],
         [(1, 1740, 290), (1, 1835, 285), (1, 1835, 390), (1, 1560, 372)],
         [(2, 85, 340), (2, 330, 345), (2, 900, 360), (2, 1640, 400), (2, 1640, 425), (2, 85, 408)],
         [(2, 1760, 335), (2, 1900, 335), (2, 1900, 415), (2, 1760, 415)]]
# Trees: row, x, y of the foot, crown width, all in enlargement units.
TREES = [(0, 1290, 295, 90), (0, 1440, 275, 70), (0, 1640, 270, 70),
         (1, 25, 215, 90), (1, 265, 215, 80), (1, 700, 195, 70), (1, 850, 345, 85),
         (1, 780, 250, 60), (1, 905, 365, 65), (1, 960, 345, 55), (1, 1010, 370, 80), (1, 800, 402, 60),
         (1, 1335, 345, 60), (1, 1250, 215, 80), (1, 1420, 225, 60), (1, 1780, 345, 100), (1, 1850, 335, 80),
         (2, 35, 335, 80), (2, 180, 330, 65), (2, 310, 345, 60), (2, 420, 260, 80), (2, 500, 360, 65), 
         (2, 760, 275, 70), (2, 870, 385, 75), (2, 990, 300, 60), (2, 1000, 400, 70), (2, 1240, 385, 80), (2, 1210, 270, 60), (2, 1545, 400, 70),
         (2, 700, 390, 60), (2, 1640, 270, 80), (2, 1800, 390, 110), (2, 1870, 385, 80)]


def soft(mask, r):
    return np.asarray(Image.fromarray((np.clip(mask, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float) / 255


def wall_mask(day, seeds):
    out = np.zeros(day.size[::-1], bool)
    base = np.asarray(day).astype(int)
    for s in seeds:
        p = tuple(int(round(v)) for v in at(*s))
        im = day.copy()
        ImageDraw.floodfill(im, p, (255, 0, 255), thresh=30)
        hit = (np.asarray(im).astype(int) != base).any(2)
        n = int(hit.sum())
        if 12 < n < 2600:
            out |= hit
        else:
            print('seed skipped', s, n)
    return out


def main(src, dst):
    views = {n: Image.open(f'{src}/scene-{n}.webp').convert('RGBA') for n in ('day', 'dusk', 'night')}
    box = (X0, Y0, X1, Y1)
    day = views['day'].crop(box).convert('RGB')
    d = np.asarray(day, float)
    H, W = d.shape[:2]
    rng = np.random.default_rng(7)

    tint = np.ones((H, W, 3))
    for colour, seeds in HOUSES:
        m = soft(wall_mask(day, seeds), .5)[..., None]
        tint *= 1 - m + m * np.array(colour)

    lawn = Image.new('L', (W, H))
    for poly in LAWNS:
        ImageDraw.Draw(lawn).polygon([at(*p) for p in poly], fill=255)
    warm = d[..., 0] - d[..., 2]
    lawn = soft((np.asarray(lawn) > 0) & (warm > 8) & (warm < 75) & (d[..., 0] > 130), .8)

    # Siding and shingle grain: fine noise, stretched along the courses.
    g = Image.fromarray(rng.integers(0, 256, (H, W // 3), 'uint8')).resize((W, H), Image.BILINEAR)
    grain = (np.asarray(g, float) / 255 - .5)[..., None]
    built = soft((np.abs(d.max(2) - d.min(2)) < 70) & (d[..., 1] <= d.max(2) - 1) & (np.arange(H)[:, None] < 112), .6)[..., None]

    crowns = []
    for t in sorted(TREES, key=lambda t: t[2]):
        cx, foot = at(*t[:3])
        w = t[3] / Z * 1.05
        S = 6
        n, x0, y0 = int(w * 1.6) + 4, int(cx - w * .8) - 2, int(foot - w * 1.15) - 2
        m = Image.new('L', (n * S, n * S))
        dr = ImageDraw.Draw(m)
        # an uneven dome of three or four masses on a flat foot, edged with small leaf clumps
        lobes = [(rng.uniform(-.34, .34), rng.uniform(.30, .62), rng.uniform(.20, .30)) for _ in range(4)] + [(0, .55, .30)]
        for lx, ly, lr in lobes:
            for _ in range(70):
                a, q = rng.uniform(0, 2 * np.pi), rng.uniform(0, 1) ** .5
                px, py = cx - x0 + (lx + np.cos(a) * q * lr) * w, foot - y0 - max(ly + np.sin(a) * q * lr, .05) * w
                r = w * rng.uniform(.02, .07)
                dr.ellipse([(px - r) * S, (py - r) * S, (px + r) * S, (py + r) * S], fill=255)
        m = np.asarray(m.resize((n, n), Image.BOX), float) / 255
        yy = (np.arange(n) - (foot - y0 - w)) / w
        crowns.append((x0, y0, n, m, 1.38 - .72 * np.clip(yy, 0, 1), int(rng.integers(0, 330)), int(rng.integers(0, 14))))

    for name, im in views.items():
        a = np.asarray(im.crop(box), float).copy()
        c, al = a[..., :3], a[..., 3] / 255
        lit = (c.min(2) > 150) & (c[..., 0] > c[..., 2] + 15) if name != 'day' else np.zeros((H, W), bool)
        keep = soft(lit, .6)[..., None]
        src_c = c.copy()
        c = c * (tint * (1 - keep) + keep)
        k = lawn[..., None]
        c = c * (1 - k + k * np.array([.52, .59, .50])) * (1 + k * grain * .18)
        c *= 1 + built * grain * .09 * (1 - keep)
        # Hillside of this same view, well inside the woods, is the foliage texture.
        hill = np.asarray(im.crop((1000, 832, 1420, 900)).convert('RGB'), float)
        for x, y, n, m, shade, u, v in crowns:
            xa, ya, xb, yb = max(x, 0), max(y, 0), min(x + n, W), min(y + n, H)
            mm = m[ya - y:yb - y, xa - x:xb - x]
            tex = hill[v:v + n, u:u + n][ya - y:yb - y, xa - x:xb - x]
            sh = shade[ya - y:yb - y, None, None]
            # only where there is already land
            q = (mm * (al[ya:yb, xa:xb] > .9))[..., None] * .96
            c[ya:yb, xa:xb] = c[ya:yb, xa:xb] * (1 - q) + tex * sh * q
        air = {'day': (176, 192, 212), 'dusk': (104, 88, 104), 'night': (14, 20, 34)}[name]
        far = np.clip((118 - np.arange(H)) / 90, 0, 1)[:, None, None] * {'day': .17, 'dusk': .14, 'night': .10}[name]
        far = far * np.clip((np.arange(W) - 0) / 260, 0, 1)[None, :, None] * (1 - keep)
        c = c * (1 - far) + np.array(air) * far
        # below the shore everything is boats, bridge and poles: leave it exactly as rendered
        low = np.clip((118 - np.arange(H)) / 5, 0, 1)[:, None, None]
        a[..., :3] = c * low + src_c * (1 - low)
        full = np.asarray(im).copy()
        full[Y0:Y1, X0:X1] = np.clip(a + .5, 0, 255).astype('uint8')
        Image.fromarray(full, 'RGBA').save(f'{dst}/scene-{name}.webp', quality=88, alpha_quality=100, method=6)


main(*sys.argv[1:3])
