import { expect, it } from 'vitest';
import { mapSupaErr } from './auth';

it('recunoaște lipsa netului în Chrome, Firefox și Safari', () => {
  for (const message of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed']) expect(mapSupaErr({ message }).code).toBe('NETWORK');
  expect(mapSupaErr({ name: 'AuthRetryableFetchError', message: '{}', status: 0 }).code).toBe('NETWORK');
  expect(mapSupaErr({ message: 'boom', status: 500 }).code).not.toBe('NETWORK');
});
