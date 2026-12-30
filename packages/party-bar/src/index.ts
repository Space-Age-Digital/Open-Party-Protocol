import { type Member, Party } from "@open-party/sdk";

// "crown" (fill) from Phosphor Icons, MIT License, (c) 2023 Phosphor Icons. https://phosphoricons.com
const CROWN = "M248,80a28,28,0,1,0-51.12,15.77l-26.79,33L146,73.4a28,28,0,1,0-36.06,0L85.91,128.74l-26.79-33a28,28,0,1,0-26.6,12L47,194.63A16,16,0,0,0,62.78,208H193.22A16,16,0,0,0,209,194.63l14.47-86.85A28,28,0,0,0,248,80ZM128,40a12,12,0,1,1-12,12A12,12,0,0,1,128,40ZM24,80A12,12,0,1,1,36,92,12,12,0,0,1,24,80ZM220,92a12,12,0,1,1,12-12A12,12,0,0,1,220,92Z";
// "pencil-simple", "x" (bold) and "dots-three-vertical", also Phosphor.
const PENCIL = "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z";
const CROSS = "M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z";
const DOTS = "M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128ZM128,72a12,12,0,1,0-12-12A12,12,0,0,0,128,72Zm0,112a12,12,0,1,0,12,12A12,12,0,0,0,128,184Z";

const icon = (path: string, name: string) => {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [key, value] of Object.entries({ class: name, part: name, viewBox: "0 0 256 256", fill: "currentColor", "aria-hidden": "true" })) svg.setAttribute(key, value);
  const shape = document.createElementNS(ns, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
};

const LABELS = {
  party: "Party",
  room: "Room",
  start: "Start a party",
  join: "Join",
  codePlaceholder: "Invite code or link",
  menu: "Party menu",
  more: "More",
  invite: "Copy invite link",
  newInvite: "New invite link",
  leave: "Leave party",
  rename: "Rename",
  yourName: "Your name",
  save: "Save",
  remove: "Remove",
  makeHost: "Make host",
  you: "you",
  host: "host",
  away: "away",
  rejoin: "Rejoin party",
  retry: "Try again",
  copied: "Copied!",
  linkCopied: "Invite link copied. Code:",
  copyThis: "Copy this link, or share the code",
  reconnecting: "Reconnecting…",
  movedOn: "Your party has moved on.",
  removedYou: "You were removed from the party.",
  ended: "That party has ended.",
  joined: "joined the party",
  left: "left the party",
  wasRemoved: "was removed",
};

/** Everything common to set on a bar: `bar.options = { ... }`. All optional; these win over attributes. */
export interface BarOptions {
  /** "full" is a bar across the page (default), "overlay" a small box in a corner, "inline" sits where you put it. */
  layout?: "full" | "overlay" | "inline";
  /** Full: "top" (default) or "bottom". Overlay: a corner, "bottom-left" by default. */
  position?: "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  background?: string;
  color?: string;
  accent?: string;
  font?: string;
  logo?: string;
  logoLink?: string;
  title?: string;
  /** A picture per player: a function returning its URL, or a list to pick from. The initial shows otherwise. */
  avatar?: ((member: Member) => string | null | undefined) | string[];
  /** The pencil (rename yourself) and X (host: remove) beside names. Off moves both into the row's dropdown. */
  playerIcons?: boolean;
  /** "actions" is each player's dropdown. Hiding "code" also removes the one-tap invite. */
  hide?: Array<"actions" | "code" | "leave" | "reset" | "rename">;
  /** Your game's own room, shown until there is a party. */
  roomCode?: string;
  roomLink?: string;
  /** What "Start a party" does, for a site with a step of its own first. Call `party.create()` when ready. */
  start?: (party: Party) => unknown;
  /** Extra links in the menu. */
  links?: Array<{ label: string; url: string }>;
  /** Any of the bar's words, for translation or tone. */
  labels?: Partial<typeof LABELS>;
}

export interface MemberAction {
  id: string;
  label: string | ((member: Member) => string);
  run: (member: Member) => unknown;
  visible?: (member: Member) => boolean;
}

