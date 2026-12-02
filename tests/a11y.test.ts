import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrefs, resolvePrefs, togglePref, DEFAULT_PREFS } from '../src/ui/a11y.js';

test('parsePrefs handles null/garbage', () => {
  assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('not json'), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('{"highContrast":true}'), { highContrast: true, reducedMotion: false });
});

test('resolvePrefs merges stored and media (stored wins via OR)', () => {
  assert.deepEqual(resolvePrefs({ highContrast: true, reducedMotion: false }, { highContrast: false, reducedMotion: true }), { highContrast: true, reducedMotion: true });
  assert.deepEqual(resolvePrefs({ highContrast: false, reducedMotion: false }, { highContrast: false, reducedMotion: false }), { highContrast: false, reducedMotion: false });
});

test('togglePref flips a single key', () => {
  const p = togglePref({ highContrast: false, reducedMotion: false }, 'highContrast');
  assert.equal(p.highContrast, true);
  assert.equal(p.reducedMotion, false);
});
