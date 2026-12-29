import { ScriptRunner, smoothPath } from '../instructor/script.js';
import { Painting } from '../canvas/painting.js';
import { assess, analyse, countEvents } from '../assessment/assess.js';
import { hexToRgb, mixHex, PIGMENT } from '../pigments/pigments.js';
import { TOOL } from '../brushes/brushes.js';
import { sceneScript, scenes } from './scenes.js';
import { nextLesson } from './lessons/index.js';

const refUrl = (id) => `references/${id}.webp`;
const names = (ids, map) => ids.map((i) => map[i]?.name || i).join(', ');
/** Expands compact lesson data into the full teaching sequence. */
export function buildSteps(kind, item, id) {
  if (kind === 'tutorial') return [{ k: 'overview', title: 'Overview', text: item.intro }, ...item.tasks.map((t, i) => ({ k: 'task', title: `Step ${i + 1} of ${item.tasks.length}`, task: t })), { k: 'done', title: 'Well done' }];
  if (kind === 'project') return [{ k: 'overview', title: 'Overview', text: `A ${item.level.toLowerCase()} painting in ${item.stages.length} stages, about ${item.mins} minutes.` }, ...item.stages.map((s, i) => ({ k: 'stage', i, title: `${i + 1}. ${s.name}`, text: s.text, cmds: s.cmds })), { k: 'review', title: 'Finished painting', check: {}, target: true, text: 'Step back and look at the whole painting. Change anything you like, then save it to your gallery.' }, { k: 'done', title: 'Painting complete' }];
  if (kind === 'practice') return [{ k: 'drill', title: item.title, text: item.text, check: item.check, paths: item.guide }, { k: 'done', title: 'Practice complete' }];
  if (kind === 'challenge') return [{ k: 'solo', title: item.title, text: item.text, check: item.check }, { k: 'done', title: 'Challenge complete' }];
  const [text, cmds] = item.demo; void id;
  return [{ k: 'overview', title: 'Overview' }, ...item.th.map((t, i) => ({ k: 'theory', title: item.th.length > 1 ? `Why it works, ${i + 1} of ${item.th.length}` : 'Why it works', text: t })), { k: 'demo', title: 'Demonstration', text, cmds }, { k: 'along', title: 'Paint along', text: 'The instructor paints a few strokes, then waits for you. Copy each one on your own canvas.', cmds }, { k: 'assist', title: 'Practice with guides', text: item.guided[0], check: item.guided[1], cmds }, { k: 'solo', title: 'On your own', text: item.solo[0], check: item.solo[1] }, { k: 'review', title: 'Feedback' }, { k: 'done', title: 'Lesson complete' }];
}

