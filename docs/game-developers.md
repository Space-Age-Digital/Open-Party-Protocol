# Game developers

## Install

Script tag: `import { connect } from "https://<party-server>/party.js"` (SDK and bar) or `/sdk.js` (SDK only).
npm (once published): `import { Party } from "@open-party/sdk"; const party = await Party.connect({ server })`.

## What `connect()` handles for you

Restoring the party after refresh, joining from invite links, arriving from travel, reconnecting, and following the host's travel. It resolves even when you are not in a party or the server is down, so it is safe to await during startup.

Options: `server`, `username`, `servers` (party servers you accept; set the same on `<party-bar servers="…">`), `follow: false` (stay put when the party travels and call `party.follow()` yourself).

## Reading

`party.inParty`, `members`, `currentMember`, `host`, `isHost`, `destination`, `group`, `connected`, `state`.
A member is `{ id, username, host, connected }`. Names can repeat; use `id`.

## Doing

`create()`, `join(linkOrCode)`, `invite()`, `leave()`, `rename(name)`, and for the host `remove(member)`, `transferHost(member)`, `travel(url)`, `resetInvite()`. Failures throw `PartyError` with a `code` and a readable message.

## Events

All optional. `on()` returns a function that unsubscribes. A handler that throws is logged and ignored.

| Event | What happened | You get | You might | If you ignore it |
| --- | --- | --- | --- | --- |
| `connect` | You are in a party | `{ group, member }` | Join the group's room | Party works, players are not grouped |
| `change` | Anything changed, or the party ended | snapshot or `null` | Redraw from it | Nothing |
| `memberJoined` | A friend arrived | member | Spawn them, or queue for next round | They are in the party, not yet in your game |
| `memberLeft` | They left | member | Remove their player | Their player stays until your game drops them |
| `memberRemoved` | The host removed them | member | Revoke private room access | See below |
| `hostChanged` | New host | member | Move host-only game controls | Nothing |
| `destinationChanged` | The party is travelling | `{ url, seq }` | Save progress | The SDK moves the page anyway |
| `disconnect` | Lost the party server | nothing | Show a notice | The SDK retries |
| `reconnect` | Back | nothing | Resync | Nothing |
| `end` | You are no longer in a party | `{ reason: "left" \| "removed" \| "expired" }` | Treat as solo | You keep playing |

A member removed while offline sees `expired`, because the server has already forgotten them.

## Public arena

Put `group.id` next to each player and place the same group together. Removal needs nothing: they keep playing, they just no longer travel with you. See `examples/arena`.

## Private rooms

The browser's word is not enough. Send your server a proof:

```js
// browser
const { proof, server } = await party.proof(location.origin);
await fetch("/room", { method: "POST", body: JSON.stringify({ server, proof }) });
```

```js
// your server
import { verifyMember } from "@open-party/sdk/service";

const member = await verifyMember({ server, proof, audience: "https://your-game.com", servers: ["https://party.example.com"] });
if (!member) return deny();
joinRoom(member.group, member.memberId, member.username); // create the room here, not in each browser
```

`member.group` is unique across party servers. **Re-check the stored proof while the player is in the room** (and have the browser send a new one before it expires, five minutes on the reference server). A removed member's proofs stop verifying at once. The protocol cannot enforce your room for you. See `examples/trivia`.

## Can't fit them?

Full room or mid-match: keep them waiting, let them watch, or start another room, and say so in your UI. The party is unaffected.

## Optional manifest

Catalogues may use a file like this. Nothing in the protocol reads it.

```json
{ "protocolVersion": 1, "name": "Example Game", "url": "https://game.example.com", "minPlayers": 2, "maxPlayers": 8 }
```
