// Two party servers and three sites, each on its own origin: npm run demo
import { startServer } from "@open-party/server";
import { arena } from "./arena/server.ts";
import { serve } from "./serve.ts";
import { trivia } from "./trivia/server.ts";

export async function startDemo(base = 7000) {
  const one = await startServer({ port: base + 1, ratePerMinute: 1000 });
  const two = await startServer({ port: base + 2, ratePerMinute: 1000 });
  const at = (n: number) => `http://localhost:${base + n}`;
  const links = { arena: `${at(101)}/`, trivia: `${at(102)}/`, catalogue: `${at(103)}/` };
  const accept = [one.url, two.url];
  const sites = [
    await arena({ port: base + 101, party: one.url, accept, links }),
    await trivia({ port: base + 102, party: one.url, accept, links }),
    await serve(
      { port: base + 103, party: two.url, accept, links },
      { "/": new URL("./custom-bar/index.html", import.meta.url), "/headless": new URL("./custom-bar/headless.html", import.meta.url) },
    ),
  ];
  return {
    links,
    servers: [one, two],
    close: async () => {
      for (const s of [...sites, one, two]) await s.close();
    },
  };
}

if (import.meta.main) {
  const demo = await startDemo();
  console.log(`Arena      ${demo.links.arena}\nTrivia     ${demo.links.trivia}\nCatalogue  ${demo.links.catalogue}  (its own party server)`);
}
