// Everything lives in one private Vercel Blob store: days.json holds the words, media/<id> the pictures and videos.
import {put, get, head, BlobPreconditionFailedError} from "@vercel/blob";

const INDEX = "days.json";
const LIMIT = (+process.env.WALL_MAX_MB || 950) * 1e6;      // just under the 1 GB that Vercel's free plan includes
export const ID = /^[0-9a-f]{32}-[0-9a-z]{1,7}$/;           // the part after the dash is the size in bytes, base 36
export const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export async function readDays() {
  const r = await get(INDEX, {access: "private", useCache: false});
  if (!r) return {docs: {}, etag: null};
  return {docs: await new Response(r.stream).json(), etag: r.blob.etag.replace(/^W\//, "")};
}
export function usageOf(docs) {
  const ids = new Set(Object.values(docs).flatMap(d => d.media.flatMap(m => [m.id, m.thumb])));
  let bytes = 0; for (const id of ids) bytes += parseInt(id.split("-")[1], 36) || 0;
  return {bytes, maxBytes: LIMIT, files: ids.size, maxFiles: 100000};
}
// Change the index without losing a change made elsewhere at the same moment.
export async function changeDays(edit) {
  for (let n = 0; ; n++) {
    const known = n ? (await head(INDEX).catch(() => null))?.etag : null;      // second try: ask the store itself which version it holds
    const {docs, etag: seen} = await readDays(), etag = known || seen;
    edit(docs);
    try {
      await put(INDEX, JSON.stringify(docs), {access: "private", contentType: "application/json", addRandomSuffix: false,
        ...(etag ? {allowOverwrite: true, ifMatch: etag} : {allowOverwrite: false})});
      return docs;
    } catch (e) { if (n >= 3 || (etag && !(e instanceof BlobPreconditionFailedError))) throw e; }
  }
}
// Only the fields the site knows, in the shapes it knows.
export function tidy(d) {
  const media = Array.isArray(d?.media) ? d.media : [];
  if (!media.length || media.length > 3 || !media.every(m => ID.test(m?.id) && ID.test(m?.thumb))) return null;
  return {
    text: String(d.text ?? "").slice(0, 2000),
    rating: Number.isInteger(d.rating) && d.rating >= 0 && d.rating <= 4 ? d.rating : null,
    media: media.map(m => ({id: m.id, thumb: m.thumb, kind: m.kind === "video" ? "video" : "image"})),
    updatedAt: Number(d.updatedAt) || Date.now()
  };
}
