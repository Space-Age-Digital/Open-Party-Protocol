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
| Reference server | `packages/server` (`index.ts` Node, `worker.ts` Cloudflare) |
| `<party-bar>` | `packages/party-bar` |
| Examples | `examples/` |

## Decisions and tradeoffs

- **Operations are plain HTTPS; the WebSocket only pushes full snapshots.** Easy to implement independently, and there is no event replay: after a gap the next snapshot is the truth.
- **The Node server keeps state in memory;** a restart ends its parties. The Cloudflare version saves them.
- **Events are derived from snapshots** in the SDK, so the server has no event protocol.
- **One party per site per browser**, shared by the bar, the game and extensions (`connect()` returns the same instance). Tabs of one site are the same member.
- **A member is live on one origin.** Arriving somewhere new needs a one-use, one-minute handoff bound to that origin, and switches off the credential left behind.
- **The party starts where it was created,** so joiners have somewhere to go. No page is special afterwards.
- **CDN releases are the committed `cdn/` folder** at a tag or commit, so no account or publish step is needed. CI fails if it differs from the source.
- **No server-to-server federation.** A party stays on its home server wherever it travels.
- **Apache 2.0 rather than MIT:** both are permissive. Apache adds an explicit patent grant, which matters for a protocol others implement; the cost is a longer license and keeping notices. Easy to change before the first release.

## Trust across sites

A member has one live origin: where they last arrived. Credentials held by sites they have left get only "your party is at this address".

| Who | Can | Cannot |
| --- | --- | --- |
| The page you are on | Anything you can, including host actions | Touch other parties or members' credentials |
| A site you left | Learn where the party is now | Read the roster or code, invite, prove membership, manage, travel, leave for you |
| A service you sent a proof | Check that proof for its audience, briefly | Act as you |
| Another game given your proof | Nothing by default: it checks which origin asked | |

What this does not stop:

- A hostile page can keep the handoff to the next site and use it itself instead of navigating. You would see travel fail there. It can never do this after you have arrived elsewhere.
- A page that saw an invite or the code while you were on it can join later as a new, visible member. The host's Remove replaces both.
- A service that opts into `origins: "*"` trusts whichever page the member is on.
- An invite link sends the person who opens it to wherever its host put the party, so a link to your site can lead elsewhere. Use `follow: false` to make that a button.

Travel only where you trust, as with any link.

## Browser limits

- Cross-site travel is a full page load. Anything in the page, including WebRTC audio, is cut and must reconnect.
- If a destination page does not load or never runs the SDK, the party carries on at its server. Members get back with the browser's back button or a fresh invite link.
- A redirect that drops the `#` fragment, or moves to another origin, loses the handoff.
- Blocked or partitioned storage means the party lasts only as long as the page. Private windows forget it on close.
- Background tabs on phones may be suspended; they reconnect when brought forward.
- Every open tab of a member follows the party when it travels.
- Safari clears site storage after about a week without a visit, and private tabs forget on close.

## Differences from the original brief

- No separate `protocol` package: the types live in the SDK and the text in `spec/`.
- Added `rename`, so people who arrive by link are not stuck with a guest name.
- Tests use Node's built-in runner and Playwright.
- External profiles are a documented extension pattern, not a protocol field.
- No game manifest code; see [game-developers.md](game-developers.md#optional-manifest).

## Not yet done

Publishing npm packages, tagged releases, a security review by someone else, screen reader testing by hand, and wider testing on physical phones. Automated tests use separate `.test` domains over HTTPS through a local proxy, with emulated phones (Chromium, and WebKit in CI). The public server has had a two-player smoke test from youfell.io.
