import { type Member, Party } from "@open-party/sdk";

// "crown" (fill) from Phosphor Icons, MIT License, (c) 2023 Phosphor Icons. https://phosphoricons.com
const CROWN = "M248,80a28,28,0,1,0-51.12,15.77l-26.79,33L146,73.4a28,28,0,1,0-36.06,0L85.91,128.74l-26.79-33a28,28,0,1,0-26.6,12L47,194.63A16,16,0,0,0,62.78,208H193.22A16,16,0,0,0,209,194.63l14.47-86.85A28,28,0,0,0,248,80ZM128,40a12,12,0,1,1-12,12A12,12,0,0,1,128,40ZM24,80A12,12,0,1,1,36,92,12,12,0,0,1,24,80ZM220,92a12,12,0,1,1,12-12A12,12,0,0,1,220,92Z";
const crown = () => {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [name, value] of Object.entries({ class: "crown", part: "crown", viewBox: "0 0 256 256", fill: "currentColor", "aria-hidden": "true" })) svg.setAttribute(name, value);
  svg.append(document.createElementNS(ns, "path"));
  svg.firstElementChild!.setAttribute("d", CROWN);
  return svg;
};

export interface MemberAction {
  id: string;
  label: string | ((member: Member) => string);
  run: (member: Member) => unknown;
  visible?: (member: Member) => boolean;
}

const COLORS = ["#7b5ea7", "#2f8073", "#a86b32", "#3f6f9f", "#a8456b", "#5a7d2a", "#8a4bbf", "#b0503a"];
export const colorFor = (id: string) => COLORS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % COLORS.length]!;
export const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? "?";

