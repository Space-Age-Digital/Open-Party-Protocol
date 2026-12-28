# Architecture

```
game page ── SDK ──HTTPS (operations) ─────▶ party home server (state in memory)
              └──◀── WebSocket (snapshots) ──┘
your game server ── POST /verify ──▶ party home server
party bar, extensions ── public SDK only
```

| Piece | Where |
| --- | --- |
| Wire types | `packages/sdk/src/protocol.ts` |
| Headless SDK and `verifyMember` | `packages/sdk` |
| Reference server | `packages/server` |
| `<party-bar>` | `packages/party-bar` |
| Examples | `examples/` |

## Decisions and tradeoffs

- **Operations are plain HTTPS; the WebSocket only pushes full snapshots.** Easy to implement independently, and there is no event replay: after a gap the next snapshot is the truth.
- **State is in memory.** No database to run. A server restart ends its parties.
- **Events are derived from snapshots** in the SDK, so the server has no event protocol.
- **One party per site per browser**, shared by the bar, the game and extensions (`connect()` returns the same instance). Tabs of one site are the same member.
- **A credential is per origin.** Arriving somewhere new needs a one-use, one-minute handoff bound to that origin.
- **No server-to-server federation.** A party stays on its home server wherever it travels.
- **Apache 2.0 rather than MIT:** both are permissive. Apache adds an explicit patent grant, which matters for a protocol others implement; the cost is a longer license and keeping notices. Easy to change before the first release.

## Trust you are placing

A page your party travels to receives that member's own party credential. It can do whatever that member can, including host actions if they are the host. It cannot reach other parties or other members' credentials. Travel only where you trust, as with any link.

## Browser limits

- Cross-site travel is a full page load. Anything in the page, including WebRTC audio, is cut and must reconnect.
- If a destination page does not load or never runs the SDK, the party carries on at its server. Members get back with the browser's back button or a fresh invite link.
- A redirect that drops the `#` fragment, or moves to another origin, loses the handoff.
- Blocked or partitioned storage means the party lasts only as long as the page. Private windows forget it on close.
- Background tabs on phones may be suspended; they reconnect when brought forward.
- Every open tab of a member follows the party when it travels.

## Differences from the original brief

- No separate `protocol` package: the types live in the SDK and the text in `spec/`.
- Added `rename`, so people who arrive by link are not stuck with a guest name.
- Tests use Node's built-in runner and Playwright.
- External profiles are a documented extension pattern, not a protocol field.
- No game manifest code; see [game-developers.md](game-developers.md#optional-manifest).

## Not yet done

Publishing packages, a public party server, a security review by someone else, screen reader testing by hand, and testing on real phones.
