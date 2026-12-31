{
const $ = id => document.getElementById(id);
const RATES = [
  {name: "F*ck everything", c: "#2d2a38", on: "#fff"},
  {name: "Bleh", c: "#a9b665", on: "#000"},
  {name: "Eh", c: "#d8d2c6", on: "#000"},
  {name: "Fuck Yeah", c: "#ff8a1f", on: "#000"},
  {name: "I'm Ready To Go", c: "#ff4f8b", on: "#000"}
];
const MONTHS = "January February March April May June July August September October November December".split(" ");

/* ---------- dates: keys are local "YYYY-MM-DD" ---------- */
const pad = n => String(n).padStart(2, "0");
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
const ordinal = k => { const [y, m, d] = k.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const monthOf = k => +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1;
const fmt = (k, o) => dateOf(k).toLocaleDateString("en-GB", o);
const nth = k => { const d = +k.slice(8); return d + (d > 3 && d < 21 ? "th" : ["th", "st", "nd", "rd"][d % 10] || "th"); };
const longDate = k => fmt(k, {weekday: "long", day: "numeric", month: "long"});
let today = keyOf(new Date());

/* ---------- state ---------- */
let real = new Map(), samples = new Map(), days = new Map(), order = [];   // order: newest first
let loaded = false, db = null, assets = null, storeDown = false;
const flip = {wall: false, spiral: false, month: false};   // each mode has its own order; the usual one is false
let sorted = false, spiral = false, month = 0;
const calmQuery = matchMedia("(prefers-reduced-motion: reduce)");
const stage = $("stage"), title = $("title"), track = $("track");
const toastEl = $("toast");
let toastT;
const toast = s => { toastEl.textContent = s; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 3200); };

/* ---------- the mystery box: one tumbling candy cube, drawn once, shared by every future day ---------- */
const FR = 48, FS = 256, COLS = 8;
let atlas = null;
function drawAtlas() {
  atlas = document.createElement("canvas");
  atlas.width = COLS * FS; atlas.height = FR / COLS * FS;
  const g = atlas.getContext("2d"), H = FS * .285;
  const rot = ([x, y, z], a) => {
    const c = Math.cos(a), s = Math.sin(a); [x, z] = [x * c + z * s, z * c - x * s];
    const t = -.5, ct = Math.cos(t), st = Math.sin(t); [y, z] = [y * ct - z * st, y * st + z * ct];
    const r = -.13, cr = Math.cos(r), sr = Math.sin(r);
    return [x * cr - y * sr, x * sr + y * cr, z];
  };
  const faces = [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]]];
  for (let f = 0; f < FR; f++) {
    const cx = (f % COLS + .5) * FS, cy = ((f / COLS | 0) + .5) * FS;
    faces.map(([n, u, v]) => ({n: rot(n, f / FR * Math.PI / 2), u: rot(u, f / FR * Math.PI / 2), v: rot(v, f / FR * Math.PI / 2)}))
      .sort((a, b) => a.n[2] - b.n[2]).forEach(({n, u, v}) => {
        const front = n[2] > 0;
        g.setTransform(u[0], u[1], v[0], v[1], cx + n[0] * H, cy + n[1] * H);
        const hue = 212 + n[0] * 95 + n[1] * 175, gr = g.createLinearGradient(-H, -H, H, H);
        gr.addColorStop(0, `hsl(${hue - 35} 100% 74%)`); gr.addColorStop(.5, `hsl(${hue} 95% 66%)`); gr.addColorStop(1, `hsl(${hue + 45} 100% 68%)`);
        g.globalAlpha = front ? .86 : .5;
        g.fillStyle = gr; g.beginPath(); g.roundRect(-H, -H, H * 2, H * 2, H * .2); g.fill();
        if (!front) return;
        g.globalAlpha = .95; g.strokeStyle = "#fff"; g.lineWidth = H * .13;
        g.beginPath(); g.roundRect(-H * .86, -H * .86, H * 1.72, H * 1.72, H * .22); g.stroke();
        g.font = `700 ${H * 1.65}px "Libre Baskerville",serif`; g.textAlign = "center"; g.textBaseline = "alphabetic";
        g.globalAlpha = 1; g.fillStyle = "#fff"; g.fillText("?", 0, H * .58);
      });
  }
}

/* ---------- the reel: a sample day shows a little wheel of icons that spins, settles and spins again ---------- */
const RS = 168, SLOT = .92;            // canvas size, and the angle between two icons on the wheel
let icons = null;
function drawIcons() {
  icons = ICONS.map(d => {
    const c = document.createElement("canvas"); c.width = c.height = RS;
    const g = c.getContext("2d"), k = RS / 72;
    g.setTransform(k, 0, 0, k, RS / 3, RS / 3);
    g.lineWidth = 1.6; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#111"; g.stroke(new Path2D(d));
    return c;
  });
}
function reel(t, now) {
  icons || drawIcons();
  const T = 3.6 + t.o % 7 * .4, at = now / 1000 / T + t.o * .37, n = Math.floor(at), q = Math.min(1, (at - n) / .5), hop = 4 + t.o % 3;
  const pos = calm() ? t.o * 5 : t.o * 5 + n * hop + hop * (1 + 1.9 * (q - 1) ** 3 + .9 * (q - 1) ** 2);      // runs past a touch, then drops back
  if (pos === t.frame) return;
  t.frame = pos; const g = t.ctx; g.clearRect(0, 0, RS, RS);
  for (let i = Math.floor(pos) - 1; i <= Math.floor(pos) + 2; i++) {
    const a = (i - pos) * SLOT, c = Math.cos(a); if (c <= .08) continue;
    g.globalAlpha = c ** 2.2; g.drawImage(icons[mod(i, icons.length)], 0, RS / 2 + Math.sin(a) * RS * .56 - RS / 2 * c, RS, RS * c);
  }
}

