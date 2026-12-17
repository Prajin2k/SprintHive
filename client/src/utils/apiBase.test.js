import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiBaseUrl, resolveSocketUrl } from './apiBase.js';

describe('resolveApiBaseUrl', () => {
  it('defaults to /api when VITE_API_URL is unset', () => {
    assert.equal(resolveApiBaseUrl(undefined), '/api');
    assert.equal(resolveApiBaseUrl(''), '/api');
  });

  it('appends /api when VITE_API_URL has no /api suffix', () => {
    assert.equal(resolveApiBaseUrl('https://api.sprinthive.app'), 'https://api.sprinthive.app/api');
    assert.equal(resolveApiBaseUrl('https://api.sprinthive.app/'), 'https://api.sprinthive.app/api');
  });

  it('does not duplicate /api when VITE_API_URL already ends with /api', () => {
    assert.equal(resolveApiBaseUrl('https://api.sprinthive.app/api'), 'https://api.sprinthive.app/api');
    assert.equal(resolveApiBaseUrl('https://api.sprinthive.app/api/'), 'https://api.sprinthive.app/api');
  });
});

describe('resolveSocketUrl', () => {
  it('strips /api suffix from VITE_API_URL', () => {
    assert.equal(resolveSocketUrl('https://api.sprinthive.app/api', true), 'https://api.sprinthive.app');
    assert.equal(resolveSocketUrl('https://api.sprinthive.app/', true), 'https://api.sprinthive.app');
  });

  it('falls back to localhost:5000 in development when unset', () => {
    assert.equal(resolveSocketUrl('', false), 'http://localhost:5000');
  });
});