const COLORS = ["#7b5ea7", "#2f8073", "#a86b32", "#3f6f9f", "#a8456b", "#5a7d2a", "#8a4bbf", "#b0503a"];
const pick = <T>(id: string, list: T[]) => list[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % list.length]!;
export const colorFor = (id: string) => pick(id, COLORS);
export const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? "?";

const CSS = `
:host { --party-bg:#fff; --party-fg:#17191c; --party-muted:#5b626b; --party-border:#d6dae0; --party-accent:#2a63d6;
  --party-radius:14px; --party-gap:8px; --party-avatar-size:31px; --party-font:system-ui,sans-serif; --party-offset:12px; --party-z:2147483000;
  position:fixed; z-index:var(--party-z); max-width:calc(100vw - 2*var(--party-offset)); font-family:var(--party-font); font-size:14px; color:var(--party-fg); }
:host([theme=dark]) { --party-bg:#22262e; --party-fg:#f2f4f7; --party-muted:#a7afba; --party-border:#3b424d; --party-accent:#8ab4ff; }
[hidden] { display:none !important; }
.bar,.panel { background:var(--party-bg); border:1px solid var(--party-border); border-radius:var(--party-radius); box-shadow:0 6px 20px #0003; }
.bar { display:flex; align-items:center; gap:var(--party-gap); padding:6px var(--party-gap); }

/* Full: logo and title on the left; faces, the code or party button and the menu on the right. */
:host([data-layout=full]) { left:0; right:0; max-width:none; }
:host([data-layout=full][data-position=top]) { top:0; }
:host([data-layout=full][data-position=bottom]) { bottom:0; }
:host([data-layout=full]) .bar { box-sizing:border-box; height:var(--party-height, 51px); border-width:0; border-bottom-width:1px; border-radius:0; box-shadow:none; gap:10px; padding:0 max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left)); }
:host([data-layout=full][data-position=bottom]) .bar { border-width:1px 0 0; }
:host([data-layout=full]) .spacer { flex:1; }
@media (max-width:600px) { :host([data-layout=full]) .bar { height:var(--party-height, 41px); gap:var(--party-gap); } }

:host([data-layout=overlay][data-position^=top]) { top:var(--party-offset); }
:host([data-layout=overlay][data-position^=bottom]) { bottom:var(--party-offset); }
:host([data-layout=overlay][data-position$=left]) { left:var(--party-offset); }
:host([data-layout=overlay][data-position$=right]) { right:var(--party-offset); }
:host([data-layout=inline]) { position:relative; display:block; max-width:100%; }

.brand { display:flex; align-items:center; gap:8px; min-width:0; flex:0 1 auto; color:inherit; text-decoration:none; }
.brand img { display:block; height:28px; width:auto; max-width:140px; object-fit:contain; }
@media (max-width:600px) { .brand img { height:24px; max-width:96px; } }
.title { font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
::slotted([slot=logo]) { max-height:28px; max-width:140px; }
/* Extra buttons scroll on a narrow screen; faces and the code keep their size. */
.actions { display:flex; align-items:center; gap:var(--party-gap); min-width:0; overflow-x:auto; scrollbar-width:none; }
.avatars { display:flex; flex:none; list-style:none; margin:0; padding:5px 2px; cursor:pointer; }
.avatars li + li { margin-left:-10px; }
.avatars li:nth-child(n+4):not(.count) { display:none; }
.avatars .avatar { box-shadow:0 0 0 2px var(--party-bg); }
.avatar { position:relative; flex:none; width:var(--party-avatar-size); height:var(--party-avatar-size); border-radius:50%; display:grid; place-items:center; color:#fff; font-weight:600; }
.avatar img { position:absolute; inset:0; width:100%; height:100%; border-radius:inherit; object-fit:cover; }
.avatar.away { opacity:.45; }
.crown { z-index:2; position:absolute; top:-5px; right:-4px; box-sizing:border-box; width:15px; height:15px; padding:2px; border-radius:50%; background:var(--party-crown, #ffc62b); color:#1c1500; box-shadow:0 0 0 1.5px var(--party-bg); }

button, ::slotted(button[slot]), .link { font:inherit; color:inherit; background:transparent; border:1px solid var(--party-border); border-radius:999px; min-height:32px; padding:0 10px; white-space:nowrap; cursor:pointer; transition:background .15s; }
button { min-width:32px; }
button:hover, .link:hover { background:color-mix(in srgb, var(--party-fg) 10%, transparent); }
:focus-visible { outline:2px solid var(--party-accent); outline-offset:2px; }
.code { flex:none; border:2px solid var(--party-accent); font-variant-numeric:tabular-nums; letter-spacing:.06em; font-weight:600; }
.start { flex:none; border:2px solid var(--party-accent); font-weight:600; }
.toggle { border-color:transparent; }
.icon { display:grid; place-items:center; flex:none; width:32px; padding:0; border-color:transparent; }
.icon svg { width:16px; height:16px; }
@media (max-width:600px) { .code, .start, .bar button, ::slotted(button[slot]) { font-size:.8rem; padding:0 9px; } }

.panel { position:absolute; top:calc(100% + 8px); right:8px; width:min(320px, calc(100vw - 2*var(--party-offset))); max-height:60vh; overflow:auto; padding:12px; box-sizing:border-box; display:grid; gap:10px; }
:host([data-position^=bottom]) .panel { top:auto; bottom:calc(100% + 8px); }
:host([data-position$=left]) .panel, :host([data-layout=inline]) .panel { right:auto; left:0; }
.rows { list-style:none; margin:0; padding:0; display:grid; gap:6px; }
.row { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.row .avatar { margin-right:2px; }
.name { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
/* A player's actions float above everything, only as wide as they need. */
.drop { position:fixed; inset:auto; margin:0; box-sizing:border-box; width:max-content; max-width:calc(100vw - 16px); max-height:calc(100vh - 16px); overflow:auto; display:grid; gap:2px; padding:4px; color:var(--party-fg); background:var(--party-bg); border:1px solid var(--party-border); border-radius:10px; box-shadow:0 8px 24px #0005; z-index:3; }
.drop button { text-align:left; border-color:transparent; border-radius:6px; }
input { font:inherit; color:inherit; background:transparent; border:1px solid var(--party-border); border-radius:8px; min-height:32px; padding:0 8px; min-width:0; width:100%; }
.line { display:flex; gap:6px; }
.row .line { flex:1; min-width:0; }
.line button { flex:none; }
.links { display:grid; gap:6px; }
.link { display:grid; place-items:center; text-decoration:none; }
.note { color:var(--party-muted); font-size:12px; margin:0; overflow-wrap:anywhere; }
.sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
@media (pointer:coarse) { input { font-size:16px; } button, ::slotted(button[slot]), .link { min-height:40px; } .bar button, .bar ::slotted(button[slot]) { min-height:32px; min-width:36px; } .icon { width:40px; } }
@media (prefers-reduced-motion:reduce) { * { transition:none !important; } }
`;

