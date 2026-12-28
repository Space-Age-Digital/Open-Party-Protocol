// The two script-tag bundles the reference server serves: /party.js (SDK + bar) and /sdk.js (headless).
import { build } from "esbuild";

const bundle = (entry, out) =>
  build({ entryPoints: [entry], outfile: `packages/server/public/${out}`, bundle: true, format: "esm", target: "es2022", minify: true });

await bundle("packages/party-bar/src/cdn.ts", "party.js");
await bundle("packages/sdk/src/cdn.ts", "sdk.js");