const CSS = `
:host { --party-bg:#fff; --party-fg:#17191c; --party-muted:#5b626b; --party-border:#d6dae0; --party-accent:#2a63d6;
  --party-radius:14px; --party-gap:8px; --party-avatar-size:36px; --party-font:system-ui,sans-serif; --party-offset:12px; --party-z:2147483000;
  position:fixed; left:var(--party-offset); bottom:var(--party-offset); z-index:var(--party-z); max-width:calc(100vw - 2*var(--party-offset));
  font-family:var(--party-font); font-size:14px; color:var(--party-fg); }
/* Default: a bar across the top. The page leaves room for it with var(--party-bar). */
:host(:not([position=corner]):not([position=static])) { left:0; right:0; top:0; bottom:auto; max-width:none; }
:host(:not([position=corner]):not([position=static])) .bar { box-sizing:border-box; height:var(--party-height, 51px); border-width:0 0 1px; border-radius:0; box-shadow:none; padding:0 max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left)); gap:10px; }
@media (max-width:600px) { :host(:not([position=corner]):not([position=static])) .bar { height:var(--party-height, 41px); gap:var(--party-gap); } }
/* On a narrow screen the code and faces keep their size; extra buttons are what scrolls. */
.actions { display:contents; }
:host(:not([position=corner])) .actions { display:flex; align-items:center; gap:var(--party-gap); min-width:0; overflow-x:auto; scrollbar-width:none; }
:host(:not([position=corner])) .code { flex:none; }
@media (max-width:600px) { :host(:not([position=corner])) .code { font-size:.77rem; padding:0 9px; } :host(:not([position=corner])) .bar button, :host(:not([position=corner])) ::slotted(button[slot]) { font-size:.8rem; padding:0 8px; } }
:host(:not([position=corner])) .avatars { flex:none; overflow:visible; padding:0; gap:0; cursor:pointer; --party-avatar-size:31px; }
:host(:not([position=corner])) .avatars li + li { margin-left:-10px; }
:host(:not([position=corner])) .avatars li:nth-child(n+4):not(.count) { display:none; }
:host(:not([position=corner])) .avatar { box-shadow:0 0 0 2px var(--party-bg); }
:host([position=corner]) .avatars .count, :host([position=corner]) [data-top] { display:none !important; }
:host(:not([position=corner])) [data-corner] { display:none !important; }
:host(:not([position=corner])) button[data-act=toggle] { margin-left:auto; border-color:transparent; }
:host(:not([position=corner])) button { border-radius:999px; }
:host(:not([position=corner])) .bar button, :host(:not([position=corner])) ::slotted(button[slot]) { min-height:32px; }
:host(:not([position=corner])) .code { border:2px solid var(--party-accent); }
:host([position=static]) { position:relative; display:block; left:auto; bottom:auto; max-width:100%; }
:host([theme=dark]) { --party-bg:#22262e; --party-fg:#f2f4f7; --party-muted:#a7afba; --party-border:#3b424d; --party-accent:#8ab4ff; }
[hidden] { display:none !important; }
.bar,.panel { background:var(--party-bg); border:1px solid var(--party-border); border-radius:var(--party-radius); box-shadow:0 6px 20px #0003; }
.bar { display:flex; align-items:center; gap:var(--party-gap); padding:6px var(--party-gap); }
.avatars { display:flex; gap:4px; overflow-x:auto; min-width:0; list-style:none; margin:0; padding:6px 2px 2px; }
.avatar { position:relative; flex:none; width:var(--party-avatar-size); height:var(--party-avatar-size); border-radius:50%; display:grid; place-items:center; color:#fff; font-weight:600; }
.avatar.away { opacity:.45; }
.crown { z-index:2; position:absolute; top:-6px; right:-5px; box-sizing:border-box; width:17px; height:17px; padding:2px; border-radius:50%; background:var(--party-crown, #ffc62b); color:#1c1500; box-shadow:0 0 0 1.5px var(--party-bg); }
button { font:inherit; color:inherit; background:transparent; border:1px solid var(--party-border); border-radius:calc(var(--party-radius) - 6px); min-height:36px; min-width:36px; padding:0 10px; white-space:nowrap; cursor:pointer; transition:background .15s; }
button:hover { background:color-mix(in srgb, var(--party-fg) 10%, transparent); }
:focus-visible { outline:2px solid var(--party-accent); outline-offset:2px; }
input { font:inherit; color:inherit; background:transparent; border:1px solid var(--party-border); border-radius:8px; min-height:34px; padding:0 8px; min-width:0; width:100%; }
.panel { position:absolute; bottom:calc(100% + 8px); left:0; width:min(320px, calc(100vw - 2*var(--party-offset))); max-height:60vh; overflow:auto; padding:12px; box-sizing:border-box; display:grid; gap:10px; }
:host(:not([position=corner])) .panel { top:calc(100% + 8px); bottom:auto; left:auto; right:8px; }
:host([position=static]) .panel { right:auto; left:0; }
.rows { list-style:none; margin:0; padding:0; display:grid; gap:8px; }
.row { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.name { flex:1 1 150px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.note { color:var(--party-muted); font-size:12px; margin:0; overflow-wrap:anywhere; }
.line { display:flex; gap:6px; }
.line button { flex:none; }
::slotted(button[slot]) { font:inherit; color:inherit; background:transparent; border:1px solid var(--party-border); border-radius:calc(var(--party-radius) - 6px); min-height:36px; padding:0 10px; cursor:pointer; }
.code { font-variant-numeric:tabular-nums; letter-spacing:.06em; font-weight:600; }
@media (pointer:coarse) { input { font-size:16px; } }
.sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
::slotted([slot=logo]) { max-height:28px; max-width:120px; }
@media (pointer:coarse) { button { min-height:44px; min-width:44px; } }
@media (prefers-reduced-motion:reduce) { * { transition:none !important; } }
`;

