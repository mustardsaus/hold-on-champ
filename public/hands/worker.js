// Finds one hand in each camera frame and answers with its 21 points. Frames stay in this worker and are dropped at once.
// The tracking library tries to send usage logs; nothing may leave this site, so every other address is refused.
const ours = u => { const x = new URL(u?.url ?? u, location.href); return x.protocol === "blob:" || x.origin === location.origin; };
const realFetch = self.fetch.bind(self), open = XMLHttpRequest.prototype.open;
self.fetch = (u, o) => ours(u) ? realFetch(u, o) : Promise.reject(new TypeError("blocked"));
XMLHttpRequest.prototype.open = function (m, u, ...r) { if (!ours(u)) throw new TypeError("blocked"); return open.call(this, m, u, ...r); };
if (navigator.sendBeacon) navigator.sendBeacon = () => false;

const got = {}, TOTAL = 14936553 + 10425200;
async function load(name) {
  const r = await fetch(new URL(name, import.meta.url));
  if (!r.ok) throw new Error(`${name} ${r.status}`);
  const parts = [], rd = r.body.getReader(); got[name] = 0;
  for (let c; !(c = await rd.read()).done;) {
    parts.push(c.value); got[name] += c.value.length;
    postMessage({progress: Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / TOTAL)});
  }
  return new Blob(parts, {type: name.endsWith("wasm") ? "application/wasm" : ""});
}
// The hand model is two networks. The library wants them side by side in one plain, uncompressed bundle, so put them together here.
function bundle(nets) {
  const table = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
  const out = [], index = []; let at = 0;
  const push = b => { out.push(b); at += b.length; };
  const head = (n, set) => { const b = new Uint8Array(n); set(new DataView(b.buffer)); return b; };
  for (const {name, base64} of nets) {
    const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0)), file = new TextEncoder().encode(name), sum = crc(data), start = at;
    const gap = (4 - (at + 30 + file.length) % 4) % 4;                       // networks must begin on a multiple of four
    push(head(30, v => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint32(14, sum, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, file.length, true); v.setUint16(28, gap, true); }));
    push(file); push(new Uint8Array(gap)); push(data);
    index.push(head(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint32(16, sum, true); v.setUint32(20, data.length, true); v.setUint32(24, data.length, true); v.setUint16(28, file.length, true); v.setUint32(42, start, true); }), file);
  }
  const start = at; index.forEach(push); const size = at - start;
  push(head(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, nets.length, true); v.setUint16(10, nets.length, true); v.setUint32(12, size, true); v.setUint32(16, start, true); }));
  const all = new Uint8Array(at); let p = 0; for (const b of out) { all.set(b, p); p += b.length; }
  return all;
}
let hand, toCpu, gpu = false, seen = 0, spent = 0;
async function start() {
  const [{HandLandmarker}, wasm, model] = await Promise.all([import("./vision.mjs"), load("tracker.wasm"), load("model.json")]);
  const files = {wasmLoaderPath: new URL("tracker.js", import.meta.url).href, wasmBinaryPath: URL.createObjectURL(wasm)};
  const bytes = bundle(JSON.parse(await model.text()));
  const make = delegate => HandLandmarker.createFromOptions(files, {baseOptions: {modelAssetBuffer: bytes.slice(), delegate}, runningMode: "VIDEO", numHands: 1});
  try { hand = await make("GPU"); gpu = true; } catch { hand = await make("CPU"); }
  toCpu = async () => { const slow = hand; hand = await make("CPU"); slow.close(); };
  postMessage({ready: true});
}
onmessage = async ({data: {frame, t}}) => {
  let points = null;
  const t0 = performance.now();
  try { points = hand.detectForVideo(frame, t).landmarks[0] ?? null; } catch (e) { postMessage({error: String(e)}); return; } finally { frame.close(); }
  postMessage({points, t});
  if (gpu && ++seen > 4) { spent += performance.now() - t0; if (seen === 10) { gpu = false; if (spent / 6 > 80) toCpu().catch(() => {}); } }   // some machines are quicker without the graphics chip
};
start().catch(e => postMessage({error: String(e?.stack || e)}));
