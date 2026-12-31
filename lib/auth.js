// One passcode, kept in the WALL_PASSCODE setting on Vercel. Signing in leaves a signed cookie on the device.
// Anyone can look, but adding and changing days always needs the passcode. WALL_PRIVATE=yes asks for it to look, too.
import {createHmac, scryptSync, timingSafeEqual} from "node:crypto";

const DAYS = 180, NAME = "wall";
let cached = {};
const key = () => {
  const p = process.env.WALL_PASSCODE || "";
  if (p.length < 10) return null;
  if (cached.p !== p) cached = {p, k: scryptSync(p, "hold-on-champ", 32)};
  return cached.k;
};
const sign = (k, s) => createHmac("sha256", k).update(s).digest("base64url");
const same = (a, b) => { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && timingSafeEqual(a, b); };

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json", "cache-control": "private, no-store", ...headers}});
export const isSetUp = () => !!key();
export const isOpen = () => process.env.WALL_PRIVATE !== "yes";

export function isOwner(req) {
  const k = key(), m = /(?:^|;\s*)wall=(\d+)\.([\w-]+)/.exec(req.headers.get("cookie") || "");
  return !!(k && m && +m[1] > Date.now() && same(sign(k, m[1]), m[2]));
}
export function signIn(passcode) {          // the cookie to set, or null when the passcode is wrong
  const k = key();
  if (typeof passcode !== "string" || passcode.length > 200 || !same(scryptSync(passcode, "hold-on-champ", 32), k)) return null;
  const until = String(Date.now() + DAYS * 864e5);
  return `${NAME}=${until}.${sign(k, until)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`;
}
// Wraps a handler: reads need the owner or an open wall, writes need the owner on this very site.
export const guard = (fn, write) => async req => {
  try {
    if (!isOwner(req) && (write || !isOpen())) return json({code: "locked"}, 401);
    if (write && !sameSite(req)) return json({code: "origin"}, 403);
    return await fn(req);
  } catch (e) { console.error(e); return json({code: "server"}, 500); }
};
export const sameSite = req => {
  const o = req.headers.get("origin");
  try { return !!o && new URL(o).host === (req.headers.get("x-forwarded-host") || req.headers.get("host")); } catch { return false; }
};
