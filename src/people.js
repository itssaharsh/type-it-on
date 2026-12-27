// People who add their photo stay in this browser (IndexedDB) and go nowhere else.
const KEEP = ["id", "name", "size", "photo", "before", "measured", "clean", "mask", "cut", "cutBefore", "landmarks", "landmarksBefore", "map", "fit", "tryonSeconds", "agreed"];

/** Only what is needed to stand them up again: the page hangs textures and pictures on its people that cannot be stored. */
export function record(person, at = Date.now()) {
  if (!person?.id) throw new Error("a person needs an id");
  return { ...Object.fromEntries(KEEP.filter((k) => person[k] !== undefined).map((k) => [k, person[k]])), savedAt: person.savedAt ?? at };
}

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open("type-it-on", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("people", { keyPath: "id" });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

async function store(mode, work) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const change = db.transaction("people", mode), r = work(change.objectStore("people"));
      change.oncomplete = () => ok(r.result);
      change.onabort = () => no(change.error);
    });
  } finally { db.close(); }
}

/** Everybody saved here, first come first. Empty where the browser keeps nothing (some private windows). */
export const savedPeople = () => store("readonly", (s) => s.getAll()).then((all) => all.sort((a, b) => a.savedAt - b.savedAt), () => []);
export const savePerson = async (person) => { await store("readwrite", (s) => s.put(record(person))); };
/** Deletes the person with every picture of them. */
export const forgetPerson = async (id) => { await store("readwrite", (s) => s.delete(id)); };
