#!/bin/bash
# bash scripts/people.sh: makes public/people from people/. There, before.png is the person, measured.jpg is Clothsy's try-on in the measuring shirt and clothsy.jpg its try-on in the finished words. What is missing is left out on the page too.
# people/who.txt says who, one a line: id:Name:size:piece. The first four are on the first screen, the others one tap away.
set -e
cd "$(dirname "$0")/.."
while IFS=: read -r id name size wear; do
  if [ -f people/$id/clothsy.jpg ]; then echo '{"design":{"text":"Sorry we’re late","ink":"#d3190f","face":"iron"}}' > people/$id/clothsy.json; fi
  node scripts/cut.mjs $id < /dev/null
  python3 scripts/make_person.py $id $name $size $wear
  if [ -f people/$id/measured.jpg ]; then node scripts/cut.mjs $id < /dev/null; fi   # clean.jpg is there only now
done < people/who.txt
node -e 'const fs = require("fs"), ids = fs.readFileSync("people/who.txt", "utf8").trim().split("\n").map((l) => l.split(":")[0]); fs.writeFileSync("public/people/all.json", JSON.stringify(ids.map((id) => JSON.parse(fs.readFileSync(`public/people/${id}/person.json`)))) + "\n")'
if [ -f people/joey/measured.jpg ]; then python3 scripts/empty_shirt.py public/people/joey public/people/empty.png; fi
