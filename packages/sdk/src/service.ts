// For your own server (game rooms, voice, anything): check that a visitor really is in a party.
import { PREFIX, type Verification, safeUrl } from "./protocol.ts";

export interface VerifyOptions {
  /** The party server the visitor named. Treated as untrusted until it is in `servers`. */
  server: string;
  proof: string;
  /** Who the proof was made for, normally your server's origin. */
  audience: string;
  /** Party servers you accept, as origins. "*" accepts any: then a proof only identifies a group on that server. */
  servers: string[] | "*";
  /**
   * Origins of the pages allowed to have asked for this proof. Default: the audience's own origin, so another site the
   * member visited cannot pass as your player. A service used from other sites (voice chat, say) lists them or uses "*".
   */
  origins?: string[] | "*";
  fetch?: typeof fetch;
}

export type Verified = Extract<Verification, { valid: true }> & { group: string; server: string };

/** Null means "not a member": deny. Network and server errors also return null, so failures never grant access. */
export async function verifyMember(options: VerifyOptions): Promise<Verified | null> {
  const url = safeUrl(options.server);
  if (!url || typeof options.proof !== "string") return null;
  const server = url.replace(/\/+$/, "");
  if (options.servers !== "*" && !options.servers.some((s) => new URL(s).origin === new URL(server).origin)) return null;
  const origins = options.origins ?? (safeUrl(options.audience) ? [new URL(options.audience).origin] : []);
  try {
    const response = await (options.fetch ?? fetch)(`${server}${PREFIX}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ proof: options.proof, audience: options.audience }),
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    const result = (await response.json()) as Verification;
    return response.ok && result.valid === true && (origins === "*" || origins.includes(result.origin)) ? { ...result, server, group: `${server}#${result.partyId}` } : null;
  } catch {
    return null;
  }
}
