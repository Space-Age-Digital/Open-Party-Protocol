// Script-tag build of the headless SDK. When a party server serves this file, it is the default party server;
// from a CDN, name one with connect({ server }).
import { Party, PartyError } from "./index.ts";

declare const SELF_HOSTED: boolean;

export const connect = (options: Parameters<typeof Party.connect>[0] = {}) =>
  Party.connect({ server: SELF_HOSTED ? new URL(".", import.meta.url).href : undefined, ...options });
export { Party, PartyError };