/* ---------- one square per day ---------- */
const tiles = new Map();
const golden = 2.399963;
function makeTile(key) {
  const el = document.createElement("button");
  el.type = "button";
  const lab = document.createElement("span"), pic = document.createElement("span");
  lab.className = "lab"; pic.className = "pic"; el.append(lab, pic);
  const o = ordinal(key), a = o * golden, q = (o * 7 % 11) / 10, r = .74 + .5 * q;
  const t = {key, o, el, lab, pic, x: Math.cos(a) * r, y: Math.sin(a) * r, ph: (o * 1.7) % 6.283,
    m: 0, to: 0, wait: 0, u: 0, sx: 0, sy: 0, ss: 0, near: false, i: -1, on: false, sig: "", src: "", inMonth: false};
  el.style.zIndex = 1;
  el.addEventListener("click", () => { if (!dragged) press(t); });
  el.addEventListener("focus", () => { if (t.inMonth && el.matches(":focus-visible")) reveal(t); });
  dress(t);
  let after = null;
  for (const [, x] of tiles) if (x.o > o && (!after || x.o < after.o)) after = x;
  stage.insertBefore(el, after?.el ?? null);
  return t;
}
function dress(t) {
  const d = days.get(t.key), kind = d ? d.sample ? "reel" : "photo" : t.key > today ? "box" : "empty";
  const cover = d?.media?.[0], src = cover ? cover.src || "/_blob/" + cover.thumb : "";
  const sig = [kind, src, d?.rating, t.key === today, t.inMonth, cover?.kind].join();
  if (sig === t.sig) return;
  t.sig = sig; t.kind = kind; t.src = src;
  t.el.className = `day ${kind}${t.key === today ? " today" : ""}${cover?.kind === "video" ? " video" : ""}${t.on ? " on" : ""}`;
  t.lab.textContent = nth(t.key) + (t.inMonth ? "" : " " + fmt(t.key, {month: "short"}));
  if (d && RATES[d.rating]) { const i = document.createElement("i"); i.style.background = RATES[d.rating].c; t.lab.append(i); }
  t.el.setAttribute("aria-label", longDate(t.key) + (d ? (RATES[d.rating] ? `, ${RATES[d.rating].name}` : "") + (d.sample ? ", sample" : "") : kind === "box" ? ", still a mystery" : ", nothing yet, add this day"));
  t.pic.replaceChildren(); t.ctx = null; t.img = null; t.frame = -1;
  if (kind === "box" || kind === "reel") {
    const c = document.createElement("canvas"); c.width = c.height = kind === "box" ? FS : RS; t.pic.append(c); t.ctx = c.getContext("2d");
  }
}
function wake(t) {          // load the picture only once the square comes into view
  if (t.kind !== "photo" || t.img || !t.src) return;
  t.img = new Image(); t.img.alt = ""; t.img.draggable = false; t.img.decoding = "async"; t.img.src = t.src;
  t.pic.append(t.img);
}
const isOwner = () => window.claude?.gate?.open() !== false;
function press(t) {
  const d = days.get(t.key);
  if (d && !(d.sample && isOwner())) return openViewer(t.key, t.el);
  if (t.key > today) {
    t.el.classList.remove("nope"); void t.el.offsetWidth; t.el.classList.add("nope");
    return toast(`Not yet, champ. This one opens on ${fmt(t.key, {day: "numeric", month: "long"})}.`);
  }
  openEditor(t.key);
}

/* ---------- which days exist ---------- */
function refresh() {
  if (loaded || storeDown) samples = sampleDays(today, addDays, ordinal, real.size > 0);
  days = new Map([...samples, ...real]);
  order = [...days.keys()].sort().reverse();
  for (const [k, t] of tiles) if (!days.has(k) && !t.inMonth && !t.near) { if (t.m > 0) t.to = 0; else { t.el.remove(); tiles.delete(k); } }
  for (const t of tiles.values()) t.i = -1;
  order.forEach((k, i) => {
    let t = tiles.get(k); if (!t) tiles.set(k, t = makeTile(k));
    t.i = flip.wall ? order.length - 1 - i : i; t.fi ??= t.i;
    t.el.style.zIndex = (order.length - t.i) * 2;
  });
  const [lo, hi] = range();
  if (!month) month = Math.min(hi, Math.max(lo, monthOf(today)));
  layMonth(true); laySpiral();
  for (const t of tiles.values()) dress(t);
  const has = !!days.get(today), say = has ? "Open today" : "Add today"; $("add").classList.toggle("has", has); $("add").title = say; $("add").setAttribute("aria-label", say);
  $("note").hidden = !storeDown;
  title.style.zIndex = order.length ? order.length * 2 - 1 : 0;
  measure();
}
const range = () => {
  const first = order.length ? monthOf(order[order.length - 1]) : Infinity, now = monthOf(today);
  return [Math.min(2027 * 12, now, first), Math.max(2027 * 12, Math.floor(now / 12) * 12) + 11];
};

