# Open Party Protocol

## What is this?

An open protocol, SDK and party bar that keep a group of friends together as they move between independently hosted multiplayer games. The party is the group; the game is wherever they are. *(Working name.)*

## Why are we doing this?

AI is rapidly lowering the barriers to game development. Over the coming years, an enormous number of games will be made by individuals and small teams. As games become more abundant, access to players and their attention becomes increasingly valuable.

We're already seeing large technology companies move into AI game creation with their own distribution platforms. The open web offers an alternative, giving independent developers the means to build, host, distribute and monetize their games on their own terms.

Multiplayer games, however, have a particular problem. Independently hosted games don't benefit from the shared social infrastructure that makes centralized gaming platforms so convenient for groups of friends.

Open Party Protocol originated from a practical need at [FriendSlop.lol](https://friendslop.lol), where we want players to remain together as they move between our multiplayer games. Rather than build another proprietary party system, it makes more sense to open it up to other developers.

The project includes a lightweight SDK and a customizable party bar that can be added to an existing browser game with a single script. Once the CDN is live, you can hand the integration documentation to your coding agent and make your game part of an interoperable network of independently hosted multiplayer games.

Much like the webrings of the early internet, compatible games can share audiences without giving up ownership of their distribution. Anyone can operate a party server, extend the party bar or build entirely new services around the protocol.

FriendSlop is a participant in this network, not a prerequisite for it.

## Add a party bar

```html
<script type="module" src="CDN/party.js"></script>
<party-bar></party-bar>
```

`CDN` is a pinned release, `https://cdn.jsdelivr.net/gh/Space-Age-Digital/Open-Party-Protocol@<tag or commit>/cdn`. It uses the public party server, `https://party.bigironbucket.com` (not live yet). To use your own ([how](docs/server-operators.md)), write `<party-bar server="https://party.example.com">` or `connect({ server })`. Players can now start a party, invite friends and travel together. The bar sits across the top of the page; leave room for it with `var(--party-bar)`, or set `layout="overlay"` for a small box in a corner. Colors, logo, title, avatars and words are [options](docs/custom-interfaces.md).

## Connect your game

```js
import { connect } from "CDN/party.js";

const party = await connect();
party.on("connect", ({ group, member }) => joinRoom(group.id, member.username));
```

That is the whole integration. `group.id` is the same for everyone in the party. The `connect` handler runs even if you add it late. Everything else is optional.

If your game has its own room codes, show one in the bar until a party exists:

```js
document.querySelector("party-bar").setAttribute("room-code", "WXYZ");
```

If the room must be private, [check membership on your server](docs/game-developers.md#private-rooms).

## Make it yours

```html
<party-bar theme="dark">
  <img slot="logo" src="/logo.svg" alt="My site">
  <button slot="actions" id="go">Next game</button>
</party-bar>
<script type="module">
  import { connect } from "CDN/party.js";
  const party = await connect();
  go.onclick = () => party.travel("https://another-game.com");
</script>
```

## Try the demo

Needs Node 22.18 or newer.

```bash
npm install
```

```bash
npm run demo
```

Open http://localhost:7101, start a party, and open the invite link in a private window.

## Docs

| For | Read |
| --- | --- |
| Game developers | [docs/game-developers.md](docs/game-developers.md) |
| Server operators | [docs/server-operators.md](docs/server-operators.md) |
| Extension authors | [docs/extensions.md](docs/extensions.md) |
| Custom interfaces | [docs/custom-interfaces.md](docs/custom-interfaces.md) |
| Protocol implementers | [spec/protocol.md](spec/protocol.md), [spec/security.md](spec/security.md) |
| Design decisions and limits | [docs/architecture.md](docs/architecture.md) |

Licensed under [Apache 2.0](LICENSE), specification included.