/** One running lesson, tutorial, guided project, drill or challenge. */
export class Session {
  constructor(app, kind, id, item, start = 0) {
    Object.assign(this, { app, kind, id, item }); this.key = kind === 'project' ? `G:${id}` : kind === 'practice' ? `P:${id}` : kind === 'challenge' ? `C:${id}` : id; this.steps = buildSteps(kind, item, id); this.i = Math.max(0, Math.min(start, this.steps.length - 1)); this.results = []; this.runner = null; this.demoP = null; this.paused = false; this.off = [app.bus.on('*', (type, v) => this.event(type, v))]; this.aspect = item.aspect || 4 / 3; this.enter();
  }
  get step() { return this.steps[this.i]; }
  get page() { return () => this.render(); }
  // --- demonstration surface ---
  board() { if (!this.demoP) { const a = this.aspect, w = a >= 1 ? 960 : Math.round(960 * a), h = Math.round(w / a); this.demoP = new Painting(this.app.engine, { w, h, material: 'linen', ground: '#f3ead8', relief: 0.8 }); this.app.ws.demo.setPainting(this.demoP, 0.5); this.runner = new ScriptRunner(this.app.engine, this.demoP, { lefty: this.app.s.hand === 'left' }); this.app.relight(); } this.app.ws.demo.group.visible = true; return this.runner; }
  blankBoard() { this.board(); for (const l of this.demoP.layers) this.app.engine.clear(l.surface, l.ground); this.demoP.markAll(); }
  playDemo(cmds, before = []) { const r = this.board(); this.blankBoard(); this.before = before; r.setScript(before.length ? before : cmds); this.next = before.length ? cmds : null; r.paused = false; this.demoCmds = cmds; this.count = 0; }
  replayStroke() { const r = this.runner; if (!r || this.next) return; let k = Math.min(r.i, r.cmds.length) - 1; while (k > 0 && r.cmds[k].t !== 'stroke') k--; r.i = Math.max(0, k); r.phase = 'idle'; r.driver.active = false; r.paused = false; this.app.nav.refresh(); }
  skipDemo() { if (this.runner) this.fast = true; }
  update(dt) {
    const r = this.runner; if (r && !this.paused) {
      if (this.next) { if (r.runInstant(7)) { r.setScript(this.next); this.next = null; this.app.nav.refresh(); } }
      else if (this.fast) { r.driver.active = false; r.phase = 'idle'; if (r.runInstant(9)) { this.fast = false; this.app.nav.refresh(); } }
      else if (!r.done) { r.speed = this.app.s.ghostSpeed * (this.step.k === 'along' ? 1 : this.demoCmds?.length > 80 ? 4 : this.demoCmds?.length > 24 ? 2 : 1); const was = r.i; r.advance(dt); if (r.i !== was) { this.count += r.i - was; if (this.step.k === 'along' && this.count >= this.chunk && !r.done) { this.count = 0; r.paused = true; this.waiting = true; this.app.nav.refresh(); } if (r.done) this.app.nav.refresh(); this.showActive(); } else if (r.phase === 'travel' && this.lastI !== r.i) this.showActive(); }
      this.demoP.update(true);
    }
    if (this.endAt && performance.now() > this.endAt) { this.endAt = 0; this.check(true); } if (this.step.k === 'drill' && this.endAt && (this.tickAt = (this.tickAt || 0) + dt) > 1) { this.tickAt = 0; this.app.nav.refresh(); }
  }
  // --- guides over the user's own canvas (display only) ---
  showActive() { const r = this.runner; if (!r || !this.app.s.guides || this.step.k !== 'along') return; const c = r.cmds[Math.min(r.i, r.cmds.length - 1)]; this.lastI = r.i; if (c?.t === 'stroke') this.app.showGuide(this.app.ghost.drawPaths([c], this.app.ws.canvas.p.w / this.app.ws.canvas.p.h)); }
  guides() {
    const a = this.app, s = this.step; a.hideGuide(); a.setGhostRef(null); if (!a.s.guides) return; const cmds = (s.k === 'assist' ? s.cmds : s.k === 'drill' ? s.paths : null)?.filter((c) => c.t === 'stroke');
    if (cmds?.length && cmds.length <= 24) a.showGuide(a.ghost.drawPaths(cmds, a.ws.canvas.p.w / a.ws.canvas.p.h)); else if (s.k === 'assist') a.setGhostRef(refUrl(this.id)); else if (s.k === 'stage') a.setGhostRef(refUrl(`${this.id}-${s.i + 1}`));
  }
  paths() { const s = this.step, c = (s.k === 'drill' ? s.paths : s.cmds)?.filter((q) => q.t === 'stroke'); return c && c.length <= 24 ? c.map((q) => smoothPath(q.pts, 8).map(([x, y]) => [x, y])) : null; }

