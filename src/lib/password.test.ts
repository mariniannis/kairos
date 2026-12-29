import { beforeAll, describe, expect, it } from 'vitest';
import { checkPassword, isBreached, loadStrength } from './password';

describe('password policy', () => {
  beforeAll(async () => { await loadStrength(); }, 30000);

  it('refuză parole scurte sau comune', () => {
    expect(checkPassword('Parola123!').length).toBe(false);
    expect(checkPassword('password1234').strong).toBe(false);
    expect(checkPassword('qwertyuiop12').strong).toBe(false);
  });
  it('acceptă o frază lungă și neobișnuită', () => {
    const c = checkPassword('cafea-verde pe Lipscani 1987');
    expect(c.length && c.strong).toBe(true);
  });
  it('refuză parola care conține username-ul sau emailul', () => {
    const c = checkPassword('rozalinda-sare-gardul-77', ['rozalinda', 'roza@exemplu.ro']);
    expect(c.personal).toBe(true);
    expect(c.strong).toBe(false);
  });
  it('HIBP: trimite doar prefixul de 5 caractere și găsește sufixul', async () => {
    let url = '';
    // SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    const fake = (async (u: string) => { url = u; return new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\r\nAAAA:0'); }) as unknown as typeof fetch;
    expect(await isBreached('password', fake)).toBe(true);
    expect(url.endsWith('/range/5BAA6')).toBe(true);
    expect(await isBreached('altceva complet', fake)).toBe(false);
  });
});
