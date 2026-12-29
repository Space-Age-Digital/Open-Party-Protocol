// Just enough web server for the example games. Each runs on its own port, which makes it its own origin.
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export interface Config {
  port: number;
  /** Public address, when something (a TLS proxy) sits in front. */
  origin?: string;
  /** The party server this site starts parties on. */
  party: string;
  /** Party servers this site accepts. */
  accept: string[];
  links: Record<string, string>;
}

export type Api = (url: URL, request: IncomingMessage, response: ServerResponse) => Promise<boolean> | boolean;

export async function body(request: IncomingMessage): Promise<Record<string, string>> {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 4096) throw new Error("too big");
  }
  return JSON.parse(text);
}

export const json = (response: ServerResponse, status: number, value: unknown) => {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify(value));
};

export async function serve(config: Config, files: Record<string, URL>, api: Api = () => false) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", `http://localhost:${config.port}`);
      if (await api(url, request, response)) return;
      const file = files[url.pathname];
      if (!file) return json(response, 404, {});
      let text = await readFile(file, "utf8");
      const type = file.pathname.endsWith(".js") ? "text/javascript" : "text/html";
      text = text.replaceAll("{{PARTY}}", config.party).replaceAll("{{ACCEPT}}", config.accept.join(" "));
      for (const [name, link] of Object.entries(config.links)) text = text.replaceAll(`{{${name}}}`, link);
      response.writeHead(200, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" });
      response.end(text);
    } catch (error) {
      console.error(error);
      if (!response.headersSent) json(response, 500, {});
    }
  });
  await new Promise<void>((resolve) => server.listen(config.port, resolve));
  return {
    url: `http://localhost:${config.port}`,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
