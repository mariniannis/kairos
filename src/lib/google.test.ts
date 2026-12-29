import { expect, it } from 'vitest';
import { googleUrl, readGoogle } from './google';

const S = 'https://www.googleapis.com/auth/calendar.readonly';
const back = (o: Record<string, string>) => `#${new URLSearchParams(o)}`;

it('la alt cont, Google te lasă să alegi; la reconectare merge direct pe contul știut', () => {
  const other = new URL(googleUrl('https://k.test', 's', 'a@b.test', true)).searchParams;
  expect([other.get('prompt'), other.get('login_hint'), other.get('scope'), other.get('redirect_uri')]).toEqual(['select_account', null, S, 'https://k.test/']);
  const again = new URL(googleUrl('https://k.test', 's', 'a@b.test', false)).searchParams;
  expect([again.get('prompt'), again.get('login_hint')]).toEqual([null, 'a@b.test']);
  expect(new URL(googleUrl('https://k.test', 's', '', false)).searchParams.get('prompt')).toBe('select_account');
});

it('acceptă numai răspunsul cerut de noi, cu dreptul de a citi calendarul', () => {
  expect(readGoogle(back({ access_token: 't', state: 's', scope: S }), 's')).toEqual({ token: 't' });
  expect(readGoogle(back({ access_token: 't', state: 'x', scope: S }), 's')).toBe('refused');
  expect(readGoogle(back({ access_token: 't', state: 's', scope: S }), null)).toBe('refused');
  expect(readGoogle(back({ access_token: 't', state: 's', scope: 'openid' }), 's')).toBe('refused');
  expect(readGoogle(back({ error: 'access_denied', state: 's' }), 's')).toBe('refused');
  expect(readGoogle('#access_token=a&refresh_token=b&type=recovery', 's')).toBeNull(); // linkul de resetare
  expect(readGoogle('', 's')).toBeNull();
});
