// The HTTP surface, shared by the Node server and the Cloudflare Worker.
import { type Parties, Refusal } from "./core.ts";

export interface Call {
  method: string;
  /** Without the /opp/v1 prefix. */
  path: string;
  origin: string;
  authorization: string | undefined;
  body: Record<string, unknown>;
}

export function route(parties: Parties, call: Call): unknown {
  const { method, path, origin, body } = call;
  const auth = () => parties.authenticate(call.authorization?.replace(/^Bearer /, ""), origin);
  if (method === "GET" && path === "/party") return parties.snapshot(auth().room.id);
  if (method !== "POST") throw new Refusal(404, "not_found", "No such endpoint.");
  switch (path) {
    case "/parties": return parties.create(body.username, origin, body.url);
    case "/join": return parties.join(body, origin);
    case "/invite/lookup": return parties.lookup(body);
    case "/handoff/redeem": return parties.redeem(body.handoff, origin);
    case "/verify": return parties.verify(body.proof, body.audience);
    case "/handoff": return parties.handoff(auth(), body.url);
    case "/party/invite": return parties.invite(auth());
    case "/party/invite/reset": parties.resetInvite(auth()); return {};
    case "/party/rename": parties.rename(auth(), body.username); return {};
    case "/party/leave": parties.leave(auth()); return {};
    case "/party/remove": parties.remove(auth(), body.memberId); return {};
    case "/party/host": parties.transferHost(auth(), body.memberId); return {};
    case "/party/travel": parties.travel(auth(), body.url); return {};
    case "/party/destination": parties.setDestination(auth(), body.url); return {};
    case "/party/proof": return parties.proof(auth(), body.audience);
    default: throw new Refusal(404, "not_found", "No such endpoint.");
  }
}

export const errorBody = (refusal: Refusal) => ({ error: { code: refusal.code, message: refusal.message, ...refusal.extra } });

export const refusedHello = (error: unknown) =>
  error instanceof Refusal && error.code === "elsewhere" ? { type: "elsewhere", ...error.extra } : { type: "end", reason: "expired" };

const GUESSABLE = new Set(["/parties", "/join", "/invite/lookup", "/handoff/redeem"]);

export function rateLimiter(perMinute: number) {
  let used = new Map<string, number>();
  return {
    spend(address: string, path: string) {
      // Game servers verify everyone from one address, and proofs cannot be guessed, so /verify gets far more room.
      const kind = GUESSABLE.has(path) ? "guess" : path === "/verify" ? "verify" : "other";
      const count = (used.get(`${address}|${kind}`) ?? 0) + 1;
      used.set(`${address}|${kind}`, count);
      if (count > perMinute * { guess: 1, verify: 200, other: 10 }[kind]) throw new Refusal(429, "rate_limited", "Too many tries. Wait a minute.");
    },
    reset() {
      used = new Map();
    },
  };
}
