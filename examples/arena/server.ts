import type { ServerResponse } from "node:http";
import { type Config, serve } from "../serve.ts";

export function arena(config: Config) {
  // One public arena. Being here has nothing to do with being in a party.
  const players = new Map<ServerResponse, { name: string; group: string }>();
  const publish = () => {
    const data = `data: ${JSON.stringify([...players.values()])}\n\n`;
    for (const response of players.keys()) response.write(data);
  };
  return serve(config, { "/": new URL("./index.html", import.meta.url) }, (url, request, response) => {
    if (url.pathname !== "/arena") return false;
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    players.set(response, { name: (url.searchParams.get("name") ?? "?").slice(0, 24), group: (url.searchParams.get("group") ?? "").slice(0, 200) });
    request.on("close", () => {
      players.delete(response);
      publish();
    });
    publish();
    return true;
  });
}
