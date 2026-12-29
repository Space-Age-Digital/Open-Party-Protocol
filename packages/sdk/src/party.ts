import {
  type Destination,
  type Elsewhere,
  type EndReason,
  type ErrorCode,
  FRAGMENT_KEY,
  type Invite,
  type Member,
  type PartySnapshot,
  PREFIX,
  type Proof,
  type ServerMessage,
  type Session,
  decodeFragment,
  encodeFragment,
  inviteFragment,
  safeUrl,
} from "./protocol.ts";

export interface PartyOptions {
  /** Party server to start parties on. Parties you are invited to bring their own. */
  server?: string;
  /** Used only if nothing on the page names a `server`. The script-tag builds set this to the public server. */
  defaultServer?: string;
  /** Name to use when joining through a link. A guest name is made up otherwise. */
  username?: string;
  /** Party servers this site accepts, as origins. Default: any https server. */
  servers?: string[];
  /** Go with the party when it travels. Default true. */
  follow?: boolean;
  /** Where friends should land when a party is started here. Default: this page's address without its #fragment. */
  destination?: string;
}

export interface Group {
  /** Unique across party servers. Use it to key a shared room. */
  id: string;
  members: Member[];
}

export interface PartyEvents {
  connect: { group: Group; member: Member };
  change: PartySnapshot | null;
  memberJoined: Member;
  memberLeft: Member;
  memberRemoved: Member;
  hostChanged: Member;
  destinationChanged: Destination;
  travelFailed: { destination: Destination; error: PartyError };
  disconnect: undefined;
  reconnect: undefined;
  end: { reason: EndReason };
}

export class PartyError extends Error {
  code: ErrorCode | "network" | "no_party" | "no_server" | "untrusted_server" | "stalled";
  details: Partial<Elsewhere> = {};
  constructor(code: PartyError["code"], message: string) {
    super(message);
    this.name = "PartyError";
    this.code = code;
  }
}

type Handler<K extends keyof PartyEvents> = (value: PartyEvents[K]) => unknown;
interface Saved {
  server: string;
  credential: string;
  memberId: string;
}

const SAVE_KEY = "open-party";
const GLOBAL = Symbol.for("open-party.instance");

const store = {
  get(): Saved | null {
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    } catch {
      return null;
    }
  },
  set(value: Saved | null) {
    try {
      if (value) localStorage.setItem(SAVE_KEY, JSON.stringify(value));
      else localStorage.removeItem(SAVE_KEY);
    } catch {
      // Storage blocked: the party still works until the page is closed.
    }
  },
};

const sameDocument = (a: string, b: string) => new URL(a).href.split("#")[0] === new URL(b).href.split("#")[0];
const RETRY_MS = [1_000, 3_000];
const STALL_MS = 10_000;
const transient = (error: PartyError) => ["network", "server_error", "rate_limited"].includes(error.code);

// An invite or arrival is read the moment the SDK loads, before the game has a chance to rewrite its address.
// It waits here, on the page, until something calls connect().
const FRAGMENT = Symbol.for("open-party.fragment");
const page = globalThis as unknown as Record<symbol, ReturnType<typeof decodeFragment> | undefined>;

function capture() {
  if (typeof location === "undefined") return;
  const params = location.hash.slice(1).split("&");
  const mine = params.find((p) => p.startsWith(`${FRAGMENT_KEY}=`));
  if (!mine) return;
  const rest = params.filter((p) => p !== mine).join("&");
  history.replaceState(history.state, "", location.pathname + location.search + (rest ? `#${rest}` : ""));
  page[FRAGMENT] = decodeFragment(mine.slice(FRAGMENT_KEY.length + 1));
}
capture();

function takeCaptured() {
  capture(); // the address may have gained one since the SDK loaded
  const data = page[FRAGMENT];
  page[FRAGMENT] = undefined;
  return data;
}

