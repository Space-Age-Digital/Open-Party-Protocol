// party.js (SDK + bar) and sdk.js (headless). One build: the party server and any CDN serve the same file.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const entries = { "party.js": "packages/party-bar/src/cdn.ts", "sdk.js": "packages/sdk/src/cdn.ts" };
const integrity = {};
await mkdir("packages/server/public", { recursive: true });
for (const [name, entry] of Object.entries(entries)) {
  // Committed, so that any tag or commit of this repository is a pinned release on a GitHub-backed CDN.
  await build({ entryPoints: [entry], outfile: `cdn/${name}`, bundle: true, format: "esm", target: "es2022", minify: true });
  await copyFile(`cdn/${name}`, `packages/server/public/${name}`);
  integrity[name] = `sha384-${createHash("sha384").update(await readFile(`cdn/${name}`)).digest("base64")}`;
}
await writeFile("cdn/integrity.json", `${JSON.stringify(integrity, null, 2)}\n`);
