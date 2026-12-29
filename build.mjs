// party.js (SDK + bar) and sdk.js (headless), twice: served by the party server, and for any CDN.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const bundle = (entry, outfile, selfHosted) =>
  build({ entryPoints: [entry], outfile, bundle: true, format: "esm", target: "es2022", minify: true, define: { SELF_HOSTED: String(selfHosted) } });

const entries = { "party.js": "packages/party-bar/src/cdn.ts", "sdk.js": "packages/sdk/src/cdn.ts" };
const integrity = {};
for (const [name, entry] of Object.entries(entries)) {
  await bundle(entry, `packages/server/public/${name}`, true);
  // Committed, so that any tag or commit of this repository is a pinned release on a GitHub-backed CDN.
  await bundle(entry, `cdn/${name}`, false);
  integrity[name] = `sha384-${createHash("sha384").update(await readFile(`cdn/${name}`)).digest("base64")}`;
}
await writeFile("cdn/integrity.json", `${JSON.stringify(integrity, null, 2)}\n`);
