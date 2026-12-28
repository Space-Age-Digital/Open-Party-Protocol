# Contributing

Run `npm install`, then `npm run check` before a pull request. Keep it small: if something can be an extension or application code, it belongs outside the core.

**Protocol changes:** open an issue saying what cannot be done today and what would change in `spec/`. A change ships with spec text, an implementation and a test. Compatible additions bump the minor package version; breaking changes need a new protocol path. Record changes in `CHANGELOG.md`.

Contributions are licensed under Apache 2.0.
