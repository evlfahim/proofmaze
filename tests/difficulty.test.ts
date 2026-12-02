import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameWithDifficulty, submitCapstone, capstoneProofFor,
  difficultyConfig, DIFFICULTY_ORDER, isDifficulty,
} from '../src/core/index.js';

test('difficulty tiers configure maze size and door count', () => {
  for (const d of DIFFICULTY_ORDER) {
    const cfg = difficultyConfig(d);
    const g = createGameWithDifficulty('seed-d', d);
    assert.equal(g.maze.width, cfg.width);
    assert.equal(g.maze.height, cfg.height);
    assert.equal(g.doors.length, Math.min(cfg.doorCount, g.maze.width * g.maze.height - 2));
    assert.equal(g.difficulty, d);
  }
  assert.ok(isDifficulty('easy'));
  assert.ok(!isDifficulty('nope'));
});

test('capstone whole-maze proof verifies and grants artifact', () => {
  const g = createGameWithDifficulty('seed-cap', 'easy');
  assert.ok(g.capstone);
  assert.equal(g.capstone!.locked, true);
  const bad = submitCapstone(g, 'wrong');
  assert.equal(bad.entry.ok, false);
  const good = submitCapstone(g, capstoneProofFor(g));
  assert.equal(good.entry.ok, true);
  assert.equal(good.state.capstone!.locked, false);
  assert.ok(good.state.artifacts.includes('capstone-whole-maze'));
});

test('capstone proof is deterministic', () => {
  const a = createGameWithDifficulty('seed-det', 'medium');
  const b = createGameWithDifficulty('seed-det', 'medium');
  assert.equal(capstoneProofFor(a), capstoneProofFor(b));
});
