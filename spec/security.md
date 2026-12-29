# Security requirements

| Secret | Scope | Lifetime | Replay |
| --- | --- | --- | --- |
| Invite / code | Join one party | 24h suggested; replaced on removal or reset | Reusable until replaced |
| Credential | One member, one web origin | While a member; works only while that origin is live | Reusable |
| Handoff | One member, one destination origin | About a minute | Single use |
| Proof | One member, one audience | A few minutes | Reusable by that audience until expiry |

A server:

- MUST generate secrets with a cryptographic generator, at least 128 bits (short codes excepted).
- MUST record the `Origin` a credential was issued to, refuse it from any other `Origin`, and refuse it once the member is live elsewhere. (This binds browsers. A stolen credential can be used by a non-browser.)
- MUST redeem a handoff only when the request `Origin` equals the destination's origin, and only once.
- MUST check host authority on the server for every host operation.
- MUST rate limit create, join, lookup and redeem, and bound body and message sizes.
- Invite links carry the short code, so it can be guessed with enough tries: rate limiting is what protects it. A party is not a secure room. Its host can remove anyone, which also changes the code.
- MUST NOT log secrets.

A client MUST treat usernames as untrusted text (never HTML), validate any URL before navigating, and never give credentials to extensions or services; give them proofs.

A service MUST check the proof's `origin` against the pages it allows (its own, unless it is meant to be used from other sites). It MUST decide which party servers it accepts before calling them (calling an arbitrary URL named by a visitor is also a request-forgery risk), MUST treat any failure as "not a member", and MUST re-verify for as long as it grants access. A party server it does not trust can assert anything about its own parties; namespace by server.

Party membership is not gameplay access. Removal affects a game only where that game enforces it.

A destination page acts with the member's own authority (see `docs/architecture.md`).
