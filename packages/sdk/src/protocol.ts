/** Open Party Protocol, version 1: the wire types. spec/protocol.md is the normative text. */
import { PUBLIC_SERVER } from "./public-server.ts";

export const VERSION = 1;
export const PREFIX = "/opp/v1";
export const FRAGMENT_KEY = "party";
const OLD_KEY = "opp"; // still read, so links made by earlier builds keep working

/** Finds ours among the fragment's parameters. A `party=` that is not one of ours belongs to the page. */
export function findFragment(hash: string): { param: string; data: FragmentData } | null {
  for (const param of hash.replace(/^#/, "").split("&")) {
    const [key, value] = param.split(/=(.*)/s);
    if (key !== FRAGMENT_KEY && key !== OLD_KEY) continue;
    const data = decodeFragment(value ?? "");
    if (data) return { param, data };
  }
  return null;
}

export interface Member {
  /** Temporary, unique within the party. Use this, never the username, to tell members apart. */
  id: string;
  username: string;
  /** Derived from the party's one `host` value. */
  host: boolean;
  connected: boolean;
}

export interface Destination {
  url: string;
  /** Goes up on every travel, so travelling to the same URL again is still a change. */
  seq: number;
}

export interface PartySnapshot {
  version: 1;
  id: string;
  revision: number;
  host: string;
  members: Member[];
  /** The current short invite code. Members may show it; it is an invitation, not a credential. */
  code: string;
  destination: Destination | null;
  /** Ids of members who were removed (not those who left). */
  removed: string[];
}

export interface Session {
  credential: string;
  memberId: string;
  party: PartySnapshot;
}

export interface Invite {
  invite: string;
  code: string;
  expiresAt: number;
}

export interface Proof {
  proof: string;
  expiresAt: number;
}

export type Verification =
  | { valid: false }
  | { valid: true; partyId: string; memberId: string; username: string; host: boolean; revision: number; expiresAt: number; origin: string };

export type ErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "invalid_invite"
  | "invalid_handoff"
  | "party_full"
  | "elsewhere"
  | "rate_limited"
  | "server_error";

/** What a member's earlier site is told once they have moved on: enough to get back, and nothing else. */
export interface Elsewhere {
  partyId: string;
  destination: string | null;
}

export type ServerMessage =
  | { type: "party"; party: PartySnapshot }
  | { type: "end"; reason: Exclude<EndReason, "moved"> }
  | ({ type: "elsewhere" } & Elsewhere);
export type EndReason = "left" | "removed" | "expired" | "moved";

/**
 * What travels in the `#party=` fragment. Never a member credential. An invite is the short code, with `@server` when it
 * is not on the public server; an arrival (and invite links made before 0.3) is base64url(JSON).
 */
export type FragmentData = { s: string; i: string } | { s: string; h: string; n: number } | { s: string; c: string };

const INVITE = /^([A-Za-z0-9]{6})(?:@(.+))?$/;

export function inviteFragment(code: string, server: string): string {
  if (server === PUBLIC_SERVER) return code;
  return `${code}@${server.replace(/^https:\/\//, "")}`;
}

export function encodeFragment(data: FragmentData): string {
  return btoa(JSON.stringify(data)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeFragment(value: string): FragmentData | null {
  const short = INVITE.exec(value);
  if (short) {
    const server = short[2] ?? PUBLIC_SERVER;
    return { s: server.includes("://") ? server : `https://${server}`, c: short[1]!.toUpperCase() };
  }
  try {
    const data = JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/")));
    if (typeof data?.s !== "string") return null;
    if (typeof data.i === "string") return { s: data.s, i: data.i };
    if (typeof data.h === "string" && typeof data.n === "number") return { s: data.s, h: data.h, n: data.n };
    return null;
  } catch {
    return null;
  }
}

/** https anywhere, http only on this machine, no embedded credentials. Returns the normalised URL or null. */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".localhost");
  if (url.username || url.password) return null;
  return url.protocol === "https:" || (url.protocol === "http:" && local) ? url.href : null;
}