const HTML = `
<div class="bar" part="bar" role="group" aria-label="Party">
  <slot name="logo"></slot>
  <span data-out><button data-act="start" part="button">Start a party</button></span>
  <span data-out data-corner><button data-act="have-code" part="button">Join</button></span>
  <button class="code" data-act="copy-code" data-hide="code" part="button code" hidden></button>
  <ul class="avatars" data-in data-act="toggle" part="members" aria-label="Party members"></ul>
  <button data-corner data-in data-act="invite" data-hide="invite" part="button" aria-label="Copy invite link" title="Invite friends">+</button>
  <button data-act="follow" part="button" hidden>Rejoin party</button>
  <span class="actions"><slot name="actions"></slot></span>
  <button data-act="toggle" part="button" aria-expanded="false" aria-label="Party menu">⋯</button>
</div>
<div class="panel" part="panel" hidden role="dialog" aria-label="Party menu">
  <p class="note" data-status></p>
  <span data-top data-in><button data-act="invite" data-hide="invite" part="button">Copy invite link</button></span>
  <button data-act="start" data-start part="button" hidden>Start a party</button>
  <form class="line" data-join data-out><input name="code" aria-label="Invite code or link" placeholder="Invite code or link" autocomplete="off" required><button>Join</button></form>
  <form class="line" data-rename data-in><input name="username" aria-label="Your name" maxlength="24" required><button>Rename</button></form>
  <ul class="rows" data-in data-rows></ul>
  <div class="line" data-in><input data-link readonly aria-label="Invite link" hidden></div>
  <slot name="menu"></slot>
  <button data-in data-act="reset" data-host data-hide="reset" part="button">New invite link</button>
  <button data-in data-act="leave" data-hide="leave" part="button">Leave party</button>
</div>
<div class="sr" aria-live="polite"></div>
`;

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * <party-bar server="https://party.example.com">. Built only on the public SDK.
 * Slots: logo, actions, menu, and member-<id> (laid over that member's avatar).
 * Position: a bar across the top (default), position="corner" for a small overlay, or "static" to place it yourself.
 * Attributes: room-code and room-link (your game's own room, shown until a party exists), server, servers (party servers this site accepts), theme="dark", hide="invite code leave reset".
 */
export class PartyBar extends Base {
  static observedAttributes = ["room-code", "room-link", "hide", "position"];
  party: Party | null = null;
  #actions = new Map<string, MemberAction>();
  #stop: Array<() => void> = [];
  #root: ShadowRoot | null = null;
  #error = "";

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

  attributeChangedCallback(name: string) {
    if (name === "position" && this.#root) this.#reserve();
    this.#render();
  }

  #small = globalThis.matchMedia?.("(max-width: 600px)");
  #reserve = () => {
    const top = this.isConnected && !["corner", "static"].includes(this.getAttribute("position") ?? "");
    const root = document.documentElement.style;
    if (top) root.setProperty("--party-bar", `${this.shadowRoot?.querySelector<HTMLElement>(".bar")?.offsetHeight || (this.#small?.matches ? 41 : 51)}px`);
    else root.removeProperty("--party-bar");
  };

  connectedCallback() {
    this.#small?.addEventListener("change", this.#reserve);
    queueMicrotask(this.#reserve);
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
      this.#root.addEventListener("submit", (event) => void this.#submit(event));
      this.#root.addEventListener("keydown", (event) => {
        if ((event as KeyboardEvent).key === "Escape") this.#open(false);
      });
    }
    const servers = this.getAttribute("servers")?.split(/\s+/).filter(Boolean);
    const destination = this.getAttribute("destination") ?? undefined;
    void Party.connect({ server: this.getAttribute("server") ?? undefined, defaultServer: this.defaultServer, servers, destination }).then((party) => {
      if (!this.isConnected) return;
      this.party = party;
      this.#stop = [
        party.on("change", () => this.#render()),
        party.on("memberJoined", (m) => this.#announce(`${m.username} joined the party`)),
        party.on("memberLeft", (m) => this.#announce(`${m.username} left the party`)),
        party.on("memberRemoved", (m) => this.#announce(`${m.username} was removed`)),
        party.on("travelFailed", () => this.#open(true)),
        party.on("end", ({ reason }) => {
          this.#error = reason === "removed" ? "You were removed from the party." : reason === "expired" ? "That party has ended." : "";
          if (reason !== "moved") this.#open(Boolean(this.#error));
        }),
      ];
      this.#render();
    });
  }

  disconnectedCallback() {
    this.#small?.removeEventListener("change", this.#reserve);
    document.documentElement.style.removeProperty("--party-bar");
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
    const toggle = this.#find('[data-act="toggle"]');
    const panel = this.#find(".panel");
    const wasInside = panel.contains(this.#root!.activeElement);
    panel.hidden = !open;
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
    if (!button || !party) return;
    const { act, member: id } = button.dataset;
    const member = party.members.find((m) => m.id === id);
    if (act === "toggle") return this.#open(this.#find(".panel").hidden);
    if (act === "have-code") return this.#open(this.#find(".panel").hidden);
    await this.#run(async () => {
      if (act === "start") await party.create();
      else if (act === "invite") await this.#copyInvite(party);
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
    this.#error = copied ? `Invite link copied. Code: ${code}` : `Copy this link, or share the code ${code}`;
    return copied;
  }

  /** Copies the invite link once there is a party; before that, a link to the game's own room. */
  async #copyCode(party: Party) {
    const chip = this.#find('[data-act="copy-code"]');
    const done = () => {
      this.#announce("Copied");
      chip.textContent = "Copied!";
      setTimeout(() => this.#render(), 1500);
    };
    if (party.inParty) {
      if (await this.#copyInvite(party, false)) done();
      return;
    }
    const text = this.getAttribute("room-link") ?? this.getAttribute("room-code");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      done();
    } catch {
      this.#error = `Copy this: ${text}`;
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
      if (form.hasAttribute("data-join")) await party.join(value("code"));
      else await party.rename(value("username"));
      form.reset();
    });
  }

  #render() {
    const root = this.#root;
    const party = this.party;
    if (!root || !party) return;
    const inParty = party.inParty;
    const hidden = (this.getAttribute("hide") ?? "").split(/\s+/).filter(Boolean);
    for (const el of root.querySelectorAll<HTMLElement>("[data-in],[data-out]")) {
      el.hidden = el.hasAttribute("data-in") !== inParty || (el.hasAttribute("data-host") && !party.isHost) || hidden.includes(el.dataset.hide!);
    }
    const apart = party.destination && new URL(party.destination.url).href.split("#")[0] !== location.href.split("#")[0];
    const follow = this.#find('[data-act="follow"]');
    follow.hidden = !(apart || party.travelError);
    follow.hidden ||= !party.destination;
    follow.textContent = party.travelError ? "Try again" : "Rejoin party";
    const code = this.#find('[data-act="copy-code"]');
    const shown = party.state?.code ?? this.getAttribute("room-code");
    code.hidden = !shown || hidden.includes("code");
    code.replaceChildren(...(inParty ? ["Party "] : []), Object.assign(document.createElement("strong"), { textContent: shown }));
    code.setAttribute("aria-label", inParty ? `Copy invite link for party ${shown}` : `Copy link to room ${shown}`);
    code.title = inParty ? "Copy the party link" : "Copy a link to this room";
    // A game with its own room code shows that instead; starting a party is then in the menu.
    const start = this.#find('[data-act="start"]');
    const panelStart = this.#find('[data-start]');
    const own = !inParty && !code.hidden && this.getAttribute("position") !== "corner";
    start.hidden = own;
    panelStart.hidden = !own;
    const offline = inParty && !party.connected;
    const moved = party.elsewhere ? "Your party has moved on." : "";
    this.#find("[data-status]").textContent = this.#error || party.travelError?.message || (offline ? "Reconnecting…" : moved);
    const name = this.#find<HTMLInputElement>("[data-rename] input");
    name.placeholder = party.currentMember?.username ?? "";

    const focus = (root.activeElement as HTMLElement | null)?.dataset.key;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]) => {
      const node = Object.assign(document.createElement(tag), props);
      node.append(...children);
      return node;
    };
    const avatar = (m: Member, decorate: boolean) => {
      const node = el("span", { className: `avatar${m.connected ? "" : " away"}`, textContent: initial(m.username), title: `${m.username}${m.host ? " (host)" : ""}${m.connected ? "" : " (away)"}` });
      node.style.background = colorFor(m.id);
      node.setAttribute("part", "avatar");
      if (m.host) node.append(crown());
      if (decorate) node.append(el("slot", { name: `member-${m.id}` }));
      return node;
    };
    this.#find(".avatars").replaceChildren(
      ...party.members.map((m) => {
        const item = el("li", {}, avatar(m, true), el("span", { className: "sr", textContent: `${m.username}${m.host ? ", host" : ""}${m.connected ? "" : ", away"}` }));
        item.setAttribute("part", "member");
        return item;
      }),
    );
    if (party.members.length > 3) {
      const count = el("span", { className: "avatar", textContent: String(party.members.length), ariaHidden: "true" });
      count.style.background = "#5b626b";
      this.#find(".avatars").append(el("li", { className: "count" }, count));
    }
    const button = (label: string, act: string, m: Member, action = "") => {
      const node = el("button", { type: "button", textContent: label, ariaLabel: `${label}: ${m.username}` });
      Object.assign(node.dataset, { act, member: m.id, action, key: `${act}:${action}:${m.id}` });
      return node;
    };
    this.#find("[data-rows]").replaceChildren(
      ...party.members.map((m) => {
        const me = m.id === party.currentMember?.id;
        const row = el("li", { className: "row" }, avatar(m, false), el("span", { className: "name", textContent: `${m.username}${me ? " (you)" : ""}${m.host ? " · host" : ""}` }));
        for (const action of this.#actions.values()) {
          // An extension's mistake must not take the rest of the menu with it.
          try {
            if (action.visible?.(m) === false) continue;
            row.append(button(typeof action.label === "function" ? action.label(m) : action.label, "custom", m, action.id));
          } catch (error) {
            console.error(`[party-bar] member action "${action.id}" failed`, error);
          }
        }
        if (party.isHost && !me) row.append(button("Make host", "host", m), button("Remove", "remove", m));
        return row;
      }),
    );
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
