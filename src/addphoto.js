// "Add your own photo": one dialog from choosing the photo to wearing a marked piece, put on by Clothsy.
import { SIZES } from "./order.js";
import { PIECES } from "./look.js";
import { cleanEdge, loadVision, look, maskPng, miss, trim, withPiece } from "./vision.js";

const LONGEST = 1600, MOST = 1.55e6; // JPEG bytes: two of them are 4.1 MB as text in a request, and Vercel stops requests at 4.5 MB
const TRIED = ["tshirt", "kurta", "hoodie"]; // the pieces with our marks on them: lib/measure. The jacket takes two try-ons, so it is not for here
const ASKING = 100_000; // ms: the last question may take twenty seconds more
const CLOSED = "Clothsy dresses nobody new right now, so we peg the clothes on you. The others on the page show what a try-on by Clothsy looks like.";
const NOT_THIS_PHOTO = ["BAD_IMAGE", "TOO_LARGE", "BAD_TYPE", "PHOTO_REJECTED", "FEW_POINTS", "BAD_MASK"];

// next: what the person can do about it: "again", "silent" (no answer from Clothsy: ask again by ourselves), "lost" (Clothsy took the try-on and does not know it any more), "photo" (choose another one) or "closed"
class Stop extends Error { constructor(message, next) { super(message); this.next = next; } }

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const button = (text, onclick, className = "ap-go") => el("button", { type: "button", className, textContent: text, onclick });
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const blobOf = (url) => { const [head, data] = url.split(","); return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(";")) }); };

/** Drawn again on a canvas: small enough to send, and place, time and phone model stay behind. */
async function redraw(picture) {
  const k = Math.min(1, LONGEST / Math.max(picture.width, picture.height)), c = canvas(Math.round(picture.width * k), Math.round(picture.height * k)), x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = "high";
  x.drawImage(picture, 0, 0, c.width, c.height);
  for (const quality of [0.93, 0.85, 0.7, 0.5]) {
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", quality));
    if (blob?.size < MOST) return { blob, picture: await createImageBitmap(blob) };
  }
  throw new Stop("This photo is too heavy for us. Please choose another one.", "photo");
}

/** The person cut out, always as tall as the empty shirt that hung there before. */
function standIn(me, picture, { person, landmarks, w, h }) {
  const [L, R, HL, HR] = landmarks, top = (L[1] + R[1]) / 2, k = 380 / ((HL[1] + HR[1]) / 2 - top), one = canvas(w, h), x = one.getContext("2d", { willReadFrequently: true });
  x.drawImage(picture, 0, 0);
  if (person) { const d = x.getImageData(0, 0, w, h); cleanEdge(d.data, person, w, h); x.putImageData(d, 0, 0); }
  const c = canvas(680, 900), y = c.getContext("2d");
  y.imageSmoothingQuality = "high";
  y.drawImage(one, 340 - (L[0] + R[0] + HL[0] + HR[0]) / 4 * k, 420 - top * k, w * k, h * k);
  me.replaceChildren(c);
}

