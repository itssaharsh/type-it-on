"""Writes public/people/saharsh/clean.jpg and person.json from the try-on in the measuring shirt."""
import json, os, sys

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'lib'))
import fit  # noqa: E402

P = os.path.join(ROOT, 'public', 'people', 'saharsh')
# shoulders and hips (left, right), read once from the pose model on measured.jpg
LANDMARKS = [[434.5, 461.5], [212.9, 468.2], [383.5, 788.7], [260, 790.5]]
# the words on clothsy.jpg; "lines" holds their sizes and tops in inches
LINES = [{'t': 'Meet me where', 'size': 1.46, 'y': 1.6}, {'t': 'the music is loud', 'size': 1.46, 'y': 3.42},
         {'t': 'south pier, every Sunday', 'size': 0.77, 'y': 5}, {'t': 'at nine, bring a friend', 'size': 0.77, 'y': 6}]

im = cv2.imread(os.path.join(P, 'measured.jpg'))
pts, numbers, clean, _ = fit.fit_arrays(im, cv2.imread(os.path.join(P, 'mask.png'), cv2.IMREAD_GRAYSCALE))
with open(os.path.join(P, 'clean.jpg'), 'wb') as f:
    f.write(fit.jpeg(clean))
person = {
    'id': 'saharsh', 'name': 'Saharsh', 'size': 'L', 'photo': [im.shape[1], im.shape[0]],
    'before': 'before.jpg', 'measured': 'measured.jpg', 'clean': 'clean.jpg', 'mask': 'mask.png',
    'clothsy': {'image': 'clothsy.jpg', 'design': {'text': '\n'.join(x['t'] for x in LINES), 'ink': '#111111',
                                                  'face': 'archivo', 'scale': 1, 'dx': 0, 'dy': 0, 'lines': LINES}},
    'landmarks': LANDMARKS,
    'map': {'cols': 33, 'rows': 41, 'pts': np.round(pts, 2).tolist()},
    'fit': numbers,
    'tryonSeconds': 15.13,
    'agreed': {'adult': True, 'keep90days': True, 'training': True, 'at': '2026-12-24'},
}
with open(os.path.join(P, 'person.json'), 'w') as f:
    json.dump(person, f, separators=(',', ':'))
print(numbers)
