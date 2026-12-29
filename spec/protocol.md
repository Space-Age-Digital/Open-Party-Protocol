# Open Party Protocol, version 1

MUST, SHOULD and MAY are used as in RFC 2119. Licensed under Apache 2.0.

## Terms

A **party server** holds parties. A **client** is a member's page. A **service** is anyone else's server checking membership. A party stays on the server that created it.

All endpoints are under `/opp/v1` on the server's base URL. Servers MUST use HTTPS (clients MAY allow `http` for loopback). Request and response bodies are JSON; request bodies MUST be sent as `application/json`. Servers MUST allow cross-origin requests with the `Authorization` and `Content-Type` headers and MUST NOT use cookies for authority.

## Data model

```json
{
  "version": 1,
  "id": "opaque",
  "revision": 12,
  "host": "member-id",
  "code": "ABC234",
  "members": [{ "id": "member-id", "username": "Alex", "host": true, "connected": true }],
  "destination": { "url": "https://game.example.com/", "seq": 3 },
  "removed": ["member-id"]
}
```

- `revision` MUST increase with every change. Clients MUST ignore a snapshot not newer than the one they hold.
- Exactly one member is host. `members[].host` MUST be derived from `host`.
- `destination` is the page the party was created on, if the creator sent one, otherwise `null` until the first travel. `seq` MUST increase on every travel. `/party/destination` changes `url` and MUST NOT change `seq` (0 if there was no destination); clients follow only when `seq` increases.
- `code` is the current short invite code.
- `removed` lists recently removed members (not those who left).
- Member ids are temporary and unique within a party. Usernames MAY repeat. Servers MUST bound their length and strip control and format characters; the reference server allows 24 code points and assigns one if empty.

## Errors

Non-2xx responses are `{ "error": { "code", "message" } }` with code one of `bad_request` (400), `unauthorized` (401), `forbidden` (403), `not_found` (404), `invalid_invite` (404), `invalid_handoff` (401), `party_full` (409), `rate_limited` (429), `server_error` (500, 503), `elsewhere` (403; see "One live origin").

## Operations

"Member" means `Authorization: Bearer <credential>`. A **session** is `{ credential, memberId, party }`.

| Request | Who | Body | Response |
| --- | --- | --- | --- |
| `POST /parties` | anyone | `{ username?, url? }` | session; creator is host |
| `POST /join` | anyone | `{ invite` or `code, username? }` | session |
| `POST /invite/lookup` | anyone | `{ invite` or `code }` | `{ partyId }` |
| `GET /party` | member | | snapshot |
| `POST /party/invite` | member | `{}` | `{ invite, code, expiresAt }` |
| `POST /party/invite/reset` | host | `{}` | `{}` |
| `POST /party/rename` | member | `{ username }` | `{}` |
| `POST /party/leave` | member | `{}` | `{}` |
| `POST /party/remove` | host | `{ memberId }` (not self) | `{}` |
| `POST /party/host` | host | `{ memberId }` | `{}` |
| `POST /party/travel` | host | `{ url }` | `{}` |
| `POST /party/destination` | host | `{ url }` | `{}` |
| `POST /handoff` | member | `{ url }`, equal to the current destination | `{ handoff, expiresAt }` |
| `POST /handoff/redeem` | anyone | `{ handoff }` | session for the same member |
| `POST /party/proof` | member | `{ audience }` | `{ proof, expiresAt }` |
| `POST /verify` | anyone | `{ proof, audience }` | see below |

Times are milliseconds since the Unix epoch.

`POST /verify` returns `{ "valid": false }`, or `{ "valid": true, partyId, memberId, username, host, revision, expiresAt, origin }`, where `origin` is the web origin of the page that requested the proof.

`code` is a short, case-insensitive form of the invite, for typing. It is an invitation, not a credential.

A destination MUST be an absolute `https` URL (loopback `http` allowed) without user info.

## One live origin

The server MUST record the `Origin` each credential was issued to. A member's **live origin** is the one of their most recently issued credential (create, join or redeem). A request authenticated with a credential of any other origin MUST be refused with `elsewhere`, and the error object carries `partyId` and `destination` (string or null) and nothing else about the party.

When a member's live origin changes, the server MUST discard their proofs, and close their sockets from other origins after sending `{"type":"elsewhere","partyId":…,"destination":…}`. A client that receives `elsewhere` keeps its credential and, if asked to return, navigates to `destination` without a handoff.

A server MUST keep at most one unredeemed handoff per member, and discard it when one is redeemed.

## Updates

Open a WebSocket to `/opp/v1/socket`, then send `{"type":"hello","credential":"…"}` as the first message. The server MUST close connections that do not authenticate promptly. It sends:

- `{"type":"party","party":<snapshot>}` on connect and after every change;
- `{"type":"end","reason":"left"|"removed"|"expired"}`, then closes, when this member loses membership.

Clients MAY send `{"type":"ping"}`; the server replies `{"type":"pong"}`. Credentials MUST NOT appear in URLs. A member is `connected` while at least one socket of theirs is open.

## Lifecycle

- When the last member leaves, the party ends.
- If the host leaves, another member MUST become host. A host who stays disconnected SHOULD be replaced by a connected member after a documented grace period.
- A party with no connected members SHOULD expire after a documented idle period.
- On removal the server MUST revoke the member's credentials, handoffs and proofs, and MUST replace the invite and code.

## Browser handoff

Context travels in the URL fragment as `party=<value>`, alongside any other fragment parameters:

- invite: `<code>` or `<code>@<server>`, where `<code>` is the six-character invite code and `<server>` is the server base URL without `https://`. A bare code refers to the public server, `https://party.bigironbucket.com`; a party on any other server MUST include `@<server>`.
- arrival: base64url of `{ "s": <server base URL>, "h": <handoff>, "n": <destination seq> }`

Clients SHOULD also accept the earlier invite form, base64url of `{ "s": <server base URL>, "i": <invite> }`.

Clients SHOULD also read the earlier name, `opp`. A `party` parameter whose value is neither form below is the page's own and MUST be left alone.

A client MUST remove its parameter from the address bar (without adding history) before doing anything else, and MUST NOT put a credential in a URL.

A client SHOULD send its page as `url` when creating a party.

To follow travel, a client calls `POST /handoff` for the destination and navigates there with the arrival fragment. The arriving client redeems it. If the party's `destination.seq` is then greater than `n`, it SHOULD follow again.

A client SHOULD follow when it sees `seq` increase while connected, and when it joins by link or code on a page other than the destination. It SHOULD NOT redirect merely because a page was loaded elsewhere.

## Versioning

The major version is in the path and in `version`. Within version 1, fields and endpoints may be added; clients MUST ignore unknown fields and message types. Anything else needs `/opp/v2`.
