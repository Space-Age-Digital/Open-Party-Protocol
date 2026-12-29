// The acceptance walk-through, in real browsers: separate contexts are separate people.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { type Browser, chromium, type Page } from "playwright";
import { startDemo } from "../examples/demo.ts";

let demo: Awaited<ReturnType<typeof startDemo>>;
let browser: Browser;

before(async () => {
  demo = await startDemo(7400);
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await demo?.close();
});

async function person() {
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  return page;
}
const bar = (page: Page) => page.locator("party-bar");
const avatars = (page: Page) => bar(page).locator("[part=member]");
async function count(page: Page, n: number) {
  await page.waitForFunction((n) => document.querySelector("party-bar")?.shadowRoot?.querySelectorAll("[part=member]").length === n, n);
  assert.equal(await avatars(page).count(), n);
}
const menu = async (page: Page) => {
  const toggle = bar(page).getByRole("button", { name: "Party menu" });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
};
const inviteLink = (page: Page) =>
  page.evaluate(async () => (await (globalThis as never as Record<symbol, { party: { invite(): Promise<{ url: string }> } }>)[Symbol.for("open-party.instance")]!.party.invite()).url);
const lines = (page: Page, text: string) => page.locator("#players li", { hasText: text }).first().waitFor();

test("a party travels between games, survives refreshes, and enforces removal", async () => {
  const alex = await person();
  const errors: string[] = [];
  alex.on("pageerror", (e) => errors.push(e.message));
  await alex.goto(demo.links.arena);
  await bar(alex).getByRole("button", { name: "Start a party" }).click();
  await count(alex, 1);

  // A friend joins from the invite link, and both are in the arena. The secret does not stay in the address bar.
  const sam = await person();
  await sam.goto(await inviteLink(alex));
  await count(sam, 2);
  await count(alex, 2);
  await sam.waitForFunction(() => !location.hash);
  await lines(sam, "(your party)");

  // The host takes everyone to a game on another origin.
  await bar(alex).getByRole("button", { name: "Trivia" }).click();
  for (const page of [alex, sam]) {
    await page.waitForURL(demo.links.trivia);
    await count(page, 2);
    await page.locator("#players li").nth(1).waitFor();
  }

  // Extension: a button in the bar, a ring on every avatar, an action per member.
  assert.equal(await alex.locator("party-bar [data-voice]").count(), 2);
  await menu(alex);
  await bar(alex).getByRole("button", { name: /^More:/ }).first().click();
  await bar(alex).getByRole("button", { name: /^Mute:/ }).click();
  await alex.locator("party-bar [data-voice=muted]").waitFor({ state: "attached" });
  await alex.keyboard.press("Escape");

  // A third friend arrives mid-game.
  const jamie = await person();
  await jamie.goto(await inviteLink(alex));
  await count(jamie, 3);
  await count(alex, 3);
  await alex.locator("#players li").nth(2).waitFor();

  // Refresh and a dropped network both come back to the same seat.
  await sam.reload();
  await count(sam, 3);
  await sam.context().setOffline(true);
  await sam.context().setOffline(false);
  await count(sam, 3);
  assert.equal(await sam.evaluate(async () => (await (globalThis as never as Record<symbol, { ready: Promise<{ members: unknown[] }> }>)[Symbol.for("open-party.instance")]!.ready).members.length), 3);

  // Removing from a private room closes the room to them.
  const jamieName = await jamie.evaluate(() => (globalThis as never as Record<symbol, { party: { currentMember: { username: string } } }>)[Symbol.for("open-party.instance")]!.party.currentMember.username);
  await menu(alex);
  await bar(alex).getByRole("button", { name: `Remove: ${jamieName}` }).click();
  await jamie.getByText("the room is closed to you").waitFor();
  await count(alex, 2);
  await alex.waitForFunction(() => document.querySelectorAll("#players li").length === 2);
  await alex.keyboard.press("Escape");

  // On to another game without rebuilding anything.
  await bar(alex).getByRole("button", { name: "Arena" }).click();
  for (const page of [alex, sam]) {
    await page.waitForURL(demo.links.arena);
    await count(page, 2);
  }

  // Removed in a public arena: they keep playing, they just stop being in the party.
  await menu(alex);
  await bar(alex).getByRole("button", { name: /^Remove:/ }).click();
  await lines(sam, "Solo player");
  await count(alex, 1);
  assert.equal(sam.url(), demo.links.arena);
  assert.deepEqual(errors, []);
});

