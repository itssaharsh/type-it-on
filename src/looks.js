// "Surprise us": looks that somebody with taste put together. wear goes along the line of people, again and again.
import { INKS } from "./type.js";
const { tomato, blue, green, plum, black } = INKS;
export const LOOKS = [
  { pattern: "bandhani", ink: plum, cloth: "white", place: "all", wear: ["kurta", "tshirt", "nehru", "hoodie"] },
  { pattern: "ajrakh", ink: blue, cloth: "white", place: "all", wear: ["shirt", "kurta", "denim", "oversized"] },
  { pattern: "blooms", ink: tomato, cloth: "sand", place: "all", wear: ["shirt", "oversized", "kurta", "bomber"] },
  { pattern: "spiral", ink: blue, cloth: "white", place: "all", wear: ["tshirt", "hoodie", "oversized", "denim"] },
  { pattern: "number", ink: green, cloth: "white", place: "back", wear: ["tshirt", "polo", "hoodie", "bomber"] },
  { pattern: "leopard", ink: black, cloth: "sand", place: "all", wear: ["shirt", "bomber", "hoodie", "kurta"] },
  { pattern: "clouds", ink: blue, cloth: "night", place: "all", wear: ["hoodie", "tshirt", "denim", "oversized"] },
  { pattern: "waves", ink: blue, cloth: "white", place: "hem", wear: ["kurta", "tshirt", "shirt", "hoodie"] },
  { pattern: "madras", ink: green, cloth: "white", place: "all", wear: ["shirt", "nehru", "kurta", "polo"] },
  { pattern: "crest", ink: plum, cloth: "sand", place: "chest", wear: ["polo", "hoodie", "oversized", "denim"] },
  { pattern: "bolts", ink: tomato, cloth: "night", place: "all", wear: ["bomber", "tshirt", "hoodie", "shirt"] },
  { pattern: "paisley", ink: tomato, cloth: "white", place: "all", wear: ["nehru", "shirt", "kurta", "tshirt"] },
  { pattern: "checker", ink: black, cloth: "white", place: "sleeve", wear: ["hoodie", "oversized", "polo", "tshirt"] },
  { pattern: "ikat", ink: plum, cloth: "sand", place: "all", wear: ["kurta", "denim", "nehru", "shirt"] },
];
/** What everybody wears when the page opens; Clothsy has drawn this one too (scripts/check.mjs). */
export const OPENING = { text: "Sorry we’re late", face: "iron", ink: tomato, cloth: "white", pattern: "booti", place: "all" };
export const LINES = [OPENING.text, "Not with them", "Here for the cake", "Bride side only", "Goa gang 2027", "Who paid for this"];
