# Open Party Protocol

## What is this?

An open protocol, SDK and party bar that keep a group of friends together as they move between independently hosted multiplayer games. The party is the group; the game is wherever they are. *(Working name.)*

```mermaid
flowchart LR
  subgraph party["One party: Alex, Sam, Jamie, Chris"]
    direction LR
    hub["A game catalogue"] -- travel --> arena["An arena game"] -- travel --> trivia["A trivia game"]
  end
```

Different websites. Different games. Same party.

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
<script type="module" src="https://cdn.jsdelivr.net/gh/Space-Age-Digital/Open-Party-Protocol@5199075a5751cfb600a4b1401bfbcc3a28de4d76/cdn/party.js"></script>
<party-bar></party-bar>
```

The script is pinned to one commit, so it never changes under you. It uses the public party server, `https://party.bigironbucket.com`, which is there for testing, with no uptime promise. To use your own ([how](docs/server-operators.md)), write `<party-bar server="https://party.example.com">` or `connect({ server })`. Players can now start a party, invite friends and travel together. The bar sits across the top of the page; leave room for it with `var(--party-bar)`, or set `layout="overlay"` for a small box in a corner. Colors, logo, title, avatars and words are [options](docs/custom-interfaces.md).

## Connect your game

```js
import { connect } from "https://cdn.jsdelivr.net/gh/Space-Age-Digital/Open-Party-Protocol@5199075a5751cfb600a4b1401bfbcc3a28de4d76/cdn/party.js";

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
  import { connect } from "https://cdn.jsdelivr.net/gh/Space-Age-Digital/Open-Party-Protocol@5199075a5751cfb600a4b1401bfbcc3a28de4d76/cdn/party.js";
  const party = await connect();
  go.onclick = () => party.travel("https://another-game.com");
</script>
```

## How it works

The protocol manages the group of friends. It does not know how your game works.

### The pieces

```mermaid
flowchart BT
  server["Party server<br>(self-hostable)"] --- protocol["Open Party Protocol"]
  sdk["Headless SDK"] --> protocol
  bar["Party bar"] --> sdk
  addon["Extensions<br>voice, voting, ..."] --> sdk
  custom["Your own interface"] --> sdk
  games["Games and sites"] --> bar
```

The bar is built on the SDK, so you can replace it entirely. Voice and voting are examples of what others could build; they are not included.

### No central service

```mermaid
flowchart TB
  a[("Party server A<br>Alex, Sam, Jamie")]
  b[("Party server B<br>Max, Tia, Ray")]
  a --- one["Game one"]
  a --- two["Game two"]
  b --- one
  b --- two
```

A party stays on the server that created it, wherever it goes. Servers never talk to each other, and each game chooses which servers it accepts.

### Travelling together

```mermaid
sequenceDiagram
  participant H as Host
  participant S as Party server
  participant M as Other members
  participant G as Next game
  H->>S: travel to the next game
  S-->>H: new destination
  S-->>M: new destination
  Note over H,M: each browser asks for its own one-use handoff
  H->>S: request handoff
  M->>S: request handoff
  H->>G: open the game with it
  M->>G: open the game with it
  G->>S: redeem (done by the SDK)
  S-->>G: the same party, the same members
  Note over G: the game decides how to put them together
```

### A friend joins

```mermaid
flowchart TB
  join["Friend joins"] --> update["Server updates the party"] --> sdk["Every SDK gets the new state"]
  sdk --> bar["Party bar updates by itself"]
  sdk --> handler{"Does the game handle it?"}
  handler -- "yes" --> choose["Let them in now, next round, or as a spectator"]
  handler -- "no" --> fine["Nothing else needed"]
  choose --> ok["The party carries on"]
  fine --> ok
  bar --> ok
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
