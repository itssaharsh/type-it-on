# Type It On

A group types the words for its shirts and sees them on everybody at once, while typing.

You add one photo per person. Clothsy dresses each of them once. From then on every word, colour and letter shape is drawn in the browser, on all of them, at no further cost. When the group agrees, Clothsy makes its own picture of the finished shirt on each person, and the page measures how far the two pictures are apart. Then you collect sizes and take the order list and the print file to any print shop.

Made for HackTheFashion Global'26, track Try-On Commerce.

## Why it needs only one try-on

A try-on takes about 17 seconds and one credit. Ten ideas on six people would be 60 of them, and nobody waits for that while arguing about a joke.

So the first try-on does not show a design. It puts each person in our measuring shirt: white, with 80 small marks, no two alike. We find the marks again in Clothsy's picture. That tells us where every inch of cloth went, through every fold, and becomes a map from the flat shirt to the photo. We take the marks off and draw your words through the map.

| Step | Where | What it uses |
|---|---|---|
| Is there exactly one person, facing us, seen well? | browser | MediaPipe pose and segmentation; the photo stays on the device |
| First try-on, in the measuring shirt | server | Clothsy `/images`, `/tryons`, polling, with an idempotency key so a retry is never paid twice |
| Find the marks, build the map, take the marks off | server, Python | SIFT matches, a thin plate spline, OpenCV |
| Draw the words on everybody | browser | WebGL, three.js |
| Final try-on, in the finished shirt | server | Clothsy again, one per person |
| Measure the difference | browser | correlation of the two prints, in millimetres of cloth |

## Run it

You need Node 22 and Python 3.12 or newer. A Clothsy key is needed only for new photos; everything else works without one.

```
npm ci
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm run dev
```

Open http://localhost:8477. The first build fetches two MediaPipe models (26 MB).

For new photos, set these on the server. The key never reaches the browser.

| Name | Meaning |
|---|---|
| `CLOTHSY_API_KEY` | your key |
| `LIVE` | `on` lets visitors send photos, anything else keeps the fitting room closed |
| `RESERVE` | credits kept back; below this number the room closes |
| `PASS` | whoever sends this in the header `x-pass` may still go in |

On Vercel, also set `VERCEL_SUPPORT_LARGE_FUNCTIONS=1`, because OpenCV makes the Python function large.

Tests: `npm test`. The whole way of a visitor, against a stand-in for Clothsy that costs nothing: `npm run build && node scripts/e2e.mjs`.

## People and photos

- Sample pictures made with AI. Every picture of a shirt on somebody is an AI-generated try-on, and every picture you export says so inside the file.
- Before a photo is sent, the person in it ticks three things: they are an adult and it is them, Clothsy keeps the photo for 90 days, and Clothsy may train on it.
- Our server passes the photo on and keeps no copy. In your browser it stays until you remove it.

## Whose work is in here

Clothsy AI try-on API. three.js (MIT), MediaPipe Tasks Vision and its models (Apache 2.0), Rapier (Apache 2.0), OpenCV (Apache 2.0), NumPy (BSD). Fonts under the SIL Open Font License: Caprasimo, Archivo, Sofia Sans Extra Condensed.
