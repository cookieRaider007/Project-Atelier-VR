/** Spoken guidance with on-screen text always available. Uses the browser's own voices, no network service. */
export class Voice {
  constructor(settings, onText) { this.s = settings; this.onText = onText; this.syn = globalThis.speechSynthesis; this.keep = null; }
  voices() { try { return (this.syn?.getVoices() || []).filter((v) => /^en/i.test(v.lang)); } catch { return []; } }
  pick() { const v = this.voices(); return v.find((x) => x.name === this.s.voiceName) || v.find((x) => /natural|neural|premium|enhanced/i.test(x.name)) || v.find((x) => /google|samantha|aria|jenny|libby/i.test(x.name)) || v.find((x) => x.default) || v[0]; }
  get available() { return this.voices().length > 0; }
  say(text) {
    if (!text) return; if (this.s.subtitles) this.onText?.(text); this.stop(true); if (!this.s.voice || !this.syn) return;
    try { const u = new SpeechSynthesisUtterance(text), v = this.pick(); if (v) u.voice = v; u.rate = this.s.voiceRate; u.volume = Math.min(1, this.s.volVoice * this.s.volMaster * 1.2); this.keep = u; u.onend = () => { if (this.keep === u) this.keep = null; }; this.syn.speak(u); } catch { /* text is already on screen */ }
  }
  stop(quiet) { try { this.syn?.cancel(); } catch { /* nothing to stop */ } if (!quiet) this.onText?.(''); }
}
