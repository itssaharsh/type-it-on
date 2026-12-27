#!/bin/bash
# bash scripts/people.sh: makes public/people from people/. There, ID/before.png is the person and ID/PIECE/measured.jpg is Clothsy's try-on in lib/measure/PIECE.png. What is missing is left out on the page too.
# people/who.txt says who, one a line: id:Name:size:piece. The first four are on the first screen, the others one tap away.
set -e
cd "$(dirname "$0")/.."
while IFS=: read -r id name size wear; do
  for at in $id $(cd people && ls -d $id/*/ 2> /dev/null); do node scripts/cut.mjs ${at%/} < /dev/null; done
  ${PY:-python3} scripts/make_person.py $id $name $size $wear
  for at in people/$id/*/clean.jpg; do if [ -f $at ]; then at=${at#people/}; node scripts/cut.mjs ${at%/clean.jpg} < /dev/null; fi; done   # clean.jpg is there only now
done < people/who.txt
node -e 'const fs = require("fs"), ids = fs.readFileSync("people/who.txt", "utf8").trim().split("\n").map((l) => l.split(":")[0]); fs.writeFileSync("public/people/all.json", JSON.stringify(ids.map((id) => JSON.parse(fs.readFileSync(`public/people/${id}/person.json`)))) + "\n")'