  enter() {
    const s = this.step, a = this.app; Object.assign(this, { strokes: [], events: [], result: null, waiting: false, stepOk: false, fast: false, endAt: 0, startedAt: performance.now() }); if (this.runner) this.runner.paused = false; a.hideGuide(); a.setGhostRef(null);
    if (s.k === 'demo') this.playDemo(s.cmds); else if (s.k === 'along') { const n = s.cmds.filter((c) => c.t === 'stroke').length; this.chunk = Math.max(1, Math.ceil(n / 8)); this.playDemo(s.cmds); } else if (s.k === 'stage') this.playDemo(s.cmds, s.i ? [...sceneScript(this.item, s.i), { t: 'dry' }] : []); else if (['assist', 'solo', 'review', 'drill', 'done'].includes(s.k) && this.runner && s.k !== 'review') { if (!this.runner.done) this.fast = true; } else if (!this.runner) a.ws.demo.group.visible = false;
    if (s.k === 'drill' && s.check.random) { const pool = [{ titanium: 4, cobalt: 1, ochre: 0.5 }, { titanium: 3, warmred: 1, ochre: 1 }, { titanium: 2, sap: 1.4, ochre: 0.6 }, { burntsienna: 1.4, titanium: 1.6, crimson: 0.3 }, { titanium: 5, dioxazine: 0.5, crimson: 0.4 }, { ochre: 2, titanium: 2, cadyellow: 0.8 }, { cerulean: 1, viridian: 0.6, titanium: 3 }], m = pool[Math.floor(Math.random() * pool.length)]; this.targetHex = mixHex(m); }
    this.guides(); if (s.k === 'done') this.complete(); if (s.k !== 'done') a.progress.resume(this.key, this.i); if (s.k !== 'done') a.voice.say(s.k === 'overview' && this.kind === 'lesson' ? `${this.item.title}. In this lesson you will ${this.item.goals.map((g) => g[0].toLowerCase() + g.slice(1)).join(', and ')}.` : s.task ? this.taskText(s.task) : s.text); a.frameLesson?.(this); a.nav.refresh();
  }
  taskText(t) { const xr = this.app.inXR; return (xr && this.app.usingHands && t.hand) || (xr && t.xr) || t.text; }
  go(d) { if (this.step.check || this.step.k === 'task') this.results[this.i] = this.result || this.results[this.i]; const n = this.i + d; if (n < 0 || n >= this.steps.length) return; this.i = n; this.enter(); }
  event(type, v) {
    if (type === 'brush' || type === 'toast') return; const e = { type, ...(v || {}) }; this.events.push(e); if (type === 'stroke') { this.strokes.push(e); if (this.step.k === 'drill' && !this.endAt && !this.stepOk && e.where === 'canvas') this.endAt = performance.now() + this.item.secs * 1000; if (this.waiting && e.where === 'canvas') { this.waiting = false; this.runner.paused = false; this.app.nav.refresh(); } }
    const s = this.step; if (s.k === 'task') this.taskCheck(); else if (s.check && type === 'stroke' && !this.stepOk && s.k !== 'review') { clearTimeout(this.tm); this.tm = setTimeout(() => this.check(false), 650); }
  }
  async taskCheck() { const s = this.step, t = s.task, ev = (this.app.inXR && t.xev) || t.ev; if (this.stepOk || countEvents(this.events, ev) < ev[1]) return; if (t.check) { const r = assess(t.check, { strokes: this.strokes, events: this.events, pal: await this.image('palette') }); if (this.step !== s || !r.ok) return; } this.stepOk = true; this.app.audio.play('done'); this.app.nav.refresh(); clearTimeout(this.adv); this.adv = setTimeout(() => { if (this.app.session === this && this.step === s) this.go(1); }, 1300); }
  async image(which) { const P = which === 'palette' ? this.app.ws.palP : which || this.app.ws.canvas.p, w = 48, h = Math.max(12, Math.round((48 * P.h) / P.w)); P.update(true); this.app.engine.begin(); const px = await this.app.engine.snapshot(P.display, w, h); return analyse(px, w, h, hexToRgb(P.ground)); }
  async check(loud) {
    const s = this.step; if (!s.check || this.checking) return; this.checking = true; try {
      const [img, pal] = await Promise.all([this.image(), this.image('palette')]), r = assess(s.check, { strokes: this.strokes, events: this.events, img, pal, paths: this.paths(), target: this.targetHex && hexToRgb(this.targetHex), targetImg: s.target && this.demoP ? await this.image(this.demoP) : null }); if (this.step !== s) return;
      this.result = r; this.results[this.i] = r; const was = this.stepOk; this.stepOk ||= r.ok; if (loud || (r.ok && !was)) { this.app.nav.refresh(); if (r.ok) this.app.audio.play('done'); this.endAt = 0; } if (loud && r.parts.length) this.app.voice.say(r.ok ? r.parts[0]?.text : r.parts.find((p) => !p.ok)?.text);
    } catch { /* a lost context or closed canvas simply gives no feedback */ } finally { this.checking = false; }
  }
  summary() { const R = this.results.filter((r) => r?.parts.length), c = {}; for (const r of R) for (const k in r.scores) (c[k] ||= []).push(r.scores[k]); const cats = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v.reduce((a, b) => a + b) / v.length)])); const v = Object.values(cats); return { cats, score: v.length ? Math.round(v.reduce((a, b) => a + b) / v.length) : undefined, parts: R.flatMap((r) => r.parts) }; }
  complete() { if (this.finished) return; this.finished = true; const s = this.summary(), a = this.app; a.progress.record(this.kind === 'project' ? 'project' : ['practice', 'challenge'].includes(this.kind) ? this.kind : 'lesson', this.id, { score: s.score, skill: this.item.skill }); if (this.kind === 'challenge') { a.progress.p.challenges[new Date().toDateString()] = this.id; a.progress.save(); } if (this.kind === 'project') a.finishPainting(true); a.audio.play('done'); a.voice.say('Well done.'); }
  dispose() { clearTimeout(this.tm); clearTimeout(this.adv); this.off.forEach((f) => f()); this.runner?.dispose(); this.demoP?.dispose(); this.app.ws.demo.group.visible = false; this.app.hideGuide(); this.app.setGhostRef(null); this.app.ghost.group.visible = false; this.app.voice.stop(); }

  // --- page ---
  render() {
    const s = this.step, a = this.app, B = (label, fn, o = {}) => ({ t: 'btn', label, fn, ...o }), it = [{ t: 'progress', v: this.i / (this.steps.length - 1), label: `${s.title}` }], r = this.runner, last = this.i === this.steps.length - 1;
    const demoCtl = () => r && !r.done ? [{ t: 'row', items: [B(this.paused ? 'Play' : 'Pause', () => { this.paused = !this.paused; a.nav.refresh(); }), B('Replay stroke', () => this.replayStroke()), B('Skip to end', () => this.skipDemo())] }, { t: 'choice', options: [[1, 'Normal'], [0.5, 'Half'], [0.25, 'Quarter']], get: () => a.s.ghostSpeed, set: (v) => a.set('ghostSpeed', v) }] : r ? [B('Show it again', () => { this.playDemo(s.cmds, s.k === 'stage' && s.i ? [...sceneScript(this.item, s.i), { t: 'dry' }] : []); a.nav.refresh(); })] : [];
    const fb = (R) => R?.parts.length ? [{ t: 'sec', label: R.ok ? 'Looks good' : 'What to try' }, ...R.parts.slice(0, 5).map((p) => ({ t: 'text', small: true, tone: p.ok ? 'good' : 'warn', text: p.text }))] : [];
    if (s.k === 'overview') {
      if (this.kind === 'lesson') it.push({ t: 'img', src: refUrl(this.id), h: 230, label: 'What you will paint' }, { t: 'sec', label: 'You will learn to' }, ...this.item.goals.map((g) => ({ t: 'text', text: `• ${g}` })), { t: 'text', small: true, text: `About ${this.item.mins} minutes` }, { t: 'text', small: true, text: `Tools: ${names(this.item.tools, TOOL)}` }, { t: 'text', small: true, text: `Paints: ${names(this.item.paints, PIGMENT)}` }, B('Set out these paints', () => a.layOut(this.item.paints, this.item.tools[0])));
      else { if (this.kind === 'project') it.push({ t: 'img', src: refUrl(this.id), h: 250 }); it.push({ t: 'text', text: s.text }); if (this.item.goals) it.push(...this.item.goals.map((g) => ({ t: 'text', small: true, text: `• ${g}` }))); if (this.item.tools) it.push({ t: 'text', small: true, text: `Tools: ${names(this.item.tools, TOOL)}` }); }
    } else if (s.k === 'theory') it.push({ t: 'text', text: s.text });
    else if (s.k === 'demo') it.push({ t: 'text', text: s.text }, ...(this.next ? [{ t: 'text', small: true, text: 'Preparing the canvas...' }] : demoCtl()));
    else if (s.k === 'along') it.push({ t: 'text', text: this.waiting ? 'Your turn. Copy what you just saw.' : s.text, tone: this.waiting ? 'good' : '' }, ...(this.waiting ? [B('Show the next strokes', () => { this.waiting = false; r.paused = false; a.nav.refresh(); })] : []), ...demoCtl());
    else if (s.k === 'task') it.push({ t: 'text', text: this.taskText(s.task), big: true }, this.stepOk ? { t: 'text', tone: 'good', text: 'Done.' } : { t: 'text', small: true, text: 'The next step starts by itself when you have done this.' });
    else if (s.k === 'stage') it.push({ t: 'text', text: s.text }, { t: 'img', src: refUrl(`${this.id}-${s.i + 1}`), h: 200, label: 'After this stage' }, ...(this.next ? [{ t: 'text', small: true, text: 'Preparing the instructor canvas...' }] : demoCtl()));
    else if (s.k === 'review' && this.kind !== 'project') { const S = this.summary(); if (a.s.scoring && S.score !== undefined) { const nm = { stroke: 'Stroke control', color: 'Color accuracy', technique: 'Technique', completion: 'Completion' }; it.push(...Object.entries(S.cats).map(([k, v]) => ({ t: 'progress', v: v / 100, label: `${nm[k]}  ${v}%` }))); } const good = S.parts.filter((p) => p.ok), bad = S.parts.filter((p) => !p.ok); if (good.length) it.push({ t: 'sec', label: 'What went well' }, ...good.slice(0, 4).map((p) => ({ t: 'text', small: true, tone: 'good', text: p.text }))); if (bad.length) it.push({ t: 'sec', label: 'To practise' }, ...bad.slice(0, 4).map((p) => ({ t: 'text', small: true, tone: 'warn', text: p.text }))); if (!S.parts.length) it.push({ t: 'text', text: 'No measurements this time. You can go back and paint the practice steps, or simply finish.' }); it.push({ t: 'text', small: true, text: 'These are measurements of strokes and color. They say nothing about whether your painting is beautiful.' }); }
    else if (s.k === 'done') { const n = this.kind === 'lesson' || this.kind === 'tutorial' ? nextLesson(this.id) : null, sc = this.summary().score; it.push({ t: 'text', big: true, text: this.kind === 'project' ? 'Your painting is in My Gallery.' : `You finished ${this.item.title}.` }); if (a.s.scoring && sc !== undefined) it.push({ t: 'text', text: `Overall ${sc}%` }); if (n) it.push(B(`Next: ${n.title}`, () => a.startLesson(n.id), { primary: true })); if (this.item.scene) it.push(B(`Paint "${scenes[this.item.scene].title}" step by step`, () => a.startProject(this.item.scene))); it.push(B('Do this again', () => a.restartSession()), B(this.kind === 'project' ? 'Open My Gallery' : 'Back to the academy', () => a.endSession(this.kind === 'project' ? 'gallery' : 'learn'))); }
    else { it.push({ t: 'text', text: s.text }); if (this.targetHex && s.k === 'drill') it.push({ t: 'swatch', color: this.targetHex, cap: 'Match this color' }); if (s.k === 'drill') it.push({ t: 'text', small: true, text: this.endAt ? `Time left: ${Math.max(0, Math.ceil((this.endAt - performance.now()) / 1000))} s` : `${Math.round(this.item.secs / 60)} minutes. The timer starts with your first stroke.` }); if (s.check) it.push(B('Check my work', () => this.check(true), { primary: !this.stepOk })); it.push(...fb(this.result)); }
    if (s.k !== 'done') {
      const manual = ['task', 'assist', 'solo', 'drill'].includes(s.k) && !this.stepOk; it.push({ t: 'row', items: [this.i > 0 && B('Previous', () => this.go(-1)), B(s.k === 'overview' ? 'Start' : s.k === 'task' && manual ? 'Skip' : manual ? 'Mark as done' : s.k === 'review' ? 'Finish' : 'Continue', () => this.go(1), { primary: !manual })].filter(Boolean) });
      it.push({ t: 'sec', label: 'Help' }, { t: 'row', items: [B('Read aloud', () => a.voice.say(s.task ? this.taskText(s.task) : s.text || this.item.title)), B('Fresh canvas', () => a.freshCanvas())] }, { t: 'toggle', label: 'Guides on my canvas', get: () => a.s.guides, set: (v) => { a.set('guides', v); this.guides(); } }); if (r) it.push(B('Instructor options', () => a.nav.push(a.pages.ghost)));
      it.push({ t: 'row', items: [B('Restart', () => a.restartSession()), B('Save and exit', () => a.endSession('learn'))] });
    }
    const best = a.progress.p.practice[this.id]?.best; void last; return { title: this.item.title, sub: this.kind === 'practice' && best !== undefined ? `Best so far ${best}%` : undefined, items: it };
  }
}
