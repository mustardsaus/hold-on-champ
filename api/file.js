import {randomUUID} from "node:crypto";
import {del, get, put} from "@vercel/blob";
import {guard, json} from "../lib/auth.js";
import {ID, readDays, usageOf} from "../lib/store.js";

const TYPES = ["image/jpeg", "video/mp4", "video/webm"];
const idOf = req => {
  const u = new URL(req.url, "http://x"), id = u.searchParams.get("id") || u.pathname.split("/").pop();
  return ID.test(id) ? id : null;
};

export const GET = guard(async req => {
  const id = idOf(req), r = id && await get("media/" + id, {access: "private"});
  if (!r) return json({code: "missing"}, 404);
  const headers = {"content-type": r.blob.contentType, "x-content-type-options": "nosniff", "accept-ranges": "bytes",
    "cache-control": "private, max-age=31536000, immutable"};      // a file never changes under the same id
  const want = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (!want || !(want[1] || want[2])) return new Response(r.stream, {headers});
  const all = new Uint8Array(await new Response(r.stream).arrayBuffer()), size = all.length;      // iPhones only play video in ranges
  const from = want[1] ? +want[1] : Math.max(0, size - +want[2]), to = want[1] && want[2] ? Math.min(+want[2], size - 1) : size - 1;
  if (from > to) return new Response(null, {status: 416, headers: {"content-range": `bytes */${size}`}});
  return new Response(all.slice(from, to + 1), {status: 206, headers: {...headers, "content-range": `bytes ${from}-${to}/${size}`}});
});
export const POST = guard(async req => {
  const type = (req.headers.get("content-type") || "").split(";")[0];
  if (!TYPES.includes(type)) return json({code: "unsupported_type"}, 415);
  const body = Buffer.from(await req.arrayBuffer());
  if (!body.length || body.length > 4.4e6) return json({code: "too_large"}, 413);
  const u = usageOf((await readDays()).docs);
  if (u.bytes + body.length > u.maxBytes) return json({code: "quota_exceeded"}, 507);
  const id = randomUUID().replaceAll("-", "") + "-" + body.length.toString(36);
  await put("media/" + id, body, {access: "private", contentType: type, addRandomSuffix: false});
  return json({id});
}, true);
export const DELETE = guard(async req => {
  const id = idOf(req);
  if (!id) return json({code: "bad"}, 400);
  const used = Object.values((await readDays()).docs).some(d => d.media.some(m => m.id === id || m.thumb === id));
  if (used) return json({code: "in_use"}, 409);
  await del("media/" + id);
  return json({ok: true});
}, true);
