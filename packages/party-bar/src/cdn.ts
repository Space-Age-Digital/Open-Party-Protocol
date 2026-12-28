// <script type="module" src="https://your-party-server/party.js"></script> then <party-bar></party-bar>.
import { Party, PartyError } from "@open-party/sdk";
import { register } from "./index.ts";

const server = new URL(".", import.meta.url).href;
register(server);
export const connect = (options: Parameters<typeof Party.connect>[0] = {}) => Party.connect({ server, ...options });
export { Party, PartyError };
