// Script-tag build of the headless SDK. connect({ server }) replaces the public party server.
import { Party, PartyError } from "./index.ts";
import { PUBLIC_SERVER } from "./public-server.ts";

export const connect = (options: Parameters<typeof Party.connect>[0] = {}) => Party.connect({ defaultServer: PUBLIC_SERVER, ...options });
export { Party, PartyError, PUBLIC_SERVER };
