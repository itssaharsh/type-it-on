# Type It On: contract between the parts (working file, not for judges; delete before the repository opens)

**Product.** You type the words for your group's shirt and see them on everyone at once, each person in their own photo. For the person who orders the shirts for a club, a team or an office trip.
**Event.** HackTheFashion Global'26. Four equal marks: how deeply the Clothsy try-on API is used, design, impact, idea.

## How it works
1. Each adult gives one photo and agrees personally. One Clothsy try-on puts them in our measuring shirt: white, 80 small marks, no two alike (lib/measuring-shirt.png, 1600 x 1600, 1 inch = 42.667 px, front 20 inches wide, print area 12 x 15 inches, its top at y = 333.33 px, its centre at x = 800).
2. We match the marks back to the drawing: that gives the map from cloth to photo. We take the marks off.
3. Every word, colour and size after that is drawn through the map in the browser, on everyone at once.
4. The chosen design goes to Clothsy once per person as a check, shown beside ours with the measured difference.
5. Sizes, order list, print file.

## A person: public/people/<id>/person.json, and the same object in the browser for a new person
{ "id":"saharsh", "name":"Saharsh", "size":"L", "photo":[546,1344],
  "before":"before.jpg", "measured":"measured.jpg", "clean":"clean.jpg", "mask":"mask.png", "clothsy":{"image":"clothsy.jpg","design":{...}},
  "landmarks":[[x,y] left shoulder, right shoulder, left hip, right hip],
  "map":{"cols":33,"rows":41,"pts":[[x,y], ...1353, row by row, photo pixels]},
  "fit":{"points":113,"inPrintArea":83,"heldOutPx":0.73},
  "tryonSeconds":15.13, "agreed":{"adult":true,"keep90days":true,"training":true,"at":"2026-12-24"} }

## A design
{ "text":"MEET ME WHERE\nTHE MUSIC IS LOUD", "ink":"#rrggbb", "face":"archivo", "scale":1, "dx":0, "dy":0 }   // dx, dy in inches; the print area is 12 x 15 inches

## HTTP
- POST /api/tryon  {person: dataURL jpeg, garment: "measuring" | dataURL png, title?, agreed:{adult,keep90days,training: all true, at: ISO time}} -> 202 {id}. 403 without all three agreements.
- GET /api/tryon?id=... -> {status:"pending"} | {status:"failed",message} | {status:"success",image: dataURL}. The image comes through our server, byte for byte.
- POST /api/fit  {image: dataURL (try-on in the measuring shirt), mask: dataURL png (white = shirt), landmarks:[4 points]} -> {map, fit, clean: dataURL jpeg}. 422 {code:"FEW_POINTS", fit} under 60 points in the print area or held-out error over 2 px.
- GET /api/open -> {open: boolean}: whether visitors' own photos can be sent now.
- Errors are {error: a sentence a visitor can act on, code}.

## Rules
Key: CLOTHSY_API_KEY, server only, never printed. The server keeps no photo. No live try-on without the lead's word: 13 credits are left. Plain JavaScript modules, node --test, python unittest, no framework. Small code.
