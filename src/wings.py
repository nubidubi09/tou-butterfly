"""Takes the wing shape of a real Morpho from a museum photo, smooths it and paints it as a clean cartoon wing in ToU purple.
Photo: Naturalis Biodiversity Center, RMNH.INS.1104006, public domain (CC0).
Get it: https://medialib.naturalis.nl/file/id/RMNH.INS.1104006_Morpho/format/master
Writes src/wings/color.png and src/wings/outline.json. Needs numpy, scipy, Pillow.  Usage: python3 src/wings.py photo.jpg"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(__file__), 'wings'); os.makedirs(OUT, exist_ok=True)
photo = Image.open(sys.argv[1]).convert('RGB'); K = photo.width / 1500          # coordinates below are on a 1500 px wide copy
BOX, W, H = (205, 60, 725, 920), 1240, 2048                                       # the left pair of wings
S = W / (BOX[2] - BOX[0])
img = photo.resize((W, H), Image.LANCZOS, box=tuple(v * K for v in BOX))
smooth = lambda lo, hi, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - lo) / (hi - lo), 0, 1))
to = lambda pts: [((x - BOX[0]) * S, (y - BOX[1]) * S) for x, y in pts]
def poly(pts): m = Image.new('L', (W, H)); ImageDraw.Draw(m).polygon(to(pts), fill=1); return np.asarray(m, bool)

# ---- cut out: the background is a flat light grey, slightly blue ----
soft = np.asarray(img.filter(ImageFilter.GaussianBlur(1.2)), float) / 255
grey = (soft.min(2) > .42) & (abs(soft[..., 2] - soft[..., 0] - .025) < .05) & (abs(soft[..., 1] - soft[..., 0]) < .025)
lab, n = nd.label(grey); edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[-300:, -1]])) - {0}
wing = nd.binary_opening(nd.binary_fill_holes(~np.isin(lab, list(edge))), iterations=3)
SEAM = [(388, 488), (420, 484), (450, 480.5), (500, 478.5), (550, 478.5), (600, 481), (650, 484), (681, 489)]
fore = wing & poly([(200, 50), (735, 50), (722, 448), (719, 470), (700, 481)] + SEAM[::-1] + [(360, 489), (200, 489)])
lift = [(x, y - 13) for x, y in SEAM]                                             # the hindwing carries on a little underneath
hind = wing & poly([(200, 488), (372, 490)] + lift + [(700, 490), (716, 512), (713, 545), (709.5, 590), (707, 625), (704, 652), (700, 674), (720, 690), (720, 930), (200, 930)])
def outline(mask):
    lab, n = nd.label(mask); mask = lab == 1 + np.argmax(nd.sum(mask, lab, range(1, n + 1)))
    mask = nd.gaussian_filter(mask.astype(float), 1.5) > .5
    p = np.pad(mask, 1); y, x = np.argwhere(p)[0]; start = (y, x); path, d = [], 0      # walk around the border
    ring = [(0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1)]
    while True:
        path.append((x - 1, y - 1))
        for i in range(8):
            k = (d + 6 + i) % 8; ny, nx = y + ring[k][0], x + ring[k][1]
            if p[ny, nx]: y, x, d = ny, nx, k; break
        if (y, x) == start or len(path) > 40000: break
    q = nd.gaussian_filter1d(np.array(path, float), 62, axis=0, mode='wrap')      # rounds off the ragged natural rim
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[q, q[:1]], axis=0).T))]; t = np.linspace(0, s[-1], int(s[-1] / 15), endpoint=False)
    c = np.r_[q, q[:1]]; return np.c_[np.interp(t, s, c[:, 0]), np.interp(t, s, c[:, 1])].round(2).tolist()
fo, ho = outline(fore), outline(hind)
json.dump({'size': [W, H], 'scale': S, 'box': BOX, 'fore': fo, 'hind': ho}, open(OUT + '/outline.json', 'w'))


# ---- paint ----
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
yy, xx = np.mgrid[:H, :W]; px, py = xx / S + BOX[0], yy / S + BOX[1]
def over(base, color, alpha): return base * (1 - alpha[..., None]) + hexa(color) * alpha[..., None]
def paint(shape, root, reach, glow, veins, first, last, count):
    m = Image.new('L', (W, H)); ImageDraw.Draw(m).polygon([tuple(p) for p in shape], fill=1); m = np.asarray(m, bool)
    deep = (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) / S                                      # distance from the rim, negative outside
    r = np.hypot(px - root[0], py - root[1]) / reach
    c = np.ones((H, W, 3)) * hexa('#4013b1')
    c = over(c, '#6f3eea', .75 * np.exp(-(((px - glow[0]) / glow[2]) ** 2 + ((py - glow[1]) / glow[3]) ** 2)))   # soft light in the middle
    for end, bend in veins:                                                                                       # a few slim veins
        t = np.linspace(0, 1, 60)[:, None]; p0, p2 = np.array(root, float), np.array(end, float); p1 = (p0 + p2) / 2 + bend
        line = (1 - t) ** 2 * p0 + 2 * t * (1 - t) * p1 + t ** 2 * p2; d = np.full((H, W), 1e9)
        for k in range(59):
            q, v = line[k], line[k + 1] - line[k]; f = np.clip(((px - q[0]) * v[0] + (py - q[1]) * v[1]) / (v @ v), 0, 1)
            d = np.minimum(d, np.hypot(px - q[0] - v[0] * f, py - q[1] - v[1] * f) + 2.2 * (k + f) / 59)
        c = over(c, '#9a78fb', .6 * (1 - smooth(2.6, 3.4, d)))
    width = lambda r: 6 + 64 * smooth(.4, .95, r)
    band = width(r)                                                                                               # dark border, widest at the outer rim
    c = over(c, '#220b5b', 1 - smooth(-.5, .5, nd.gaussian_filter(deep - band, 16)))
    pts = np.array(shape) / S + BOX[:2]; i, j = [np.argmin(np.hypot(*(pts - q).T)) for q in (first, last)]
    n = len(pts); steps = (j - i) % n if (j - i) % n < n / 2 else -((i - j) % n)
    GX, GY = nd.gaussian_filter(deep, 12, order=(0, 1)), nd.gaussian_filter(deep, 12, order=(1, 0))
    for k in range(count):                                                                                        # one row of dots, each inside the border
        u = k / (count - 1); x, y = pts[int(round(i + steps * u)) % n]
        a, b = int(np.clip((y - BOX[1]) * S, 0, H - 1)), int(np.clip((x - BOX[0]) * S, 0, W - 1)); l = np.hypot(GX[a, b], GY[a, b]) + 1e-9
        wide = width(np.hypot(x - root[0], y - root[1]) / reach); x, y = x + GX[a, b] / l * wide * .5, y + GY[a, b] / l * wide * .5; size = wide * (.2 - .04 * u)
        c = over(c, '#f8f4ff', 1 - smooth(-.6, .6, np.hypot(px - x, py - y) - size))
    return m, c
fm, fc = paint(fo, (708, 462), 560, (560, 370, 150, 120), [((452, 262), (0, 22)), ((398, 358), (0, 6)), ((392, 440), (0, -8))], (207, 150), (322, 445), 5)
hm, hc = paint(ho, (706, 500), 460, (585, 610, 110, 130), [((432, 572), (0, -14)), ((462, 700), (8, -6)), ((568, 790), (12, 0))], (305, 580), (500, 895), 5)
c = np.where(fm[..., None], fc, hc); used = fm | hm
near = nd.distance_transform_edt(~nd.binary_erosion(used, iterations=2), return_distances=False, return_indices=True)
c = c[near[0], near[1]]                                                                                           # colour runs past the rim so no background shows
Image.fromarray((c.clip(0, 1) * 255).round().astype('uint8')).save(OUT + '/color.png', optimize=True)
