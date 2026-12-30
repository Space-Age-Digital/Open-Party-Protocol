# Changelog

## 0.3.0 (unreleased)

- `bar.options.start` lets a site add its own step before a party starts.
- Invite links are short: `#party=ABC234`. Older long links and `#opp=` still work.

## 0.2.0 (unreleased)

- A party starts at the page that creates it; code, link and `join()` all go to the destination.
- `travelFailed`, automatic retries, and a "Try again" button.
- A member is live on one origin; sites left behind lose access. Proofs report the requesting origin, and `verifyMember` checks it.
- The party bar is a top bar by default, showing the room or party code (tap to copy the link). `layout="overlay"` is the small one.
- `setDestination(url)` updates where the party is without moving anyone.
- Invites are read when the SDK loads, so a game rewriting its address cannot lose them.
- `bar.options` for layout, position, colors, logo, title, avatars, player icons, words and links.
- Each player's actions are in a floating dropdown (`hide: ["actions"]` removes it); tapping the code is how you invite; host listed first; code or party button on the far right before ⋯.
- The host crown is a Phosphor icon.
- CDN builds in `cdn/`, and a Cloudflare version of the server.
- Breaking: the party server is no longer inferred from where the script was loaded. The script-tag builds default to the public server; `server` overrides it.
- Phone fixes: copying in Safari, no zoom on inputs, games' key and touch handlers no longer block the bar.

## 0.1.0

First version: protocol v1, reference server, SDK, party bar, examples.
