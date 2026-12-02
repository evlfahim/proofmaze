import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, move, serializeGame } from '../src/core/game.js';
import { saveGame, loadGame, clearSave, saveKey } from '../src/core/save.js';

function memStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    _map: m,
  };
}

test('save/load round-trips game state', () => {
  const s = memStorage();
  const g = createGame('save-seed', 9, 9, 2);
  saveGame(g, s, 'save-seed');
  const loaded = loadGame(s, 'save-seed');
  assert.ok(loaded);
  assert.equal(loaded!.moves, g.moves);
  assert.deepEqual(loaded!.maze.cells, g.maze.cells);
  assert.equal(loaded!.doors.length, g.doors.length);
});

test('load returns null for missing or corrupt save', () => {
  const s = memStorage();
  assert.equal(loadGame(s, 'nope'), null);
  s.setItem(saveKey('bad'), 'not json');
  assert.equal(loadGame(s, 'bad'), null);
});

test('clearSave removes the entry', () => {
  const s = memStorage();
  saveGame(createGame('c', 9, 9, 1), s, 'c');
  clearSave(s, 'c');
  assert.equal(loadGame(s, 'c'), null);
});

test('save key is seed-scoped', () => {
  assert.notEqual(saveKey('a'), saveKey('b'));
});
