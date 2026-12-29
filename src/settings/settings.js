// One settings object, saved locally. Unknown keys from newer versions are kept, missing keys get defaults.
export const PRESETS = {
  ultrasaver: { name: 'Ultra Battery Saver', renderScale: 0.7, envDetail: 0, particles: 0, foveation: 1, brushDetail: 0, handDetail: 0, canvasRes: 1024, undoMB: 64, fps: 72, shadows: 0, mipEvery: 3, reflections: 0.4 },
  saver: { name: 'Battery Saver', renderScale: 0.85, envDetail: 0, particles: 1, foveation: 1, brushDetail: 1, handDetail: 0, canvasRes: 1024, undoMB: 64, fps: 72, shadows: 0, mipEvery: 2, reflections: 0.7 },
  balanced: { name: 'Balanced', renderScale: 1, envDetail: 1, particles: 1, foveation: 0.7, brushDetail: 1, handDetail: 1, canvasRes: 2048, undoMB: 128, fps: 72, shadows: 1, mipEvery: 2, reflections: 1 },
  high: { name: 'High Quality', renderScale: 1.2, envDetail: 2, particles: 2, foveation: 0.4, brushDetail: 2, handDetail: 1, canvasRes: 2048, undoMB: 192, fps: 72, shadows: 1, mipEvery: 1, reflections: 1 },
  desktop: { name: 'Desktop Ultra', renderScale: 1.5, envDetail: 3, particles: 3, foveation: 0, brushDetail: 2, handDetail: 2, canvasRes: 2048, undoMB: 384, fps: 90, shadows: 1, mipEvery: 1, reflections: 1.2 }
};
const isMobile = typeof navigator !== 'undefined' && /Quest|Android|Mobile/i.test(navigator.userAgent);
export const DEFAULTS = {
  preset: isMobile ? 'balanced' : 'high', ...PRESETS[isMobile ? 'balanced' : 'high'], name: undefined, userName: 'EJ', showFps: false, safeMode: false, onboarded: false,
  env: 'paris', time: 'auto', weather: 'auto', roomBrightness: 1, lamps: 1, backdropBrightness: 1, canvasLight: 1, lightAngle: -35, lightHeight: 45, lightTemp: 0,
  impasto: 1, drying: 'wet', dryMinutes: 20, unlimitedPaint: false, autoClean: false, paintMode: 'normal', undoLimit: 100,
  hand: 'right', pressureMode: 'both', pressureCurve: 1, triggerSens: 1, depthMM: 14, haptics: 0.6, brushTilt: 0, brushOffset: 0, smoothing: 0.4, paletteAttach: true, paletteSize: 1, stickStep: 1,
  map: { undo: 'x', redo: 'y', confirm: 'a', cancel: 'b' }, gestureGap: 650, gestureSens: 1, menuHand: 'left',
  voice: true, voiceName: '', voiceRate: 0.92, volMaster: 0.8, volEnv: 0.6, volTools: 0.6, volVoice: 0.9, volUi: 0.5, subtitles: true, textSize: 1, contrast: false, reducedMotion: false, reducedFx: false,
  guides: true, ghostAlpha: 0.55, ghostShow: 'hand', ghostSpeed: 1, ghostWhere: 'board', freeLearning: false, scoring: true, workspace: null, assistProgress: true
};
export class Settings {
  constructor(saved = {}) { Object.assign(this, structuredClone(DEFAULTS), saved, { map: { ...DEFAULTS.map, ...(saved.map || {}) } }); this._subs = new Set(); }
  set(k, v) { this[k] = v; if (k in PRESETS.balanced && k !== 'name') this.preset = 'custom'; this.changed(k); }
  applyPreset(id) { Object.assign(this, { ...PRESETS[id], name: undefined }); this.preset = id; this.changed('preset'); }
  on(fn) { this._subs.add(fn); return () => this._subs.delete(fn); }
  changed(k) { this._subs.forEach((f) => f(k)); }
  json() { const { _subs, ...o } = this; void _subs; return JSON.parse(JSON.stringify(o)); }
}
