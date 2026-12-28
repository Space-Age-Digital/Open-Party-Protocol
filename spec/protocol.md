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
  "members": [{ "id": "member-id", "username": "Alex", "host": true, "connected": true }],
  "destination": { "url": "https://game.example.com/", "seq": 3 },
  "removed": ["member-id"]
}
```

- `revision` MUST increase with every change. Clients MUST ignore a snapshot not newer than the one they hold.
- Exactly one member is host. `members[].host` MUST be derived from `host`.
- `destination` is `null` until the first travel. `seq` MUST increase on every travel.
- `removed` lists recently removed members (not those who left).
- Member ids are temporary and unique within a party. Usernames MAY repeat. Servers MUST bound their length and strip control and format characters; the reference server allows 24 code points and assigns one if empty.

## Errors

Non-2xx responses are `{ "error": { "code", "message" } }` with code one of `bad_request` (400), `unauthorized` (401), `forbidden` (403), `not_found` (404), `invalid_invite` (404), `invalid_handoff` (401), `party_full` (409), `rate_limited` (429), `server_error` (500, 503).

## Operations

"Member" means `Authorization: Bearer <credential>`. A **session** is `{ credential, memberId, party }`.

| Request | Who | Body | Response |
| --- | --- | --- | --- |
| `POST /parties` | anyone | `{ username? }` | session; creator is host |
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
| `POST /handoff` | member | `{ url }`, equal to the current destination | `{ handoff, expiresAt }` |
| `POST /handoff/redeem` | anyone | `{ handoff }` | session for the same member |
| `POST /party/proof` | member | `{ audience }` | `{ proof, expiresAt }` |
| `POST /verify` | anyone | `{ proof, audience }` | see below |

Times are milliseconds since the Unix epoch.

`POST /verify` returns `{ "valid": false }`, or `{ "valid": true, partyId, memberId, username, host, revision, expiresAt }`.

`code` is a short, case-insensitive form of the invite, for typing. It is an invitation, not a credential.

A destination MUST be an absolute `https` URL (loopback `http` allowed) without user info.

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

Context travels in the URL fragment as `opp=<base64url JSON>`, alongside any other fragment parameters:

- invite: `{ "s": <server base URL>, "i": <invite> }`
- arrival: `{ "s": <server base URL>, "h": <handoff>, "n": <destination seq> }`

A client MUST remove `opp` from the address bar (without adding history) before doing anything else, and MUST NOT put a credential in a URL.

To follow travel, a client calls `POST /handoff` for the destination and navigates there with the arrival fragment. The arriving client redeems it. If the party's `destination.seq` is then greater than `n`, it SHOULD follow again.

A client SHOULD follow when it sees `seq` increase while connected, and when it joins by invite on a page other than the destination. It SHOULD NOT redirect merely because a page was loaded elsewhere.

## Versioning

The major version is in the path and in `version`. Within version 1, fields and endpoints may be added; clients MUST ignore unknown fields and message types. Anything else needs `/opp/v2`.
