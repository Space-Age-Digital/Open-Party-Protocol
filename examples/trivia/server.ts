import { verifyMember } from "@open-party/sdk/service";
import { body, type Config, json, serve } from "../serve.ts";

export function trivia(config: Config & { fetch?: typeof fetch }) {
  const origin = config.origin ?? `http://localhost:${config.port}`;
  // group -> member -> what we need to re-check them. The game decides what a room is; the protocol does not.
  const rooms = new Map<string, Map<string, { name: string; server: string; proof: string; answered: boolean }>>();
  const check = (server: string, proof: string) => verifyMember({ server, proof, audience: origin, servers: config.accept, fetch: config.fetch });

  const files = { "/": new URL("./index.html", import.meta.url), "/party-voice.js": new URL("../party-voice/party-voice.js", import.meta.url) };
  return serve(config, files, async (url, request, response) => {
    if (url.pathname !== "/room" || request.method !== "POST") return false;
    const sent = await body(request);
    const member = await check(sent.server ?? "", sent.proof ?? "");
    if (!member) {
      json(response, 403, {});
      return true;
    }
    let room = rooms.get(member.group);
    if (!room) rooms.set(member.group, (room = new Map()));
    const answered = Boolean(sent.answer) || (room.get(member.memberId)?.answered ?? false);
    room.set(member.memberId, { name: member.username, server: sent.server!, proof: sent.proof!, answered });
    // Anyone removed from the party loses their seat: their proof stops verifying.
    await Promise.all([...room].map(async ([id, seat]) => (await check(seat.server, seat.proof)) || room.delete(id)));
    json(response, 200, { players: [...room.values()].map(({ name, answered }) => ({ name, answered })) });
    return true;
  });
}