const HTML = `
<div class="bar" part="bar" role="group" aria-label="Party">
  <a class="brand" part="brand"><slot name="logo"><img part="logo" alt="" hidden></slot><span class="title" part="title" hidden></span></a>
  <span class="spacer"></span>
  <button data-act="follow" part="button" hidden></button>
  <span class="actions"><slot name="actions"></slot></span>
  <ul class="avatars" data-in data-act="toggle" part="members"></ul>
  <button class="code" data-act="copy-code" part="button code" hidden></button>
  <button class="start" data-out data-act="start" part="button start"></button>
  <button class="toggle" data-act="toggle" part="button menu" aria-expanded="false">⋯</button>
</div>
<div class="panel" part="panel" hidden role="dialog">
  <p class="note" data-status></p>
  <button data-act="start" data-start part="button" hidden></button>
  <form class="line" data-join data-out><input name="code" autocomplete="off" required><button></button></form>
  <ul class="rows" data-in data-rows></ul>
  <div class="line" data-in><input data-link readonly aria-label="Invite link" hidden></div>
  <div class="links" data-links></div>
  <slot name="menu"></slot>
  <button data-in data-act="reset" data-host data-hide="reset" part="button"></button>
  <button data-in data-act="leave" data-hide="leave" part="button"></button>
</div>
<div class="sr" aria-live="polite"></div>
`;

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * <party-bar server="https://party.example.com">. Built only on the public SDK.
 * Slots: logo, actions, menu, and member-<id> (laid over that member's avatar).
 * Set `bar.options` (see BarOptions) for the common things; slots and CSS for the rest.
 * Attributes: server, servers (party servers this site accepts), layout, position, theme="dark", room-code, room-link,
 * hide="actions code leave reset rename".
 */
export class PartyBar extends Base {
  static observedAttributes = ["room-code", "room-link", "hide", "position", "layout"];
  party: Party | null = null;
  #actions = new Map<string, MemberAction>();
  #stop: Array<() => void> = [];
  #root: ShadowRoot | null = null;
  #error = "";
  #options: BarOptions = {};
  #styled: string[] = [];
  #expanded = "";
  #renaming: HTMLFormElement | null = null;

  get options(): BarOptions {
    return this.#options;
  }
  set options(value: BarOptions) {
    this.#options = value ?? {};
    this.#apply();
    this.#render();
  }

  get #layout() {
    const layout = this.#options.layout ?? this.getAttribute("layout");
    return layout === "overlay" || layout === "inline" ? layout : "full";
  }
  get #position() {
    const asked = this.#options.position ?? this.getAttribute("position") ?? "";
    if (this.#layout === "full") return asked === "bottom" ? "bottom" : "top";
    return /^(top|bottom)-(left|right)$/.test(asked) ? asked : "bottom-left";
  }
  #label(key: keyof typeof LABELS) {
    return this.#options.labels?.[key] ?? LABELS[key];
  }

  /** Layout and colors, which live on the element itself. */
  #apply() {
    if (!this.isConnected) return;
    this.dataset.layout = this.#layout;
    this.dataset.position = this.#position;
    for (const name of this.#styled) this.style.removeProperty(name);
    const { background, color, accent, font } = this.#options;
    this.#styled = [];
    for (const [name, value] of [["--party-bg", background], ["--party-fg", color], ["--party-accent", accent], ["--party-font", font]] as const) {
      if (!value) continue;
      this.style.setProperty(name, value);
      this.#styled.push(name);
    }
    this.#reserve();
  }

  /** Adds a button next to every member in the menu. Returns a function that removes it. */
  addMemberAction(action: MemberAction): () => void {
    this.#actions.set(action.id, action);
    this.#render();
    return () => {
      this.#actions.delete(action.id);
      this.#render();
    };
  }

  /** Redraw, for when something your action labels depend on has changed. */
  refresh() {
    this.#render();
  }

  attributeChangedCallback() {
    this.#apply();
    this.#render();
  }

  /** Tells the page how much room a full-width bar takes: --party-bar at the top, --party-bar-bottom at the bottom. */
  #small = globalThis.matchMedia?.("(max-width: 600px)");
  #reserve = () => {
    const root = document.documentElement.style;
    const height = `${this.shadowRoot?.querySelector<HTMLElement>(".bar")?.offsetHeight || (this.#small?.matches ? 41 : 51)}px`;
    for (const [name, position] of [["--party-bar", "top"], ["--party-bar-bottom", "bottom"]] as const) {
      if (this.isConnected && this.#layout === "full" && this.#position === position) root.setProperty(name, height);
      else root.removeProperty(name);
    }
  };

  connectedCallback() {
    // A page may have set `options` before this element was defined.
    if (Object.hasOwn(this, "options")) {
      const early = (this as { options: BarOptions }).options;
      delete (this as { options?: BarOptions }).options;
      this.#options = early;
    }
    this.#small?.addEventListener("change", this.#reserve);
    document.addEventListener("pointerdown", this.#dismiss);
    addEventListener("resize", this.#dismiss);
    addEventListener("scroll", this.#dismiss, true);
    if (!this.#root) {
      this.#root = this.attachShadow({ mode: "open" });
      this.#root.innerHTML = `<style>${CSS}</style>${HTML}`;
      // Games often take keys and touches for themselves. What happens inside the bar stays in the bar.
      for (const type of ["keydown", "keyup", "keypress", "pointerdown", "touchstart", "touchend"]) {
        this.addEventListener(type, (event) => {
          if ((event.composedPath()[0] as Node).getRootNode?.() === this.#root) event.stopPropagation();
        });
      }
      this.#root.addEventListener("click", (event) => void this.#click(event));
      this.#find(".panel").addEventListener("scroll", () => this.#dismiss());
      this.#root.addEventListener("submit", (event) => void this.#submit(event));
      this.#root.addEventListener("keydown", (event) => {
        if ((event as KeyboardEvent).key !== "Escape") return;
        // One step at a time: the name box, then a dropdown, then the menu.
        if (this.#renaming) this.#renaming = null;
        else if (this.#expanded) this.#expanded = "";
        else return this.#open(false);
        this.#render();
      });
    }
    this.#apply();
    queueMicrotask(this.#reserve);
    const servers = this.getAttribute("servers")?.split(/\s+/).filter(Boolean);
    const destination = this.getAttribute("destination") ?? undefined;
    void Party.connect({ server: this.getAttribute("server") ?? undefined, defaultServer: this.defaultServer, servers, destination }).then((party) => {
      if (!this.isConnected) return;
      this.party = party;
      this.#stop = [
        party.on("change", () => this.#render()),
        party.on("memberJoined", (m) => this.#announce(`${m.username} ${this.#label("joined")}`)),
        party.on("memberLeft", (m) => this.#announce(`${m.username} ${this.#label("left")}`)),
        party.on("memberRemoved", (m) => this.#announce(`${m.username} ${this.#label("wasRemoved")}`)),
        party.on("travelFailed", () => this.#open(true)),
        party.on("end", ({ reason }) => {
          this.#error = reason === "removed" ? this.#label("removedYou") : reason === "expired" ? this.#label("ended") : "";
          this.#renaming = null;
          this.#expanded = "";
          if (reason !== "moved") this.#open(Boolean(this.#error));
        }),
      ];
      this.#render();
    });
  }

  disconnectedCallback() {
    this.#small?.removeEventListener("change", this.#reserve);
    document.removeEventListener("pointerdown", this.#dismiss);
    removeEventListener("resize", this.#dismiss);
    removeEventListener("scroll", this.#dismiss, true);
    this.#reserve();
    for (const stop of this.#stop) stop();
    this.#stop = [];
  }

  /** Set by the script-tag build to the public party server. */
  defaultServer: string | undefined;

  #find<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.#root!.querySelector<T>(selector)!;
  }

  #announce(text: string) {
    if (this.#root) this.#find(".sr").textContent = text;
  }

  #open(open: boolean) {
    const toggle = this.#find(".toggle");
    const panel = this.#find(".panel");
    const wasInside = panel.contains(this.#root!.activeElement);
    panel.hidden = !open;
    if (!open) {
      this.#renaming = null;
      this.#expanded = "";
    }
    toggle.setAttribute("aria-expanded", String(open));
    if (!open && wasInside) toggle.focus();
    this.#render();
  }

  async #run(task: () => unknown) {
    this.#error = "";
    try {
      await task();
    } catch (error) {
      console.error("[party-bar]", error);
      this.#error = error instanceof Error ? error.message : "That did not work.";
      this.#open(true);
    }
    this.#render();
  }

  async #click(event: Event) {
    const button = (event.target as Element).closest?.<HTMLElement>("[data-act]");
    const party = this.party;
    if (this.#expanded && button?.dataset.act !== "more" && !(event.target as Element).closest?.(".drop")) {
      this.#expanded = "";
      this.#render();
    }
    if (!button || !party) return;
    const { act, member: id } = button.dataset;
    const member = party.members.find((m) => m.id === id);
    if (act === "toggle") return this.#open(this.#find(".panel").hidden);
    if (act === "more") {
      this.#expanded = this.#expanded === id ? "" : id!;
      return this.#render();
    }
    if (act === "rename") {
      this.#expanded = "";
      this.#renaming = this.#renameForm(member?.username ?? "");
      this.#render();
      return this.#renaming.querySelector("input")!.select();
    }
    if (act === "custom" || act === "host" || act === "remove") this.#expanded = "";
    await this.#run(async () => {
      if (act === "start") await (this.#options.start ? this.#options.start(party) : party.create());
      else if (act === "follow") await party.follow();
      else if (act === "copy-code") await this.#copyCode(party);
      else if (act === "leave") await party.leave();
      else if (act === "reset") await party.resetInvite();
      else if (act === "remove" && member) await party.remove(member);
      else if (act === "host" && member) await party.transferHost(member);
      else if (act === "custom" && member) await this.#actions.get(button.dataset.action!)?.run(member);
    });
  }

  async #copyInvite(party: Party, show = true) {
    const invite = party.invite();
    // Safari only allows copying straight from the tap, so hand the clipboard a promise of the link.
    let copied = false;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": invite.then(({ url }) => new Blob([url], { type: "text/plain" })) })]);
      copied = true;
    } catch {
      // Shown below to copy by hand.
    }
    const { url, code } = await invite;
    if (copied && !show) return true;
    const link = this.#find<HTMLInputElement>("[data-link]");
    link.value = url;
    link.hidden = false;
    this.#open(true);
    if (!copied) link.select();
    this.#error = `${this.#label(copied ? "linkCopied" : "copyThis")} ${code}`;
    return copied;
  }

  /** Copies the invite link once there is a party; before that, a link to the game's own room. */
  async #copyCode(party: Party) {
    const chip = this.#find('[data-act="copy-code"]');
    const done = () => {
      this.#announce("Copied");
      chip.textContent = this.#label("copied");
      setTimeout(() => this.#render(), 1500);
    };
    if (party.inParty) {
      if (await this.#copyInvite(party, false)) done();
      return;
    }
    const text = this.#options.roomLink ?? this.getAttribute("room-link") ?? this.#roomCode;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      done();
    } catch {
      this.#error = `${this.#label("copyThis")} ${text}`;
      this.#open(true);
    }
  }

  async #submit(event: Event) {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const party = this.party;
    if (!party) return;
    const value = (name: string) => String(new FormData(form).get(name) ?? "").trim();
    await this.#run(async () => {
      if (form.hasAttribute("data-join")) {
        await party.join(value("code"));
        form.reset();
      } else {
        await party.rename(value("username"));
        this.#renaming = null;
      }
    });
  }

  /** Puts the open dropdown under its button, or over it when there is no room below. */
  #place() {
    const drop = this.#root!.querySelector<HTMLElement>(".drop");
    if (!drop || this.#find(".panel").hidden) return;
    if (drop.popover && !drop.matches(":popover-open")) drop.showPopover();
    const anchor = drop.previousElementSibling!.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = drop;
    const below = anchor.bottom + 4;
    drop.style.left = `${Math.max(8, Math.min(anchor.right - width, innerWidth - width - 8))}px`;
    drop.style.top = `${below + height > innerHeight - 8 ? Math.max(8, anchor.top - height - 4) : below}px`;
  }

  /** Anything that moves the button, or a tap elsewhere, closes the dropdown. */
  #dismiss = (event?: Event) => {
    if (!this.#expanded || (event?.composedPath().some((n) => n instanceof Element && (n.matches(".drop") || (event.type === "pointerdown" && n === this))))) return;
    this.#expanded = "";
    this.#render();
  };

  get #roomCode() {
    return this.#options.roomCode ?? this.getAttribute("room-code");
  }

  #renameForm(current: string) {
    const input = Object.assign(document.createElement("input"), { name: "username", maxLength: 24, required: true, value: current, ariaLabel: this.#label("yourName") });
    input.dataset.key = "name";
    const save = Object.assign(document.createElement("button"), { textContent: this.#label("save") });
    const form = document.createElement("form");
    form.className = "line";
    form.append(input, save);
    return form;
  }

  #avatar(m: Member) {
    const node = document.createElement("span");
    node.className = `avatar${m.connected ? "" : " away"}`;
    node.setAttribute("part", "avatar");
    node.title = `${m.username}${m.host ? ` (${this.#label("host")})` : ""}${m.connected ? "" : ` (${this.#label("away")})`}`;
    node.textContent = initial(m.username);
    node.style.background = colorFor(m.id);
    const { avatar } = this.#options;
    let src: string | null | undefined;
    try {
      src = Array.isArray(avatar) ? (avatar.length ? pick(m.id, avatar) : null) : avatar?.(m);
    } catch (error) {
      console.error("[party-bar] avatar failed", error);
    }
    if (src) {
      // Over the initial, which shows again if the picture does not load.
      const image = Object.assign(document.createElement("img"), { src, alt: "" });
      image.onerror = () => image.remove();
      node.append(image);
    }
    if (m.host) node.append(icon(CROWN, "crown"));
    return node;
  }

  #render() {
    const root = this.#root;
    const party = this.party;
    if (!root) return;
    const { logo, logoLink, title, links } = this.#options;
    const image = this.#find<HTMLImageElement>(".brand img");
    image.hidden = !logo;
    if (logo && image.getAttribute("src") !== logo) image.src = logo;
    image.alt = title ? "" : "Home";
    const heading = this.#find(".title");
    heading.textContent = title ?? "";
    heading.hidden = !title;
    const brand = this.#find<HTMLAnchorElement>(".brand");
    if (logoLink) brand.href = logoLink;
    else brand.removeAttribute("href");
    this.#find("[data-links]").replaceChildren(...(links ?? []).map((l) => Object.assign(document.createElement("a"), { className: "link", href: l.url, textContent: l.label })));
    if (!party) return;

    const inParty = party.inParty;
    const hidden: string[] = this.#options.hide ?? (this.getAttribute("hide") ?? "").split(/\s+/).filter(Boolean);
    const words = (selector: string, key: keyof typeof LABELS) => {
      this.#find(selector).textContent = this.#label(key);
    };
    words(".start", "start");
    words("[data-start]", "start");
    words('[data-act="reset"]', "newInvite");
    words('[data-act="leave"]', "leave");
    words("[data-join] button", "join");
    const box = this.#find<HTMLInputElement>("[data-join] input");
    box.placeholder = this.#label("codePlaceholder");
    box.ariaLabel = this.#label("codePlaceholder");
    this.#find(".toggle").ariaLabel = this.#label("menu");
    this.#find(".panel").ariaLabel = this.#label("menu");
    this.#find(".avatars").ariaLabel = this.#label("party");
    for (const el of root.querySelectorAll<HTMLElement>("[data-in],[data-out]")) {
      el.hidden = el.hasAttribute("data-in") !== inParty || (el.hasAttribute("data-host") && !party.isHost) || hidden.includes(el.dataset.hide!);
    }
    const apart = party.destination && new URL(party.destination.url).href.split("#")[0] !== location.href.split("#")[0];
    const follow = this.#find('[data-act="follow"]');
    follow.hidden = !party.destination || !(apart || party.travelError);
    follow.textContent = this.#label(party.travelError ? "retry" : "rejoin");

    // The party code once there is a party, the game's room before that; with neither, a button to start one.
    const code = this.#find('[data-act="copy-code"]');
    const shown = party.state?.code ?? this.#roomCode;
    code.hidden = !shown || hidden.includes("code");
    code.replaceChildren(`${this.#label(inParty ? "party" : "room")} `, Object.assign(document.createElement("strong"), { textContent: shown }));
    code.setAttribute("aria-label", inParty ? `${this.#label("invite")}: ${shown}` : `Copy link to room ${shown}`);
    code.title = inParty ? this.#label("invite") : "Copy a link to this room";
    const own = !inParty && !code.hidden;
    if (own) this.#find(".start").hidden = true;
    this.#find("[data-start]").hidden = !own;
    const offline = inParty && !party.connected;
    this.#find("[data-status]").textContent = this.#error || party.travelError?.message || (offline ? this.#label("reconnecting") : party.elsewhere ? this.#label("movedOn") : "");

    const focus = (root.activeElement as HTMLElement | null)?.dataset.key;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]) => {
      const node = Object.assign(document.createElement(tag), props);
      node.append(...children);
      return node;
    };
    // Host first: only the order shown here changes. The sort is stable, so everyone else stays in joining order.
    const members = [...party.members].sort((a, b) => Number(b.host) - Number(a.host));
    this.#find(".avatars").replaceChildren(
      ...members.map((m) => {
        const face = this.#avatar(m);
        face.append(el("slot", { name: `member-${m.id}` }));
        const item = el("li", {}, face, el("span", { className: "sr", textContent: `${m.username}${m.host ? `, ${this.#label("host")}` : ""}${m.connected ? "" : `, ${this.#label("away")}`}` }));
        item.setAttribute("part", "member");
        return item;
      }),
    );
    if (members.length > 3) {
      const count = el("span", { className: "avatar", textContent: String(members.length), ariaHidden: "true" });
      count.style.background = "#5b626b";
      this.#find(".avatars").append(el("li", { className: "count" }, count));
    }

    const button = (label: string, act: string, m: Member, extra: { action?: string; icon?: string } = {}) => {
      const node = el("button", { type: "button", ariaLabel: `${label}: ${m.username}`, title: extra.icon ? label : "" });
      if (extra.icon) node.append(icon(extra.icon, "glyph"));
      else node.textContent = label;
      node.className = extra.icon ? "icon" : "";
      node.setAttribute("part", extra.icon ? "player-icon" : "player-action");
      Object.assign(node.dataset, { act, member: m.id, action: extra.action ?? "", key: `${act}:${extra.action ?? ""}:${m.id}` });
      return node;
    };
    const icons = this.#options.playerIcons ?? true;
    this.#find("[data-rows]").replaceChildren(
      ...members.map((m) => {
        const me = m.id === party.currentMember?.id;
        const name = `${m.username}${me ? ` (${this.#label("you")})` : ""}${m.host ? ` · ${this.#label("host")}` : ""}`;
        const row = el("li", { className: "row" }, this.#avatar(m), me && this.#renaming ? this.#renaming : el("span", { className: "name", textContent: name }));
        row.setAttribute("part", "row");
        const canRename = me && !hidden.includes("rename");
        const canRemove = party.isHost && !me;
        const menu: HTMLElement[] = [];
        for (const action of this.#actions.values()) {
          // An extension's mistake must not take the rest of the menu with it.
          try {
            if (action.visible?.(m) === false) continue;
            menu.push(button(typeof action.label === "function" ? action.label(m) : action.label, "custom", m, { action: action.id }));
          } catch (error) {
            console.error(`[party-bar] member action "${action.id}" failed`, error);
          }
        }
        if (party.isHost && !me) menu.push(button(this.#label("makeHost"), "host", m));
        if (canRename && !icons) menu.push(button(this.#label("rename"), "rename", m));
        if (canRemove && !icons) menu.push(button(this.#label("remove"), "remove", m));
        if (canRename && icons && !this.#renaming) row.append(button(this.#label("rename"), "rename", m, { icon: PENCIL }));
        if (canRemove && icons) row.append(button(this.#label("remove"), "remove", m, { icon: CROSS }));
        if (menu.length && !hidden.includes("actions")) {
          const more = button(this.#label("more"), "more", m, { icon: DOTS });
          more.setAttribute("aria-expanded", String(this.#expanded === m.id));
          row.append(more);
          if (this.#expanded === m.id) {
            const drop = el("div", { className: "drop" }, ...menu);
            drop.setAttribute("part", "dropdown");
            // The top layer, where supported, so no ancestor can clip or offset it.
            if ("showPopover" in drop) drop.popover = "manual";
            row.append(drop);
          }
        }
        return row;
      }),
    );
    this.#place();
    if (focus) root.querySelector<HTMLElement>(`[data-key="${CSS_ESCAPE(focus)}"]`)?.focus();
  }
}

const CSS_ESCAPE = (value: string) => value.replace(/["\\]/g, "\\$&");

export function register(defaultServer?: string) {
  if (!globalThis.customElements || customElements.get("party-bar")) return;
  customElements.define(
    "party-bar",
    class extends PartyBar {
      override defaultServer = defaultServer;
    },
  );
}