/** Opens the dialog. Resolves to a person (as src/people.js keeps them; pictures are Blobs), to {id, name, size} without a photo, or to null when closed. With late, when Clothsy did not get to it: give that back here to ask again for the same person. */
export function openAddPhoto({ shot: early, name = "", size = "", piece = "tshirt" } = {}) {
  let done;
  const result = new Promise((ok) => (done = ok)), off = new AbortController();
  const me = el("div", { className: "ap-me" }), step = el("div", { className: "ap-step" }), live = el("p", { className: "ap-live" }), stay = button("Keep going", () => { ask.hidden = true; step.querySelector("h2").focus(); });
  const ask = el("div", { className: "ap-ask", hidden: true }, el("p", { id: "ap-ask", textContent: "Stop here? This try-on will be lost." }), stay, button("Stop", () => finish(null), "ap-quiet"));
  const box = el("dialog", { className: "ap" }, el("div", { className: "ap-tag" }, me, step, button("Close", close, "ap-x"), ask), live);
  box.setAttribute("aria-labelledby", "ap-title");
  me.setAttribute("aria-hidden", "true");
  live.setAttribute("role", "status");
  ask.setAttribute("role", "alertdialog");
  ask.setAttribute("aria-labelledby", "ap-ask");
  let busy = false, person = null, choosing = false;

  function finish(value) { off.abort(); box.close(); box.remove(); done(value); }
  function close() {
    if (busy) { ask.hidden = false; stay.focus(); } else finish(person); // a finished try-on is never thrown away
  }
  // Escape asks too. A browser may close the dialog all the same (a second Escape, the back gesture).
  box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  box.addEventListener("close", () => finish(person));
  box.addEventListener("dragover", (e) => e.preventDefault());
  box.addEventListener("drop", (e) => { e.preventDefault(); if (choosing && e.dataTransfer.files[0]) check(e.dataTransfer.files[0]); });

  function show(title, ...kids) {
    choosing = false;
    step.replaceChildren(el("h2", { id: "ap-title", tabIndex: -1, textContent: title }), ...kids);
    step.scrollTop = 0;
    step.querySelector("h2").focus();
  }
  const say = (text, className = "") => el("p", { textContent: text, className });

  async function call(path, body, headers) {
    let res;
    try { res = await fetch(path, { signal: off.signal, ...(body && { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }) }); }
    catch (e) { if (off.signal.aborted) throw e; throw new Stop("The connection is gone. Your photo is still here, so check it and try again.", "again"); }
    const json = await res.json().catch(() => null);
    if (res.ok && json) return json;
    throw new Stop(json?.error || "Something went wrong on our side. Please try again.", json?.code === "CLOSED" ? "closed" : json?.code === "NOT_FOUND" ? "lost" : NOT_THIS_PHOTO.includes(json?.code) ? "photo" : [429, 502, 503, 504].includes(res.status) ? "silent" : "again");
  }

  function failed(e, again, shot) {
    if (off.signal.aborted) return;
    busy = false;
    ask.hidden = true;
    if (!(e instanceof Stop)) console.error(e);
    if (e.next === "closed" && shot) { delete shot.agreed; return show("The fitting room is closed.", say(CLOSED), button("Peg them on me", () => join(shot))); }
    if (shot && e.next !== "photo") return join(shot, e.next === "silent" ? "The real try-on is not answering right now" : "The real try-on did not work out"); // everybody gets clothes
    const text = e instanceof Stop ? e.message : "Something went wrong here. Please try again.";
    const way = shot ? button("Peg the clothes on me instead", () => join(shot), "ap-quiet") : nameOnly("Just a name, no photo", "ap-quiet"); // there is always a way on to the page
    if (e.next === "photo") show("Not this one.", say(text), button("Choose another photo", choose), way);
    else show("Hm, that did not work.", say(text), button("Try again", again), way);
  }

  const nameOnly = (text, className) => button(text, () => { me.replaceChildren(); emptyShirt(); label(false); }, className);

  async function emptyShirt() {
    const shirt = new Image();
    shirt.src = "/people/empty.png";
    await Promise.all([fetch("/people/empty.json").then((r) => r.json()), shirt.decode()]).then(([{ landmarks, photo: [w, h] }]) => { if (!me.firstChild) standIn(me, shirt, { landmarks, w, h }); }, () => {});
  }

  // Pegging clothes on somebody needs nobody else. Only if Clothsy's fitting room is free do we ask whether they may dress me.
  let free = Promise.resolve(false);
  function begin() { free = call("/api/open").then((r) => r.open, () => false); loadVision().catch(() => {}); if (early) again(early); else choose(); } // a head start; check() tells of a failure
  async function again(shot) { const picture = await createImageBitmap(shot.blob); standIn(me, picture, shot.seen); dress(shot); }

  function choose() {
    me.replaceChildren();
    emptyShirt();
    const pick = (props) => { const input = el("input", { type: "file", accept: "image/*", hidden: true, onchange: () => input.files[0] && check(input.files[0]), ...props }); return input; };
    const file = pick({}), camera = pick({ capture: "environment" }), touch = matchMedia("(pointer: coarse)").matches;
    show("There is room in here.", say("One photo of you, facing the camera, from your head to below your hips. Arms a little away from your chest."),
      el("div", { className: "ap-row" }, button("Choose a photo", () => file.click()), ...(touch ? [button("Take one now", () => camera.click(), "ap-go ap-two")] : [say("or drop it here")])),
      say("Only you, and only if you are 18 or older. The photo stays in this browser, unless you let Clothsy dress you.", "ap-small"), nameOnly("Just a name, no photo", "ap-quiet"), file, camera);
    choosing = true;
  }

  async function check(file) {
    show("Let me have a look.", say("Checking that we see you well."));
    live.textContent = "Checking your photo.";
    const slow = setTimeout(() => step.append(say("Getting our glasses first: 40 MB, only this once.", "ap-small")), 2500);
    try {
      const opened = await createImageBitmap(file).catch(() => { throw new Stop("We cannot open this file. Please choose a JPEG or PNG photo.", "photo"); });
      const { blob, picture } = await redraw(opened);
      me.replaceChildren(el("div", { className: "ap-print" }, Object.assign(canvas(picture.width, picture.height), { className: "ap-photo" })));
      me.querySelector("canvas").getContext("2d").drawImage(picture, 0, 0);
      await loadVision().catch(() => { throw new Stop("We could not load the part that looks at photos. Check your connection and try again.", "again"); });
      const seen = await look(picture), wrong = miss(seen);
      if (off.signal.aborted) return;
      if (wrong) throw new Stop(wrong, "photo");
      standIn(me, picture, seen);
      const shot = { blob, seen, key: crypto.randomUUID(), id: crypto.randomUUID() }; live.textContent = "Your photo works.";
      if (await free) agree(shot); else { label(true, shot); step.append(say(CLOSED, "ap-small")); }
    } catch (e) { failed(e, () => check(file)); } finally { clearTimeout(slow); }
  }

  function agree(shot) {
    const tick = (text, props) => el("label", {}, el("input", { type: "checkbox", ...props }), el("span", { textContent: text }));
    const sent = el("span", { className: "ap-small" }); sent.setAttribute("role", "status");
    const send = async () => {
      const link = { title: "Type It On", url: location.href };
      try { if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share(link); await navigator.clipboard.writeText(link.url); sent.textContent = "Link copied."; }
      catch (e) { if (e.name !== "AbortError") sent.textContent = link.url; }
    };
    const form = el("form", { className: "ap-ticks", onsubmit: (e) => { e.preventDefault(); shot.agreed = { adult: true, keep90days: true, training: true, at: new Date().toISOString() }; label(true, shot); } },
      tick("This is me, and I am 18 or older.", { required: true }), tick("Clothsy, the try-on service, keeps the photo for 90 days.", { required: true }), tick("Clothsy may use it to train its models.", { required: true }), button("I agree"));
    form.lastChild.type = "submit";
    show("Shall Clothsy dress me?", say("Then the clothes sit on me as if I wore them. For that the photo has to go to them; we keep no copy. One try-on for each of us, so this should be a good photo."), form, button("No, just peg them on me", () => label(true, shot), "ap-quiet"), el("div", { className: "ap-friend" }, tick("It is my friend.", { disabled: true }), el("p", {}, "Everybody adds their own photo. ", button("Send them the link", send, "ap-quiet"), " ", sent)));
  }

  function label(withPhoto, shot) {
    const who = el("input", { type: "text", name: "name", value: name, required: true, maxLength: 40, autocomplete: withPhoto ? "given-name" : "off", pattern: ".*\\S.*", title: "A name" });
    const form = el("form", { className: "ap-label", onsubmit: (e) => {
      e.preventDefault();
      name = who.value.trim();
      size = new FormData(form).get("size") ?? ""; piece = new FormData(form).get("piece") ?? piece;
      if (shot?.agreed) dress(shot); else if (shot) join(shot); else finish({ id: crypto.randomUUID(), name, size });
    } },
      el("label", { className: "ap-name" }, el("span", { textContent: "Name" }), who),
      el("fieldset", { className: "ap-sizes" }, el("legend", { textContent: withPhoto ? "Shirt size" : "Shirt size, if you know it" }), ...SIZES.map((s) => el("label", {}, el("input", { type: "radio", name: "size", value: s, required: withPhoto, checked: s === size }), el("span", { textContent: s })))),
      ...(shot?.agreed ? [el("fieldset", { className: "ap-sizes ap-pieces" }, el("legend", { textContent: "Dressed in" }), ...TRIED.map((k) => el("label", {}, el("input", { type: "radio", name: "piece", value: k, checked: k === piece }), el("span", { textContent: PIECES[k] }))))] : []),
      button(shot?.agreed ? "Dress me" : shot ? "Join the others" : "Add to the list"));
    form.lastChild.type = "submit";
    show(withPhoto ? "What goes on my label?" : "Who is it for?", form);
  }

  const before = async ({ blob, seen }) => ({ before: blob, cutBefore: await maskPng(seen.person, seen.w, seen.h), landmarksBefore: seen.landmarks });
  async function join(shot, why) { finish({ id: shot.id, name, size, photo: [shot.seen.w, shot.seen.h], ...(await before(shot)), wear: piece, ...(why && { late: { why, shot, name, size, piece } }) }); }

  // Every finished part stays in shot, so "Try again" goes on where it stopped and never pays twice.
  async function dress(shot) {
    busy = true;
    const title = "Off to the fitting room.", sub = say(""), sew = el("div", { className: "ap-sew" });
    show(title, sub, sew, say("AI try-on by Clothsy, from your photo. Mostly 20 seconds, sometimes a minute.", "ap-small"));
    const tell = (big, small) => { step.querySelector("h2").textContent = big; sub.textContent = small; live.textContent = big + " " + small; };
    me.classList.add("ap-busy");
    let second;
    try {
      const body = { person: await dataUrl(shot.blob), garment: piece, agreed: shot.agreed }, first = performance.now(); if (!shot.job) tell(title, "Sending the photo.");
      while (!shot.job) try { shot.began = performance.now(); shot.job = (await call("/api/tryon", body, { "Idempotency-Key": shot.key })).id; }
      catch (e) { // the same question again, never paid twice
        if (e.next !== "silent" || performance.now() - first > ASKING) throw e;
        if (!sew.classList.contains("ap-asking")) {
          tell("Asking the try-\u{2060}on service again.", "No answer yet. We keep asking for up to two minutes, then we peg the clothes on me."); sew.classList.add("ap-asking"); step.append(button("Do not wait, peg them on me", () => join(shot), "ap-quiet"));
        }
        await wait(2000);
      }
      sew.classList.remove("ap-asking"); step.querySelector(".ap-quiet")?.remove();
      if (!shot.worn) {
        tell("Arms up.", "Clothsy is putting our marked " + PIECES[piece].toLowerCase() + " on me.");
        second = setTimeout(() => tell("Nearly in.", "Just looking for the other sleeve."), 9000);
        const image = await dressed(shot.job).catch((e) => { if (e.next === "lost") { shot.job = null; shot.key = crypto.randomUUID(); } throw e; }); // was not paid, so the next question is a new one
        clearTimeout(second);
        shot.seconds = Math.round((performance.now() - shot.began) / 10) / 100;
        let blob = blobOf(image), picture = await createImageBitmap(blob);
        if (blob.size > MOST || Math.max(picture.width, picture.height) > LONGEST) ({ blob, picture } = await redraw(picture));
        shot.worn = { blob, picture };
      }
      tell("Hold still.", "Counting the marks on my clothes.");
      const { blob, picture } = shot.worn, seen = (shot.wornSeen ??= await look(picture));
      if (seen.count !== 1) throw new Stop("The try-on came back without a clear person in it. Another photo will do better.", "photo");
      standIn(me, picture, seen);
      const { maps, parts, fit, clean } = await call("/api/fit", { image: await dataUrl(blob), mask: await dataUrl(await maskPng(seen.clothes, seen.w, seen.h)), garment: piece, before: await dataUrl(shot.blob) });
      const found = blobOf(parts); withPiece(seen.person, await createImageBitmap(found), seen.w, seen.h, picture, { picture: await createImageBitmap(shot.blob), person: shot.seen.person });
      const cut = await maskPng(seen.person, seen.w, seen.h), edged = await createImageBitmap(cut), plain = await trim(await createImageBitmap(blobOf(clean)), edged), jpeg = (im) => { const c = canvas(seen.w, seen.h); c.getContext("2d").drawImage(im, 0, 0); return new Promise((k) => c.toBlob(k, "image/jpeg", .94)); };
      person = {
        id: shot.id, name, size, wear: piece, photo: [seen.w, seen.h], ...(await before(shot)), tryonSeconds: shot.seconds, agreed: shot.agreed,
        worn: { [piece]: { "clean.jpg": await jpeg(plain), "measured.jpg": await jpeg(await trim(picture, edged)), seconds: shot.seconds, "parts.png": found, "cut.png": cut, maps, landmarks: seen.landmarks, points: fit.points } },
      };
      if (off.signal.aborted) return;
      standIn(me, plain, seen);
      busy = false;
      ask.hidden = true;
      live.textContent = "Ready. " + fit.points + " marks found.";
      show("How do I look?", say(fit.points + " marks found. Every word you type now lands on this " + PIECES[piece].toLowerCase() + "."), button("Join the others", () => finish(person)), say("AI-generated try-on, made with Clothsy.", "ap-small"));
    } catch (e) { failed(e, () => dress(shot), shot); } finally { clearTimeout(second); me.classList.remove("ap-busy"); }
  }

  async function dressed(id) {
    for (let start = performance.now(), lost = 0; performance.now() - start < 150_000;) {
      await wait(1500);
      let r;
      try { r = await call("/api/tryon?id=" + encodeURIComponent(id)); lost = 0; }
      catch (e) { if (!["again", "silent", "lost"].includes(e.next) || ++lost > 3) throw e; continue; } // a short gap in the connection is not worth a word
      if (r.status === "success") return r.image;
      if (r.status === "failed") throw new Stop(r.message, "photo");
    }
    throw new Stop("This takes longer than usual. Your place is kept, so try again in a moment.", "again");
  }

  document.body.append(box);
  box.showModal();
  begin();
  return result;
}
