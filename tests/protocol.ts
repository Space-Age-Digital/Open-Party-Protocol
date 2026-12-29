// Protocol tests over plain HTTP and WebSocket, so another server implementation can run them too:
//   OPP_SERVER=https://party.example.com node --test tests/protocol.ts   (rule and clock tests are skipped)
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { decodeFragment, findFragment, inviteFragment } from "@open-party/sdk/protocol";
import { verifyMember } from "@open-party/sdk/service";
import { Parties, startServer } from "@open-party/server";

const external = process.env.OPP_SERVER?.replace(/\/$/, "");
const A = "https://game-a.example";
const B = "https://game-b.example";
let base = external ?? "";
let local: Awaited<ReturnType<typeof startServer>> | undefined;

before(async () => {
  if (external) return;
  local = await startServer({ port: 0, ratePerMinute: 10_000 });
  base = local.url;
});
after(() => local?.close());

// biome-ignore lint/suspicious/noExplicitAny: test helper over JSON
async function call(path: string, body?: unknown, credential?: string, origin = A): Promise<{ status: number; body: any }> {
  const response = await fetch(`${base}/opp/v1${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { origin, "content-type": "application/json", ...(credential ? { authorization: `Bearer ${credential}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function partyOfTwo() {
  const host = (await call("/parties", { username: "Alex" })).body;
  const invite = (await call("/party/invite", {}, host.credential)).body;
  const guest = (await call("/join", { invite: invite.invite, username: "Sam" })).body;
  return { host, guest, invite };
}
const get = async (credential: string, origin = A) => (await call("/party", undefined, credential, origin)).body;

test("invite links are the short code, with the server only when it is not the public one", () => {
  assert.equal(inviteFragment("ABC234", "https://party.bigironbucket.com"), "ABC234");
  assert.deepEqual(decodeFragment("abc234"), { s: "https://party.bigironbucket.com", c: "ABC234" });
  for (const server of ["https://party.example.com", "https://example.com/party", "http://localhost:7000"]) {
    assert.deepEqual(decodeFragment(inviteFragment("ABC234", server)), { s: server, c: "ABC234" });
  }
  // Links made before this still work.
  const old = Buffer.from(JSON.stringify({ s: "https://party.example.com", i: "a-long-token" })).toString("base64url");
  assert.deepEqual(decodeFragment(old), { s: "https://party.example.com", i: "a-long-token" });
});

test("links say #party=, earlier #opp= ones still work, and a game's own party= is left alone", () => {
  for (const hash of ["#party=ABC234", "#level=2&party=ABC234", "#opp=ABC234"]) assert.equal(findFragment(hash)?.data.s, "https://party.bigironbucket.com", hash);
  assert.equal(findFragment("#party=red-team&x=1"), null);
  assert.equal(findFragment("#party=1"), null);
});

describe("membership", () => {
  test("create, join by link and by code, duplicate names", async () => {
    const { host, invite } = await partyOfTwo();
    const twin = (await call("/join", { code: invite.code.toLowerCase(), username: "Alex" })).body;
    const names = twin.party.members.map((m: { username: string }) => m.username);
    assert.deepEqual(names, ["Alex", "Sam", "Alex"]);
    assert.notEqual(twin.memberId, host.memberId);
    assert.equal(twin.party.members.filter((m: { host: boolean }) => m.host).length, 1);
  });

  test("names are cleaned and invalid invites refused", async () => {
    const made = (await call("/parties", { username: "  \u202eEvil\u0000 " + "x".repeat(80) })).body;
    assert.equal(made.party.members[0].username.length, 24);
    assert.ok(made.party.members[0].username.startsWith("Evil"));
    assert.equal((await call("/join", { invite: "nope" })).body.error.code, "invalid_invite");
  });

  test("only the host manages the party", async () => {
    const { host, guest } = await partyOfTwo();
    for (const [path, body] of [
      ["/party/remove", { memberId: host.memberId }],
      ["/party/host", { memberId: guest.memberId }],
      ["/party/travel", { url: B }],
      ["/party/invite/reset", {}],
    ] as const) {
      assert.equal((await call(path, body, guest.credential)).status, 403, path);
    }
    assert.equal((await call("/party/leave", {}, "made-up")).status, 401);
  });

  test("host transfer and departure", async () => {
    const { host, guest } = await partyOfTwo();
    await call("/party/host", { memberId: guest.memberId }, host.credential);
    assert.equal((await get(host.credential)).host, guest.memberId);
    await call("/party/leave", {}, guest.credential);
    const party = await get(host.credential);
    assert.equal(party.host, host.memberId);
    assert.deepEqual(party.removed, []);
  });

  test("removal revokes credential, proofs, handoffs and the old invite", async () => {
    const { host, guest, invite } = await partyOfTwo();
    await call("/party/travel", { url: `${B}/play` }, host.credential);
    const proof = (await call("/party/proof", { audience: B }, guest.credential)).body.proof;
    const handoff = (await call("/handoff", { url: `${B}/play` }, guest.credential)).body.handoff;
    assert.equal((await call("/verify", { proof, audience: B })).body.valid, true);
    await call("/party/remove", { memberId: guest.memberId }, host.credential);
    assert.equal((await call("/party", undefined, guest.credential)).status, 401);
    assert.equal((await call("/party/proof", { audience: B }, guest.credential)).status, 401);
    assert.equal((await call("/verify", { proof, audience: B })).body.valid, false);
    assert.equal((await call("/handoff/redeem", { handoff }, undefined, B)).status, 401);
    assert.equal((await call("/join", { invite: invite.invite })).status, 404);
    assert.equal((await call("/join", { code: invite.code })).status, 404);
    assert.deepEqual((await get(host.credential)).removed, [guest.memberId]);
  });
});

describe("travel and handoff", () => {
  test("handoff is single use, bound to the destination origin, and keeps the member", async () => {
    const { host, guest } = await partyOfTwo();
    assert.equal((await call("/handoff", { url: `${B}/` }, guest.credential)).status, 403, "nowhere to go yet");
    await call("/party/travel", { url: `${B}/` }, host.credential);
    assert.equal((await call("/handoff", { url: "https://elsewhere.example/" }, guest.credential)).status, 403);
    const { handoff } = (await call("/handoff", { url: `${B}/` }, guest.credential)).body;
    assert.equal((await call("/handoff/redeem", { handoff }, undefined, "https://evil.example")).status, 401);
    const arrived = await call("/handoff/redeem", { handoff }, undefined, B);
    assert.equal(arrived.body.memberId, guest.memberId);
    assert.equal(arrived.body.party.members.length, 2);
    assert.equal((await call("/handoff/redeem", { handoff }, undefined, B)).status, 401, "replay");
    // Each credential works only on the origin it was issued to.
    assert.equal((await call("/party", undefined, arrived.body.credential, B)).status, 200);
    assert.equal((await call("/party", undefined, arrived.body.credential, A)).status, 401);
  });

  test("unsafe destinations are refused", async () => {
    const { host } = await partyOfTwo();
    for (const url of ["javascript:alert(1)", "http://example.com", "https://user:pw@example.com", "data:text/html,x", 5]) {
      assert.equal((await call("/party/travel", { url }, host.credential)).status, 400, String(url));
    }
  });
});

describe("starting inside a game", () => {
  test("the party starts where its creator is, and members can read the code", async () => {
    const made = (await call("/parties", { url: `${A}/play?mode=2` })).body;
    assert.deepEqual(made.party.destination, { url: `${A}/play?mode=2`, seq: 1 });
    assert.match(made.party.code, /^[A-Z2-9]{6}$/);
    assert.equal((await call("/join", { code: made.party.code }, undefined, B)).body.party.destination.url, `${A}/play?mode=2`);
    assert.equal((await call("/parties", { url: "javascript:alert(1)" })).status, 400);
  });
});

test("the host can update where the party is without moving it", async () => {
  const made = (await call("/parties", { url: `${A}/?room=1` })).body;
  const guest = (await call("/join", { code: made.party.code })).body;
  assert.equal((await call("/party/destination", { url: `${A}/?room=2` }, guest.credential)).status, 403);
  await call("/party/destination", { url: `${A}/?room=2` }, made.credential);
  assert.deepEqual((await get(made.credential)).destination, { url: `${A}/?room=2`, seq: 1 });
});

describe("sites a member has left", () => {
  const move = async (to: string, credential: string, fromOrigin: string) => {
    const { handoff } = (await call("/handoff", { url: to }, credential, fromOrigin)).body;
    return (await call("/handoff/redeem", { handoff }, undefined, new URL(to).origin)).body;
  };

  test("an earlier site's credential and proofs stop working", async () => {
    const { host, guest } = await partyOfTwo();
    const before = (await call("/party/proof", { audience: A }, host.credential)).body.proof;
    await call("/party/travel", { url: `${B}/` }, host.credential);
    const arrived = await move(`${B}/`, host.credential, A);
    for (const [path, body] of [
      ["/party", undefined],
      ["/party/invite", {}],
      ["/party/proof", { audience: B }],
      ["/party/travel", { url: "https://evil.example/" }],
      ["/party/remove", { memberId: guest.memberId }],
      ["/handoff", { url: `${B}/` }],
      ["/party/leave", {}],
    ] as const) {
      const refused = await call(path, body, host.credential);
      assert.equal(refused.body.error?.code, "elsewhere", path);
      assert.equal(refused.body.error.destination, `${B}/`);
      assert.equal(refused.body.members, undefined);
    }
    assert.equal((await call("/verify", { proof: before, audience: A })).body.valid, false);
    assert.equal((await call("/party", undefined, arrived.credential, B)).status, 200);
    // The other member has not moved, so theirs still works.
    assert.equal((await call("/party", undefined, guest.credential)).status, 200);
  });

  test("one handoff at a time, and arriving voids the rest", async () => {
    const { host } = await partyOfTwo();
    await call("/party/travel", { url: `${B}/` }, host.credential);
    const first = (await call("/handoff", { url: `${B}/` }, host.credential)).body.handoff;
    const second = (await call("/handoff", { url: `${B}/` }, host.credential)).body.handoff;
    assert.equal((await call("/handoff/redeem", { handoff: first }, undefined, B)).status, 401);
    assert.equal((await call("/handoff/redeem", { handoff: second }, undefined, B)).status, 200);
  });

  test("a service only accepts proofs asked for by pages it allows", async () => {
    const { guest } = await partyOfTwo();
    // The page on A asks for a proof naming game B: B must not take it for one of its own players.
    const { proof } = (await call("/party/proof", { audience: B }, guest.credential)).body;
    assert.equal(await verifyMember({ server: base, proof, audience: B, servers: "*" }), null);
    assert.equal((await verifyMember({ server: base, proof, audience: B, servers: "*", origins: [A] }))?.origin, A);
    assert.equal((await verifyMember({ server: base, proof, audience: B, servers: "*", origins: "*" }))?.memberId, guest.memberId);
  });
});

test("a saved party works again after the server's memory is lost", { skip: Boolean(external) }, () => {
  const first = new Parties();
  const host = first.create("Alex", A, `${A}/`);
  const second = new Parties();
  second.import(first.export(host.party.id)!);
  assert.equal(second.authenticate(host.credential, A).seat.username, "Alex");
  assert.equal(second.join({ code: host.party.code }, B).party.members.length, 2);
  first.leave(first.authenticate(host.credential, A));
  assert.equal(first.export(host.party.id), null);
});

describe("service verification", () => {
  test("audience and server allowlist", async () => {
    const { guest } = await partyOfTwo();
    const { proof } = (await call("/party/proof", { audience: A }, guest.credential)).body;
    const ok = await verifyMember({ server: base, proof, audience: A, servers: [base] });
    assert.equal(ok?.memberId, guest.memberId);
    assert.equal(ok?.group, `${base}#${ok?.partyId}`);
    assert.equal(await verifyMember({ server: base, proof, audience: B, servers: "*" }), null);
    assert.equal(await verifyMember({ server: base, proof, audience: A, servers: ["https://other.example"] }), null);
    assert.equal(await verifyMember({ server: "http://localhost:1", proof, audience: A, servers: "*" }), null, "unreachable denies");
  });
});

describe("sockets", () => {
  const listen = (credential: string) => {
    const socket = new WebSocket(`${base.replace(/^http/, "ws")}/opp/v1/socket`);
    // biome-ignore lint/suspicious/noExplicitAny: test helper over JSON
    const messages: any[] = [];
    socket.onmessage = (event) => messages.push(JSON.parse(String(event.data)));
    socket.onopen = () => socket.send(JSON.stringify({ type: "hello", credential }));
    const next = async (match: (m: (typeof messages)[number]) => boolean) => {
      for (let i = 0; i < 200; i++) {
        const found = messages.find(match);
        if (found) return found;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error("no such message");
    };
    return { socket, next };
  };

  test("presence, updates, removal and two independent parties", async () => {
    const one = await partyOfTwo();
    const two = await partyOfTwo();
    const host = listen(one.host.credential);
    const guest = listen(one.guest.credential);
    await host.next((m) => m.party?.members.every((x: { connected: boolean }) => x.connected));
    await call("/party/remove", { memberId: one.guest.memberId }, one.host.credential);
    assert.equal((await guest.next((m) => m.type === "end")).reason, "removed");
    await host.next((m) => m.party?.removed.includes(one.guest.memberId));
    assert.equal((await get(two.host.credential)).members.length, 2);
    host.socket.close();
  });
});

describe("clock rules", { skip: Boolean(external) }, () => {
  const setup = () => {
    let now = 1_000;
    const parties = new Parties({}, () => now);
    const host = parties.create("Alex", A);
    const invite = parties.invite(parties.authenticate(host.credential, A));
    const guest = parties.join({ invite: invite.invite, username: "Sam" }, A);
    return { parties, host, guest, invite, pass: (ms: number) => (now += ms) };
  };

  test("an absent host hands over, a brief absence does not", () => {
    const { parties, host, guest, pass } = setup();
    const h = parties.authenticate(host.credential, A);
    parties.connect(h);
    parties.connect(parties.authenticate(guest.credential, A));
    parties.disconnect(h.room.id, h.seat.id);
    pass(parties.limits.hostAwayMs - 1);
    parties.sweep();
    assert.equal(parties.snapshot(h.room.id)!.host, host.memberId);
    pass(2);
    parties.sweep();
    assert.equal(parties.snapshot(h.room.id)!.host, guest.memberId);
  });

  test("invites, handoffs, proofs and idle parties expire", () => {
    const { parties, host, invite, pass } = setup();
    const auth = parties.authenticate(host.credential, A);
    parties.travel(auth, B);
    const { handoff } = parties.handoff(auth, `${B}/`);
    const { proof } = parties.proof(auth, A);
    pass(parties.limits.proofMs);
    assert.throws(() => parties.redeem(handoff, B), { code: "invalid_handoff" });
    assert.deepEqual(parties.verify(proof, A), { valid: false });
    pass(parties.limits.inviteMs);
    assert.throws(() => parties.join({ invite: invite.invite }, A), { code: "invalid_invite" });
    parties.sweep();
    assert.equal(parties.size, 0);
    assert.throws(() => parties.authenticate(host.credential, A), { code: "unauthorized" });
  });
});

test("guessing invites is rate limited", { skip: Boolean(external) }, async () => {
  const strict = await startServer({ port: 0, ratePerMinute: 3 });
  const statuses = [];
  for (let i = 0; i < 5; i++) {
    statuses.push((await fetch(`${strict.url}/opp/v1/join`, { method: "POST", headers: { "content-type": "application/json" }, body: `{"code":"AAAAA${i}"}` })).status);
  }
  await strict.close();
  assert.deepEqual(statuses, [404, 404, 404, 429, 429]);
});
