// The same party server on Cloudflare: one Durable Object, saved to storage, asleep between messages.
import { PREFIX } from "@open-party/sdk/protocol";
import { Parties, Refusal } from "./core.ts";
import { errorBody, rateLimiter, refusedHello, route } from "./routes.ts";

// The little of the Workers runtime used here, so no Cloudflare types are needed to build.
interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): { origin: string; party?: string; member?: string } | null;
}
interface State {
  storage: {
    list(options: { prefix: string }): Promise<Map<string, string>>;
    put(key: string, value: string): Promise<void>;
    delete(key: string): Promise<unknown>;
    getAlarm(): Promise<number | null>;
    setAlarm(at: number): Promise<void>;
  };
  blockConcurrencyWhile(task: () => Promise<void>): void;
  acceptWebSocket(socket: Socket): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse(pair: unknown): void;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown;

const SWEEP_MS = 30_000;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" };
const reply = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store", "referrer-policy": "no-referrer" } });

export class PartyServer {
  #state: State;
  #parties = new Parties({ maxParties: 1000 });
  #limiter: ReturnType<typeof rateLimiter>;
  #window = Date.now();
  #dirty = new Set<string>();

  constructor(state: State, env: { RATE_PER_MINUTE?: string }) {
    this.#state = state;
    this.#limiter = rateLimiter(Number(env.RATE_PER_MINUTE ?? 30));
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'));
    state.blockConcurrencyWhile(async () => {
      for (const saved of (await state.storage.list({ prefix: "p:" })).values()) this.#parties.import(saved);
      for (const socket of state.getWebSockets()) {
        const who = socket.deserializeAttachment();
        if (who?.party && who.member) this.#parties.restoreConnection(who.party, who.member);
      }
      this.#wire();
    });
  }

  #wire() {
    const parties = this.#parties;
    const members = (party: string) => this.#state.getWebSockets().filter((s) => s.deserializeAttachment()?.party === party);
    const drop = (socket: Socket, message: unknown, code: number) => {
      socket.serializeAttachment({ origin: socket.deserializeAttachment()!.origin });
      socket.send(JSON.stringify(message));
      socket.close(code);
    };
    parties.onDirty = (id) => this.#dirty.add(id);
    parties.onChange = (id) => {
      const message = JSON.stringify({ type: "party", party: parties.snapshot(id) });
      for (const socket of members(id)) socket.send(message);
    };
    parties.onEnd = (id, member, reason) => {
      for (const socket of members(id)) if (socket.deserializeAttachment()!.member === member) drop(socket, { type: "end", reason }, 4001);
    };
    parties.onMove = (id, member, origin, elsewhere) => {
      for (const socket of members(id)) {
        const who = socket.deserializeAttachment()!;
        if (who.member !== member || who.origin === origin) continue;
        drop(socket, { type: "elsewhere", ...elsewhere }, 4002);
        parties.disconnect(id, member);
      }
    };
  }

  async #save() {
    const dirty = [...this.#dirty];
    this.#dirty.clear();
    for (const id of dirty) {
      const saved = this.#parties.export(id);
      if (saved) await this.#state.storage.put(`p:${id}`, saved);
      else await this.#state.storage.delete(`p:${id}`);
    }
    if (this.#parties.size && !(await this.#state.storage.getAlarm())) await this.#state.storage.setAlarm(Date.now() + SWEEP_MS);
  }

  async alarm() {
    this.#parties.sweep();
    await this.#save();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("origin") ?? "";
    const path = url.pathname.slice(PREFIX.length);
    if (Date.now() - this.#window > 60_000) {
      this.#limiter.reset();
      this.#window = Date.now();
    }
    try {
      if (path === "/socket") {
        if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") throw new Refusal(400, "bad_request", "Expected a WebSocket.");
        const { 0: client, 1: server } = new WebSocketPair();
        this.#state.acceptWebSocket(server);
        server.serializeAttachment({ origin });
        return new Response(null, { status: 101, webSocket: client } as ResponseInit);
      }
      this.#limiter.spend(request.headers.get("cf-connecting-ip") ?? "local", path);
      let body: Record<string, unknown> = {};
      if (request.method === "POST") {
        const text = await request.text();
        if (!request.headers.get("content-type")?.startsWith("application/json") || text.length > 4096) throw new Refusal(400, "bad_request", "Send JSON.");
        try {
          body = Object(JSON.parse(text));
        } catch {
          throw new Refusal(400, "bad_request", "Send a JSON object.");
        }
      }
      const result = route(this.#parties, { method: request.method, path, origin, authorization: request.headers.get("authorization") ?? undefined, body });
      return reply(200, result);
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(error);
      const refusal = error instanceof Refusal ? error : new Refusal(500, "server_error", "Something went wrong.");
      return reply(refusal.status, errorBody(refusal));
    } finally {
      await this.#save();
    }
  }

  async webSocketMessage(socket: Socket, data: string | ArrayBuffer) {
    const attached = socket.deserializeAttachment();
    if (typeof data !== "string" || data.length > 1024 || !attached) return socket.close(1009);
    if (attached.party) return;
    try {
      const message = JSON.parse(data);
      if (message?.type !== "hello") return;
      const auth = this.#parties.authenticate(message.credential, attached.origin);
      socket.serializeAttachment({ origin: attached.origin, party: auth.room.id, member: auth.seat.id });
      this.#parties.connect(auth);
      socket.send(JSON.stringify({ type: "party", party: this.#parties.snapshot(auth.room.id) }));
    } catch (error) {
      socket.send(JSON.stringify(refusedHello(error)));
      socket.close(4001);
    }
    await this.#save();
  }

  async webSocketClose(socket: Socket) {
    const who = socket.deserializeAttachment();
    if (who?.party && who.member) this.#parties.disconnect(who.party, who.member);
    socket.serializeAttachment({ origin: who?.origin ?? "" });
    await this.#save();
  }
}

interface Env {
  /** Create and join attempts per address per minute. Default 30. */
  RATE_PER_MINUTE?: string;
  PARTY: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS") return reply(204, null);
    if (pathname.startsWith(`${PREFIX}/`)) return env.PARTY.getByName("main").fetch(request);
    return new Response("Open Party Protocol server, version 1.\n", { status: pathname === "/" ? 200 : 404, headers: CORS });
  },
};
