"""The measuring shirt without its white paper: flat.py lib/measuring-shirt.png public/people/flat.png"""
import sys
import cv2, numpy as np
# The outline it was drawn with, 1200 units wide.
OUT = [('M', 486, 120), ('Q', 600, 215, 714, 120), ('L', 850, 160), ('Q', 905, 180, 935, 240), ('L', 1085, 470), ('L', 945, 555), ('L', 920, 500), ('L', 920, 1010), ('Q', 600, 1030, 280, 1010), ('L', 280, 500), ('L', 255, 555), ('L', 115, 470), ('L', 265, 240), ('Q', 295, 180, 350, 160), ('L', 486, 120)]
pts = []
for c, *v in OUT:
    if c == 'Q':
        a, b, e = np.array(pts[-1]), np.array(v[:2]), np.array(v[2:]); pts += [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * e) for t in np.linspace(0, 1, 24)[1:]]
    else:
        pts.append(tuple(v))
im = cv2.imread(sys.argv[1]); h, w = im.shape[:2]; k = w / 1200; m = np.zeros((h * 4, w * 4), np.uint8)
cv2.fillPoly(m, [np.round(np.array(pts) * k * 4).astype(np.int32)], 255)
cv2.imwrite(sys.argv[2], np.dstack([im, cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)]), [cv2.IMWRITE_PNG_COMPRESSION, 9])
