"""python scripts/make_person.py raj Raj L denim: writes public/people/raj/person.json, after scripts/cut.mjs.
For every people/raj/PIECE/measured.jpg, Clothsy's try-on in lib/measure/PIECE.png: people/raj/PIECE/clean.jpg (the piece without its marks; cut.mjs once more for that) and maps.json and parts.png for the page.
Without one the person stands on the page in their own clothes, with the piece pegged on."""
import json, os, sys

import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'lib'))
import fit  # noqa: E402

who, name, size, wear = sys.argv[1:5]
src, out = os.path.join(ROOT, 'people', who), os.path.join(ROOT, 'public/people', who)
person = {'id': who, 'name': name, 'size': size, 'wear': wear, 'sample': True, 'before': 'before.jpg', 'cutBefore': 'cut-before.png', 'landmarks': json.load(open(src + '/look.json'))['landmarks']}
for piece in fit.GARMENTS:
    a, b = os.path.join(src, piece), os.path.join(out, piece)
    if not os.path.exists(a + '/measured.jpg'):
        continue
    im = cv2.imread(a + '/measured.jpg')
    try:
        maps, parts, numbers, clean = fit.fit_garment(im, cv2.imread(b + '/mask.png', cv2.IMREAD_GRAYSCALE), piece, cv2.imread(src + '/before.png'))
    except fit.FitError as e:                # then the piece stays on its pegs
        print(who, piece, e.code, e.fit)
        continue
    with open(a + '/clean.jpg', 'wb') as f:
        f.write(fit.jpeg(clean))
    cv2.imwrite(b + '/parts.png', parts)
    json.dump({p: {**m, 'pts': np.round(m['pts'], 1).tolist()} for p, m in maps.items()}, open(b + '/maps.json', 'w'), separators=(',', ':'))
    person.setdefault('worn', {})[piece] = {'landmarks': json.load(open(a + '/look.json'))['landmarks'], 'points': numbers['points'], 'heldOutPx': numbers['heldOutPx']}
    if os.path.exists(a + '/seconds'):       # how long Clothsy took
        person['worn'][piece]['seconds'] = float(open(a + '/seconds').read())
    print(who, piece, numbers)
with open(out + '/person.json', 'w') as f:
    json.dump(person, f, separators=(',', ':'))
