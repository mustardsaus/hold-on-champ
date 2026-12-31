// One-off, asked for by the owner: removes the single test entry, and nothing if anything else is stored.
import {del} from "@vercel/blob";
import {changeDays, readDays} from "../lib/store.js";
const DAY = "2026-12-31", AT = "2026-12-31T08:23:05.522Z";
const {docs} = await readDays(), d = docs[DAY];
if (Object.keys(docs).length !== 1 || !d || new Date(d.updatedAt).toISOString() !== AT) { console.log("Not the expected single entry, nothing deleted"); process.exit(0); }
const files = d.media.flatMap(m => ["media/" + m.id, "media/" + m.thumb]);
const left = await changeDays(all => { if (all[DAY] && new Date(all[DAY].updatedAt).toISOString() === AT) delete all[DAY]; });
if (!left[DAY]) await del(files);
console.log("Deleted", DAY, "and", files.length, "files. Entries left:", Object.keys(left).length);
