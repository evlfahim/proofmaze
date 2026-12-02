import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMaze, reachableFrom, openNeighbors, hashSeed, mulberry32 } from '../src/core/maze.js';

test('deterministic: same seed gives identical maze', () => {
  const a = generateMaze('alpha', 12, 10);
  const b = generateMaze('alpha', 12, 10);
  assert.deepEqual(a, b);
});

test('different seeds give different mazes', () => {
  const a = generateMaze('alpha', 12, 10);
  const b = generateMaze('beta', 12, 10);
  assert.notDeepEqual(a.cells, b.cells);
});

test('connectivity: all cells reachable from (0,0)', () => {
  for (const seed of ['s1', 's2', 's3', 'proofmaze']) {
    const m = generateMaze(seed, 15, 15);
    const seen = reachableFrom(m, 0, 0);
    assert.ok(seen.every(Boolean), `seed ${seed}: not all cells reachable`);
  }
});

test('shared walls are consistent', () => {
  const m = generateMaze('walls', 9, 9);
  for (const c of m.cells) {
    if (c.x < m.width - 1) {
      const east = m.cells[c.y * m.width + c.x + 1]!;
      assert.equal(c.east, east.west, 'east/west wall mismatch');
    }
    if (c.y < m.height - 1) {
      const south = m.cells[(c.y + 1) * m.width + c.x]!;
      assert.equal(c.south, south.north, 'south/north wall mismatch');
    }
  }
});

test('openNeighbors matches wall flags', () => {
  const m = generateMaze('nb', 8, 8);
  for (const c of m.cells) {
    const nbs = openNeighbors(m, c.x, c.y);
    const dirs = new Set(nbs.map(n => n.dir));
    assert.equal(dirs.has('north'), !c.north && c.y > 0);
    assert.equal(dirs.has('south'), !c.south && c.y < m.height - 1);
    assert.equal(dirs.has('east'), !c.east && c.x < m.width - 1);
    assert.equal(dirs.has('west'), !c.west && c.x > 0);
  }
});

test('hashSeed and mulberry32 are stable', () => {
  assert.equal(hashSeed('proofmaze'), hashSeed('proofmaze'));
  const r1 = mulberry32(42); const r2 = mulberry32(42);
  for (let i = 0; i < 10; i++) assert.equal(r1(), r2());
});
