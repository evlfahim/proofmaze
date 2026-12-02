import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrefs, resolvePrefs, togglePref, DEFAULT_PREFS } from '../src/ui/a11y.js';

test('parsePrefs handles null/garbage', () => {
  assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('not json'), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs('{"highContrast":true}'), { highContrast: true, reducedMotion: null });
  assert.deepEqual(parsePrefs('{"highContrast":false,"reducedMotion":true}'), { highContrast: false, reducedMotion: true });
});

test('resolvePrefs: stored value wins over media query', () => {
  // explicit true beats media false
  assert.deepEqual(
    resolvePrefs({ highContrast: true, reducedMotion: false }, { highContrast: false, reducedMotion: true }),
    { highContrast: true, reducedMotion: false },
  );
  // explicit false beats media true
  assert.deepEqual(
    resolvePrefs({ highContrast: false, reducedMotion: false }, { highContrast: true, reducedMotion: true }),
    { highContrast: false, reducedMotion: false },
  );
  // unset falls back to media
  assert.deepEqual(
    resolvePrefs({ highContrast: null, reducedMotion: null }, { highContrast: true, reducedMotion: false }),
    { highContrast: true, reducedMotion: false },
  );
});

test('togglePref flips to opposite of effective value', () => {
  const p = togglePref({ highContrast: null, reducedMotion: null }, 'highContrast', { highContrast: false, reducedMotion: false });
  assert.equal(p.highContrast, true);
  const q = togglePref({ highContrast: true, reducedMotion: null }, 'highContrast', { highContrast: true, reducedMotion: false });
  assert.equal(q.highContrast, false);
});
