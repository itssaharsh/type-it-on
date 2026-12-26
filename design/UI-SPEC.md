# Type It On: the look (working file)

**In one line.** Your group stands waist-deep in a heap of iron-on letters. You type; letters jump out of the heap and press themselves onto every chest at once. Pick another colour and the whole world is that colour.

Picked from three block-outs (design/concepts): a sunny wall with a washing line, a screen-printing carousel, and this heap. The heap won: read in five seconds, funny, the people are large, the ink colour owns the page, and it works on a phone as it is.

## World
- Units: 1 unit = 100 CSS px at z = 0. Camera at (0, y, D), looking along -z, 20 degrees high, D = H/200/tan(10 deg). y up. The people stand at z = -0.35. Letters behind them z -3.2 to -1.2, in front z 0.2 to 2.2. Back wall z = -3.4.
- One light from the upper left, warm white, soft shadows; a weak sky light. No tone mapping: photos stay true.
- Material: flocked felt, the kind on old club shirts: matte, soft edge, a slight sheen at grazing angles, no glitter, no plastic.
- Everything is made of letters and people. No icons, cards, gradients, glass, glow.

## Colour
One ink owns the page: wall, letters, words on the shirts, buttons. White for shirts, headings and labels.
Tomato #d3190f (start), blue #1735c4, green #0d6b45, plum #8a1456, black #1b1b20. Dark of an ink = color-mix(in oklab, var(--ink) 55%, black).
A new ink spreads from the place that was pressed, letter by letter.

## Letters
Headings and shirts: Caprasimo, roman, tight (-.022em), sentence case in headings, capitals on shirts. Two other faces for shirts: Block (Archivo 900), Tall (Sofia Sans Extra Condensed 900). Small text: Archivo 600, never under 14 px.
Logo: "Type It On" with a blinking cursor bar, alone at the top left.

## Parts
- The woven label: white, 3 px corners, a dashed stitch in the ink colour at its left end, a soft shadow in the dark of the ink. It carries the one thing to do at each stop.
- Buttons: ink colour on white, or dark of the ink on the ink field; 3 px corners; press goes down 2 px. Focus: 3 px white ring with a dark line outside it. Touch size 44 px or more.

## Motion
Springs only (stiffness 260, damping 24 for people; letters fly on arcs of 320 ms). A person gives a little when a letter lands. Letters taken away tumble into the heap and stay there. With reduced motion: no flights, no tumbling, letters are simply there.

## Words
Plain and funny, 40 words a stop at most. First person plural. Never "seamless", "AI-powered", "elevate". Pictures of people in our shirts say "AI-generated try-on" near them, in small text. Page foot and README: "Sample pictures made with AI."

## Stops
1. **What should our shirts say?** Four sample people and one empty shirt that asks "You?". The label holds the words; try "Not with them", "Here for the cake".
2. **Pick a colour. Everything follows.** The same words as tall as a person; inks and faces.
3. **One try-on each.** The measuring shirt with its marks; move over the flat shirt and the same spot follows on the chest.
4. **Then Clothsy checks us.** Our picture and Clothsy's own picture of the same words, with the measured difference.
5. **Who wears what?** Names, sizes, order list, print file, link for the group.
