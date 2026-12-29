import { describe, expect, it } from 'vitest';
import { cleanMoodleUrl, importMoodle, parseMoodle } from './moodle';
import type { Task } from '../lib/store';
import { DAY } from './time';

const NOW = Date.UTC(2027, 0, 5, 10);
const ev = (id: number, sum: string, start: string, end = start) => `BEGIN:VEVENT\r\nUID:${id}@online.ase.ro\r\nSUMMARY:${sum}\r\nDESCRIPTION:Text\\, cu virgulă\r\nCLASS:PUBLIC\r\nDTSTART:${start}\r\nDTEND:${end}\r\nCATEGORIES:Baze de date\r\nEND:VEVENT\r\n`;
const cal = (...e: string[]) => `BEGIN:VCALENDAR\r\nMETHOD:PUBLISH\r\nVERSION:2.0\r\n${e.join('')}END:VCALENDAR\r\n`;
const T = 'a'.repeat(40);

describe('linkul ASE', () => {
  it('acceptă doar exportul de pe online.ase.ro', () => {
    const ok = `https://online.ase.ro/calendar/export_execute.php?userid=12&authtoken=${T}&preset_what=all&preset_time=recentupcoming`;
    expect(cleanMoodleUrl(` ${ok.replace('recentupcoming', 'weeknow')} `)).toBe(ok);
    for (const bad of ['', 'x', ok.replace('https', 'http'), ok.replace('online.ase.ro', 'online.ase.ro.evil.com'), ok.replace('online.', 'a@evil.com/'), ok.replace('export_execute', 'view'), ok.replace(T, 'x'), ok.replace('online.ase.ro', 'online.ase.ro:8443')]) expect(cleanMoodleUrl(bad)).toBeNull();
  });
});
describe('parseMoodle', () => {
  it('citește termenele, în engleză și română, și sare peste deschideri și ore', () => {
    const r = parseMoodle(cal(ev(1, 'Proiect BD\\, încărcare is due', '20270111T215900Z'), ev(2, 'Test 1 (Quiz closes)', '20270112T190000Z'), ev(3, 'Test 1 (Quiz opens)', '20270112T100000Z'), ev(4, 'Seminar', '20270112T100000Z', '20270112T113000Z'), ev(5, 'Tema 2 trebuie predată', '20270113T190000Z'), ev(6, 'Tema 3 se \r\n închide', '20270113T190000Z')))!;
    expect(r.map((e) => e.title)).toEqual(['Proiect BD, încărcare', 'Test 1', 'Tema 2', 'Tema 3']);
    const s = parseMoodle(cal(ev(1, 'T (Lesson opens)', '20270111T215900Z'), ev(2, 'T (Testul se deschide)', '20270111T215900Z'), ev(3, 'T (open for submissions)', '20270111T215900Z'), ev(4, 'A &amp; B should be completed', '20270111T215900Z'), ev(5, 'C (Testul se închide)', '20270111T215900Z'), ev(6, 'Proiect (varianta 2)', '20270111T215900Z'), ev(7, 'Open data', '20270111T215900Z')))!;
    expect(s.map((e) => e.title)).toEqual(['A & B', 'C', 'Proiect (varianta 2)', 'Open data']);
    const o = parseMoodle(cal(ev(1, 'Test final (open book)', '20270111T215900Z'), ev(2, 'Test (întrebări deschise)', '20270111T215900Z'), ev(3, 'Proiect should be completed', '20270111T215900Z'), ev(4, 'Proiect is due', '20270111T215900Z')))!;
    expect(o.map((e) => [e.ev, e.title])).toEqual([['1', 'Test final (open book)'], ['2', 'Test (întrebări deschise)'], ['4', 'Proiect']]);
    expect(r[0]).toMatchObject({ ev: '1', course: 'Baze de date', due: Date.UTC(2027, 0, 11, 21, 59) });
  });
  it('spune că linkul nu e bun, nu că n-ai teme', () => {
    expect(parseMoodle('Invalid authentication')).toBeNull(); expect(parseMoodle('')).toBeNull(); expect(parseMoodle(cal())).toEqual([]);
  });
});
describe('importMoodle', () => {
  const e = (id: string, due = NOW + 3 * DAY, title = `T${id}`) => ({ ev: id, title, course: 'BD', due });
  it('adaugă o singură dată și mută termenul când profesorul îl mută', () => {
    const a = importMoodle([], [], [e('1'), e('2')], NOW);
    expect(a.added).toBe(2);
    const b = importMoodle(a.tasks, a.seen, [e('1'), e('2')], NOW);
    expect(b.tasks).toBe(a.tasks); expect(b.seen).toBe(a.seen);
    const c = importMoodle(a.tasks.map((t) => ({ ...t, est: 45 })), a.seen, [e('1', NOW + 9 * DAY), e('2')], NOW);
    expect(c.tasks[0]).toMatchObject({ due: NOW + 9 * DAY, est: 45 }); expect(c.added).toBe(0);
  });
  it('o temă ștearsă de tine nu reapare', () => {
    const a = importMoodle([], [], [e('1'), e('2')], NOW);
    expect(importMoodle(a.tasks.slice(1), a.seen, [e('1'), e('2')], NOW).tasks.map((t) => t.ev)).toEqual(['2']);
  });
  it('dispare ce a șters profesorul, dar rămân cele bifate, depășite sau îndepărtate', () => {
    const t = (id: string, o: Partial<Task>): Task => ({ id, ev: id, title: id, tier: 0, due: NOW + DAY, est: 30, source: 'moodle', ...o });
    const r = importMoodle([t('1', {}), t('2', { done: 1 }), t('3', { due: NOW - DAY }), t('4', { due: NOW + 50 * DAY })], [], [e('9')], NOW);
    expect(r.tasks.map((x) => x.ev)).toEqual(['2', '3', '4', '9']);
    expect(importMoodle([t('1', {})], ['1'], [], NOW).tasks).toHaveLength(1); // un calendar gol nu șterge nimic
  });
  it('aceeași temă legată pe două dispozitive rămâne una, cu bifa ta', () => {
    const t = (id: string, o: Partial<Task> = {}): Task => ({ id, ev: '1', title: 'T1', course: 'BD', tier: 0, due: NOW + 3 * DAY, est: 60, source: 'moodle', ...o });
    for (const list of [[t('m'), t('mdl-1', { done: 5 })], [t('mdl-1', { done: 5 }), t('m')]]) expect(importMoodle(list, ['1'], [e('1')], NOW).tasks).toEqual([t('m', { done: 5 })]);
  });
  it('un termen refăcut de profesor nu debifează tema', () => {
    const a = importMoodle([], [], [e('1')], NOW), done = a.tasks.map((t) => ({ ...t, done: 5 }));
    expect(importMoodle(done, a.seen, [e('77', NOW + 8 * DAY, 'T1')], NOW).tasks).toMatchObject([{ id: 'mdl-1', ev: '77', done: 5, due: NOW + 8 * DAY }]);
  });
  it('leagă tema scrisă de mână și nu aduce restanțe', () => {
    const mine: Task = { id: 'm', title: 'Proiect BD', tier: 0, due: NOW + 3 * DAY, est: 60, source: 'manual' };
    const r = importMoodle([mine], [], [e('1', NOW + 3 * DAY + 60000, 'Proiect  BD.'), e('2', NOW - DAY)], NOW);
    expect(r.tasks).toEqual([{ ...mine, ev: '1', due: NOW + 3 * DAY + 60000, source: 'moodle' }]);
  });
});