test("a second party server, a branded bar, and a game that fails to start", async () => {
  const host = await person();
  await host.goto(demo.links.catalogue);
  await bar(host).getByRole("button", { name: "Start a party" }).click();
  await count(host, 1);
  const guest = await person();
  await guest.goto(await inviteLink(host));
  await count(guest, 2);
  assert.equal(demo.servers[1]!.parties.size, 1, "started on the second server");

  // Travel to a game that normally uses the first server: the party stays on its own.
  await host.evaluate((url) => (globalThis as never as Record<symbol, { party: { travel(u: string): Promise<void> } }>)[Symbol.for("open-party.instance")]!.party.travel(url), `${demo.links.arena}?broken`);
  for (const page of [host, guest]) {
    await page.waitForURL(`${demo.links.arena}?broken`);
    await count(page, 2);
  }
  assert.equal(demo.servers[1]!.parties.size, 1);
});

test("a game may move rooms without moving the party", async () => {
  const headless = `${demo.links.catalogue}headless`;
  const host = await person();
  await host.goto(headless);
  type Shared = Record<symbol, { party: { setDestination(u: string): Promise<void>; invite(): Promise<{ url: string }>; on(e: string, f: (d: { url: string }) => void): void; destination: { url: string } } }>;
  await host.getByRole("button", { name: "Start a party" }).click();
  await host.locator("#out", { hasText: "* " }).waitFor();
  const link = await host.evaluate(async () => (await (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.invite()).url);

  const guest = await person();
  await guest.goto(link);
  await guest.locator("#out", { hasText: "* " }).waitFor();

  // The host changes room: the guest is told, and stays put until its game decides otherwise.
  await guest.evaluate(() => (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.on("destinationChanged", (d) => Object.assign(window, { told: d.url })));
  await host.evaluate((url) => (globalThis as unknown as Shared)[Symbol.for("open-party.instance")]!.party.setDestination(url), `${headless}?room=2`);
  await guest.waitForFunction(() => (window as unknown as { told?: string }).told?.endsWith("?room=2"));
  assert.equal(guest.url(), headless);
});

test("the common things are options: place, words, pictures, buttons and host first", async () => {
  const host = await person();
  await host.goto(demo.links.catalogue);
  await bar(host).evaluate((el) => {
    Object.assign(el, {
      options: {
        position: "bottom",
        title: "My Game",
        background: "rgb(1, 2, 3)",
        playerIcons: false,
        labels: { start: "Gather friends" },
        avatar: (m: { username: string }) => `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><title>${m.username}</title></svg>`,
      },
    });
  });
  // The game's room can change at any time.
  const chip = bar(host).locator("[data-act=copy-code]");
  for (const roomCode of ["AAAA", "BBBB"]) {
    await bar(host).evaluate((el, roomCode) => {
      const b = el as unknown as { options: object };
      b.options = { ...b.options, roomCode };
    }, roomCode);
    assert.equal(await chip.textContent(), `Room ${roomCode}`);
  }
  await menu(host);
  await bar(host).getByRole("button", { name: "Gather friends" }).click();
  await count(host, 1);
  assert.equal(await bar(host).locator(".title").textContent(), "My Game");
  assert.equal(await bar(host).locator("[part=bar]").evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(1, 2, 3)");
  assert.ok((await host.evaluate(() => document.documentElement.style.getPropertyValue("--party-bar-bottom"))).endsWith("px"));
  assert.equal(await bar(host).locator("[part=member] img").count(), 1);

  // Hand the host to the second to join: they move to the top of the list.
  const guest = await person();
  await guest.goto(await inviteLink(host));
  await count(guest, 2);
  await menu(host);
  assert.equal(await bar(host).locator("[part=player-icon][aria-label^=Remove]").count(), 0, "icons are off");
  // The dropdown floats: opening it moves nothing, and it is only as wide as what is in it.
  const rows = () => bar(host).locator(".row").evaluateAll((all) => all.map((r) => r.getBoundingClientRect().top));
  const before = await rows();
  await bar(host).getByRole("button", { name: /^More:/ }).last().click();
  assert.deepEqual(await rows(), before);
  assert.ok((await bar(host).locator(".drop").boundingBox())!.width < 200);
  await bar(host).locator(".panel").click({ position: { x: 4, y: 4 } });
  await bar(host).locator(".drop").waitFor({ state: "detached" });
  await bar(host).getByRole("button", { name: /^More:/ }).last().click();
  await bar(host).getByRole("button", { name: /^Make host:/ }).click();
  await host.waitForFunction(() => document.querySelector("party-bar")!.shadowRoot!.querySelector(".row .name")!.textContent!.includes("· host"));
});

test("headless SDK needs no party bar", async () => {
  const page = await person();
  await page.goto(`${demo.links.catalogue}headless`);
  await page.getByRole("button", { name: "Start a party" }).click();
  await page.locator("#out", { hasText: "* " }).waitFor();
});