/* ---------- the month: 4 rows, 7 columns, row 4 also carries 29, 30 and 31 ---------- */
let rows = [[], [], [], []];
const off = [0, 0, 0, 0], fling = [0, 0, 0, 0];
let hoverRow = -1, dragged = false;
function layMonth(keep) {
  const y = Math.floor(month / 12), m = month % 12, n = new Date(y, m + 1, 0).getDate();
  rows = [[], [], [], []];
  const want = new Set();
  if (sorted) for (let d = 1; d <= n; d++) {
    const k = `${y}-${pad(m + 1)}-${pad(flip.month ? n + 1 - d : d)}`, row = Math.min(3, (d - 1) / 7 | 0);
    let t = tiles.get(k); if (!t) tiles.set(k, t = makeTile(k));
    t.row = row; t.col = rows[row].length; rows[row].push(t); want.add(t);
    if (!t.inMonth) { t.inMonth = true; t.to = 1; if (!keep) t.wait = calm() ? 0 : (t.col * .035 + row * .05); dress(t); }
  }
  for (const t of tiles.values()) if (t.inMonth && !want.has(t)) { t.inMonth = false; t.to = 0; t.wait = 0; dress(t); }
  if (!keep) { off.fill(0); fling.fill(0); }
  const [lo, hi] = range();
  $("month").textContent = `${MONTHS[m]} ${y}`;
  $("prev").disabled = month <= lo; $("next").disabled = month >= hi;
}
function go(step) {
  const [lo, hi] = range(), to = Math.min(hi, Math.max(lo, month + step));
  if (to !== month) { month = to; layMonth(); }
}
const spot = {wall: 0, spiral: 0}, place = () => spiral ? "spiral" : "wall";
function moveTo(was) {         // the wall and the spiral share one scrollbar, so each keeps its own place
  spot[was] = scrollY; measure(); scrollTo(0, spot[place()]); scrollAt = scrollY;
}
const mode = () => sorted ? "month" : spiral ? "spiral" : "wall";
const setMode = m => { if (m === "month") setSorted(true); else if (m === "spiral") setSpiral(true); else { setSorted(false); setSpiral(false); } };
const newestFirst = () => flip[mode()] === (mode() !== "wall");
function showMode() {
  for (const b of $("modes").children) b.toggleAttribute("aria-current", b.dataset.mode === mode());
  for (const b of $("modes").querySelectorAll("[aria-current]")) b.setAttribute("aria-current", "true");
  const say = `Sort: ${newestFirst() ? "newest" : "oldest"} first`; $("order").title = say; $("order").setAttribute("aria-label", say);
  $("order").classList.toggle("up", !newestFirst());
}
let refold = false;                   // the shell closes, changes order, and opens again
function flipOrder() {
  const m = mode();
  if (m === "spiral" && refold) return;
  flip[m] = !flip[m];
  if (m === "wall") { scrollTo(0, 0); refresh(); }
  if (m === "month") {
    for (const row of rows) for (const t of row) { t.ox = t.px; t.oy = t.py; t.mv = 1; }
    layMonth(true); off.fill(0);
  }
  if (m === "spiral") { if (calm()) { laySpiral(); scrollTo(0, 0); } else refold = true; }
  showMode(); toast(newestFirst() ? "Newest first" : "Oldest first");
}
function setSpiral(v) {
  if (v === spiral) return;
  const was = place();
  if (v && sorted) setSorted(false);
  spiral = v; moveTo(was);
  if (v) { sc = scrollY / STEP; laySpiral(); for (const t of tiles.values()) t.u = calm() ? 1 : 0; document.documentElement.classList.add("spiral"); }
  showMode();
}
function setSorted(v) {
  if (v === sorted) return;
  if (v) setSpiral(false);
  sorted = v;
  if (v) month = Math.min(range()[1], Math.max(range()[0], month));
  document.documentElement.classList.toggle("sorted", v);
  document.documentElement.classList.toggle("locked", v);
  $("monthbar").inert = !v;
  layMonth(); showMode();
}
function reveal(t) {      // keyboard focus brings the square to the middle of its row
  const c = mod((t.col + .5) * cw + off[t.row], rows[t.row].length * cw);
  if (c < cw / 2 || c > calW - cw / 2) off[t.row] += calW / 2 - c;
}

/* ---------- geometry ---------- */
let W = 1, H = 1, cw = 1, rh = 1, top0 = 0, calW = 1, size = 1, wallSize = 1, hx = 1, hy = 1, cam = 0, g = 0, gTo = 0;
const DZ = 380, FAR = 7200, SCROLL = 1.5, TITLE_Z = 200, BASE = 240, PERS = 900;
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const calm = () => calmQuery.matches;
function measure() {
  W = stage.clientWidth; H = stage.clientHeight;
  // the calendar is a smaller block in the middle, with white space on every side; its rows slide and fade inside it
  const phone = W <= 760, few = W <= 600, block = phone ? H - 150 : Math.min(H * .7, W * .52), top = phone ? 74 : (H - 40 - block) / 2, bar = phone ? 0 : 74;
  calW = few ? W - 48 : phone ? W - 80 : Math.min(W * .7, block * 1.75);
  cw = calW / (few ? 3 : 7);
  top0 = top + bar; rh = (block - bar) / 4;
  size = Math.max(32, Math.min(cw * (few ? .72 : .6), rh - (few ? 58 : 50)));
  document.documentElement.style.setProperty("--cal", top + "px");
  wallSize = clamp(Math.min(W, H) * .21, 92, 200);
  hx = W / 2 - wallSize * .42; hy = H / 2 - wallSize * .5 - 78;
  const depth = order.length ? Math.max(TITLE_Z + 500, (order.length - 1) * DZ) : 0;
  track.style.height = H + (spiral ? ring.length * LAPS * STEP : depth / SCROLL) + "px";
  R0 = W <= 760 ? Math.max(W, H) * .36 : H * .43;
  const c = $("shell"), dpr = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
}
new ResizeObserver(measure).observe(stage);

