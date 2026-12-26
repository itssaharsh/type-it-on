"""Writes people/saharsh/clean.jpg and public/people/saharsh/person.json from the try-on in the measuring shirt."""
import json, os, sys

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'lib'))
import fit  # noqa: E402

def at(name):
    """The photos as they came lie in people/, what the page shows in public/people/."""
    return os.path.join(ROOT, 'people' if name.endswith('.jpg') else 'public/people', 'saharsh', name)


# shoulders and hips (left, right), read once from the pose model on measured.jpg
LANDMARKS = [[434.5, 461.5], [212.9, 468.2], [383.5, 788.7], [260, 790.5]]
# the words on clothsy.jpg; "lines" holds their sizes and tops in inches
LINES = [{'t': 'Meet me where', 'size': 1.46, 'y': 1.6}, {'t': 'the music is loud', 'size': 1.46, 'y': 3.42},
         {'t': 'south pier, every Sunday', 'size': 0.77, 'y': 5}, {'t': 'at nine, bring a friend', 'size': 0.77, 'y': 6}]

im = cv2.imread(at('measured.jpg'))
pts, numbers, clean, _ = fit.fit_arrays(im, cv2.imread(at('mask.png'), cv2.IMREAD_GRAYSCALE))
with open(at('clean.jpg'), 'wb') as f:
    f.write(fit.jpeg(clean))
person = {
    'id': 'saharsh', 'name': 'Saharsh', 'size': 'L', 'photo': [im.shape[1], im.shape[0]],
    'before': 'before.jpg', 'measured': 'measured.jpg', 'clean': 'clean.jpg', 'mask': 'mask.png',
    'cut': 'cut.png', 'cutBefore': 'cut-before.png', 'cutMeasured': 'cut-measured.png',
    'clothsy': {'image': 'clothsy.jpg', 'cut': 'cut-clothsy.png', 'sheet': 'check.png', 'apart': {'x': -1, 'y': 9, 'same': 0.715, 'mm': 15.4}, 'read': {'of': 63, 'ours': 63, 'theirs': 62}, 'design': {'text': '\n'.join(x['t'] for x in LINES), 'ink': '#111111',
                                                  'face': 'archivo', 'scale': 1, 'dx': 0, 'dy': 0, 'lines': LINES}},
    'landmarks': LANDMARKS,
    'map': {'cols': 33, 'rows': 41, 'pts': np.round(pts, 2).tolist()},
    'fit': numbers,
    'tryonSeconds': 15.13,
    'agreed': {'adult': True, 'keep90days': True, 'training': True, 'at': '2026-12-24'},
}
with open(at('person.json'), 'w') as f:
    json.dump(person, f, separators=(',', ':'))
print(numbers)
