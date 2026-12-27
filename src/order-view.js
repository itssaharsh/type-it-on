// Stop 5, "Who wears what?": names, sizes and the files to order from.
import { SIZES, tally, orderCsv, shareHash } from "./order.js";
import { pngWithDpi, withAiLabel } from "./label.js";

export const parseNames = (text) =>
  String(text).split(/[\n\r,;\t]+/).map((s) => [...s.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "").replace(/\s+/g, " ").trim()].slice(0, 60).join("")).filter(Boolean);

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

export function countLine(people) {
  if (!people.length) return "No names yet. Who is in?";
  const { counts, missing } = tally(people);
  const sizes = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([s, n]) => n + " " + s).join(", ");
  const n = people.length;
  let line = (sizes ? sizes + ". " : "") + (WORDS[n] ?? n) + (n === 1 ? " shirt." : " shirts.");
  if (missing.length) {
    let who = missing.map((p) => p.name);
    if (who.length > 4) who = [...who.slice(0, 3), who.length - 3 + " more"];
    line += " Ask " + (who.length > 1 ? who.slice(0, -1).join(", ") + " and " + who.at(-1) : who[0]) + " for a size.";
  }
  return line;
}

export function fileBase(group, text) {
  const clean = (s) => [...String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")].slice(0, 40).join("").replace(/^-+|-+$/g, "");
  return clean(group) || clean(text) || "our-shirts";
}

/** How many pixels wide the painted part of RGBA data is. */
export function inkSpan(rgba, w) {
  let lo = w, hi = -1;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 24) continue;
    const x = ((i - 3) / 4) % w;
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return hi < 0 ? 0 : hi - lo + 1;
}

const make = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

const bytesOf = (canvas, type, quality) => new Promise((done, fail) =>
  canvas.toBlob((b) => (b ? b.arrayBuffer().then((a) => done(new Uint8Array(a)), fail) : fail(new Error("no image"))), type, quality));

