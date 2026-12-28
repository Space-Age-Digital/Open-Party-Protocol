// Script-tag build of the headless SDK. The server that served this file is the default party server.
import { Party, PartyError } from "./index.ts";

export const connect = (options: Parameters<typeof Party.connect>[0] = {}) =>
  Party.connect({ server: new URL(".", import.meta.url).href, ...options });
export { Party, PartyError };
