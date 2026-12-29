// Party rules and state. No network in here; http.ts does that. Everything lives in memory and expires.
// Portable: runs on Node and on Cloudflare Workers.
import type { Elsewhere, EndReason, ErrorCode, Invite, PartySnapshot, Proof, Session, Verification } from "@open-party/sdk/protocol";
import { safeUrl } from "@open-party/sdk/protocol";

export interface Limits {
  maxMembers: number;
  maxParties: number;
  /** A party with nobody connected for this long is forgotten. */
  idleMs: number;
  /** A host gone this long hands over to someone who is here. */
  hostAwayMs: number;
  inviteMs: number;
  handoffMs: number;
  proofMs: number;
}

export const DEFAULTS: Limits = {
  maxMembers: 32,
  maxParties: 10_000,
  idleMs: 2 * 60 * 60_000,
  hostAwayMs: 2 * 60_000,
  inviteMs: 24 * 60 * 60_000,
  handoffMs: 60_000,
  proofMs: 5 * 60_000,
};

export class Refusal extends Error {
  code: ErrorCode;
  status: number;
  extra: object;
  constructor(status: number, code: ErrorCode, message: string, extra: object = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

interface Seat {
  id: string;
  username: string;
  credentials: Map<string, string>; // credential -> origin it was issued to
  /** The origin this member is on now. Only credentials from it work. */
  at: string;
  connections: number;
  lastSeen: number;
}

interface Room {
  id: string;
  revision: number;
  host: string;
  seats: Map<string, Seat>;
  destination: { url: string; seq: number } | null;
  removed: string[];
  invite: Invite;
  touched: number;
}

interface Auth {
  room: Room;
  seat: Seat;
}

const random = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes));
const token = (bytes = 24) => btoa(String.fromCharCode(...random(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const randomInt = (min: number, max: number) => min + (crypto.getRandomValues(new Uint32Array(1))[0]! % (max - min));
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = () => Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(0, CODE_LETTERS.length)]).join("");
const CREDENTIALS_PER_MEMBER = 20;

const GUESTS = ["Goose", "Noodle", "Biscuit", "Waffle", "Pickle", "Mango", "Turnip", "Yeti", "Kazoo", "Bean", "Dumpling", "Walrus", "Jelly", "Raccoon", "Ziti", "Otter"];

export function cleanName(value: unknown, taken: string[] = []): string {
  const name = String(value ?? "")
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (name) return [...name].slice(0, 24).join("");
  // A made-up name should not be one someone here already has.
  const free = GUESTS.filter((g) => !taken.includes(g));
  const pool = free.length ? free : GUESTS;
  return pool[randomInt(0, pool.length)]!;
}

export class Parties {
  limits: Limits;
  now: () => number;
  /** Called when a party's snapshot changes. */
  onChange: (partyId: string) => void = () => {};
  /** Called when a member loses the right to be connected. */
  onEnd: (partyId: string, memberId: string, reason: Exclude<EndReason, "moved">) => void = () => {};
  /** Called when a member arrives somewhere new: connections from other origins must be closed. */
  onMove: (partyId: string, memberId: string, origin: string, elsewhere: Elsewhere) => void = () => {};
  /** Called when anything worth saving about a party changes, including its removal. */
  onDirty: (partyId: string) => void = () => {};

  #rooms = new Map<string, Room>();
  #credentials = new Map<string, { party: string; member: string }>();
  #invites = new Map<string, string>(); // invite token or code -> party
  #handoffs = new Map<string, { party: string; member: string; origin: string; expires: number }>();
  #proofs = new Map<string, { party: string; member: string; audience: string; origin: string; expires: number }>();

  constructor(limits: Partial<Limits> = {}, now: () => number = Date.now) {
    this.limits = { ...DEFAULTS, ...limits };
    this.now = now;
  }

  get size() {
    return this.#rooms.size;
  }

  get partyIds() {
    return [...this.#rooms.keys()];
  }

  /** `url` is the page the party was started on, when there is one: newcomers are sent there. */
  create(username: unknown, origin: string, url?: unknown): Session {
    const first = url === undefined || url === null ? null : safeUrl(url);
    if (url && !first) throw new Refusal(400, "bad_request", "A destination must be an https URL.");
    if (this.#rooms.size >= this.limits.maxParties) throw new Refusal(503, "server_error", "This server is full.");
    const room: Room = { id: token(12), revision: 0, host: "", seats: new Map(), destination: first ? { url: first, seq: 1 } : null, removed: [], invite: { invite: "", code: "", expiresAt: 0 }, touched: this.now() };
    this.#rooms.set(room.id, room);
    this.#newInvite(room);
    return this.#seat(room, username, origin);
  }

  join(body: { invite?: unknown; code?: unknown; username?: unknown }, origin: string): Session {
    const room = this.#invited(body);
    if (room.seats.size >= this.limits.maxMembers) throw new Refusal(409, "party_full", "That party is full.");
    return this.#seat(room, body.username, origin);
  }

  lookup(body: { invite?: unknown; code?: unknown }) {
    return { partyId: this.#invited(body).id };
  }

  authenticate(credential: unknown, origin: string | null): Auth {
    const found = typeof credential === "string" ? this.#credentials.get(credential) : undefined;
    const room = found && this.#rooms.get(found.party);
    const seat = found && room?.seats.get(found.member);
    // A credential only works from the web origin it was given to.
    if (!room || !seat || (origin && seat.credentials.get(credential as string) !== origin)) {
      throw new Refusal(401, "unauthorized", "You are not in this party.");
    }
    const issuedTo = seat.credentials.get(credential as string)!;
    // An earlier site may still hold a credential. It gets no roster, invites, proofs or host powers.
    if (issuedTo !== seat.at) {
      throw new Refusal(403, "elsewhere", "You have moved to another site with this party.", { partyId: room.id, destination: room.destination?.url ?? null });
    }
    room.touched = seat.lastSeen = this.now();
    this.onDirty(room.id);
    return { room, seat };
  }

  snapshot(partyId: string): PartySnapshot | null {
    const room = this.#rooms.get(partyId);
    if (!room) return null;
    return {
      version: 1,
      id: room.id,
      revision: room.revision,
      host: room.host,
      members: [...room.seats.values()].map((s) => ({ id: s.id, username: s.username, host: s.id === room.host, connected: s.connections > 0 })),
      code: room.invite.code,
      destination: room.destination,
      removed: room.removed,
    };
  }

  invite({ room }: Auth): Invite {
    if (room.invite.expiresAt <= this.now()) this.#newInvite(room);
    return room.invite;
  }

  resetInvite(auth: Auth) {
    this.#hostOnly(auth);
    this.#newInvite(auth.room);
    this.#changed(auth.room);
  }

  rename({ room, seat }: Auth, username: unknown) {
    seat.username = cleanName(username);
    this.#changed(room);
  }

  leave({ room, seat }: Auth) {
    this.#unseat(room, seat, "left");
  }

  remove(auth: Auth, memberId: unknown) {
    this.#hostOnly(auth);
    const seat = this.#target(auth.room, memberId);
    if (seat === auth.seat) throw new Refusal(400, "bad_request", "Use leave to remove yourself.");
    auth.room.removed = [...auth.room.removed, seat.id].slice(-64);
    this.#newInvite(auth.room); // the removed member may still hold the old link
    this.#unseat(auth.room, seat, "removed");
  }

  transferHost(auth: Auth, memberId: unknown) {
    this.#hostOnly(auth);
    auth.room.host = this.#target(auth.room, memberId).id;
    this.#changed(auth.room);
  }

  travel(auth: Auth, url: unknown) {
    this.#hostOnly(auth);
    const target = safeUrl(url);
    if (!target) throw new Refusal(400, "bad_request", "A destination must be an https URL.");
    auth.room.destination = { url: target, seq: (auth.room.destination?.seq ?? 0) + 1 };
    this.#changed(auth.room);
  }

  /** Where the party is now, without moving it: `seq` stays, so nobody is sent anywhere. */
  setDestination(auth: Auth, url: unknown) {
    this.#hostOnly(auth);
    const target = safeUrl(url);
    if (!target) throw new Refusal(400, "bad_request", "A destination must be an https URL.");
    auth.room.destination = { url: target, seq: auth.room.destination?.seq ?? 0 };
    this.#changed(auth.room);
  }

  /** A one-use ticket that lets this member, and only this member, continue on the destination's origin. */
  handoff({ room, seat }: Auth, url: unknown): { handoff: string; expiresAt: number } {
    const target = safeUrl(url);
    // Only for the party's current destination: a page cannot mint tickets for places of its own choosing.
    if (!target || target !== room.destination?.url) throw new Refusal(403, "forbidden", "The party is not going there.");
    this.#forget(this.#handoffs, (h) => h.member === seat.id); // one outstanding ticket per member
    const handoff = token();
    const expiresAt = this.now() + this.limits.handoffMs;
    this.#handoffs.set(handoff, { party: room.id, member: seat.id, origin: new URL(target).origin, expires: expiresAt });
    return { handoff, expiresAt };
  }

  redeem(handoff: unknown, origin: string): Session {
    const ticket = typeof handoff === "string" ? this.#handoffs.get(handoff) : undefined;
    const room = ticket && this.#rooms.get(ticket.party);
    const seat = ticket && room?.seats.get(ticket.member);
    if (!ticket || !room || !seat || ticket.expires <= this.now() || ticket.origin !== origin) {
      throw new Refusal(401, "invalid_handoff", "That handoff has expired or was already used.");
    }
    this.#forget(this.#handoffs, (h) => h.member === seat.id);
    return { credential: this.#issue(room, seat, origin), memberId: seat.id, party: this.snapshot(room.id)! };
  }

  proof({ room, seat }: Auth, audience: unknown): Proof {
    if (typeof audience !== "string" || !audience || audience.length > 500) throw new Refusal(400, "bad_request", "Say who the proof is for.");
    const proof = token();
    const expiresAt = this.now() + this.limits.proofMs;
    this.#proofs.set(proof, { party: room.id, member: seat.id, audience, origin: seat.at, expires: expiresAt });
    this.onDirty(room.id);
    return { proof, expiresAt };
  }

  verify(proof: unknown, audience: unknown): Verification {
    const found = typeof proof === "string" ? this.#proofs.get(proof) : undefined;
    const room = found && this.#rooms.get(found.party);
    const seat = found && room?.seats.get(found.member);
    if (!found || !room || !seat || found.expires <= this.now() || found.audience !== audience) return { valid: false };
    return { valid: true, partyId: room.id, memberId: seat.id, username: seat.username, host: room.host === seat.id, revision: room.revision, expiresAt: found.expires, origin: found.origin };
  }

  /** A party as plain JSON, for servers whose memory does not last. Null once it is gone. */
  export(partyId: string): string | null {
    const room = this.#rooms.get(partyId);
    if (!room) return null;
    const mine = <T extends { party: string }>(map: Map<string, T>) => [...map].filter(([, v]) => v.party === partyId);
    const seats = [...room.seats.values()].map((s) => ({ ...s, connections: 0, credentials: [...s.credentials] }));
    return JSON.stringify({ room: { ...room, seats }, handoffs: mine(this.#handoffs), proofs: mine(this.#proofs) });
  }

  import(saved: string) {
    const { room, handoffs, proofs } = JSON.parse(saved);
    const seats = new Map<string, Seat>(room.seats.map((s: Seat & { credentials: [string, string][] }) => [s.id, { ...s, credentials: new Map(s.credentials) }]));
    this.#rooms.set(room.id, { ...room, seats });
    for (const seat of seats.values()) for (const credential of seat.credentials.keys()) this.#credentials.set(credential, { party: room.id, member: seat.id });
    this.#invites.set(room.invite.invite, room.id);
    this.#invites.set(room.invite.code, room.id);
    for (const [key, value] of handoffs) this.#handoffs.set(key, value);
    for (const [key, value] of proofs) this.#proofs.set(key, value);
  }

  /** After import, count the sockets that survived. Silent: nothing has changed for anyone. */
  restoreConnection(partyId: string, memberId: string) {
    const seat = this.#rooms.get(partyId)?.seats.get(memberId);
    if (seat) seat.connections++;
  }

  connect({ room, seat }: Auth) {
    if (seat.connections++ === 0) this.#changed(room);
  }

  disconnect(partyId: string, memberId: string) {
    const room = this.#rooms.get(partyId);
    const seat = room?.seats.get(memberId);
    if (!room || !seat) return;
    seat.connections = Math.max(0, seat.connections - 1);
    seat.lastSeen = room.touched = this.now();
    if (!seat.connections) this.#changed(room);
  }

  /** Run every few seconds: host handover, expiry, and dropping dead tickets. */
  sweep() {
    const now = this.now();
    for (const map of [this.#handoffs, this.#proofs]) for (const [key, value] of map) if (value.expires <= now) map.delete(key);
    for (const room of this.#rooms.values()) {
      if (room.invite.expiresAt <= now) {
        this.#newInvite(room);
        this.#changed(room);
      }
      const seats = [...room.seats.values()];
      const present = seats.find((s) => s.connections > 0);
      if (!present && now - room.touched >= this.limits.idleMs) {
        for (const seat of seats) this.#unseat(room, seat, "expired");
        continue;
      }
      const host = room.seats.get(room.host);
      if (present && host && !host.connections && now - host.lastSeen >= this.limits.hostAwayMs) {
        room.host = present.id;
        this.#changed(room);
      }
    }
  }

  #invited({ invite, code }: { invite?: unknown; code?: unknown }): Room {
    const key = typeof invite === "string" ? invite : typeof code === "string" ? code.toUpperCase() : "";
    const room = this.#rooms.get(this.#invites.get(key) ?? "");
    if (!room || room.invite.expiresAt <= this.now()) throw new Refusal(404, "invalid_invite", "That invite no longer works.");
    return room;
  }

  #newInvite(room: Room) {
    this.#invites.delete(room.invite.invite);
    this.#invites.delete(room.invite.code);
    let short = code();
    while (this.#invites.has(short)) short = code();
    room.invite = { invite: token(18), code: short, expiresAt: this.now() + this.limits.inviteMs };
    this.#invites.set(room.invite.invite, room.id);
    this.#invites.set(short, room.id);
  }

  #seat(room: Room, username: unknown, origin: string): Session {
    const seat: Seat = { id: token(9), username: cleanName(username, [...room.seats.values()].map((s) => s.username)), credentials: new Map(), at: origin, connections: 0, lastSeen: this.now() };
    room.seats.set(seat.id, seat);
    room.host ||= seat.id;
    room.touched = this.now();
    const credential = this.#issue(room, seat, origin);
    this.#changed(room);
    return { credential, memberId: seat.id, party: this.snapshot(room.id)! };
  }

  #issue(room: Room, seat: Seat, origin: string) {
    const credential = token(32);
    const moved = seat.at !== origin;
    seat.at = origin;
    if (moved) {
      this.#forget(this.#proofs, (p) => p.member === seat.id);
      this.onMove(room.id, seat.id, origin, { partyId: room.id, destination: room.destination?.url ?? null });
    }
    this.onDirty(room.id);
    seat.credentials.set(credential, origin);
    this.#credentials.set(credential, { party: room.id, member: seat.id });
    for (const old of seat.credentials.keys()) {
      if (seat.credentials.size <= CREDENTIALS_PER_MEMBER) break;
      seat.credentials.delete(old);
      this.#credentials.delete(old);
    }
    return credential;
  }

  #unseat(room: Room, seat: Seat, reason: Exclude<EndReason, "moved">) {
    for (const credential of seat.credentials.keys()) this.#credentials.delete(credential);
    this.#forget(this.#handoffs, (h) => h.member === seat.id);
    this.#forget(this.#proofs, (p) => p.member === seat.id);
    room.seats.delete(seat.id);
    this.onEnd(room.id, seat.id, reason);
    if (!room.seats.size) {
      this.#invites.delete(room.invite.invite);
      this.#invites.delete(room.invite.code);
      this.#rooms.delete(room.id);
      this.onDirty(room.id);
      return;
    }
    if (room.host === seat.id) {
      const seats = [...room.seats.values()];
      room.host = (seats.find((s) => s.connections > 0) ?? seats[0]!).id;
    }
    this.#changed(room);
  }

  #target(room: Room, memberId: unknown): Seat {
    const seat = typeof memberId === "string" ? room.seats.get(memberId) : undefined;
    if (!seat) throw new Refusal(404, "not_found", "That person is not in the party.");
    return seat;
  }

  #hostOnly({ room, seat }: Auth) {
    if (room.host !== seat.id) throw new Refusal(403, "forbidden", "Only the host can do that.");
  }

  #forget<T>(map: Map<string, T>, match: (value: T) => boolean) {
    for (const [key, value] of map) if (match(value)) map.delete(key);
  }

  #changed(room: Room) {
    room.revision++;
    this.onDirty(room.id);
    this.onChange(room.id);
  }
}
