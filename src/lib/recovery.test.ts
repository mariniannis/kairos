import { expect, it } from 'vitest';
import { recoveryFrom } from './auth';

it('ia sesiunea doar din linkul de resetare', () => {
  expect(recoveryFrom('#access_token=a&expires_in=3600&refresh_token=b&type=recovery')).toEqual({ access_token: 'a', refresh_token: 'b' });
  expect(recoveryFrom('#access_token=a&refresh_token=b&type=signup')).toBeNull();
  expect(recoveryFrom('#access_token=a&type=recovery')).toBeNull();
  expect(recoveryFrom('#error=access_denied&error_code=otp_expired')).toBeNull();
  expect(recoveryFrom('')).toBeNull();
});
