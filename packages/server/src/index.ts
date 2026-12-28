// The network side of the reference party server: HTTPS for operations, a WebSocket for updates.
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { PREFIX } from "@open-party/sdk/protocol";
import { WebSocket, WebSocketServer } from "ws";
import { type Limits, Parties, Refusal } from "./core.ts";

export { DEFAULTS, type Limits, Parties, Refusal, cleanName } from "./core.ts";

export interface ServerOptions {
  port?: number;
  limits?: Partial<Limits>;
  /** Join/create attempts per address per minute; other calls get ten times this. */
  ratePerMinute?: number;
  /** Behind your own reverse proxy: read the client address from X-Forwarded-For. */
  trustProxy?: boolean;
  sweepMs?: number;
}

const GUESSABLE = new Set(["/parties", "/join", "/invite/lookup", "/handoff/redeem"]);

export async function startServer(options: ServerOptions = {}) {
  const parties = new Parties(options.limits);
  const sockets = new Map<WebSocket, { party: string; member: string }>();
  const budget = options.ratePerMinute ?? 30;
  let used = new Map<string, number>();

  parties.onChange = (partyId) => {
    const message = JSON.stringify({ type: "party", party: parties.snapshot(partyId) });
    for (const [socket, who] of sockets) if (who.party === partyId && socket.readyState === WebSocket.OPEN) socket.send(message);
  };
  parties.onEnd = (partyId, memberId, reason) => {
    for (const [socket, who] of sockets) {
      if (who.party !== partyId || who.member !== memberId) continue;
      sockets.delete(socket);
      socket.send(JSON.stringify({ type: "end", reason }));
      socket.close(4001, reason);
    }
  };

  const address = (request: IncomingMessage) =>
    (options.trustProxy && String(request.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim()) || request.socket.remoteAddress || "";

  const spend = (request: IncomingMessage, path: string) => {
    const guess = GUESSABLE.has(path);
    const key = `${address(request)}|${guess ? "guess" : path === "/verify" ? "verify" : "other"}`;
    const count = (used.get(key) ?? 0) + 1;
    used.set(key, count);
    // Game servers verify everyone from one address, and proofs cannot be guessed, so /verify gets far more room.
    if (count > budget * (guess ? 1 : path === "/verify" ? 200 : 10)) throw new Refusal(429, "rate_limited", "Too many tries. Wait a minute.");
  };

  const send = (response: ServerResponse, status: number, body: unknown, type = "application/json") => {
    response.writeHead(status, {
      "content-type": type,
      // Any site may call: nothing here relies on cookies, every right is a token in the request.
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization, content-type",
      "cache-control": type === "application/json" ? "no-store" : "public, max-age=300",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    });
    response.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };

  const read = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
    if (!String(request.headers["content-type"]).startsWith("application/json")) throw new Refusal(400, "bad_request", "Send JSON.");
    let text = "";
    for await (const chunk of request) {
      text += chunk;
      if (text.length > 4096) throw new Refusal(400, "bad_request", "Too big.");
    }
    try {
      const body = JSON.parse(text);
      if (body && typeof body === "object") return body;
    } catch {
      // falls through
    }
    throw new Refusal(400, "bad_request", "Send a JSON object.");
  };

  const route = async (request: IncomingMessage, path: string) => {
    const origin = request.headers.origin ?? "";
    const auth = () => parties.authenticate(request.headers.authorization?.replace(/^Bearer /, ""), origin);
    spend(request, path);
    if (request.method === "GET" && path === "/party") return parties.snapshot(auth().room.id);
    if (request.method !== "POST") throw new Refusal(404, "not_found", "No such endpoint.");
    const body = await read(request);
    switch (path) {
      case "/parties": return parties.create(body.username, origin);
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
      case "/party/proof": return parties.proof(auth(), body.audience);
      default: throw new Refusal(404, "not_found", "No such endpoint.");
    }
  };

  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url ?? "/", "http://x");
      if (request.method === "OPTIONS") return send(response, 204, "");
      if (pathname === "/party.js" || pathname === "/sdk.js") {
        return send(response, 200, await readFile(new URL(`../public${pathname}`, import.meta.url)), "text/javascript");
      }
      if (pathname === "/") return send(response, 200, "Open Party Protocol server, version 1.\n", "text/plain");
      if (!pathname.startsWith(`${PREFIX}/`)) throw new Refusal(404, "not_found", "No such endpoint.");
      send(response, 200, await route(request, pathname.slice(PREFIX.length)));
    } catch (error) {
      const refusal = error instanceof Refusal ? error : new Refusal(500, "server_error", "Something went wrong.");
      if (!(error instanceof Refusal)) console.error(error);
      send(response, refusal.status, { error: { code: refusal.code, message: refusal.message } });
    }
  });

  const wss = new WebSocketServer({ server, path: `${PREFIX}/socket`, maxPayload: 1024 });
  const alive = new WeakSet<WebSocket>();
  wss.on("connection", (socket, request) => {
    alive.add(socket);
    const deadline = setTimeout(() => socket.close(4000, "say hello"), 5_000);
    socket.on("pong", () => alive.add(socket));
    socket.on("error", () => socket.terminate());
    socket.on("message", (data) => {
      let message: { type?: string; credential?: unknown };
      try {
        message = JSON.parse(String(data));
      } catch {
        return;
      }
      if (message?.type === "ping") return socket.send('{"type":"pong"}');
      if (message?.type !== "hello" || sockets.has(socket)) return;
      try {
        const auth = parties.authenticate(message.credential, request.headers.origin ?? "");
        clearTimeout(deadline);
        sockets.set(socket, { party: auth.room.id, member: auth.seat.id });
        parties.connect(auth);
        socket.send(JSON.stringify({ type: "party", party: parties.snapshot(auth.room.id) }));
      } catch {
        socket.send(JSON.stringify({ type: "end", reason: "expired" }));
        socket.close(4001, "unauthorized");
      }
    });
    socket.on("close", () => {
      clearTimeout(deadline);
      const who = sockets.get(socket);
      sockets.delete(socket);
      if (who) parties.disconnect(who.party, who.member);
    });
  });

  const timers = [
    setInterval(() => parties.sweep(), options.sweepMs ?? 5_000),
    setInterval(() => { used = new Map(); }, 60_000),
    // Drop connections that stopped answering.
    setInterval(() => {
      for (const socket of wss.clients) {
        if (!alive.has(socket)) socket.terminate();
        else {
          alive.delete(socket);
          socket.ping();
        }
      }
    }, 30_000),
  ];

  await new Promise<void>((resolve) => server.listen(options.port ?? 7000, resolve));
  const port = (server.address() as { port: number }).port;
  return {
    port,
    url: `http://localhost:${port}`,
    parties,
    async close() {
      for (const timer of timers) clearInterval(timer);
      for (const socket of wss.clients) socket.terminate();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
