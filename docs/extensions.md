# Extensions

An extension is an ordinary script or web component using the public SDK. No registry or manifest.

```js
const party = await Party.connect(); // the same instance the game and bar use
party.on("change", () => sync(party.members));
```

## Adding to the party bar

- A control: `<my-thing slot="actions">` or `slot="menu"`.
- Over one avatar: append an element with `slot="member-<id>"` to `<party-bar>`.
- Per-member actions (in each player's dropdown): `bar.addMemberAction({ id, label, visible?, run })`. Returns a remover; call `bar.refresh()` if a label changes. An action that throws is logged; the bar keeps working.

`examples/party-voice` uses all three.

## Your own service (voice, chat, voting)

Have the browser send `party.proof("https://voice.example.com")` to your server, which calls `verifyMember` with that audience and the party servers you accept. Re-check while connected and drop anyone who stops verifying. Never ask for the party credential.

## External profiles (ActivityPub and others)

Keep them in your extension, keyed by member id. Verify ownership yourself (for example by having the user sign in with that server) before showing a profile as verified: knowing an actor URL proves nothing. Treat names and images as untrusted, fall back to the initial if an avatar fails, and do not publish anyone's party activity without asking them.
