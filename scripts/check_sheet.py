"""The words of the saved Clothsy check as a transparent sheet, 12 x 15 inches at 100 px: both pictures at stop 4 were made from it. Usage: check_sheet.py public/people/ID"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

p = json.load(open(sys.argv[1] + '/person.json'))['clothsy']['design']
im = Image.new('RGBA', (1200, 1500), (17, 17, 17, 0)); d = ImageDraw.Draw(im)
for l in p['lines']:
    d.text((600, l['y'] * 100), l['t'], font=ImageFont.truetype('LiberationSans-Bold.ttf', l['size'] * 100), anchor='ms', fill=(17, 17, 17, 255))
im.save(sys.argv[2], optimize=True)
