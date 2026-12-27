// The last stop, "Who wears what?": a card under everybody's piece on the rope, and the files to order from.
import { SIZES, piles, isOver, pieceOf, orderCsv } from "./order.js";
import { PIECES, hashOf } from "./look.js";
import { withAiLabel } from "./label.js";

export const parseNames = (text) =>
  String(text).split(/[\n\r,;\t]+/).map((s) => [...s.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "").replace(/\s+/g, " ").trim()].slice(0, 60).join("")).filter(Boolean);

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const list = (all) => (all.length > 1 ? all.slice(0, -1).join(", ") + " and " + all.at(-1) : all[0]);

export function countLine(people, wear) {
  if (!people.length) return "No names yet. Who is in?";
  const line = list(piles(people, wear).map(({ piece, people: { length: n }, sizes }) => {
    const name = PIECES[piece].replace(/^(?!T-|Nehru)./, (c) => c.toLowerCase()), s = n === 1 ? "" : "s";
    return (WORDS[n] ?? n) + " " + name + s + (isOver(piece) ? (n === 1 ? " over a T-shirt" : " over T-shirts") : "") + (sizes.length ? " (" + sizes.map(([z, k]) => (k > 1 ? k + " " : "") + z).join(", ") + ")" : "");
  }));
  let ask = people.filter((p) => !SIZES.includes(p.size)).map((p) => p.name);
  if (ask.length > 4) ask = [...ask.slice(0, 3), ask.length - 3 + " more"];
  return line[0].toUpperCase() + line.slice(1) + "." + (ask.length ? " Ask " + list(ask) + " for a size." : "");
}

