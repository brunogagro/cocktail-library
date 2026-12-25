/* Lagring uten server.
   recipes.json og arsenal.json kommer fra GitHub og er like for alle.
   Alt du endrer på telefonen (egne oppskrifter, favoritter, flasker, handleliste) ligger i nettleserens database her. */
const store = (() => {
  const mem = new Map(), subs = new Set(), copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  let idb = null, base = { recipes: [], arsenal: {} };
  const LOCAL = ["own", "fav", "tested", "gone", "seen", "pantry/home", "lists/handleliste"];

  const openDb = () => new Promise(res => {
    try {
      const q = indexedDB.open("cocktail-library", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("kv");
      q.onsuccess = () => res(q.result); q.onerror = q.onblocked = () => res(null);
    } catch { res(null) }
  });
  const readAll = () => new Promise(res => {
    if (!idb) return res();
    const c = idb.transaction("kv").objectStore("kv").openCursor();
    c.onsuccess = () => { const r = c.result; if (r) { mem.set(r.key, r.value); r.continue() } else res() };
    c.onerror = () => res();
  });
  const put = (k, v) => new Promise((res, rej) => {
    if (!idb) { mem.set(k, copy(v)); return rej(new Error("ingen lagring")) }
    const t = idb.transaction("kv", "readwrite"); t.objectStore("kv").put(copy(v), k);
    t.oncomplete = () => { mem.set(k, copy(v)); res() }; t.onerror = t.onabort = () => rej(t.error);
  });

  async function fetchBase() {
    const get = async f => { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw new Error(f + " " + r.status); return r.json() };
    const [recipes, arsenal] = await Promise.all([get("recipes.json"), get("arsenal.json")]);
    const changed = JSON.stringify([recipes, arsenal]) !== JSON.stringify([base.recipes, base.arsenal]);
    base = { recipes, arsenal }; return changed;
  }
  /* Nye flasker og ingredienser i arsenal.json legges til én gang. Flasker du har endret eller fjernet på telefonen, røres ikke. */
  async function mergeArsenal() {
    const a = base.arsenal, mine = copy(mem.get("pantry/home")), seen = new Set(mem.get("seen") || []);
    const fresh = (a.flasker || []).filter(f => !seen.has(f.id));
    const newHave = (a.have || []).filter(h => !seen.has("have:" + h));
    if (mine && !fresh.length && !newHave.length) return;
    const p = mine || { have: a.have || [], custom: a.custom || [], flasker: [] }, have = new Set(p.have);
    for (const f of fresh) { p.flasker.push(copy(f)); have.add(f.type) }
    for (const h of newHave) have.add(h);
    for (const c of a.custom || []) if (!p.custom.some(x => x.navn.toLowerCase() === c.navn.toLowerCase())) p.custom.push(c);
    p.have = [...have].sort();
    try { await put("pantry/home", p); await put("seen", [...new Set([...seen, ...fresh.map(f => f.id), ...newHave.map(h => "have:" + h)])]) } catch { mem.set("pantry/home", p) }
  }

  const time = r => Date.parse(r?.oppdatert || 0) || 0;
  /* "tested" er datoen du smakte drinken, eller 0 når du har fjernet den.
     Den ligger for seg selv, så nye versjoner av oppskriften ikke sletter den. */
  /* Nyeste versjon vinner når samme oppskrift er endret både på GitHub og på telefonen. */
  function recipes() {
    const own = mem.get("own") || {}, gone = mem.get("gone") || {}, fav = mem.get("fav") || {}, tested = mem.get("tested") || {}, out = new Map();
    for (const r of base.recipes) if (!gone[r.id] || time(r) > gone[r.id]) out.set(r.id, r);
    for (const [id, r] of Object.entries(own)) if (!out.has(id) || time(r) > time(out.get(id))) out.set(id, r);
    return [...out].map(([id, r]) => { const { id: _, ...d } = r; return [id, { ...copy(d), favoritt: !!fav[id], ...(id in tested ? { testet: tested[id] || null, provd: !!tested[id] } : {}) }] });
  }
  /* Egne eller endrede oppskrifter som ikke ligger på GitHub ennå. */
  function unsynced() {
    const own = mem.get("own") || {}, b = new Map(base.recipes.map(r => [r.id, r]));
    return Object.entries(own).filter(([id, r]) => !b.has(id) || time(r) > time(b.get(id))).map(([id, r]) => ({ id, ...copy(r) }));
  }

  const snap = (id, d) => ({ id, exists: d !== undefined, data: () => copy(d), metadata: { fromCache: false, hasPendingWrites: false } });
  const tell = () => subs.forEach(f => setTimeout(f, 0));
  const patch = async (k, fn) => { const m = copy(mem.get(k)) || {}; fn(m); await put(k, m) };
  function doc(path) {
    const [col, id] = path.split("/");
    if (col !== "recipes") return {
      onSnapshot(f) { const g = () => f(snap(id, mem.get(path))); subs.add(g); g(); return () => subs.delete(g) },
      async set(d) { await put(path, d); tell() }
    };
    return {
      id,
      async set(d) { const { favoritt, testet, ...r } = d; await patch("own", m => { m[id] = r }); if (favoritt !== undefined) await patch("fav", m => { favoritt ? m[id] = 1 : delete m[id] }); const had = (mem.get("tested") || {})[id]; if (had !== undefined && !!had !== (r.provd !== false)) await patch("tested", m => { delete m[id] }); tell() },
      async update(d) { if ("testet" in d) await patch("tested", m => { m[id] = d.testet || 0 }); if ("favoritt" in d) await patch("fav", m => { d.favoritt ? m[id] = 1 : delete m[id] }); tell() },
      async delete() { await patch("gone", m => { m[id] = Date.now() }); await patch("own", m => { delete m[id] }); await patch("fav", m => { delete m[id] }); await patch("tested", m => { delete m[id] }); tell() }
    };
  }
  const slug = () => "egen-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const db = {
    doc,
    collection: c => ({
      doc: () => doc(c + "/" + slug()),
      onSnapshot(f) { const g = () => f({ docs: recipes().map(([id, d]) => snap(id, d)) }); subs.add(g); g(); return () => subs.delete(g) }
    })
  };

  return {
    /* Gir { db, offline, saved }: saved er false når nettleseren nekter å lagre. */
    async open() {
      idb = await openDb(); await readAll();
      let offline = false; try { await fetchBase() } catch { offline = true }
      if (!offline) await mergeArsenal();
      navigator.storage?.persist?.().catch(() => {});
      return { db, offline, saved: !!idb };
    },
    async refresh() { try { if (await fetchBase()) { await mergeArsenal(); tell(); return true } } catch {} return false },
    /* Bilder lagres i databasen sammen med oppskriften. */
    assets: { upload: blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res({ url: r.result }); r.onerror = rej; r.readAsDataURL(blob) }) },
    unsynced,
    always: () => base.arsenal.always || [],
    backup: () => ({ app: "cocktail-library", versjon: 1, lagret: new Date().toISOString(), data: Object.fromEntries(LOCAL.filter(k => mem.has(k)).map(k => [k, mem.get(k)])) }),
    async restore(b) {
      if (b?.app !== "cocktail-library" || typeof b.data !== "object") throw new Error("feil fil");
      for (const k of LOCAL) if (k in b.data) await put(k, b.data[k]);
      await mergeArsenal(); tell();
    }
  };
})();