export class Party {
  /** The page's one party connection. Safe to call from the game, the party bar and extensions alike. */
  static connect(options: PartyOptions = {}): Promise<Party> {
    const scope = globalThis as unknown as Record<symbol, { party: Party; ready: Promise<Party> } | undefined>;
    let shared = scope[GLOBAL];
    if (!shared) {
      const party = new Party(options);
      shared = scope[GLOBAL] = { party, ready: party.#start().then(() => party) };
    } else {
      shared.party.#configure(options);
    }
    return shared.ready;
  }

  #options: PartyOptions = {};
  #saved: Saved | null = null;
  #state: PartySnapshot | null = null;
  #socket: WebSocket | null = null;
  #online = false;
  #lost = false;
  #retry = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #handlers = new Map<keyof PartyEvents, Set<Handler<never>>>();
  #wentTo = 0;
  #away: (Elsewhere & { server: string }) | null = null;
  #going: { to: string; done: Promise<void> } | null = null;
  #travelError: PartyError | null = null;
  #stall: ReturnType<typeof setTimeout> | undefined;

  private constructor(options: PartyOptions) {
    this.#configure(options);
  }

  #configure(options: PartyOptions) {
    for (const [key, value] of Object.entries(options)) {
      if (value !== undefined && this.#options[key as keyof PartyOptions] === undefined) Object.assign(this.#options, { [key]: value });
    }
  }

  // ---- reading -----------------------------------------------------------------------------------------

  get state() {
    return this.#state;
  }
  get inParty() {
    return this.#state !== null;
  }
  get id() {
    return this.#state?.id ?? null;
  }
  get group(): Group | null {
    return this.#state && this.#saved ? { id: `${this.#saved.server}#${this.#state.id}`, members: this.#state.members } : null;
  }
  get members(): Member[] {
    return this.#state?.members ?? [];
  }
  get currentMember(): Member | null {
    return this.members.find((m) => m.id === this.#saved?.memberId) ?? null;
  }
  get host(): Member | null {
    return this.members.find((m) => m.host) ?? null;
  }
  get isHost() {
    return this.currentMember?.host ?? false;
  }
  /** Where the party is. Also known, with `elsewhere`, when you have moved on from this site. */
  get destination(): Destination | null {
    if (this.#state) return this.#state.destination;
    return this.#away?.destination ? { url: this.#away.destination, seq: 0 } : null;
  }
  /** True on a site you have left behind: the party carries on, and `follow()` takes you back to it. */
  get elsewhere() {
    return this.#away !== null;
  }
  /** Why the last attempt to travel failed, until the next one. */
  get travelError() {
    return this.#travelError;
  }
  get connected() {
    return this.#online;
  }
  get server() {
    return this.#saved?.server ?? this.#options.server ?? this.#options.defaultServer ?? null;
  }

  // ---- events ------------------------------------------------------------------------------------------

  /** Returns a function that removes the handler. A late `connect` handler is still called. */
  on<K extends keyof PartyEvents>(event: K, handler: Handler<K>): () => void {
    let set = this.#handlers.get(event);
    if (!set) this.#handlers.set(event, (set = new Set()));
    set.add(handler as Handler<never>);
    if (event === "connect") {
      queueMicrotask(() => {
        const value = this.#connectValue();
        if (value && set.has(handler as Handler<never>)) this.#call(handler, value as PartyEvents[K]);
      });
    }
    return () => void set.delete(handler as Handler<never>);
  }

  #connectValue(): PartyEvents["connect"] | null {
    const member = this.currentMember;
    const group = this.group;
    return member && group ? { group, member } : null;
  }

  #call<K extends keyof PartyEvents>(handler: Handler<K>, value: PartyEvents[K]) {
    const report = (error: unknown) => console.error("[open-party] an event handler failed", error);
    try {
      const result = handler(value);
      if (result instanceof Promise) result.catch(report);
    } catch (error) {
      report(error);
    }
  }

  #emit<K extends keyof PartyEvents>(event: K, value: PartyEvents[K]) {
    for (const handler of [...(this.#handlers.get(event) ?? [])]) this.#call(handler as Handler<K>, value);
  }

  // ---- operations --------------------------------------------------------------------------------------

  async create(options: { username?: string; server?: string; destination?: string } = {}): Promise<void> {
    const server = this.#checkServer(options.server ?? this.#options.server ?? this.#options.defaultServer);
    if (this.inParty) await this.leave();
    // The party starts where its creator is, so friends who join are sent to them. No reload needed.
    const wanted = options.destination ?? this.#options.destination;
    const here = typeof location === "undefined" ? undefined : location.href.split("#")[0];
    const url = safeUrl(wanted ? new URL(wanted, here).href : here) ?? undefined;
    const session = await this.#request<Session>(server, "/parties", { username: options.username ?? this.#options.username, url });
    this.#enter(server, session);
  }

  /** Join by invite link, or by short code on a given or configured server, then go to where the party is. */
  async join(invite: string, options: { username?: string; server?: string } = {}): Promise<void> {
    const fragment = invite.includes("#") ? new URLSearchParams(invite.slice(invite.indexOf("#") + 1)).get(FRAGMENT_KEY) : null;
    const data = fragment ? decodeFragment(fragment) : null;
    const server = this.#checkServer(data?.s ?? options.server ?? this.#options.server ?? this.#options.defaultServer);
    const secret = data && "i" in data ? { invite: data.i } : { code: data && "c" in data ? data.c : invite.trim().toUpperCase() };
    const current = this.#state?.id ?? this.#away?.partyId;
    if (current && this.#saved?.server === server) {
      const found = await this.#request<{ partyId: string }>(server, "/invite/lookup", secret);
      if (found.partyId === current) return this.#direct(); // already in it: a second seat would be a ghost
    }
    const session = await this.#request<Session>(server, "/join", { ...secret, username: options.username ?? this.#options.username });
    if (this.inParty && this.#state?.id !== session.party.id) await this.leave();
    this.#enter(server, session);
    this.#direct();
  }

  #direct() {
    const destination = this.destination;
    if (!destination || this.#options.follow === false || typeof location === "undefined") return;
    if (!sameDocument(destination.url, location.href)) void this.follow().catch(() => {}); // reported by travelFailed
  }

  /** A link that brings a friend to this page (or the party's destination) and into the party. */
  async invite(): Promise<Invite & { url: string }> {
    const invite = await this.#authed<Invite>("/party/invite", {});
    const url = new URL(this.destination?.url ?? location.href);
    url.hash = `${FRAGMENT_KEY}=${inviteFragment(invite.code, this.#saved!.server)}`;
    return { ...invite, url: url.href };
  }

  /** Host only. Old links and codes stop working. */
  async resetInvite(): Promise<void> {
    await this.#authed("/party/invite/reset", {});
  }

  async leave(): Promise<void> {
    if (!this.#saved) return;
    if (this.#away) return this.#end("left");
    try {
      await this.#authed("/party/leave", {});
    } finally {
      this.#end("left");
    }
  }

  async rename(username: string): Promise<void> {
    await this.#authed("/party/rename", { username });
  }

  async remove(member: Member | string): Promise<void> {
    await this.#authed("/party/remove", { memberId: typeof member === "string" ? member : member.id });
  }

  async transferHost(member: Member | string): Promise<void> {
    await this.#authed("/party/host", { memberId: typeof member === "string" ? member : member.id });
  }

  /** Host only. Everyone connected goes to `url`. */
  async travel(url: string): Promise<void> {
    const target = safeUrl(new URL(url, location.href).href);
    if (!target) throw new PartyError("bad_request", `Cannot travel to ${url}: use an https URL.`);
    this.#travelError = null;
    try {
      await this.#authed("/party/travel", { url: target });
    } catch (error) {
      this.#failed({ url: target, seq: this.destination?.seq ?? 0 }, error);
      throw error;
    }
  }

  /**
   * Host only. Say where the party is now, without moving anyone: newcomers are sent there, and members get
   * `destinationChanged` to act on (or not). For a game that changes room by itself.
   */
  async setDestination(url: string): Promise<void> {
    const target = safeUrl(new URL(url, location.href).href);
    if (!target) throw new PartyError("bad_request", `Cannot use ${url}: use an https URL.`);
    await this.#authed("/party/destination", { url: target });
  }

  /** Take this member to where the party is now. Also the way to retry after `travelFailed`. */
  follow(): Promise<void> {
    const destination = this.destination;
    if (!destination || !this.#saved) return Promise.resolve();
    const to = `${destination.seq} ${destination.url}`;
    if (this.#going?.to === to) return this.#going.done;
    const done = this.#follow(destination).finally(() => {
      this.#going = null;
    });
    this.#going = { to, done };
    return done;
  }

  async #follow(destination: Destination): Promise<void> {
    this.#travelError = null;
    const url = new URL(destination.url);
    // From a site you left behind there is nothing to hand over: your session is waiting at the destination.
    if (!this.#away) {
      let handoff = "";
      for (let attempt = 0; !handoff; attempt++) {
        try {
          ({ handoff } = await this.#authed<{ handoff: string }>("/handoff", { url: destination.url }));
        } catch (error) {
          const now = this.destination;
          if (now?.seq !== destination.seq) return; // the party moved again; that move handles it
          if (now.url !== destination.url) return this.#follow(now); // same move, the game has since updated the address
          if (error instanceof PartyError && transient(error) && attempt < RETRY_MS.length) {
            await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt]));
            continue;
          }
          this.#failed(destination, error);
          throw error;
        }
      }
      const hash = url.hash.slice(1);
      url.hash = `${hash}${hash ? "&" : ""}${FRAGMENT_KEY}=${encodeFragment({ s: this.#saved!.server, h: handoff, n: destination.seq })}`;
    }
    const samePage = sameDocument(url.href, location.href);
    // Still here after a while means the browser did not get there: offer another go.
    clearTimeout(this.#stall);
    this.#stall = setTimeout(() => this.#failed(destination, new PartyError("stalled", "The game is taking a long time to open.")), STALL_MS);
    addEventListener("pagehide", () => clearTimeout(this.#stall), { once: true });
    location.assign(url.href);
    if (samePage) location.reload();
  }

  #failed(destination: Destination, error: unknown) {
    this.#travelError = error instanceof PartyError ? error : new PartyError("server_error", "Could not travel.");
    this.#emit("travelFailed", { destination, error: this.#travelError });
    this.#emit("change", this.#state);
  }

  /** A short-lived proof of membership to hand to your own server. See `verifyMember` in `/service`. */
  async proof(audience: string): Promise<Proof & { server: string }> {
    const proof = await this.#authed<Proof>("/party/proof", { audience });
    return { ...proof, server: this.#saved!.server };
  }

  // ---- connection --------------------------------------------------------------------------------------

  async #start() {
    let arrived: number | null = null;
    let invited = false;
    const data = takeCaptured();
    this.#saved = store.get();
    try {
      if (data) {
        const server = this.#checkServer(data.s);
        if ("h" in data) {
          this.#enter(server, await this.#request<Session>(server, "/handoff/redeem", { handoff: data.h }));
          arrived = data.n;
        } else {
          const secret = "c" in data ? { code: data.c } : { invite: data.i };
          if (this.#saved?.server !== server || !(await this.#restore()) || !(await this.#sameInvite(server, secret))) {
            const value = "c" in data ? inviteFragment(data.c, server) : encodeFragment(data);
            await this.join(`#${FRAGMENT_KEY}=${value}`);
          }
          invited = true;
        }
      }
      if (!this.#state && !this.#away && this.#saved) await this.#restore();
    } catch (error) {
      console.warn("[open-party]", error);
      if (!this.#state && !this.#away && this.#saved) await this.#restore();
    }
    // Catch up if the party moved on while this member was on the way, or the invite was for an older spot.
    const destination = this.destination;
    if (invited) this.#direct();
    else if (arrived !== null && destination && destination.seq > arrived && this.#options.follow !== false) void this.follow().catch(() => {});
    addEventListener("online", () => this.#open());
    addEventListener("pageshow", (event) => {
      if (event.persisted) this.#open();
    });
    // Another tab of this site joined or left.
    addEventListener("storage", (event) => {
      if (event.key !== SAVE_KEY) return;
      const next = store.get();
      if (next?.credential === this.#saved?.credential) return;
      if (!next) return this.#end("left", false);
      this.#close();
      this.#state = null;
      this.#away = null;
      this.#saved = next;
      void this.#restore();
    });
  }

  /** Is the saved session already in the party this invite is for? Joining again would seat this person twice. */
  async #sameInvite(server: string, secret: { invite: string } | { code: string }): Promise<boolean> {
    try {
      const found = await this.#request<{ partyId: string }>(server, "/invite/lookup", secret);
      return found.partyId === (this.#state?.id ?? this.#away?.partyId);
    } catch {
      return true; // a dead link must not throw away a working party
    }
  }


  #checkServer(server: string | undefined): string {
    if (!server) throw new PartyError("no_server", "No party server. Pass Party.connect({ server }) or <party-bar server>.");
    const url = safeUrl(server);
    if (!url) throw new PartyError("untrusted_server", `Party server must be https: ${server}`);
    const clean = url.replace(/\/+$/, "");
    const allowed = this.#options.servers;
    if (allowed && !allowed.some((s) => new URL(s).origin === new URL(clean).origin)) {
      throw new PartyError("untrusted_server", `This site does not accept parties from ${clean}`);
    }
    return clean;
  }

  async #request<T>(server: string, path: string, body?: unknown, credential?: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${server}${PREFIX}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(credential ? { authorization: `Bearer ${credential}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new PartyError("network", `Could not reach the party server at ${server}`);
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new PartyError(result?.error?.code ?? "server_error", result?.error?.message ?? `Party server said ${response.status}`);
      error.details = result?.error ?? {};
      throw error;
    }
    return result as T;
  }

  async #authed<T>(path: string, body: unknown): Promise<T> {
    const saved = this.#saved;
    if (!saved || !this.#state) throw new PartyError("no_party", "Not in a party.");
    try {
      return await this.#request<T>(saved.server, path, body, saved.credential);
    } catch (error) {
      if (error instanceof PartyError && error.code === "unauthorized") this.#end("expired");
      if (error instanceof PartyError && error.code === "elsewhere") this.#moved(error.details);
      throw error;
    }
  }

  /** True if the saved session still works (or cannot be checked right now). */
  async #restore(): Promise<boolean> {
    const saved = this.#saved;
    if (!saved) return false;
    try {
      this.#checkServer(saved.server);
      const party = await this.#request<PartySnapshot>(saved.server, "/party", undefined, saved.credential);
      this.#apply(party);
      this.#open();
      return true;
    } catch (error) {
      if (error instanceof PartyError && error.code === "elsewhere") {
        this.#moved(error.details);
        return true;
      }
      if (error instanceof PartyError && error.code === "network") {
        this.#later();
        return true;
      }
      this.#saved = null;
      store.set(null);
      return false;
    }
  }

  /** The member is now on another origin. Keep the saved session (it works again if they return here by travel). */
  #moved(details: Partial<Elsewhere>) {
    if (!this.#saved) return;
    const had = this.#state !== null;
    this.#close();
    this.#state = null;
    this.#away = { server: this.#saved.server, partyId: details.partyId ?? "", destination: safeUrl(details.destination) };
    if (had) this.#emit("end", { reason: "moved" });
    this.#emit("change", null);
  }

  #enter(server: string, session: Session) {
    this.#close();
    this.#state = null;
    this.#away = null;
    this.#saved = { server, credential: session.credential, memberId: session.memberId };
    store.set(this.#saved);
    this.#apply(session.party);
    this.#open();
  }

  #apply(next: PartySnapshot) {
    const previous = this.#state;
    if (previous && next.revision <= previous.revision) return;
    this.#state = next;
    if (!previous) {
      const value = this.#connectValue();
      if (value) this.#emit("connect", value);
    } else {
      for (const member of next.members) if (!previous.members.some((m) => m.id === member.id)) this.#emit("memberJoined", member);
      for (const member of previous.members) {
        if (next.members.some((m) => m.id === member.id)) continue;
        this.#emit(next.removed.includes(member.id) ? "memberRemoved" : "memberLeft", member);
      }
      if (next.host !== previous.host && this.host) this.#emit("hostChanged", this.host);
    }
    const moved = previous !== null && next.destination !== null && next.destination.seq > (previous.destination?.seq ?? 0);
    if (moved) this.#travelError = null;
    // Also when only the address changed (setDestination): that moves nobody, and the game decides what to do.
    if (moved || (previous && next.destination && next.destination.url !== previous.destination?.url)) this.#emit("destinationChanged", next.destination!);
    this.#emit("change", next);
    if (moved && this.#options.follow !== false && next.destination!.seq > this.#wentTo) {
      this.#wentTo = next.destination!.seq;
      // The host asked to move, so move even if it is this page again: games reload into the new round.
      void this.follow().catch(() => {}); // reported by travelFailed
    }
  }

  #open() {
    const saved = this.#saved;
    if (!saved || this.#socket || typeof WebSocket === "undefined") return;
    clearTimeout(this.#timer);
    const socket = new WebSocket(`${saved.server.replace(/^http/, "ws")}${PREFIX}/socket`);
    this.#socket = socket;
    let beat: ReturnType<typeof setInterval> | undefined;
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: "hello", credential: saved.credential }));
      beat = setInterval(() => socket.readyState === 1 && socket.send('{"type":"ping"}'), 25_000);
    };
    socket.onmessage = (event) => {
      if (this.#socket !== socket) return;
      let message: ServerMessage | { type: "pong" };
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message.type === "end") return this.#end(message.reason);
      if (message.type === "elsewhere") return this.#moved({ partyId: message.partyId, destination: message.destination });
      if (message.type !== "party") return;
      this.#retry = 0;
      this.#online = true;
      this.#apply(message.party);
      if (this.#lost) {
        this.#lost = false;
        this.#emit("reconnect", undefined);
        this.#emit("change", this.#state);
      }
    };
    socket.onclose = () => {
      clearInterval(beat);
      if (this.#socket !== socket) return;
      this.#socket = null;
      if (this.#online) {
        this.#online = false;
        this.#lost = true;
        this.#emit("disconnect", undefined);
        this.#emit("change", this.#state);
      }
      this.#later();
    };
  }

  #later() {
    clearTimeout(this.#timer);
    const wait = Math.min(15_000, 500 * 2 ** this.#retry++);
    this.#timer = setTimeout(() => void (this.#state ? this.#open() : this.#restore()), wait);
  }

  #close() {
    clearTimeout(this.#timer);
    const socket = this.#socket;
    this.#socket = null;
    this.#online = false;
    this.#lost = false;
    socket?.close();
  }

  #end(reason: EndReason, forget = true) {
    if (!this.#saved) return;
    this.#close();
    this.#away = null;
    this.#travelError = null;
    this.#saved = null;
    this.#state = null;
    this.#wentTo = 0;
    if (forget) store.set(null);
    this.#emit("end", { reason });
    this.#emit("change", null);
  }
}