/* ---------- the spiral: every day of the year on one shell that winds inward and never ends ---------- */
// Each day sits a little further round and a little smaller than the one before, so flying in always looks the same.
// The large outer days are the real squares; the hundreds of small ones further in are painted on one canvas.
const TURN = Math.PI * 2 / 24, SHRINK = Math.log(.987), BIG = 38, STEP = 34, LAPS = 24, pen = $("shell").getContext("2d");
let ring = [], ringSig = "", R0 = 400, gs = 0, sc = 0, rot = -2.2, shell = [];
function laySpiral() {
  const first = order.length ? order[order.length - 1] : "9999", a = first < "2027-01-01" ? first : "2027-01-01";
  const z = `${Math.max(2027, +today.slice(0, 4))}-12-31`;
  const sig = [a, z, flip.spiral, flip.spiral && today].join(); if (sig === ringSig) return;
  ringSig = sig; ring = []; for (let k = a; k <= z; k = addDays(k, 1)) ring.push(k);
  if (flip.spiral) { const n = Math.max(0, ring.indexOf(today) + 1), past = ring.splice(0, n).reverse(); ring = [...past, ...ring.reverse()]; }   // today on the rim, winding back
}
const thumbs = new Map();
const thumb = src => { let i = thumbs.get(src); if (!i) { i = new Image(); i.decoding = "async"; i.src = src; thumbs.set(src, i); } return i.complete && i.naturalWidth ? i : null; };
function drawSpiral(now, dt) {
  const still = calm();
  if (refold && (!spiral || gs < .08)) { refold = false; laySpiral(); if (spiral) { scrollTo(0, 0); scrollAt = sc = 0; } }
  gs = still ? +spiral : clamp(gs + (refold ? -dt / .9 : spiral ? dt / 1.7 : -dt / 1.1));
  if (!gs) {
    if (shell.length) { shell = []; for (const t of tiles.values()) { t.near = false; t.u = 0; } document.documentElement.classList.remove("spiral"); }
    return;
  }
  if (spiral) sc = still ? scrollY / STEP : sc + (scrollY / STEP - sc) * (1 - Math.exp(-dt * 7));
  if (!still && !tabbing()) rot += dt * .022;
  const E = ease(gs), c = sc - (1 - E) * 170, n = ring.length, reach = Math.hypot(W, H) / 2 + 160;
  const wide = W > 760 ? 1.16 : 1, out = Math.log(reach / R0) / SHRINK;       // how many days past the rim are still on screen
  pen.clearRect(0, 0, W, H); shell = [];
  for (const t of tiles.values()) t.near = false;
  for (let v = Math.max(0, Math.ceil(c + out)), end = Math.floor(Math.max(0, c + out)) + n; v < end; v++) {
    const d = v - c, k = Math.exp(d * SHRINK), r = R0 * k; if (r < 1.2) break;
    const a = v * TURN + rot, s = r * .148, deep = 1 - Math.min(1, k);
    const x = W / 2 + Math.cos(a) * r * wide - px * 46 * deep, y = H / 2 + Math.sin(a) * r - py * 34 * deep;
    if (x < -s || x > W + s || y < -s || y > H + s) continue;
    const key = ring[v % n], fog = .3 + .7 * Math.min(1, k * 1.7), day = days.get(key);
    let t = tiles.get(key);
    if (s >= BIG && gs > .2) {
      if (!t) { tiles.set(key, t = makeTile(key)); t.u = 1; }
    }
    if (t && !t.near) { t.sx = x; t.sy = y; t.ss = s; t.sf = fog; t.near = s >= BIG || (t.on && t.u < 1); if (t.near && (s >= BIG || t.u < 1)) continue; }
    shell.push({key, x, y, s, v});
    pen.globalAlpha = fog * E;
    const src = day?.media[0] && (day.media[0].src || "/_blob/" + day.media[0].thumb), im = src && s > 5 ? thumb(src) : null;
    if (im) pen.drawImage(im, x - s / 2, y - s / 2, s, s);
    else if (!day && key > today && atlas && s > 5) { const f = still ? 14 : Math.floor(mod(now / 62 + v * 5, FR)); pen.drawImage(atlas, f % COLS * FS, (f / COLS | 0) * FS, FS, FS, x - s * .6, y - s * .6, s * 1.2, s * 1.2); }
    else { pen.fillStyle = day ? RATES[day.rating]?.c ?? "#ccc" : key > today ? "#d58cf0" : "#e4e4e4"; pen.fillRect(x - s / 2, y - s / 2, s, s); }
  }
  pen.globalAlpha = 1;
}
const tabbing = () => { const a = document.activeElement; return stage.contains(a) && a.matches(":focus-visible"); };
stage.addEventListener("click", e => {       // a small day further in: fly to it
  if (!spiral || e.target.closest(".day")) return;
  let best = null, near = 26;
  for (const q of shell) { const m = Math.hypot(q.x - e.clientX, q.y - e.clientY) - q.s / 2; if (m < near) { near = m; best = q; } }
  if (best) scrollTo({top: Math.max(0, best.v - 6) * STEP, behavior: calm() ? "auto" : "smooth"});
});

