# Custom interfaces

## Options

The common things, set in one place. All optional.

```js
const bar = document.querySelector("party-bar");
bar.options = {
  layout: "full",        // "full" (default), "overlay" or "inline"
  position: "top",       // full: "top" or "bottom"; overlay: "top-left", "top-right", "bottom-left", "bottom-right"
  background: "#211d1a", color: "#fff5e5", accent: "#d4fa24", font: "system-ui",
  logo: "/logo.svg", logoLink: "/", title: "My Game",
  avatar: (member) => `/avatars/${member.username[0].toLowerCase()}.webp`, // or a list of image URLs
  playerIcons: true,     // pencil (rename) and X (host: remove); false moves them into each player's dropdown
  hide: ["reset"],       // "actions" (player dropdowns), "code", "leave", "reset", "rename"
  roomCode: "WXYZ", roomLink: "https://my.game/?room=WXYZ",
  links: [{ label: "Back to home", url: "/" }],
  start: (party) => showMyThing().then(() => party.create()), // your own step before a party starts
  labels: { party: "Fiesta", start: "Empezar" },
};
```

- **Room code and link** are your game's own room, shown until there is a party. Update them any time: `bar.options = { ...bar.options, roomCode, roomLink }`. In a party the party code shows instead, so also call `party.setDestination(url)` when the host changes room.
- **Avatars:** a list picks by member id, so it is stable on your site. A picture that fails to load falls back to the initial.
- **Words** you can change: `party`, `room`, `start`, `join`, `codePlaceholder`, `menu`, `more`, `invite`, `newInvite`, `leave`, `rename`, `yourName`, `save`, `remove`, `makeHost`, `you`, `host`, `away`, `rejoin`, `retry`, `copied`, `linkCopied`, `copyThis`, `reconnecting`, `movedOn`, `removedYou`, `ended`, `joined`, `left`, `wasRemoved`.
- The party server is not an option: use `<party-bar server="…">`.

`layout`, `position`, `theme="dark"`, `room-code`, `room-link`, `hide`, `server` and `servers` also work as attributes. Options win.

## Layout

A full bar has your logo and title on the left, and on the right the faces (three, then a count), the room or party code (or "Start a party"), and ⋯. Tapping the faces or ⋯ opens the menu. It sets `--party-bar` (or `--party-bar-bottom`) on the page, so lay your game out inside that. It is 51px tall, 41px on phones (`--party-height`). The host is listed first; who inherits the host is unaffected.

## Further, with CSS and slots

Slots: `logo`, `actions`, `menu`, `member-<id>`. Variables: `--party-bg`, `--party-fg`, `--party-muted`, `--party-border`, `--party-accent`, `--party-radius`, `--party-gap`, `--party-avatar-size`, `--party-font`, `--party-offset`, `--party-z`, `--party-crown`. Parts: `bar`, `brand`, `logo`, `title`, `members`, `member`, `avatar`, `crown`, `code`, `start`, `menu`, `panel`, `row`, `player-icon`, `dropdown`, `player-action`, `button`.

`addMemberAction()` adds to each player's dropdown (see [extensions](extensions.md)).

`examples/custom-bar` shows a branded one.

## Or build your own

Skip the bar and use the SDK: `party.on("change", render)` and call the operations. `examples/custom-bar/headless.html` is the smallest version.
