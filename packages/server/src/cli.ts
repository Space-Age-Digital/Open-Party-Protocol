#!/usr/bin/env node
import { startServer } from "./index.ts";

const env = process.env;
const server = await startServer({
  port: Number(env.PORT ?? 7000),
  trustProxy: env.TRUST_PROXY === "1",
  ratePerMinute: env.RATE_PER_MINUTE ? Number(env.RATE_PER_MINUTE) : undefined,
});
console.log(`Open Party server on ${server.url}`);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => void server.close().then(() => process.exit(0)));
