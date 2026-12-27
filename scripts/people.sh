#!/bin/bash
# bash scripts/people.sh: makes public/people from people/. There, before.png is the person, measured.jpg is Clothsy's try-on in the measuring shirt and clothsy.jpg its try-on in the finished words. What is missing is left out on the page too.
set -e
cd "$(dirname "$0")/.."
for who in raj:Raj:L joey:Joey:M harsh:Harsh:XL jem:Jem:M; do
  IFS=: read -r id name size <<< "$who"
  if [ -f people/$id/clothsy.jpg ]; then echo '{"design":{"text":"Sorry we’re late","ink":"#d3190f","face":"iron"}}' > people/$id/clothsy.json; fi
  node scripts/cut.mjs $id
  python3 scripts/make_person.py $id $name $size
  if [ -f people/$id/measured.jpg ]; then node scripts/cut.mjs $id; fi   # clean.jpg is there only now
done
if [ -f people/joey/measured.jpg ]; then python3 scripts/empty_shirt.py public/people/joey public/people/empty.png; fi
