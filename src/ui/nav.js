/*
 Menus are described once as plain data and drawn twice: as HTML outside VR, and on a canvas texture
 inside it. A page is a function returning { title, sub, items }. Item types: text, sec, btn, row,
 grid, toggle, slider, choice, swatch, img, progress, input, space.
*/
export class Nav {
  constructor(home) { this.stack = [home]; this.subs = new Set(); this.keyboard = null; }
  on(f) { this.subs.add(f); return () => this.subs.delete(f); }
  refresh() { this.subs.forEach((f) => f(this)); }
  push(p) { this.stack.push(p); this.keyboard = null; this.refresh(); }
  pop() { if (this.keyboard) this.keyboard = null; else if (this.stack.length > 1) this.stack.pop(); this.refresh(); }
  go(p) { this.stack = [this.stack[0], p]; this.keyboard = null; this.refresh(); }
  home() { this.stack.length = 1; this.keyboard = null; this.refresh(); }
  replace(p) { this.stack[this.stack.length - 1] = p; this.refresh(); }
  get depth() { return this.stack.length + (this.keyboard ? 1 : 0); }
  page() {
    if (this.keyboard) { const k = this.keyboard, key = (c, v = c) => ({ t: 'btn', label: c, fn: () => { k.v += k.up ? v.toUpperCase() : v; k.up = false; this.refresh(); } });
      return { title: k.label, items: [{ t: 'text', text: (k.v || ' ') + '|', big: true }, ...['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm-.,'].map((r) => ({ t: 'row', items: [...r].map((c) => key(k.up ? c.toUpperCase() : c, c)) })), { t: 'row', items: [{ t: 'btn', label: 'Shift', sel: k.up, fn: () => { k.up = !k.up; this.refresh(); } }, key('Space', ' '), { t: 'btn', label: 'Delete', fn: () => { k.v = k.v.slice(0, -1); this.refresh(); } }] }, { t: 'btn', label: 'Done', primary: true, fn: () => { this.keyboard = null; k.set(k.v.trim()); this.refresh(); } }] }; }
    return this.stack[this.stack.length - 1]();
  }
}
const lum = (h) => { const v = parseInt(h.slice(1), 16); return ((v >> 16) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) / 255; };
export const inkOn = (h) => (lum(h) > 0.5 ? '#16171a' : '#f4f1ea');

/** HTML renderer. */
export class DomView {
  constructor(root, nav, { onClick } = {}) { this.root = root; this.nav = nav; this.onClick = onClick; nav.on(() => this.render()); }
  render() {
    const p = this.nav.page(), keep = this.last === p.title ? this.body?.scrollTop || 0 : 0; this.last = p.title; const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt !== undefined) e.textContent = txt; return e; };
    const mk = (i) => {
      if (!i) return null; let e;
      switch (i.t) {
        case 'text': return el('p', `u-text${i.small ? ' small' : ''}${i.big ? ' big' : ''}${i.tone ? ' ' + i.tone : ''}`, i.text);
        case 'sec': return el('h3', 'u-sec', i.label);
        case 'btn': e = el('button', `u-btn${i.primary ? ' primary' : ''}${i.sel ? ' sel' : ''}${i.note ? ' two' : ''}`); e.append(el('span', '', i.label)); if (i.note) e.append(el('small', '', i.note)); if (i.mark) e.append(el('i', 'mark', i.mark)); e.disabled = !!i.disabled; if (i.sel) e.setAttribute('aria-pressed', 'true'); e.onclick = () => { this.onClick?.(); i.fn?.(); }; return e;
        case 'row': case 'grid': e = el('div', i.t === 'row' ? 'u-row' : 'u-grid'); if (i.cols) e.style.gridTemplateColumns = `repeat(${i.cols},minmax(0,1fr))`; i.items.forEach((x) => { const q = mk(x); if (q) { if (x.flex) q.style.flex = x.flex; e.append(q); } }); return e;
        case 'toggle': e = el('button', 'u-toggle' + (i.get() ? ' on' : '')); e.setAttribute('role', 'switch'); e.setAttribute('aria-checked', !!i.get()); e.append(el('span', '', i.label), el('b')); e.onclick = () => { this.onClick?.(); i.set(!i.get()); this.nav.refresh(); }; return e;
        case 'slider': { e = el('label', 'u-slider'); const v = el('output', '', i.fmt ? i.fmt(i.get()) : String(+i.get().toFixed(2))), r = el('input'); Object.assign(r, { type: 'range', min: i.min, max: i.max, step: i.step || (i.max - i.min) / 100 }); r.value = i.get(); r.oninput = () => { i.set(+r.value); v.textContent = i.fmt ? i.fmt(+r.value) : String(+(+r.value).toFixed(2)); }; r.onchange = () => i.done?.(); e.append(el('span', '', i.label), v, r); return e; }
        case 'choice': e = el('div', 'u-choice'); if (i.label) e.append(el('span', 'lab', i.label)); { const g = el('div', 'opts'); i.options.forEach(([v, l]) => { const b = el('button', 'u-btn' + (i.get() === v ? ' sel' : ''), l); b.onclick = () => { this.onClick?.(); i.set(v); this.nav.refresh(); }; g.append(b); }); e.append(g); } return e;
        case 'swatch': e = el('button', 'u-swatch' + (i.sel ? ' sel' : '')); e.style.background = i.color; e.style.color = inkOn(i.color); e.title = i.label || i.color; e.setAttribute('aria-label', i.label || i.color); if (i.cap) e.append(el('span', '', i.cap)); e.onclick = () => { this.onClick?.(); i.fn?.(); }; return e;
        case 'img': { e = el(i.fn ? 'button' : 'figure', 'u-img' + (i.sel ? ' sel' : '')); const im = el('img'); im.alt = i.label || ''; im.loading = 'lazy'; im.onerror = () => im.remove(); if (i.src instanceof Blob) { im.src = URL.createObjectURL(i.src); im.onload = () => URL.revokeObjectURL(im.src); } else if (i.src instanceof HTMLCanvasElement) im.src = i.src.toDataURL(); else if (i.src) im.src = i.src; e.append(im); if (i.label) e.append(el('span', '', i.label)); if (i.note) e.append(el('small', '', i.note)); if (i.fn) e.onclick = () => { this.onClick?.(); i.fn(); }; return e; }
        case 'progress': e = el('div', 'u-prog'); { const b = el('b'); b.style.width = `${Math.round(i.v * 100)}%`; e.append(el('span', '', i.label || ''), b); } return e;
        case 'input': e = el('label', 'u-input'); { const x = el('input'); x.value = i.get(); x.maxLength = 60; x.onchange = () => i.set(x.value.trim()); x.onkeydown = (k) => { k.stopPropagation(); if (k.key === 'Enter') x.blur(); }; e.append(el('span', '', i.label), x); } return e;
        default: return null;
      }
    };
    const head = el('header', 'u-head'); if (this.nav.depth > 1) { const b = el('button', 'u-back', '‹'); b.setAttribute('aria-label', 'Back'); b.onclick = () => { this.onClick?.(); this.nav.pop(); }; head.append(b); } const h = el('div'); h.append(el('h2', '', p.title)); if (p.sub) h.append(el('p', '', p.sub)); head.append(h);
    this.body = el('div', 'u-body'); p.items.forEach((i) => { const q = mk(i); if (q) this.body.append(q); }); this.root.replaceChildren(head, this.body); this.body.scrollTop = keep;
  }
}