/* ---------- the loop ---------- */
let last = 0, px = 0, py = 0, mx = 0, my = 0;
function put(t, x, y, s, o, label, fog) {
  const on = o > .012 && x > -W * .6 && x < W * 1.6 && y > -H * .6 && y < H * 1.6;
  if (on !== t.on) { t.on = on; t.el.classList.toggle("on", on); }
  if (!on) return;
  wake(t);
  t.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
  t.el.style.opacity = o < .02 ? 0 : o.toFixed(3);      // a day waiting off to the side stays reachable by keyboard
  t.el.style.pointerEvents = o < .3 ? "none" : "";
  const f = Math.round(fog * 24) / 24;      // squares stay solid and fade to white, like mist
  if (f !== t.f) { t.f = f; t.lab.style.opacity = f; t.pic.style.setProperty("--fog", f); }
  const l = label.toFixed(2);
  if (l !== t.l) { t.l = l; t.lab.style.transform = `scale(${l})`; }
}
function tumble(t, now) {
  if (!t.ctx || !t.on) return;
  if (t.kind === "reel") return reel(t, now);
  if (!atlas) return;
  const f = calm() ? 14 : Math.floor(mod(now / 62 + t.o * 5, FR));
  if (f === t.frame) return;
  t.frame = f; t.ctx.clearRect(0, 0, FS, FS);
  t.ctx.drawImage(atlas, f % COLS * FS, (f / COLS | 0) * FS, FS, FS, 0, 0, FS, FS);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if ($("viewer").open || $("editor").open) return;
  glide(dt);
  const still = calm(), want = (spiral ? spot.wall : scrollY) * SCROLL;
  cam = still ? want : cam + (want - cam) * (1 - Math.exp(-dt * 7));
  px += (mx - px) * (1 - Math.exp(-dt * 3)); py += (my - py) * (1 - Math.exp(-dt * 3));
  gTo = sorted ? 1 : 0;
  g = still ? gTo : g < gTo ? Math.min(gTo, g + dt / 1.25) : Math.max(gTo, g - dt / 1.25);
  const G = ease(g), pull = G * 2200, speed = calW / 95;
  const paused = tabbing(), S = ease(gs);

  for (let r = 0; r < 4; r++) {
    if (drag?.row === r) continue;
    fling[r] *= Math.exp(-dt * 3);
    off[r] += fling[r] * dt;
    if (!still && sorted && hoverRow !== r && !paused) off[r] += (r % 2 ? -1 : 1) * speed * dt * clamp(g * 2 - 1);
  }
  drawSpiral(now, dt);
  // title, hanging in the same space as the days
  const td = TITLE_Z - cam + pull, ts = PERS / Math.max(60, PERS + td), rest = PERS / (PERS + TITLE_Z);
  const to = clamp((td + 620) / 380) * (1 - clamp(g * 2.2)) * (1 - clamp(gs * 2.6));
  title.style.opacity = to; title.style.visibility = to ? "" : "hidden";
  title.style.transform = `translate(${still ? 0 : px * -10}px,${still ? 0 : py * -8}px) scale(${ts / rest})`;

  for (const [k, t] of tiles) {
    if (t.wait > 0) t.wait -= dt;
    else if (t.m !== t.to) t.m = still ? t.to : t.m < t.to ? Math.min(1, t.m + dt / 1.05) : Math.max(0, t.m - dt / .85);
    // where a square is on its way between the wall or month (0) and the spiral (1)
    if (t.i >= 0 && t.fi !== t.i) { t.fi += (t.i - t.fi) * (1 - Math.exp(-dt * 3.2)); if (still || Math.abs(t.i - t.fi) < .004) t.fi = t.i; }
    const shown = t.inMonth || (t.i >= 0 && t.fi * DZ - cam < FAR && t.fi * DZ - cam > -600);
    if (!gs) t.u = 0; else if (spiral) t.u = still ? 1 : Math.min(1, t.u + dt / 1.5);
    else if (shown) t.u = still ? 0 : Math.max(0, t.u - dt / 1.05);
    if (!t.to && !t.m && t.i < 0 && !t.near) { t.el.remove(); tiles.delete(k); continue; }
    const e = ease(t.m);
    let x, y, s, o;
    const d = (t.i < 0 ? 14 : t.fi) * DZ + 30 - cam * (t.i < 0 ? 0 : 1) + pull;
    if (!e && !t.near && (d > FAR + 400 || d < -760 || (gs && t.u === 1))) { if (t.on) { t.on = false; t.el.classList.remove("on"); } continue; }
    const p = Math.min(3.4, PERS / Math.max(50, PERS + d)), bob = still ? 0 : 1, q = p > 1 ? p : .34 + .66 * p;   // far days settle in a ring, so the middle stays clear
    x = W / 2 + clamp(t.x * W * .5, -hx, hx) * q + bob * (Math.sin(now / 2600 + t.ph) * 9 - px * 34) * p;
    y = H / 2 + clamp((W <= 600 ? Math.sign(t.y) * (.3 + .7 * Math.abs(t.y)) : t.y) * H * .5, -hy, hy) * q + bob * (Math.cos(now / 3100 + t.ph * 2) * 11 - py * 24) * p + 10 * p;
    s = wallSize * p / BASE;
    let fog = clamp(1 - d / FAR) ** 1.6;
    o = t.i < 0 || fog < .02 ? 0 : clamp((d + 700) / 260) * (t.inMonth ? 1 : 1 - clamp(g * 1.6 - .3));
    let label = 1;
    if (e) {
      const N = rows[t.row]?.length || 7, period = N * cw;
      if (t.inMonth) { t.px = mod((t.col + .5) * cw + off[t.row], period); t.edge = clamp(Math.min(t.px, calW - t.px) / (cw * .46), .013); t.px += (W - calW) / 2; t.py = top0 + (t.row + .5) * rh + 14; }
      if (t.mv > 0) { t.mv = still ? 0 : Math.max(0, t.mv - dt / .9); const q = ease(t.mv); t.px += (t.ox - t.px) * q; t.py += (t.oy - t.py) * q; }
      const ms = size / BASE;
      x += (t.px - x) * e; y += (t.py - y) * e; s += (ms - s) * e; o += (t.edge - o) * e; fog += (1 - fog) * e;
      label = 1 + (clamp(size / 6, 12.5, 18) / 24 / ms - 1) * e;
    }
    if (gs) {
      if (!shown || o < .02) t.u = Math.max(t.u, +!!t.near);
      const u = ease(t.u);
      if (t.near) {
        const ss = t.ss / BASE; o = o * (1 - u) + (shown ? 1 : S) * u;
        x += (t.sx - x) * u; y += (t.sy - y) * u; s += (ss - s) * u; fog += (t.sf - fog) * u;
        label += ((t.ss < 44 ? 0 : clamp(t.ss * .2, 11, 15) / 24 / ss) - label) * u;
      } else o *= 1 - Math.max(u, spiral ? clamp(gs * 2) : 0);
    }
    put(t, x, y, s, o, label, fog);
    tumble(t, now);
  }
}

