# Changelog

## 0.2.0 (unreleased)

- A party starts at the page that creates it; code, link and `join()` all go to the destination.
- `travelFailed`, automatic retries, and a "Try again" button.
- A member is live on one origin; sites left behind lose access. Proofs report the requesting origin, and `verifyMember` checks it.
- Room code and party code in the party bar.
- CDN builds in `cdn/`, and a Cloudflare version of the server.
- Breaking: the party server is no longer inferred from where the script was loaded. The script-tag builds default to the public server; `server` overrides it.
- Phone fixes: copying in Safari, no zoom on inputs, games' key and touch handlers no longer block the bar.

## 0.1.0

First version: protocol v1, reference server, SDK, party bar, examples.
