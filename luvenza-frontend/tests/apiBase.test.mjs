import test from 'node:test';
import assert from 'node:assert/strict';
import { apiBaseUrl } from '../src/services/apiBase.mjs';

test('hosted and local settings generate exactly one API prefix', () => {
  assert.equal(apiBaseUrl('https://luvenza-api.onrender.com'), 'https://luvenza-api.onrender.com/api');
  assert.equal(apiBaseUrl('https://luvenza-api.onrender.com/api'), 'https://luvenza-api.onrender.com/api');
  assert.equal(apiBaseUrl('https://luvenza-api.onrender.com/api/api/'), 'https://luvenza-api.onrender.com/api');
  assert.equal(apiBaseUrl('http://localhost:5000/api'), 'http://localhost:5000/api');
});

test('API base rejects unsafe schemes and query fragments', () => {
  assert.throws(() => apiBaseUrl('javascript:alert(1)'));
  assert.throws(() => apiBaseUrl('https://example.com/api?token=bad'));
});
