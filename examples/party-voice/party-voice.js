// A stand-in for a voice chat add-on: no audio, just every hook a real one needs. Uses only public APIs.
// A real one would also send `party.proof(voiceServer)` to its server before letting anyone into a channel.
class PartyVoiceControls extends HTMLElement {
  #party;
  #muted = new Set();
  #micOn = true;

  set party(party) {
    this.#party = party;
    const bar = this.closest("party-bar");
    bar.addMemberAction({
      id: "voice-mute",
      label: (member) => (this.#muted.has(member.id) ? "Unmute" : "Mute"),
      visible: (member) => member.id !== party.currentMember?.id,
      run: (member) => {
        this.#muted.has(member.id) ? this.#muted.delete(member.id) : this.#muted.add(member.id);
        this.#decorate();
        bar.refresh();
      },
    });
    party.on("change", () => this.#decorate());
    this.#decorate();
  }

  connectedCallback() {
    const button = document.createElement("button");
    button.textContent = "Mic on";
    button.style.cssText = "font:inherit;color:inherit;background:transparent;border:1px solid var(--party-border,#888);border-radius:8px;min-height:36px;padding:0 10px;white-space:nowrap";
    button.setAttribute("aria-pressed", "true");
    button.onclick = () => {
      this.#micOn = !this.#micOn;
      button.textContent = this.#micOn ? "Mic on" : "Mic off";
      button.setAttribute("aria-pressed", String(this.#micOn));
    };
    this.replaceChildren(button);
  }

  // One element per member, slotted over their avatar.
  #decorate() {
    const bar = this.closest("party-bar");
    for (const old of bar.querySelectorAll("[data-voice]")) old.remove();
    for (const member of this.#party.members) {
      const ring = document.createElement("span");
      ring.slot = `member-${member.id}`;
      ring.dataset.voice = this.#muted.has(member.id) ? "muted" : "live";
      ring.style.cssText = `position:absolute;inset:-3px;border-radius:50%;border:2px solid ${this.#muted.has(member.id) ? "#e05252" : "#3fc16b"};pointer-events:none`;
      bar.append(ring);
    }
  }
}
customElements.define("party-voice-controls", PartyVoiceControls);
