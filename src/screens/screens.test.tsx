// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ remote: false, invoke: vi.fn() }));
vi.mock('../lib/auth', () => {
  class AuthError extends Error { code = ''; }
  return { AuthError, hadGoogle: () => false, auth: { get remote() { return h.remote; }, invoke: h.invoke, onGoogleToken: () => () => {}, googleToken: () => null } };
});
import { Sheet, ToastProvider, useToast } from '../components/ui';
import { EMPTY, type Kai } from '../lib/store';
import { localPlan, newSkill } from '../domain/learn';
import { Invata } from './Invata';
import { QuickAdd } from './Azi';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 14, 0) });
  window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = () => {};
  h.remote = false; h.invoke.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

let kai: Kai;
function Learn({ start = EMPTY.kai }: { start?: Kai }) {
  const [k, setK] = useState(start); kai = k;
  const [l, setL] = useState(EMPTY.learn);
  return <ToastProvider bottom={98}><Invata kai={k} setKai={setK} learn={l} setLearn={setL} /></ToastProvider>;
}

describe('mesaje', () => {
  it('„Anulează” e mereu pentru ultima acțiune', async () => {
    const a = vi.fn(), b = vi.fn();
    function T() { const t = useToast(); return <><button onClick={() => t({ text: 'A', actLabel: 'Anulează', act: a })}>a</button><button onClick={() => t({ text: 'B', actLabel: 'Anulează', act: b })}>b</button></>; }
    render(<ToastProvider bottom={98}><T /></ToastProvider>);
    fireEvent.click(screen.getByText('a')); fireEvent.click(screen.getByText('b'));
    fireEvent.click(screen.getByText('Anulează'));
    expect(b).toHaveBeenCalledOnce(); expect(a).not.toHaveBeenCalled(); expect(screen.queryByText('Anulează')).toBeNull();
  });
});

describe('foaia', () => {
  it('nu se închide cât timp garda spune nu', () => {
    const close = vi.fn(); let ok = false;
    render(<Sheet title="T" labelId="t" onClose={close} guard={() => ok}>x</Sheet>);
    fireEvent.click(screen.getByLabelText('Închide')); expect(close).not.toHaveBeenCalled();
    ok = true; fireEvent.click(screen.getByLabelText('Închide')); expect(close).toHaveBeenCalledOnce();
  });
});

describe('interviul lui Kai', () => {
  async function begin() {
    render(<Learn />);
    fireEvent.click(screen.getByText('Învață ceva nou'));
    fireEvent.change(screen.getByLabelText('Ce vrei să înveți?'), { target: { value: 'chitară' } });
    fireEvent.click(screen.getByText('Continuă'));
    await wait(400);
  }
  it('un dublu-tap răspunde la o singură întrebare', async () => {
    await begin();
    await act(async () => { fireEvent.click(screen.getByText('Zero')); });
    await wait(50);
    fireEvent.change(screen.getByLabelText('Răspunsul tău'), { target: { value: 'să cânt' } });
    await act(async () => { fireEvent.click(screen.getByLabelText('Trimite')); });
    expect(screen.queryByText('De ce vrei asta?')).toBeNull(); // prea devreme
    await wait(400);
    await act(async () => { fireEvent.click(screen.getByLabelText('Trimite')); });
    expect(screen.getByText(/De ce vrei asta/)).toBeTruthy();
  });
  it('închiderea la mijloc cere confirmare', async () => {
    await begin();
    await act(async () => { fireEvent.click(screen.getByText('Zero')); });
    fireEvent.click(screen.getByLabelText('Închide'));
    expect(screen.getByText('Lași întrebările?')).toBeTruthy();
  });
});

it('pașii bifați cât timp Kai reface planul nu se pierd', async () => {
  h.remote = true;
  let answer: (v: unknown) => void = () => {};
  h.invoke.mockImplementation(() => new Promise((r) => { answer = r; }));
  const s = { ...newSkill('chitară'), plan: localPlan('chitară', []), minutes: 120 };
  const [one, two] = s.plan.phases[0].steps;
  s.reps = { [one.id]: [Date.now() - 86400000] };
  render(<Learn start={{ ...EMPTY.kai, skills: [s] }} />);
  fireEvent.click(screen.getByText('Chitară'));
  fireEvent.click(screen.getByText('Prea ușor'));
  fireEvent.click(within(screen.getByRole('dialog')).getAllByLabelText(`Bifează: ${two.title}`)[0]);
  await act(async () => { answer({ phases: [{ title: 'Nou', steps: [{ title: 'pas nou' }] }] }); });
  expect(kai.skills[0].plan!.phases[0].steps.map((x) => x.id)).toEqual([one.id, two.id]);
  expect(kai.skills[0].plan!.phases[1].title).toBe('Nou');
});

it('din calendar, sarcina ajunge în ziua aleasă', () => {
  const add = vi.fn();
  render(<QuickAdd day={new Date(2026, 11, 30)} onClose={() => {}} onAdd={add} />);
  fireEvent.change(screen.getByLabelText('Ce ai de făcut și când'), { target: { value: 'dentist la 10' } });
  fireEvent.submit(screen.getByLabelText('Ce ai de făcut și când'));
  expect(add.mock.calls[0][0].due).toBe(new Date(2026, 11, 30, 10).getTime());
});
