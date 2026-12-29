# Game developers

## Install

Script tag from a CDN, pinned to a tag or commit: `https://cdn.jsdelivr.net/gh/Space-Age-Digital/Open-Party-Protocol@<ref>/cdn/party.js` (SDK and bar) or `sdk.js` (SDK only). Hashes for `integrity` are in `cdn/integrity.json`. The script-tag builds use the public party server, `https://party.bigironbucket.com`, unless you say otherwise with `<party-bar server="…">` or `connect({ server })`. Where the script is loaded from makes no difference (party servers on Node also serve both files). The npm package has no default.
npm (once published): `import { Party } from "@open-party/sdk"; const party = await Party.connect({ server })`.

## What `connect()` handles for you

Restoring the party after refresh, joining from invite links, arriving from travel, reconnecting, and following the host's travel. It resolves even when you are not in a party or the server is down, so it is safe to await during startup.

Options: `server`, `username`, `destination`, `servers` (party servers you accept; set the same on `<party-bar servers="…">`), `follow: false` (stay put when the party travels and call `party.follow()` yourself).

## Reading

`party.inParty`, `members`, `currentMember`, `host`, `isHost`, `destination`, `group`, `connected`, `state`.
A member is `{ id, username, host, connected }`. Names can repeat; use `id`.

## Doing

`create()`, `join(linkOrCode)`, `invite()`, `leave()`, `rename(name)`, and for the host `setDestination(url)`, `remove(member)`, `transferHost(member)`, `travel(url)`, `resetInvite()`. Failures throw `PartyError` with a `code` and a readable message.

## Where friends land

A party starts at the page it was created on (address without the `#fragment`), with no reload. Everyone who joins by code, link or `join()` is sent there. If that address holds something private to one player, or a different page is the right entrance, set `destination` (option or `<party-bar destination="…">`). The host moves the party with `travel(url)`.

A code only works on the party server it came from. A link works anywhere that accepts its server.

## Changing rooms

If your game moves the host to another room, say so and newcomers land there:

```js
await party.setDestination(location.href); // moves nobody
party.on("destinationChanged", ({ url }) => { /* switch room, or ignore */ });
```

`travel(url)` is the other one: it takes everyone there.

## Names

Party names belong to the party. Your game keeps its own names; read `party.currentMember.username` if you want to prefill one. Nothing needs syncing.

## Put the script first

Invites and arrivals come in the address `#fragment`. The SDK takes it as soon as it loads, so load it before any code of yours that rewrites the address. `connect()` can come later.

## When travel fails

`travel()` rejects if the party could not be moved. A member who cannot follow gets `travelFailed` (`{ destination, error }`), after two automatic retries of network and server errors; `party.travelError` holds the reason and `party.follow()` retries. The bar shows the message and "Try again". An `error.code` of `stalled` means the page is still here ten seconds after leaving. A destination that loads but is broken cannot be detected.

## Room codes

`<party-bar room-code="WXYZ" room-link="https://…">` shows your room's code until a party exists; tapping copies the link. In a party the same spot shows the party code, and tapping copies the invite link. Hide it with `hide="code"`.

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
| `destinationChanged` | The party is travelling, or the game updated its address | `{ url, seq }` | Save progress | The SDK moves the page anyway |
| `disconnect` | Lost the party server | nothing | Show a notice | The SDK retries |
| `reconnect` | Back | nothing | Resync | Nothing |
| `travelFailed` | You could not follow | `{ destination, error }` | Show your own retry | The bar offers it |
| `end` | You are no longer in a party here | `{ reason: "left" \| "removed" \| "expired" \| "moved" }` | Treat as solo | You keep playing |

`moved` means this member carried on to another site and then came back to yours (back button, old tab). `party.elsewhere` is true, the roster is gone, and `follow()` returns them.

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

`member.group` is unique across party servers. **Re-check the stored proof while the player is in the room** (and have the browser send a new one before it expires, five minutes on the reference server). A removed member's proofs stop verifying at once, as do proofs from a site the member has since left.

By default only proofs asked for by your own pages are accepted (the `audience` origin). A service used from other sites passes `origins: ["https://…"]` or `"*"`. The protocol cannot enforce your room for you. See `examples/trivia`.

## Can't fit them?

Full room or mid-match: keep them waiting, let them watch, or start another room, and say so in your UI. The party is unaffected.

## Optional manifest

Catalogues may use a file like this. Nothing in the protocol reads it.

```json
{ "protocolVersion": 1, "name": "Example Game", "url": "https://game.example.com", "minPlayers": 2, "maxPlayers": 8 }
```