export function fileBase(group, text) {
  const clean = (s) => [...String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")].slice(0, 40).join("").replace(/^-+|-+$/g, "");
  return clean(group) || clean(text) || "our-clothes";
}

const make = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

function save(data, type, name) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  make("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

let views = 0;

/** people: [{ id, name, size, number }]; look: the state of look.js. onPeople(list), onWear(id, piece), onGroup(name) tell of changes.
 *  files(progress): the print file as a Blob, progress(done, all); picture(): { canvas, tryOn }, tryOn when somebody in it was dressed by Clothsy. */
export function orderView(el, { people, look, group = "", onPeople, onWear, onGroup, files, picture }) {
  const uid = "order" + ++views;
  const rows = new Map(), removed = [];

  const title = make("h2", { id: uid, textContent: "Who wears what?" });
  const groupBox = make("input", { type: "text", maxLength: 60, placeholder: "name your group", autocomplete: "off" });
  const ul = make("ul", { className: "ov-people" });
  const addBox = make("input", { type: "text", id: uid + "-add", autocomplete: "off", enterKeyHint: "next", placeholder: "Add a name" });
  const addForm = make("form", { className: "ov-add label" },
    make("label", { htmlFor: addBox.id, className: "ov-hidden", textContent: "Add a name, or paste a list" }), addBox,
    make("button", { textContent: "Add" }));
  const undoText = make("span"), undo = make("button", { type: "button", textContent: "Undo" });
  const undoBar = make("p", { className: "ov-undo", hidden: true }, undoText, undo);
  const said = make("p", { className: "ov-hidden", role: "status" });
  const count = make("p", { className: "ov-count", role: "status" });
  const note = make("p", { className: "ov-note", role: "status" });

  const button = (textContent, work, busy) => {
    const b = make("button", { type: "button", textContent });
    b.onclick = async () => {
      if (b.ariaDisabled === "true" || b.ariaBusy === "true") return;
      b.ariaBusy = "true";
      note.textContent = busy ?? "";
      try {
        if (busy) await new Promise((r) => setTimeout(r, 50)); // lets the waiting words show first
        note.textContent = (await work((done, all) => {
          b.style.setProperty("--done", done / all);
          b.textContent = done + " of " + all;
        })) ?? "";
      } catch (e) {
        console.error(e);
        note.textContent = textContent + " did not work. Try again.";
      }
      b.ariaBusy = null;
      b.textContent = textContent;
      b.style.removeProperty("--done");
    };
    return b;
  };
  const base = () => fileBase(group, look.text);

  const csv = button("Order list", () => save(orderCsv(people, look), "text/csv;charset=utf-8", base() + "-order.csv"));
  const print = button("Print file", async (progress) => save(await files(progress), "application/zip", base() + "-print.zip"), "Making the print file.");
  const photo = button("Picture for the group chat", async () => {
    const { canvas, tryOn } = await picture(), sample = people.some((p) => p.sample);
    let jpeg = await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no image"))), "image/jpeg", 0.92));
    // Only what an AI made is called that: clothes pegged on somebody's own photo are not.
    if (tryOn || sample) {
      const description = [tryOn && "AI-generated try-on, made with Clothsy.", sample && "Sample pictures made with AI.", look.text.trim() && "The clothes say: " + look.text].filter(Boolean).join(" ");
      jpeg = withAiLabel(new Uint8Array(await jpeg.arrayBuffer()), { description, credit: [sample && "Google AI", tryOn && "Clothsy AI"].filter(Boolean).join(", ") });
    }
    save(jpeg, "image/jpeg", base() + "-picture.jpg");
  }, "Taking the picture.");
  const linkBox = make("input", { type: "text", readOnly: true, hidden: true, ariaLabel: "Link to this design", className: "ov-link" });
  const link = button("Copy the link", async () => {
    const url = location.origin + location.pathname + hashOf(look, people.map((p) => p.id), group), less = look.pattern === "own" ? " Your own picture stays here." : "";
    linkBox.hidden = true;
    try {
      await navigator.clipboard.writeText(url);
      return "Copied. The link has the design, never the names." + less;
    } catch {
      linkBox.hidden = false;
      linkBox.value = url;
      linkBox.select();
      return "Copy it from the box." + less;
    }
  });
  csv.className = "ov-main";

  el.classList.add("order");
  el.setAttribute("aria-labelledby", uid);
  el.replaceChildren(
    make("header", {}, title, make("label", { className: "ov-group" }, make("span", { textContent: "For" }), groupBox)),
    ul,
    make("div", { className: "ov-foot" }, count, undoBar, addForm, said,
      make("div", { className: "ov-files" }, csv, print, photo, link),
      note, linkBox));

  const change = (next) => {
    people = next;
    render();
    onPeople?.(people);
  };
  const patch = (id, part) => change(people.map((p) => (p.id === id ? { ...p, ...part } : p)));
  const find = (id) => people.find((p) => p.id === id);

  function row(id) {
    const box = make("input", { type: "text", className: "ov-name", maxLength: 60, autocomplete: "off", spellcheck: false });
    box.onchange = () => {
      const [first] = parseNames(box.value.replaceAll(",", " "));
      if (first) patch(id, { name: first });
      else box.value = find(id).name;
    };
    box.onkeydown = (e) => { if (e.key === "Enter") box.blur(); };
    const piece = make("select", { className: "ov-piece" }, ...Object.entries(PIECES).map(([value, textContent]) => make("option", { value, textContent })));
    piece.onchange = () => {
      look = { ...look, wear: { ...look.wear, [id]: piece.value } };
      render();
      onWear?.(id, piece.value);
    };
    const legend = make("legend", { className: "ov-hidden" });
    const sizes = make("fieldset", { className: "ov-sizes" }, legend);
    for (const s of SIZES) {
      const radio = make("input", { type: "radio", name: uid + id, value: s });
      radio.onchange = () => patch(id, { size: s });
      sizes.append(make("label", {}, radio, make("span", { textContent: s })));
    }
    const out = make("button", { type: "button", className: "ov-remove" });
    out.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    out.onclick = () => {
      const at = people.findIndex((p) => p.id === id);
      removed.push({ person: people[at], at });
      change(people.filter((p) => p.id !== id));
      undo.focus();
    };
    const card = make("div", { className: "ov-card label" }, box, out, piece, sizes);
    return { li: make("li", {}, card), card, box, piece, legend, sizes, out };
  }

  undo.onclick = () => {
    const { person, at } = removed.pop();
    if (!find(person.id)) change(people.toSpliced(at, 0, person));
    else render();
    rows.get(person.id).box.focus();
  };

  function add(text) {
    const names = parseNames(text);
    if (!names.length) return;
    addBox.value = "";
    change([...people, ...names.map((n) => ({ id: "p" + Math.random().toString(36).slice(2, 10), name: n, size: "" }))]);
    said.textContent = names.length === 1 ? "Added " + names[0] + "." : "Added " + names.length + " names.";
    addForm.scrollIntoView({ block: "nearest" });
  }
  addForm.onsubmit = (e) => {
    e.preventDefault();
    add(addBox.value);
  };
  addBox.onpaste = (e) => {
    const text = e.clipboardData.getData("text");
    if (!/[\n\r,;\t]/.test(text.trim())) return;
    e.preventDefault();
    add(addBox.value.slice(0, addBox.selectionStart) + text + addBox.value.slice(addBox.selectionEnd));
  };
  groupBox.onchange = () => {
    group = groupBox.value.trim();
    onGroup?.(group);
  };

  function render() {
    if (document.activeElement !== groupBox) groupBox.value = group;
    const n = Math.min(7, people.length); // cards beside each other; where the window is narrower, two rows
    ul.style.setProperty("--n", n);
    ul.style.setProperty("--rows", n > 5 ? Math.ceil(n / 2) : n);
    for (const [id, r] of rows) if (!find(id)) (r.li.remove(), rows.delete(id));
    people.forEach((p, i) => {
      let r = rows.get(p.id);
      if (!r) rows.set(p.id, (r = row(p.id)));
      if (ul.children[i] !== r.li) ul.insertBefore(r.li, ul.children[i] ?? null); // moving a focused row would drop focus
      if (document.activeElement !== r.box) r.box.value = p.name;
      r.box.ariaLabel = "Name " + (i + 1);
      r.piece.ariaLabel = "What " + p.name + " wears";
      r.piece.value = pieceOf(look.wear, p.id);
      r.legend.textContent = "Size for " + p.name;
      r.out.ariaLabel = r.out.title = "Remove " + p.name;
      for (const radio of r.sizes.querySelectorAll("input")) radio.checked = radio.value === p.size;
    });
    const last = removed.at(-1);
    undoBar.hidden = !last;
    if (last) undoText.textContent = "Removed " + last.person.name + ".";
    const line = countLine(people, look.wear);
    if (count.textContent !== line) count.textContent = line;
    csv.ariaDisabled = String(!people.length);
    print.ariaDisabled = String(!people.length || !(look.text.trim() || look.pattern));
  }
  render();

  return {
    update(next) {
      people = next.people ?? people;
      look = next.look ?? look;
      group = next.group ?? group;
      render();
    },
    /** The top middle of every card that has a piece hanging above it, in px of the section. */
    spots: () => people.map((p) => ({ id: p.id, ...rows.get(p.id) })).filter((r) => getComputedStyle(r.li).getPropertyValue("--hung") === "1")
      .map(({ id, card }) => { let x = card.offsetWidth / 2, y = 0; for (let e = card; e && e !== el; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { id, x, y }; }), // a card that is just popping up is measured from its own li
  };
}
