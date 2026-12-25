"""Cuts the real Morpho wings out of the museum photo and grades them to ToU purple.
Photo: Naturalis Biodiversity Center, RMNH.INS.1104006, public domain (CC0).
Get it: https://medialib.naturalis.nl/file/id/RMNH.INS.1104006_Morpho/format/master
Writes src/wings/{color,surface,normal}.jpg and src/wings/outline.json. Needs numpy, scipy, Pillow.  Usage: python3 src/wings.py photo.jpg"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(__file__), 'wings'); os.makedirs(OUT, exist_ok=True)
photo = Image.open(sys.argv[1]).convert('RGB'); K = photo.width / 1500          # coordinates below are on a 1500 px wide copy
BOX, W, H = (205, 60, 725, 920), 1240, 2048                                       # the left pair of wings
S = W / (BOX[2] - BOX[0])
img = photo.resize((W, H), Image.LANCZOS, box=tuple(v * K for v in BOX))
a = np.array(img, float) / 255; R, G, B = a[..., 0], a[..., 1], a[..., 2]   # views, so the dust fix below reaches them
for sx, sy, sr in [(620, 516, 8), (621, 693, 8), (549, 757, 7), (542, 752, 6), (592, 423, 6), (613, 700, 5), (671, 484, 5)]:   # dust on the specimen: cover with clean wing from next to it
    x, y, q = int((sx - BOX[0]) * S), int((sy - BOX[1]) * S), int(sr * S); m = np.hypot(*np.mgrid[-q:q, -q:q]) / q; m = np.clip((1 - m) * 3, 0, 1)[..., None]
    a[y - q:y + q, x - q:x + q] = a[y - q:y + q, x - q:x + q] * (1 - m) + a[y - q + int(5 * S):y + q + int(5 * S), x - q - int(15 * S):x + q - int(15 * S)] * m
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
    q = nd.gaussian_filter1d(np.array(path, float), 2.2, axis=0, mode='wrap')
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[q, q[:1]], axis=0).T))]; t = np.linspace(0, s[-1], int(s[-1] / 7), endpoint=False)
    c = np.r_[q, q[:1]]; return mask, np.c_[np.interp(t, s, c[:, 0]), np.interp(t, s, c[:, 1])].round(2).tolist()
fore, fo = outline(fore); hind, ho = outline(hind)
json.dump({'size': [W, H], 'scale': S, 'box': BOX, 'fore': fo, 'hind': ho}, open(OUT + '/outline.json', 'w'))
used = fore | hind

# ---- grade ----
lum = .3 * R + .59 * G + .11 * B
blue = smooth(.0, .17, nd.gaussian_filter(B - R, 1.1))                            # where the shimmering scales are
cyan = nd.gaussian_filter(np.clip(G - R, 0, 1), 6)                                 # the brighter heart of each wing
warm = smooth(.12, .3, nd.gaussian_filter(R - G, 1.5)) * smooth(.4, .55, R)        # the small red marks
def ramp(x, stops):
    xs = [s[0] for s in stops]; cs = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops]) / 255
    return np.stack([np.interp(x, xs, cs[:, c]) for c in range(3)], -1)
detail = lum - nd.gaussian_filter(lum, 14)
tone = np.clip(.40 + (nd.gaussian_filter(lum, 14) - .42) * .9 + detail * 1.1 + smooth(.03, .24, cyan) * .26, 0, 1)
violet = ramp(tone, [(0, '#150548'), (.22, '#2a0b86'), (.42, '#4013b1'), (.6, '#5f2ee0'), (.78, '#8a63fb'), (1, '#dccffc')])
velvet = ramp(np.clip(lum * 1.12 + detail * .6, 0, 1), [(0, '#0e0430'), (.2, '#1f0a5e'), (.38, '#3a1796'), (.55, '#7a58d6'), (.75, '#c9b6fb'), (1, '#f8f4ff')])
c = velvet * (1 - blue[..., None]) + violet * blue[..., None]
c = c * (1 - warm[..., None]) + np.array([145, 108, 239]) / 255 * warm[..., None] * (.6 + .6 * lum[..., None])
rim = 1 - np.maximum(*[smooth(3, 15, nd.distance_transform_edt(m)) for m in (fore, hind)])   # pale scales on the rim look like chips on a white page, so the rim stays dark
rim *= smooth(.3, .55, lum) * (1 - blue)
c = c * (1 - rim[..., None]) + np.array([42, 14, 120]) / 255 * rim[..., None]
near = nd.distance_transform_edt(~nd.binary_erosion(used, iterations=4), return_distances=False, return_indices=True)
bleed = lambda x: x[near[0], near[1]]                                             # colours run past the rim so no background shows
Image.fromarray((bleed(np.clip(c, 0, 1)) * 255).astype('uint8')).save(OUT + '/color.jpg', quality=84)
mask = bleed(blue * (1 - smooth(.6, .8, lum)))
rough, metal = .78 - .38 * mask, .55 * mask                                        # glTF: green = roughness, blue = metalness
Image.fromarray((np.stack([mask * 0 + 1, rough, metal], -1) * 255).astype('uint8')).resize((W // 2, H // 2)).save(OUT + '/surface.jpg', quality=85)
veins = np.maximum(nd.gaussian_filter(lum, 11) - nd.gaussian_filter(lum, 2.6) - .03, 0) * blue   # only the real veins stand out, not single scales
h = bleed(veins * 26 + nd.gaussian_filter(detail, 1.2) * .5)
nx, ny = -nd.sobel(h, 1) / 8, nd.sobel(h, 0) / 8; nz = 1 / np.sqrt(nx ** 2 + ny ** 2 + 1)
Image.fromarray(((np.stack([nx * nz, ny * nz, nz], -1) * .5 + .5) * 255).clip(0, 255).astype('uint8')).resize((W // 2, H // 2), Image.LANCZOS).save(OUT + '/normal.jpg', quality=84, subsampling=0)
