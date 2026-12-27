"""python scripts/make_person.py raj Raj L denim: reads the measuring try-on people/raj/measured.jpg after scripts/cut.mjs.
Writes people/raj/clean.jpg (the shirt without its marks) and public/people/raj/person.json. Then cut.mjs once more, for clean.jpg.
Without a try-on yet, the person stands on the page in their own clothes."""
import json, os, sys

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'lib'))
import fit  # noqa: E402

who, name, size, wear = sys.argv[1:5]
src, out = os.path.join(ROOT, 'people', who), os.path.join(ROOT, 'public/people', who)
person = {'id': who, 'name': name, 'size': size, 'wear': wear, 'sample': True, 'before': 'before.jpg', 'cutBefore': 'cut-before.png', 'landmarks': json.load(open(src + '/look.json'))['landmarks']}
im = cv2.imread(src + '/measured.jpg')
if im is None:
    with open(out + '/person.json', 'w') as f:
        json.dump(person, f, separators=(',', ':'))
    sys.exit(print(who, 'in their own clothes'))
pts, numbers, clean, _ = fit.fit_arrays(im, cv2.imread(out + '/mask.png', cv2.IMREAD_GRAYSCALE))
with open(src + '/clean.jpg', 'wb') as f:
    f.write(fit.jpeg(clean))
person |= {
    'photo': [im.shape[1], im.shape[0]], 'measured': 'measured.jpg', 'clean': 'clean.jpg', 'mask': 'mask.png', 'cut': 'cut.png', 'cutMeasured': 'cut-measured.png',
    'map': {'cols': 33, 'rows': 41, 'pts': np.round(pts, 2).tolist()}, 'fit': numbers,
}
if os.path.exists(src + '/clothsy.json'):   # Clothsy's own picture of the finished words: the design it got, and how far apart the two sit
    person['clothsy'] = {'image': 'clothsy.jpg', 'cut': 'cut-clothsy.png', **json.load(open(src + '/clothsy.json'))}
with open(out + '/person.json', 'w') as f:
    json.dump(person, f, separators=(',', ':'))
print(who, numbers)
