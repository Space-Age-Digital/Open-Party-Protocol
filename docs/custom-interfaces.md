# Custom interfaces

## Restyle the bar

Slots: `logo`, `actions`, `menu`, `member-<id>`. Attributes: `theme="dark"`, `position="top"` or `"static"`, `hide="invite leave reset"`, `server`, `servers`.

CSS variables: `--party-bg`, `--party-fg`, `--party-muted`, `--party-border`, `--party-accent`, `--party-radius`, `--party-gap`, `--party-avatar-size`, `--party-font`, `--party-offset`, `--party-z`. Parts: `bar`, `panel`, `button`, `member`, `members`, `avatar`.

`examples/custom-bar` shows a branded one.

## Or build your own

Skip the bar and use the SDK: `party.on("change", render)` and call the operations. `examples/custom-bar/headless.html` is the smallest version.