function save(data, type, name) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  make("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Decoration only: the letters of the words, lying in a heap at the foot of the field.
function heap(node, text) {
  const chars = [...(text.toUpperCase().replace(/[^\p{L}\p{N}?&]/gu, "") || "TYPEITON")];
  node.replaceChildren(...Array.from({ length: 54 }, (_, i) => {
    const r = (k) => (Math.sin(i * k) * 43758.5453) % 1; // the same heap on every visit
    const s = make("span", { textContent: chars[i % chars.length] });
    s.style.cssText = `left:${((i % 27) / 26) * 100 + r(3.1) * 3}%;bottom:${(i < 27 ? 34 : -22) + r(7.7) * 18}px;rotate:${Math.round(r(12.9) * 55)}deg`;
    return s;
  }));
}

let views = 0;

export function orderView(el, { people, design, group = "", onPeople, onGroup, printCanvas, picture }) {
  const uid = "order" + ++views;
  let list = people, look = design, name = group, measured = {}, heaped;
  const rows = new Map(), removed = [];

  const title = make("h2", { id: uid, textContent: "Who wears what?" });
  const groupBox = make("input", { type: "text", maxLength: 60, placeholder: "name your group", autocomplete: "off" });
  const ul = make("ul", { className: "ov-people" });
  const addBox = make("input", { type: "text", id: uid + "-add", autocomplete: "off", enterKeyHint: "next", placeholder: "Add a name" });
  const addForm = make("form", { className: "ov-label" },
    make("label", { htmlFor: addBox.id, className: "ov-hidden", textContent: "Add a name, or paste a list" }), addBox,
    make("button", { textContent: "Add" }));
  const undoText = make("span"), undo = make("button", { type: "button", textContent: "Undo" });
  const undoBar = make("p", { className: "ov-undo", hidden: true }, undoText, undo);
  const said = make("p", { className: "ov-hidden", role: "status" });
  const count = make("p", { className: "ov-count", role: "status" });

  const button = (textContent, what, work, busy) => {
    const b = make("button", { type: "button", textContent });
    b.dataset.what = what;
    b.onclick = async () => {
      if (b.ariaDisabled === "true" || b.ariaBusy === "true") return;
      note.textContent = "";
      b.ariaBusy = "true";
      if (busy) b.textContent = busy;
      try {
        if (busy) await new Promise((r) => setTimeout(r, 50)); // lets the waiting words show first
        await work();
      } catch {
        note.textContent = textContent + " did not work. Try again.";
      }
      b.ariaBusy = null;
      b.textContent = textContent;
    };
    return b;
  };
  const note = make("p", { className: "ov-note", role: "status" });
  const base = () => fileBase(name, look.text);

  const csv = button("Order list", "Names, sizes and colour, as a table", () => {
    const key = JSON.stringify(look);
    if (measured.key !== key) {
      const c = printCanvas(600);
      measured = { key, widthIn: (inkSpan(c.getContext("2d").getImageData(0, 0, c.width, c.height).data, c.width) / c.width) * 12 };
    }
    save(orderCsv(list, { ...look, widthIn: measured.widthIn }), "text/csv;charset=utf-8", base() + "-order.csv");
  });
  const print = button("Print file", "12 × 15 inches, 300 dpi", async () => {
    save(pngWithDpi(await bytesOf(printCanvas(3600), "image/png"), 300), "image/png", base() + "-print-12x15in.png");
  }, "Making the print file");
  const photo = button("Picture for the group chat", list.some((p) => p.map) ? "Everybody in the shirt" : "Everybody and the shirt", async () => {
    const description = (list.some((p) => p.map) ? "AI-generated try-on, made with Clothsy. The shirts say: " : "Sample pictures made with AI. The shirts will say: ") + look.text;
    save(withAiLabel(await bytesOf(await picture(), "image/jpeg", 0.92), { description, credit: [list.some((p) => p.sample) && "Google AI", list.some((p) => p.map) && "Clothsy AI"].filter(Boolean).join(", ") || undefined }), "image/jpeg", base() + "-picture.jpg");
  }, "Taking the picture");
  const linkBox = make("input", { type: "text", readOnly: true, hidden: true, ariaLabel: "Link to these shirts", className: "ov-link" });
  const link = button("Copy the link", "Words, colour and group name, never people", async () => {
    const url = location.origin + location.pathname + shareHash(look, name);
    try {
      await navigator.clipboard.writeText(url);
      linkBox.hidden = true;
      note.textContent = "Copied.";
    } catch {
      linkBox.hidden = false;
      linkBox.value = url;
      linkBox.select();
      note.textContent = "Copy it from the box.";
    }
  });

  const pile = make("div", { className: "ov-heap", ariaHidden: "true" });
  el.classList.add("order");
  el.setAttribute("aria-labelledby", uid);
  el.replaceChildren(
    make("header", {}, title, make("label", { className: "ov-group" }, make("span", { textContent: "Shirts for" }), groupBox)),
    make("div", { className: "ov-list" }, ul, undoBar, addForm, said),
    make("div", { className: "ov-sum" }, count,
      make("div", { className: "ov-files" }, csv, print, photo, link),
      note, linkBox,
      make("p", { className: "ov-small", textContent: "Take the first two to any print shop." })),
    pile);

  const change = (next) => {
    list = next;
    render();
    onPeople?.(list);
  };
  const patch = (id, part) => change(list.map((p) => (p.id === id ? { ...p, ...part } : p)));
  const find = (id) => list.find((p) => p.id === id);

  function row(id) {
    const box = make("input", { type: "text", className: "ov-name", maxLength: 60, autocomplete: "off" });
    box.onchange = () => {
      const [first] = parseNames(box.value.replaceAll(",", " "));
      if (first) patch(id, { name: first });
      else box.value = find(id).name;
    };
    const legend = make("legend", { className: "ov-hidden" });
    const sizes = make("fieldset", { className: "ov-sizes" }, legend);
    for (const s of SIZES) {
      const radio = make("input", { type: "radio", name: uid + id, value: s });
      radio.onchange = () => patch(id, { size: s });
      sizes.append(make("label", {}, radio, make("span", { textContent: s })));
    }
    const out = make("button", { type: "button", className: "ov-remove", textContent: "Remove" });
    out.onclick = () => {
      const at = list.findIndex((p) => p.id === id);
      removed.push({ person: list[at], at });
      change(list.filter((p) => p.id !== id));
      undo.focus();
    };
    const li = make("li", {}, box, out, sizes);
    return { li, box, legend, sizes, out };
  }

  undo.onclick = () => {
    const { person, at } = removed.pop();
    if (!find(person.id)) change(list.toSpliced(at, 0, person));
    else render();
    rows.get(person.id).box.focus();
  };

  function add(text) {
    const names = parseNames(text);
    if (!names.length) return;
    addBox.value = "";
    change([...list, ...names.map((n) => ({ id: "p" + Math.random().toString(36).slice(2, 10), name: n, size: "" }))]);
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
    name = groupBox.value.trim();
    onGroup?.(name);
  };

  function render() {
    el.style.setProperty("--ink", look.ink);
    if (document.activeElement !== groupBox) groupBox.value = name;
    for (const [id, r] of rows) if (!find(id)) (r.li.remove(), rows.delete(id));
    list.forEach((p, i) => {
      let r = rows.get(p.id);
      if (!r) rows.set(p.id, (r = row(p.id)));
      if (ul.children[i] !== r.li) ul.insertBefore(r.li, ul.children[i] ?? null); // moving a focused row would drop focus
      if (document.activeElement !== r.box) r.box.value = p.name;
      r.box.ariaLabel = "Name " + (i + 1);
      r.legend.textContent = "Size for " + p.name;
      r.out.ariaLabel = "Remove " + p.name;
      for (const radio of r.sizes.querySelectorAll("input")) radio.checked = radio.value === p.size;
    });
    const last = removed.at(-1);
    undoBar.hidden = !last;
    if (last) undoText.textContent = "Removed " + last.person.name + ".";
    const line = countLine(list);
    if (count.textContent !== line) count.textContent = line;
    csv.ariaDisabled = String(!list.length);
    print.ariaDisabled = String(!look.text.trim());
    if (heaped !== look.text) heap(pile, (heaped = look.text));
  }
  render();

  return {
    update(next) {
      list = next.people ?? list;
      look = next.design ?? look;
      name = next.group ?? name;
      render();
    },
  };
}
