import {guard, json} from "../lib/auth.js";
import {DAY, changeDays, readDays, tidy, usageOf} from "../lib/store.js";

const reply = docs => json({docs, usage: usageOf(docs)});
const dayOf = req => { const d = new URL(req.url, "http://x").searchParams.get("day"); return DAY.test(d) && d >= "2027-01-01" ? d : null; };

export const GET = guard(async () => reply((await readDays()).docs));
export const PUT = guard(async req => {
  const day = dayOf(req), doc = tidy(await req.json().catch(() => null));
  if (!day || !doc) return json({code: "bad"}, 400);
  return reply(await changeDays(docs => { docs[day] = doc; }));
}, true);
export const DELETE = guard(async req => {
  const day = dayOf(req);
  if (!day) return json({code: "bad"}, 400);
  return reply(await changeDays(docs => { delete docs[day]; }));
}, true);
