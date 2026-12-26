"""The shirt of a dressed person without the person: for everybody who has not sent a photo. Usage: empty_shirt.py public/people/ID public/people/empty.png"""
import json, sys
import cv2, numpy as np

src, out = sys.argv[1:3]
S = 2
im = cv2.imread(src.replace('public/', '') + '/clean.jpg'); m = cv2.imread(src + '/mask.png', 0); p = json.load(open(src + '/person.json'))
h, w = m.shape
im = cv2.resize(im, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC); m = cv2.resize(m, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC)
n, lab, st, _ = cv2.connectedComponentsWithStats((m > 127).astype(np.uint8))
m = (lab == 1 + st[1:, 4].argmax()).astype(np.float32)
sh, hip = [sum(q[1] for q in p['landmarks'][i:i + 2]) / 2 * S for i in (0, 2)]
m[int(hip + .128 * (hip - sh)):] = 0   # the trousers are white too: the shirt ends at its hem
# A smooth outline: the mask comes from a small model and its edge is wavy.
for s in (9, 6, 4):
    m = (cv2.GaussianBlur(m, (0, 0), s) > .5).astype(np.float32)
m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
# Cloth colour out to the edge, so no skin or street stays in the rim.
keep = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))); f = im.astype(np.float32); acc = f * keep[..., None]; wt = keep.copy()
for s in (3, 6, 12, 24, 48):
    b = cv2.GaussianBlur(f * keep[..., None], (0, 0), s); k = cv2.GaussianBlur(keep, (0, 0), s); fill = b / np.maximum(k, 1e-4)[..., None]; need = (wt < .5) & (k > .02); acc[need] = fill[need]; wt[need] = 1
soft = cv2.GaussianBlur(keep, (0, 0), 3)[..., None]; col = f * soft + acc * (1 - soft)
# The inside of the back of the collar, seen over the front edge.
(lx, ly), (rx, ry) = p['landmarks'][0], p['landmarks'][1]
cx = p['map']['pts'][16][0] * S
xs = np.arange(m.shape[1]); top = np.array([np.argmax(m[:, x] > .5) if (m[:, x] > .5).any() else 10**6 for x in xs]).astype(float)
half = int(.24 * abs(lx - rx) * S); zone = (xs > cx - 2.2 * half) & (xs < cx + 2.2 * half); L = (xs > cx - 2.2 * half) & (xs < cx); Rr = (xs >= cx) & (xs < cx + 2.2 * half)
a, b = xs[L][top[L].argmin()], xs[Rr][top[Rr].argmin()]; ya, yb = top[a], top[b]
hole = np.zeros_like(m)
for x in range(a, b + 1):
    t = (x - a) / (b - a); y0 = ya + (yb - ya) * t + 4 * t * (1 - t) * .16 * (b - a) * .5; hole[int(round(y0)):int(top[x]) + 3, x] = 1
hole = np.clip(hole - m, 0, 1); yy = np.mgrid[0:m.shape[0], 0:m.shape[1]][0].astype(np.float32); base = np.median(f[keep > 0], axis=0)
near = cv2.GaussianBlur(m, (0, 0), 10); shade = np.clip(.80 - .30 * near, .5, .85)[..., None]; inner = base * shade; band = cv2.GaussianBlur(hole, (0, 0), .8)
alpha = np.clip(cv2.GaussianBlur(np.maximum(m, hole), (0, 0), 1.1), 0, 1); mm = cv2.GaussianBlur(m, (0, 0), .9)[..., None]; rgb = col * mm + inner * (1 - mm)
o = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8); o = cv2.resize(o, (w, h), interpolation=cv2.INTER_AREA)
cv2.imwrite(out, o, [cv2.IMWRITE_PNG_COMPRESSION, 9]); cv2.imwrite(out.replace('.png', '-mask.png'), cv2.resize((mm[..., 0] * 255).astype(np.uint8), (w, h), interpolation=cv2.INTER_AREA))
print(a, b, ya, yb, w, h)
json.dump({'landmarks': p['landmarks'], 'photo': [w, h], 'map': p['map']}, open(out.replace('.png', '.json'), 'w'), separators=(',', ':'))
