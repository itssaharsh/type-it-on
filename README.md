# Type It On

![One photo; the try-on by Clothsy in our marked T-shirt; the same shirt without the marks; then two designs, live](docs/steps.jpg)

**For the one person who orders the shirts for a team, a club or a family function, and for the shop that prints them.** Everybody in the group wears something else: a kurta, a hoodie, a denim jacket, a T-shirt. Type the words, pick a cloth design, and see it on all of them at once, live. Then collect the sizes and hand the order list and the print file to any print shop.

**Try it: https://type-it-on-papizosnv7.vercel.app** (no sign-in). Made for HackTheFashion Global'26, track Try-On Commerce, with the Clothsy AI try-on API.

## One try-on, then every design

A Clothsy try-on takes about 19 seconds and one credit (13 timed runs: twelve took 15 to 21 seconds, one took 51). Ten ideas on six people would be 60 of them, and nobody waits for that while arguing about a joke.

So our try-on does not ask for a design. It asks Clothsy to put the person into our own measuring clothes: a white T-shirt, kurta or hoodie, or a denim jacket over a white T-shirt, covered with small marks, no two alike. In Clothsy's picture we find the marks again. They tell where every inch of the cloth went, through every fold. We take them off and keep the map. From then on every word, colour and design is drawn on that picture in the browser, at once, with no further call. Ten ideas on six people: 6 try-ons.

The four people on the page were dressed this way: Jem's T-shirt and Joey's kurta took 19 seconds each, Harsh's hoodie 51. Raj's jacket took two calls and 39 seconds, first the marked T-shirt, then the jacket over it. The page and the film show Clothsy's own recorded answers for these photos, with the waiting time cut; the seconds on screen are the measured ones.

```
photo  ->  Clothsy puts on the marked piece  ->  the marks become a map, and come off  ->  any design, live
                    one call a piece                                                          as fast as you type
```

For the finished clothes Clothsy can be asked once more. We did that for Jem's T-shirt: the page puts Clothsy's picture beside our print, with a line to slide. The words sit within 13 mm of each other on the cloth.

| Step | Where | What it uses |
|---|---|---|
| Is there exactly one person, facing us, seen well? | browser | MediaPipe pose and segmentation; the photo stays on the device |
| Try-on in the marked piece | server, `api/tryon.js` | Clothsy `/images` and `/tryons`, polling, an idempotency key, so that a retry is never paid twice |
| Find the marks, make the map, take the marks off | server, `api/fit.py`, `lib/fit.py` | the photo from before the try-on (what changed is the garment), SIFT matches, optical flow, a thin plate spline, OpenCV |
| Draw the design on the clothes in the picture | browser, `src/worn.js` | WebGL, three.js |
| Clothsy's own picture of the finished clothes | `scripts/check.mjs` | Clothsy again; correlation of the two prints |

The measuring clothes are ours too: cut flat, sewn and hung by a cloth solver (`scripts/measure.sh`, pictures in `lib/measure`).

## What you can do on the page

![Four people, one design on four different pieces of clothing](docs/page.jpg)

- Type, and the letters land on everybody. Hindi and emoji work.
- 25 cloth designs, all drawn by us, in five places: all over, chest, back, sleeve, edge. Your own picture or a drawing works as well.
- Nine pieces of clothing. Press a name and give that person another one.
- Add yourself with a photo. When the fitting room is open, Clothsy dresses you in a T-shirt, a kurta or a hoodie; when it is closed or Clothsy does not answer, the clothes are pegged on you, and the page says so.
- Names, sizes, an order list (CSV), a print file with outlines for each piece, a picture for the group chat, and a link that holds the design and never the people.

Whoever has a Clothsy try-on wears the design in that picture. For everybody else, and for the pieces and the back that no try-on shows, our own 3D clothes hang on pegs in front of them. The page never calls those a try-on.

## Run it

You need Node 22 and Python 3.12 or newer. A Clothsy key is needed only for new photos; everything else works without one.

```
npm ci
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm run dev
```

Open http://localhost:8477. The first build fetches two MediaPipe models (26 MB).

For new photos, copy `.env.example` to `.env` and fill it in; on a host, set the same names there. The key never reaches the browser.

| Name | Meaning |
|---|---|
| `CLOTHSY_API_KEY` | your key |
| `LIVE` | `on` lets visitors send photos, anything else keeps the fitting room closed |
| `RESERVE` | below this many credits the room closes; 3 keeps the last two back |
| `PER_DAY` | try-ons a day for all visitors together, 5 if it is not set |
| `PASS` | whoever sends this in the header `x-pass` may still go in; leave it empty in public |

One try-on for each browser and `PER_DAY` a day in all; `lib/clothsy.js` counts them in Vercel's runtime cache.

On Vercel, also set `VERCEL_SUPPORT_LARGE_FUNCTIONS=1`, because OpenCV makes the Python function large.

Tests: `npm test`. The whole way of a visitor, against a stand-in for Clothsy that costs nothing: `npm run build && node scripts/e2e.mjs`.

## People and photos

- The people on the page are sample pictures made with AI. Every picture you export says so inside the file, and also when it shows an AI-generated try-on.
- Before a photo is sent, the person in it ticks three things: they are an adult and it is them, Clothsy keeps the photo for 90 days, and Clothsy may train on it.
- Our server passes the photo on to Clothsy and keeps no copy. In your browser it stays until you remove it. Whoever says no to Clothsy, or gets no answer from it, gets the clothes pegged on in the browser. So that everybody gets one try-on, a cookie and our server remember its number for 14 days; only a paid one counts.

## Whose work is in here

The code and the cloth designs are ours, under the MIT licence (`LICENSE`). The sample pictures were made with Google AI and are here for this demo only.

Built on: the Clothsy AI try-on API, three.js (MIT), MediaPipe Tasks Vision and its models (Apache 2.0), Rapier (Apache 2.0), OpenCV (Apache 2.0), NumPy (BSD). Fonts under the SIL Open Font License: Caprasimo, Archivo, Sofia Sans Extra Condensed.
