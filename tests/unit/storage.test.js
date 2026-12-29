import { describe, it, expect } from 'vitest';
import { migrate, SCHEMA } from '../../src/persistence/projects.js';
import { Settings, PRESETS } from '../../src/settings/settings.js';
import { StrokeLog } from '../../src/recording/timelapse.js';
import { safeName } from '../../src/canvas/exports.js';
import { Nav } from '../../src/ui/nav.js';
describe('stored data', () => {
  it('upgrades version 1 projects and keeps their content', () => { const p = migrate({ id: 'a', name: 'Old', layers: [{ id: 'l', name: 'Canvas', tiles: { '0/0': 'k' } }] }); expect(p.schema).toBe(SCHEMA); expect(p.layers[0]).toMatchObject({ opacity: 1, visible: true, tiles: { '0/0': 'k' } }); expect(p.frame).toBe('natural'); });
  it('merges saved settings with new defaults', () => { const s = new Settings({ hand: 'left', map: { undo: 'b' }, future: 7 }); expect(s.hand).toBe('left'); expect(s.map).toMatchObject({ undo: 'b', redo: 'y' }); expect(s.json().future).toBe(7); expect(s.ghostSpeed).toBe(1); });
  it('applies quality presets', () => { const s = new Settings(); s.applyPreset('ultrasaver'); expect(s.canvasRes).toBe(1024); expect(s.preset).toBe('ultrasaver'); s.set('renderScale', 1); expect(s.preset).toBe('custom'); expect(Object.keys(PRESETS)).toHaveLength(5); });
  it('drops undone strokes from the time-lapse', () => { const l = new StrokeLog(); l.list.push({ a: 1 }, { a: 2 }); l.undo(); expect(l.list).toHaveLength(1); l.redo(); expect(l.list).toHaveLength(2); });
  it('makes safe file names', () => { expect(safeName('Été / "sun": 1')).toBe('Ete-sun-1'); expect(safeName('///')).toBe('painting'); });
  it('navigates pages', () => { const n = new Nav(() => ({ title: 'home', items: [] })); n.push(() => ({ title: 'x', items: [] })); expect(n.page().title).toBe('x'); n.pop(); n.pop(); expect(n.page().title).toBe('home'); });
});