/* ---------- pointer: parallax, row hover, row drag ---------- */
let drag = null;
const rowAt = y => { const r = Math.floor((y - top0) / rh); return r >= 0 && r < 4 ? r : -1; };
addEventListener("pointermove", e => {
  if (e.pointerType === "mouse") { mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; hoverRow = sorted && e.target.closest?.("#stage") ? rowAt(e.clientY) : -1; }
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, now = performance.now();
  if (Math.abs(e.clientX - drag.x0) > 7) dragged = true;
  if (dragged) { off[drag.row] += dx; const v = dx / Math.max(8, now - drag.t) * 1000; drag.v = drag.v * .6 + v * .4; }
  drag.x = e.clientX; drag.t = now;
});
stage.addEventListener("pointerdown", e => {
  dragged = false;
  if (!sorted || e.button) return;
  const row = rowAt(e.clientY);
  if (row >= 0) drag = {id: e.pointerId, row, x: e.clientX, x0: e.clientX, t: performance.now(), v: 0};
});
const drop = e => { if (drag && e.pointerId === drag.id) { if (dragged && !calm() && performance.now() - drag.t < 80) fling[drag.row] = clamp(drag.v, -2600, 2600); drag = null; } };
addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
document.documentElement.addEventListener("pointerleave", () => hoverRow = -1);
stage.addEventListener("wheel", e => {
  if (!sorted || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault(); const r = rowAt(e.clientY); if (r >= 0) off[r] -= e.deltaX;
}, {passive: false});
addEventListener("keydown", e => {
  if ($("editor").open) return;
  const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
  if ($("viewer").open) { if (step && !e.target.closest("video")) turn(-step); return; }
  if (step && sorted) go(step);
  if (e.key === "Escape") { setSorted(false); setSpiral(false); }
});
$("modes").onclick = e => { const m = e.target.dataset.mode; if (m) setMode(m); };
$("order").onclick = flipOrder;
$("prev").onclick = () => go(-1);
$("next").onclick = () => go(1);
$("add").onclick = () => days.get(today) ? openViewer(today, $("add")) : openEditor(today);

/* ---------- reading a day ---------- */
let viewing = null, viewed = "";
function fillViewer(key) {
  const d = days.get(key), R = RATES[d.rating];
  viewing = key; viewed = JSON.stringify(d);
  $("viewer").style.setProperty("--c", R?.c ?? "#fff"); $("viewer").style.setProperty("--on", R?.on ?? "#000");
  $("vdate").textContent = longDate(key) + (d.sample ? " (sample)" : "");
  $("vrate").textContent = R?.name ?? ""; $("vtext").textContent = d.text || "";
  $("vedit").hidden = !isOwner();
  const box = $("vmedia"); box.classList.toggle("many", d.media.length > 1); box.scrollLeft = 0;
  box.tabIndex = d.media.length > 1 ? 0 : -1;
  box.replaceChildren(...d.media.map((m, i) => {
    const src = m.src || "/_blob/" + m.id;
    if (m.kind === "video") {
      const v = document.createElement("video");
      Object.assign(v, {controls: true, playsInline: true, loop: true, muted: true, autoplay: i === 0, src}); if (m.thumb) v.poster = "/_blob/" + m.thumb;
      return v;
    }
    const im = new Image(); im.alt = `Photo ${i + 1} of ${d.media.length}`; im.src = src; return im;
  }));
  const at = order.indexOf(key);
  $("volder").disabled = at >= order.length - 1; $("vnewer").disabled = at <= 0;
}
function openViewer(key, from) {
  fillViewer(key);
  const v = $("viewer"), r = from.getBoundingClientRect();
  v.showModal();
  if (!calm()) v.animate([{clipPath: `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px)`}, {clipPath: "inset(0)"}], {duration: 520, easing: "cubic-bezier(.7,0,.15,1)"});
}
const turn = n => { const k = order[order.indexOf(viewing) + n]; if (k) fillViewer(k); };
$("volder").onclick = () => turn(1); $("vnewer").onclick = () => turn(-1);
$("vclose").onclick = () => $("viewer").close();
$("viewer").addEventListener("close", () => { $("vmedia").replaceChildren(); viewing = null; });
$("vedit").onclick = () => { const k = viewing; $("viewer").close(); openEditor(k); };

/* ---------- writing a day ---------- */
let draft = null, busy = false, asking = null, quota = "";
$("rates").innerHTML = RATES.map((r, i) => `<label class="rate" style="--c:${r.c};--on:${r.on}"><input type="radio" name="rate" id="rate${i}" value="${i}"><span>${r.name}</span></label>`).join("");
const same = () => !draft || JSON.stringify([draft.text, draft.rating, draft.items.map(i => i.id || "new")]) === draft.was;
function openEditor(key, keep) {
  if (window.claude?.gate && !window.claude.gate.open()) return void window.claude.gate.ask(() => openEditor(key, keep));
  const d = real.get(key);
  draft = {key, text: d?.text ?? "", rating: d?.rating ?? null, items: (d?.media ?? []).map(m => ({...m})), base: d?.updatedAt ?? null};
  draft.was = JSON.stringify([draft.text, draft.rating, draft.items.map(i => i.id)]);
  if (keep) { draft.text = keep.text; draft.rating = keep.rating; }
  $("edate").textContent = longDate(key);
  $("words").value = draft.text;
  RATES.forEach((_, i) => $("rate" + i).checked = draft.rating === i);
  $("del").hidden = !d; $("eerr").textContent = ""; ask(null); drawSlots();
  if (!$("editor").open) $("editor").showModal();
  $("editor").scrollTop = 0;
  if (assets) assets.list().then(({usage: u}) => {
    const p = Math.max(u.bytes / u.maxBytes, u.files / u.maxFiles);
    quota = p > .5 ? ` Storage is ${Math.round(p * 100)}% full.` : ""; hint();
  }).catch(() => {});
}
const hint = () => $("slothint").textContent = "Up to three photos or videos of up to 15 seconds. The first one becomes the square on your wall." + quota;
function drawSlots() {
  hint();
  const out = draft.items.map((it, i) => {
    const s = document.createElement("div"); s.className = "slot";
    const url = it.preview || "/_blob/" + it.thumb;
    const vid = it.file && Media.isVideo(it.file), m = document.createElement(vid ? "video" : "img");
    if (vid) { m.muted = m.playsInline = m.autoplay = m.loop = true; } else m.alt = `Picture ${i + 1}`;
    m.src = url;
    const c = document.createElement("button"); c.type = "button"; c.className = "cover" + (i ? "" : " is"); c.textContent = i ? "Put first" : "On the wall"; c.disabled = !i;
    c.onclick = () => { draft.items.unshift(draft.items.splice(i, 1)[0]); drawSlots(); };
    const x = document.createElement("button"); x.type = "button"; x.className = "x"; x.textContent = "Remove"; x.setAttribute("aria-label", `Remove picture ${i + 1}`);
    x.onclick = () => { draft.items.splice(i, 1); drawSlots(); };
    const b = document.createElement("span"); b.className = "bar"; it.bar = b;
    s.append(m, c, x, b); return s;
  });
  for (let i = out.length; i < 3; i++) {
    const b = document.createElement("button"); b.type = "button"; b.className = "slot" + (i ? "" : " first"); b.textContent = i ? "Add" : "Add a photo"; b.onclick = () => $("file").click(); out.push(b);
  }
  $("slots").replaceChildren(...out);
}
function take(files) {
  const ok = [...files].filter(f => /^(image|video)\//.test(f.type) || Media.isVideo(f)), room = 3 - draft.items.length;
  $("eerr").textContent = ok.length > room ? "A day holds three at most, so the extra ones were left out." : ok.length < files.length ? "Only photos and videos can go here." : "";
  for (const file of ok.slice(0, room)) draft.items.push({file, preview: URL.createObjectURL(file)});
  drawSlots();
}
$("file").onchange = e => { if (draft) take(e.target.files); e.target.value = ""; };
$("editor").addEventListener("dragover", e => e.preventDefault());
$("editor").addEventListener("drop", e => { e.preventDefault(); if (draft && !busy) take(e.dataTransfer.files); });
$("words").oninput = e => draft.text = e.target.value;
$("rates").onchange = e => draft.rating = +e.target.value;

function ask(q) {
  asking = q; $("ask").hidden = !q; $("acts").hidden = !!q;
  if (q) { $("asktext").textContent = q.text; $("askyes").textContent = q.yes; $("askno").textContent = q.no; $("askyes").focus(); }
}
$("askyes").onclick = () => { const q = asking; ask(null); q.run(); };
$("askno").onclick = () => ask(null);
const shut = () => { draft?.items.forEach(i => i.preview && URL.revokeObjectURL(i.preview)); dropUploads(draft?.items ?? []); draft = null; $("editor").close(); };
const leave = () => { if (busy) return; same() ? shut() : ask({text: "Leave without saving?", yes: "Leave", no: "Keep writing", run: shut}); };
$("cancel").onclick = leave;
$("editor").addEventListener("cancel", e => { e.preventDefault(); asking ? ask(null) : leave(); });
$("del").onclick = () => ask({text: "Delete this day and its photos for good?", yes: "Delete day", no: "Keep it", run: remove});
const dropUploads = items => { for (const i of items) if (i.fresh) for (const id of [i.id, i.thumb]) if (id) assets?.delete(id).catch(() => {}); };

const WHY = {
  too_large: "That file is too big even after shrinking. Try a shorter clip.",
  quota_or_state: "Your storage is full. Remove a few old videos, then save again.",
  quota_exceeded: "Your storage is full. Remove a few old videos, then save again.",
  rate_limited: "Too many uploads at once. Wait a moment, then save again.",
  unreadable: "This browser can't open one of those files. Add it from your phone, or export it as a JPG or MP4.",
  timeout: "One of those files took too long to open. Try a shorter clip.",
  stalled: "The video stopped while it was being shrunk. Keep this page in front and save again.",
  norecorder: "This browser can't shrink videos. Use a clip under 3 MB in MP4 format."
};
const why = e => WHY[e?.code] || WHY[e?.message] || (/decode|InvalidState/i.test(e?.name + e?.message) ? WHY.unreadable : e?.code === "unsupported_type" ? e.message : "That didn't save. Your words are still here, so check your connection and try again.");
const working = (v, s) => { busy = v; $("form").classList.toggle("busy", v); for (const b of ["save", "cancel", "del"]) $(b).disabled = v; $("save").textContent = s || "Save day"; };

$("form").addEventListener("submit", async e => {
  e.preventDefault();
  if (busy || !draft) return;
  const D = draft, err = $("eerr"); err.textContent = "";
  if (!D.items.length) return void (err.textContent = "Add at least one photo or video, so the day has a square.");
  if (!db || !loaded) return void (err.textContent = "Can't reach your saved days yet. Keep this open and try again in a moment.");
  const AC = window.AudioContext || window.webkitAudioContext;
  let audio = null, trimmed = false;
  if (D.items.some(i => i.file && !i.id && Media.isVideo(i.file)) && AC) { audio = new AC(); audio.resume().catch(() => {}); }
  working(true, "Saving…");
  try {
    for (const [n, it] of D.items.entries()) {
      if (it.id && it.thumb) continue;
      if (!assets) throw {code: "none"};
      working(true, `Saving ${n + 1} of ${D.items.length}…`);
      const bar = p => it.bar.style.width = p * 100 + "%";
      it.ready ??= await Media.prepare(it.file, p => { bar(p * .7); working(true, `Shrinking video, ${Math.round(p * 100)}%`); }, audio);
      working(true, `Uploading ${n + 1} of ${D.items.length}…`); bar(.8);
      it.fresh = true;
      it.id ??= (await assets.upload(it.ready.full, {type: it.ready.type})).id;
      it.thumb ??= (await assets.upload(it.ready.thumb, {type: "image/jpeg"})).id;
      it.kind = it.ready.kind; trimmed ||= it.ready.trimmed; bar(1);
    }
    const ref = db.doc("days/" + D.key), now = await ref.get();
    if (now.exists && now.data().updatedAt !== D.base) { D.base = now.data().updatedAt; throw {clash: true}; }
    const old = now.exists ? now.data().media : [], stamp = Date.now();
    await ref.set({text: D.text.trim(), rating: D.rating, media: D.items.map(({id, thumb, kind}) => ({id, thumb, kind})), updatedAt: stamp});
    const kept = new Set(D.items.flatMap(i => [i.id, i.thumb]));
    for (const m of old) for (const id of [m.id, m.thumb]) if (!kept.has(id)) assets?.delete(id).catch(() => {});
    D.items.forEach(i => i.fresh = false);
    working(false); shut();
    if (!sorted && !spiral) scrollTo(0, Math.max(0, (tiles.get(D.key).i * DZ - 200) / SCROLL));
    toast(trimmed ? "Saved. The video was cut to its first 15 seconds." : "Saved. Hold on, champ.");
  } catch (e) {
    console.error(e);
    err.textContent = e?.clash ? "This day was changed on another device. Press Save day again to replace it with this version." : why(e);
    working(false);
  } finally { audio?.close().catch(() => {}); }
});
async function remove() {
  const k = draft.key, d = real.get(k);
  working(true, "Deleting…");
  try {
    await db.doc("days/" + k).delete();
    for (const m of d.media) for (const id of [m.id, m.thumb]) assets?.delete(id).catch(() => {});
    working(false); shut(); toast("Day deleted.");
  } catch (e) { console.error(e); $("eerr").textContent = "That didn't delete. Check your connection and try again."; working(false); }
}

/* ---------- what hand gestures may do ---------- */
let thrust = 0, thrustTo = 0, scrollAt = 0;
window.wall = {
  toast, sorted: () => sorted, sort: setSorted, spiral: () => spiral, fly: v => thrustTo = v,
  reading: () => $("viewer").open || $("editor").open,
  month: n => { const was = month; go(n); return month !== was; }
};
function glide(dt) {
  thrust += (thrustTo - thrust) * (1 - Math.exp(-dt * 5));
  if (Math.abs(thrust) < .01 || sorted) { thrust = sorted ? 0 : thrust; scrollAt = scrollY; return; }
  if (Math.abs(scrollAt - scrollY) > 60) scrollAt = scrollY;
  scrollAt = clamp(scrollAt + thrust * 760 * dt, 0, track.offsetHeight - H);
  scrollTo(0, scrollAt);
}

/* ---------- storage ---------- */
const clean = (key, d) => ({key, text: typeof d.text === "string" ? d.text : "", rating: RATES[d.rating] ? d.rating : null, updatedAt: d.updatedAt ?? null,
  media: (Array.isArray(d.media) ? d.media : []).filter(m => /^[\w-]+$/.test(m?.id) && /^[\w-]+$/.test(m?.thumb)).slice(0, 3)});
async function connect() {
  const slow = setTimeout(() => { if (!loaded) { storeDown = true; refresh(); } }, 12000);
  const dead = () => { clearTimeout(slow); storeDown = true; db = null; refresh(); };
  try { [db, assets] = await Promise.all([window.claude?.use("db") ?? null, window.claude?.use("assets") ?? null]); } catch { db = null; }
  if (!db) return dead();
  db.collection("days").onSnapshot(s => {
    if (s.metadata.fromCache && s.empty) return;
    real = new Map(s.docs.filter(d => /^\d{4}-\d\d-\d\d$/.test(d.id)).map(d => [d.id, clean(d.id, d.data())]).filter(([, d]) => d.media.length));
    if (!s.metadata.fromCache) { loaded = true; storeDown = false; clearTimeout(slow); }
    refresh();
    if (viewing) { const d = days.get(viewing); if (!d) $("viewer").close(); else if (JSON.stringify(d) !== viewed) fillViewer(viewing); }
  }, dead);
}
const tick = () => { const k = keyOf(new Date()); if (k !== today) { today = k; refresh(); } };
setInterval(tick, 20000); document.addEventListener("visibilitychange", tick);

/* ---------- start ---------- */
const hot = window.claude?.hot;
function start(was) {
  if (was?.month) month = was.month;
  refresh(); showMode();
  if (was?.sorted) setSorted(true);
  if (was?.spiral) setSpiral(true);
  if (was?.draft) openEditor(was.draft.key, was.draft);
  document.fonts.load('700 80px "Libre Baskerville"', "?").catch(() => {}).then(() => { drawAtlas(); for (const t of tiles.values()) t.frame = -1; });
  requestAnimationFrame(frame);
  connect();
}
hot?.snapshot?.(() => ({sorted, spiral, month, draft: draft && !same() ? {key: draft.key, text: draft.text, rating: draft.rating} : null}));
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
