import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smoke, CORE_VERSION } from '../src/core/index.js';

test('core smoke test', () => {
  assert.equal(smoke(), 'proofmaze-core ok');
  assert.equal(typeof CORE_VERSION, 'string');
});
