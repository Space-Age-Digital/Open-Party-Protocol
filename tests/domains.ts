// Separate registrable domains over real HTTPS, on a phone-sized screen. A local proxy stands in for DNS.
// BROWSER=webkit (iPhone) or chromium (Pixel, the default). Needs openssl.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer as createProxy, request as httpRequest } from "node:http";
import { createServer as createTls } from "node:https";
import { connect, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PUBLIC_SERVER } from "@open-party/sdk/public-server";
import { startServer } from "@open-party/server";
import { type Browser, chromium, devices, type Page, webkit } from "playwright";
import { arena } from "../examples/arena/server.ts";
import { serve } from "../examples/serve.ts";
import { trivia } from "../examples/trivia/server.ts";

const engine = process.env.BROWSER === "webkit" ? webkit : chromium;
const device = devices[process.env.BROWSER === "webkit" ? "iPhone 14" : "Pixel 7"]!;
const PARTY = "https://party.opp-server.test";
const ARENA = "https://play.opp-arena.test/";
const TRIVIA = "https://play.opp-trivia.test/";
const HUB = "https://www.opp-catalogue.test/";
const CDN = "https://cdn.opp-files.test";

let browser: Browser;
let publicServer: Awaited<ReturnType<typeof startServer>>;
const closers: Array<() => unknown> = [];

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "opp-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=opp.test", "-keyout", `${dir}/key`, "-out", `${dir}/cert`], { stdio: "ignore" });
  const tls = { key: readFileSync(`${dir}/key`), cert: readFileSync(`${dir}/cert`) };
  rmSync(dir, { recursive: true });

  const party = await startServer({ port: 0, ratePerMinute: 1000 });
  publicServer = await startServer({ port: 0, ratePerMinute: 1000 });
  const links = { arena: ARENA, trivia: TRIVIA };
  const config = (port: number, origin: string) => ({ port, origin: origin.replace(/\/$/, ""), party: PARTY, accept: [PARTY], links });
  // The trivia server is in Node, which cannot see the proxy's names.
  const viaLocal: typeof fetch = (input, init) => fetch(String(input).replace(PARTY, party.url), init);
  const sites = [
    await arena(config(7801, ARENA)),
    await trivia({ ...config(7802, TRIVIA), fetch: viaLocal }),
    await serve(config(7803, HUB), { "/": new URL("./fixtures/hub.html", import.meta.url) }),
    await serve(config(7804, CDN), { "/party.js": new URL("../cdn/party.js", import.meta.url) }),
  ];
  const ports: Record<string, number> = {
    [new URL(PARTY).host]: party.port,
    [new URL(ARENA).host]: 7801,
    [new URL(TRIVIA).host]: 7802,
    [new URL(HUB).host]: 7803,
    [new URL(CDN).host]: 7804,
    [new URL(PUBLIC_SERVER).host]: publicServer.port, // stands in for the real one
  };

  // TLS terminates here and passes plain HTTP (and WebSocket upgrades) to the right service.
  const open = new Set<Socket>();
  const front = createTls(tls, (request, response) => {
    const up = httpRequest({ port: ports[request.headers.host!], path: request.url, method: request.method, headers: request.headers }, (reply) => {
      // A real CDN allows any site to import the script.
      response.writeHead(reply.statusCode!, { ...reply.headers, ...(request.headers.host === new URL(CDN).host ? { "access-control-allow-origin": "*" } : {}) });
      reply.pipe(response);
    });
    up.on("error", () => response.destroy());
    request.pipe(up);
  });
  front.on("upgrade", (request, socket) => {
    const up = connect(ports[request.headers.host!]!, "localhost", () => {
      up.write(`GET ${request.url} HTTP/1.1\r\n${Object.entries(request.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
      socket.pipe(up).pipe(socket);
    });
    open.add(up);
    up.on("error", () => socket.destroy());
    socket.on("error", () => up.destroy());
  });
  await new Promise<void>((resolve) => front.listen(7800, resolve));
  const proxy = createProxy();
  proxy.on("connect", (_request, socket, head) => {
    const up = connect(7800, "localhost", () => {
      socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      up.write(head);
      socket.pipe(up).pipe(socket);
    });
    open.add(up);
    up.on("error", () => socket.destroy());
    socket.on("error", () => up.destroy());
  });
  await new Promise<void>((resolve) => proxy.listen(7809, resolve));

  browser = await engine.launch({ proxy: { server: "http://localhost:7809" } });
  closers.push(
    () => browser.close(),
    () => {
      for (const socket of open) socket.destroy();
      proxy.close();
      front.closeAllConnections();
      front.close();
    },
    ...sites.map((s) => () => s.close()),
    () => party.close(),
    () => publicServer.close(),
  );
});
after(async () => {
  for (const close of closers) await close();
});

async function person() {
  const context = await browser.newContext({ ...device, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  return page;
}
const bar = (page: Page) => page.locator("party-bar");
const members = (page: Page, n: number) =>
  page.waitForFunction((n) => document.querySelector("party-bar")?.shadowRoot?.querySelectorAll("[part=member]").length === n, n);
const code = (page: Page) => bar(page).locator("[data-act=copy-code]");
const menu = async (page: Page) => {
  const toggle = bar(page).getByRole("button", { name: "Party menu" });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.tap();
};
type Shared = Record<symbol, { party: { travel(u: string): Promise<void>; join(c: string): Promise<void>; invite(): Promise<{ url: string }> } }>;

test("start in a game, join three ways, travel, recover", async () => {
  // Before there is a party the bar shows the game's own room; afterwards, the party code.
  const host = await person();
  await host.goto(`${HUB}?room=WXYZ`);
  assert.equal(await code(host).textContent(), "Room WXYZ");
  await host.evaluate(() => Object.assign(window, { stillHere: true }));
  await menu(host); // with a room code showing, starting a party is in the menu
  await bar(host).getByRole("button", { name: "Start a party" }).tap();
  await members(host, 1);
  const partyCode = (await code(host).textContent())!.replace("Party ", "");
  assert.match(partyCode, /^[A-Z2-9]{6}$/);
  assert.equal(await host.evaluate(() => (window as unknown as { stillHere: boolean }).stillHere), true, "no reload");
  const box = (await bar(host).locator("[part=bar]").boundingBox())!;
  assert.ok(box.x >= 0 && box.x + box.width <= device.viewport.width, "the bar fits the screen");

  // By code, typed on another site.
  const typed = await person();
  await typed.goto(ARENA);
  await menu(typed); // the top bar keeps "Join" in its menu
  await bar(typed).getByRole("textbox", { name: "Invite code or link" }).fill(partyCode.toLowerCase());
  await bar(typed).locator("[data-join] button").tap();
  await typed.waitForURL(`${HUB}?room=WXYZ`);
  await members(typed, 2);

  // By SDK call with a link, on another site; then by opening a link.
  const link = await host.evaluate(async () => (await (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.invite()).url);
  const called = await person();
  await called.goto(TRIVIA);
  await code(called).waitFor({ state: "hidden" });
  await called.evaluate((url) => void (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.join(url), link);
  await called.waitForURL(`${HUB}?room=WXYZ`);
  await members(called, 3);
  const opened = await person();
  await opened.goto(link);
  await members(opened, 4);

  // Travel fails for one person, who is told and can try again.
  await typed.route("**/opp/v1/handoff", (route) => route.abort());
  await host.evaluate((url) => (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.travel(url), TRIVIA);
  await host.waitForURL(TRIVIA);
  await bar(typed).getByRole("button", { name: "Try again" }).waitFor();
  await bar(typed).getByText("Could not reach the party server").waitFor();
  await typed.unroute("**/opp/v1/handoff");
  await bar(typed).getByRole("button", { name: "Try again" }).tap();
  await typed.waitForURL(TRIVIA);
  await members(host, 4);
  // Each domain's server check passes: the private room works across sites.
  await host.locator("#players li").nth(1).waitFor();

  // Back to the site just left: it has no hold on the party any more, and offers the way back.
  await host.goBack();
  await host.waitForURL(`${HUB}?room=WXYZ`);
  await menu(host).catch(() => {});
  await bar(host).getByRole("button", { name: "Rejoin party" }).tap();
  await host.waitForURL(TRIVIA);
  await members(host, 4);
});

test("an invite survives a game that rewrites its address before connecting", async () => {
  const host = await person();
  await host.goto(HUB);
  await bar(host).getByRole("button", { name: "Start a party" }).tap();
  await members(host, 1);
  const link = await host.evaluate(async () => (await (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.invite()).url);
  const guest = await person();
  await guest.goto(link.replace("#", "?rewrite#"));
  await guest.waitForFunction(() => document.body.dataset.members === "2");
});

test("the CDN script uses the public server unless the page names another", async () => {
  const plain = await person();
  await plain.goto(`${HUB}?cdn&server=none`);
  await bar(plain).getByRole("button", { name: "Start a party" }).tap();
  await members(plain, 1);
  assert.equal(publicServer.parties.size, 1);
  // On the public server the link is just the code, and it works.
  const link = await plain.evaluate(async () => (await (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.invite()).url);
  assert.match(link, /#party=[A-Z2-9]{6}$/);
  const friend = await person();
  await friend.goto(link);
  await members(friend, 2);

  // The bar names no server, the game's own code does, later: the game's choice wins.
  const own = await person();
  await own.goto(`${HUB}?cdn&server=code`);
  await own.waitForFunction(() => document.documentElement.dataset.ready);
  await bar(own).getByRole("button", { name: "Start a party" }).tap();
  await members(own, 1);
  assert.equal(publicServer.parties.size, 1);
});

test("the script from a separate CDN domain, in a game that grabs the keyboard", async () => {
  const page = await person();
  await page.goto(`${HUB}?cdn`);
  await bar(page).getByRole("button", { name: "Start a party" }).tap();
  await members(page, 1);
  await menu(page);
  await bar(page).getByRole("button", { name: /^Rename:/ }).tap();
  const name = bar(page).getByRole("textbox", { name: "Your name" });
  await name.fill("");
  await name.pressSequentially("wasd");
  assert.equal(await name.inputValue(), "wasd");
});
