import { describe, expect, it } from 'vitest';
import { parseQuickAdd, pickNow, moodleUrl } from './tasks';
import type { Task } from '../lib/store';

const NOW = new Date(2026, 11, 23, 9, 41).getTime(); // miercuri

describe('parseQuickAdd', () => {
  it('zi + oră cu „la”', () => {
    const p = parseQuickAdd('ședință SiSC joi la 19', NOW);
    expect(p.title).toBe('Ședință SiSC');
    expect(p.tier).toBe(1);
    const d = new Date(p.due); expect(d.getDay()).toBe(4); expect(d.getHours()).toBe(19);
  });
  it('dată absolută, fără oră = toată ziua', () => {
    const p = parseQuickAdd('ziua Ioanei 4 ian', NOW);
    expect(p.title).toBe('Ziua Ioanei'); expect(p.tier).toBe(2); expect(p.hasTime).toBe(false);
    const d = new Date(p.due); expect(d.getMonth()).toBe(0); expect(d.getDate()).toBe(4); expect(d.getFullYear()).toBe(2027);
  });
  it('un număr din titlu nu devine oră', () => {
    const p = parseQuickAdd('tema 3 joi', NOW);
    expect(p.title).toBe('Tema 3'); expect(p.hasTime).toBe(false); expect(p.tier).toBe(0);
  });
  it('„la 4 dec” e dată, nu oră', () => {
    const p = parseQuickAdd('club la 31 dec', NOW);
    expect(new Date(p.due).getDate()).toBe(31); expect(p.hasTime).toBe(false); expect(p.tier).toBe(3);
  });
  it('oră trecută azi, fără zi = mâine; oră viitoare = azi', () => {
    expect(new Date(parseQuickAdd('sun-o pe mama la 9', NOW).due).getDate()).toBe(24);
    expect(new Date(parseQuickAdd('sun-o pe mama la 19', NOW).due).getDate()).toBe(23);
  });
  it('„30 feb” nu e dată; „la 10 mai devreme” nu e luna mai', () => {
    expect(parseQuickAdd('tema 30 feb', NOW).title).toBe('Tema 30 feb');
    const p = parseQuickAdd('alerg la 10 mai devreme', NOW);
    expect(new Date(p.due).getMonth()).not.toBe(4);
  });
  it('„mâine” corect și în ziua schimbării orei (25 oct 2026)', () => {
    const dst = new Date(2026, 9, 25, 0, 30).getTime();
    expect(new Date(parseQuickAdd('teme mâine', dst).due).getDate()).toBe(26);
  });
});

describe('pickNow', () => {
  const base = (o: Partial<Task>): Task => ({ id: Math.random().toString(), title: 'x', tier: 0, due: NOW + 3 * 86400000, est: 60, source: 'manual', ...o });
  it('câștig rapid când nu ai terminat nimic azi', () => {
    const r = pickNow([base({ title: 'lung', est: 90 }), base({ title: 'scurt', est: 20 })], NOW);
    expect(r?.task.title).toBe('scurt'); expect(r?.quickWin).toBe(true);
  });
  it('după o temă terminată azi, cea mai strânsă la timp', () => {
    const r = pickNow([base({ title: 'gata', done: NOW - 1000 }), base({ title: 'larg', est: 20, due: NOW + 6 * 86400000 }), base({ title: 'strâns', est: 60, due: NOW + 1 * 86400000 })], NOW);
    expect(r?.task.title).toBe('strâns');
  });
  it('nimic deschis = null', () => { expect(pickNow([base({ done: NOW })], NOW)).toBeNull(); });
});

describe('moodleUrl', () => {
  it('construiește URL doar din id numeric', () => {
    expect(moodleUrl(base2({ moodle: { mod: 'assign', id: 682623 } }))).toBe('https://online.ase.ro/mod/assign/view.php?id=682623');
    expect(moodleUrl(base2({ moodle: { mod: 'assign', id: 1.5 } }))).toBeNull();
  });
});
function base2(o: Partial<Task>): Task { return { id: 'a', title: 'x', tier: 0, due: NOW, est: 30, source: 'moodle', ...o }; }
