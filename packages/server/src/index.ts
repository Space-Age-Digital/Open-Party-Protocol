// The network side of the reference party server: HTTPS for operations, a WebSocket for updates.
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { PREFIX } from "@open-party/sdk/protocol";
import { WebSocket, WebSocketServer } from "ws";
import { type Limits, Parties, Refusal } from "./core.ts";
import { errorBody, rateLimiter, refusedHello, route } from "./routes.ts";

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

export async function startServer(options: ServerOptions = {}) {
  const parties = new Parties(options.limits);
  const sockets = new Map<WebSocket, { party: string; member: string; origin: string }>();
  const limiter = rateLimiter(options.ratePerMinute ?? 30);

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

  parties.onMove = (partyId, memberId, origin, elsewhere) => {
    for (const [socket, who] of sockets) {
      if (who.party !== partyId || who.member !== memberId || who.origin === origin) continue;
      sockets.delete(socket);
      socket.send(JSON.stringify({ type: "elsewhere", ...elsewhere }));
      socket.close(4002, "elsewhere");
      parties.disconnect(partyId, memberId);
    }
  };

  const address = (request: IncomingMessage) =>
    (options.trustProxy && String(request.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim()) || request.socket.remoteAddress || "";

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

  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url ?? "/", "http://x");
      if (request.method === "OPTIONS") return send(response, 204, "");
      if (pathname === "/party.js" || pathname === "/sdk.js") {
        return send(response, 200, await readFile(new URL(`../public${pathname}`, import.meta.url)), "text/javascript");
      }
      if (pathname === "/") return send(response, 200, "Open Party Protocol server, version 1.\n", "text/plain");
      if (!pathname.startsWith(`${PREFIX}/`)) throw new Refusal(404, "not_found", "No such endpoint.");
      const path = pathname.slice(PREFIX.length);
      limiter.spend(address(request), path);
      const body = request.method === "POST" ? await read(request) : {};
      send(response, 200, route(parties, { method: request.method ?? "", path, origin: request.headers.origin ?? "", authorization: request.headers.authorization, body }));
    } catch (error) {
      const refusal = error instanceof Refusal ? error : new Refusal(500, "server_error", "Something went wrong.");
      if (!(error instanceof Refusal)) console.error(error);
      send(response, refusal.status, errorBody(refusal));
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
      const origin = request.headers.origin ?? "";
      try {
        const auth = parties.authenticate(message.credential, origin);
        clearTimeout(deadline);
        sockets.set(socket, { party: auth.room.id, member: auth.seat.id, origin: auth.seat.at });
        parties.connect(auth);
        socket.send(JSON.stringify({ type: "party", party: parties.snapshot(auth.room.id) }));
      } catch (error) {
        socket.send(JSON.stringify(refusedHello(error)));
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
    setInterval(() => limiter.reset(), 60_000),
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
