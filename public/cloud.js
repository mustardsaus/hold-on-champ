// Outside Claude there is no built-in storage, so this offers app.js the same small interface on top of /api.
if (!window.claude) window.claude = (() => {
  const call = async (path, opt = {}) => {
    let r; try { r = await fetch(path, {credentials: "same-origin", cache: "no-store", ...opt}); } catch { throw {code: "offline"}; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 401) { owner = false; ask(); } throw {code: j.code || "http_" + r.status}; }
    return j;
  };
  let owner = false, docs = {}, usage = null, subs = [], next = null, box = null;
  const SAY = {
    wrong: "That's not it, champ. Try again.",
    setup: "No passcode is set up yet. Add WALL_PASSCODE (10 characters or more) to the Vercel project, then redeploy.",
    offline: "Can't reach the site. Check your connection and try again."
  };

  function ask(then) {            // the passcode page
    next = then || next;
    if (box) return;
    box = document.createElement("dialog"); box.id = "gate"; box.setAttribute("aria-label", "Passcode");
    box.innerHTML = `<form><h2>Hold On, Champ</h2><label for="pass">Passcode</label><input id="pass" type="password" autocomplete="current-password" required><button>Open</button><p role="alert"></p>${readable ? '<button type="button" class="back">Back to the wall</button>' : ""}</form>`;
    box.querySelector(".back")?.addEventListener("click", shut);
    const form = box.firstChild, say = box.querySelector("p"), field = box.querySelector("input");
    box.addEventListener("cancel", e => { if (!readable) e.preventDefault(); else shut(); });
    form.addEventListener("submit", async e => {
      e.preventDefault(); say.textContent = "";
      const b = form.querySelector("button"); b.disabled = true;
      try {
        await call("/api/session", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({passcode: field.value})});
        owner = readable = true; const go = next; shut(); await ready(); go?.();
      } catch (err) { say.textContent = SAY[err.code] || "That didn't work. Try again in a moment."; field.select(); }
      b.disabled = false;
    });
    document.body.append(box); box.showModal();
  }
  function shut() { box?.close(); box?.remove(); box = null; next = null; }

  let readable = false, opened;
  const waiting = new Promise(ok => opened = ok);
  const ready = async () => { await load(); opened(); };
  async function load() { ({docs, usage} = await call("/api/days")); tell(); }
  const snap = () => { const all = Object.entries(docs); return {empty: !all.length, metadata: {fromCache: false}, docs: all.map(([id, d]) => ({id, data: () => d}))}; };
  const tell = () => subs.forEach(s => s.ok(snap()));

  const first = call("/api/session").then(s => {
    owner = s.owner; readable = s.owner || s.open;
    return readable ? ready() : ask();
  });
  first.catch(() => {});
  document.addEventListener("visibilitychange", () => { if (!document.hidden && readable && !box) load().catch(() => {}); });

  const one = path => path.split("/")[1];
  const db = {
    collection: () => ({onSnapshot(ok, bad) { subs.push({ok}); first.then(() => waiting).then(() => ok(snap()), bad); }}),
    doc: path => ({
      get: async () => { ({docs, usage} = await call("/api/days")); const d = docs[one(path)]; return {exists: !!d, data: () => d}; },
      set: async d => { ({docs, usage} = await call("/api/days?day=" + one(path), {method: "PUT", headers: {"content-type": "application/json"}, body: JSON.stringify(d)})); tell(); },
      delete: async () => { ({docs, usage} = await call("/api/days?day=" + one(path), {method: "DELETE"})); tell(); }
    })
  };
  const assets = {
    list: async () => { if (!usage) throw {code: "none"}; return {usage}; },
    upload: async (blob, {type}) => {
      if (blob.size > 4.3e6) throw {code: "too_large"};       // Vercel refuses bigger requests
      return call("/api/file", {method: "POST", headers: {"content-type": type.split(";")[0]}, body: blob});
    },
    delete: id => call("/api/file?id=" + id, {method: "DELETE"})
  };
  return {use: async n => ({db, assets})[n] ?? null, gate: {open: () => owner, ask}};
})();
