// <script type="module" src="https://cdn/party.js"></script> then <party-bar></party-bar>.
// <party-bar server="https://your-own"> or connect({ server }) replaces the public party server.
import { Party, PartyError } from "@open-party/sdk";
import { PUBLIC_SERVER } from "@open-party/sdk/public-server";
import { register } from "./index.ts";
export type { BarOptions, MemberAction } from "./index.ts";

register(PUBLIC_SERVER);
export const connect = (options: Parameters<typeof Party.connect>[0] = {}) => Party.connect({ defaultServer: PUBLIC_SERVER, ...options });
export { Party, PartyError, PUBLIC_SERVER };
