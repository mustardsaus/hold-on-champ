import {isOpen, isOwner, isSetUp, json, sameSite, signIn} from "../lib/auth.js";

export const GET = req => json({owner: isOwner(req), open: isOpen()});
export async function POST(req) {
  if (!isSetUp()) return json({code: "setup"}, 503);
  if (!sameSite(req)) return json({code: "origin"}, 403);
  const {passcode} = await req.json().catch(() => ({}));
  const cookie = signIn(passcode);
  if (cookie) return json({owner: true}, 200, {"set-cookie": cookie});
  await new Promise(ok => setTimeout(ok, 1000));      // slows guessing down
  return json({code: "wrong"}, 403);
}
