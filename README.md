# Open Party Protocol

Friends stay together as they move between independently hosted multiplayer games. The party is the group; the game is wherever they are. *(Working name. Nothing is published to npm or a CDN yet.)*

## Add a party bar

Point at any party server (or [run your own](docs/server-operators.md)):

```html
<script type="module" src="https://party.example.com/party.js"></script>
<party-bar></party-bar>
```

Players can now start a party, invite friends and travel together.

## Connect your game

```js
import { connect } from "https://party.example.com/party.js";

const party = await connect();
party.on("connect", ({ group, member }) => joinRoom(group.id, member.username));
```

That is the whole integration. `group.id` is the same for everyone in the party. The `connect` handler runs even if you add it late. Everything else (`change`, `memberJoined` and so on) is optional.

If the room must be private, [check membership on your server](docs/game-developers.md#private-rooms).

## Make it yours

```html
<party-bar theme="dark">
  <img slot="logo" src="/logo.svg" alt="My site">
  <button slot="actions" id="go">Next game</button>
</party-bar>
<script type="module">
  import { connect } from "https://party.example.com/party.js";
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
