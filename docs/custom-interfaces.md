# Custom interfaces

## Restyle the bar

Slots: `logo`, `actions`, `menu`, `member-<id>`. Attributes: `theme="dark"`, `position` (leave out for the top bar, `"corner"` for an overlay, `"static"` to place it yourself), `hide="invite leave reset"`, `server`, `servers`.

The top bar is 51px tall (41px on phones; `--party-height` changes it) and sets `--party-bar` on the page, so lay your game out below that. It shows a logo slot, the room or party code, and up to three faces and a count; tapping the faces or ⋯ opens the menu. The corner overlay shows everyone.

CSS variables: `--party-bg`, `--party-fg`, `--party-muted`, `--party-border`, `--party-accent`, `--party-radius`, `--party-gap`, `--party-avatar-size`, `--party-font`, `--party-offset`, `--party-z`, `--party-crown`. Parts: `bar`, `panel`, `button`, `member`, `members`, `avatar`, `code`, `crown`.

`examples/custom-bar` shows a branded one.

## Or build your own

Skip the bar and use the SDK: `party.on("change", render)` and call the operations. `examples/custom-bar/headless.html` is the smallest version.
