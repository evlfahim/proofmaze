import { test, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, move, submitProof, doorAt, solutionPath, serializeGame, deserializeGame, doorSecret, doorLeaves, doorHint,
} from '../src/core/game.js';
import { signHmacChallenge, generateMerkleProof } from '../src/core/proofs.js';

test('createGame is deterministic and has doors on the solution path', () => {
  const a = createGame('seed-1', 9, 9, 3);
  const b = createGame('seed-1', 9, 9, 3);
  assert.deepEqual(a.maze.cells, b.maze.cells);
  assert.equal(a.doors.length, 3);
  const path = solutionPath(a.maze, a.start, a.goal);
  for (const d of a.doors) {
    assert.ok(path.some((p) => p.x === d.x && p.y === d.y));
  }
});

test('move blocks at walls and bounds', () => {
  const g = createGame('seed-2', 5, 5, 0);
  const r = move(g, 'north');
  assert.equal(r.outcome.type, 'blocked');
});

test('locked door blocks movement and submitProof unlocks on valid proof', () => {
  const g = createGame('seed-3', 9, 9, 2);
  const door = g.doors[0]!;
  // find a path to the door via solution path
  const path = solutionPath(g.maze, g.start, g.goal);
  const doorIdx = path.findIndex((p) => p.x === door.x && p.y === door.y);
  assert.ok(doorIdx > 0);
  // walk to the cell before the door
  let cur = g;
  for (let i = 0; i < doorIdx; i++) {
    const from = path[i]!, to = path[i + 1]!;
    const dir = to.x > from.x ? 'east' : to.x < from.x ? 'west' : to.y > from.y ? 'south' : 'north';
    const r = move(cur, dir as any);
    if (r.outcome.type === 'door-locked') break;
    cur = r.state;
  }
  const r = move(cur, (() => {
    const from = cur.position, to = path[doorIdx]!;
    return to.x > from.x ? 'east' : to.x < from.x ? 'west' : to.y > from.y ? 'south' : 'north';
  })() as any);
  assert.equal(r.outcome.type, 'door-locked');
  // correct proof: recompute secret from seed
  const idx = Number(door.id.split('-')[1]);
  const secret = `seed-3:door:${idx}`;
  let proof: any;
  if (door.challenge.kind === 'hash') proof = secret;
  else if (door.challenge.kind === 'hmac') proof = signHmacChallenge(door.challenge as any, secret);
  else {
    const leaves = [`seed-3:door:${idx}:leaf:0`, `seed-3:door:${idx}:leaf:1`, `seed-3:door:${idx}:leaf:2`, `seed-3:door:${idx}:leaf:3`];
    proof = generateMerkleProof(leaves, door.challenge.index);
  }
  const bad = submitProof(r.state, door.id, 'definitely-wrong');
  assert.equal(bad.entry.ok, false);
  const good = submitProof(r.state, door.id, proof);
  assert.equal(good.entry.ok, true);
  assert.equal(good.state.doors.find((d) => d.id === door.id)!.locked, false);
  assert.ok(good.state.artifacts.includes(door.artifact));
});

test('win condition when reaching goal', () => {
  const g = createGame('seed-4', 5, 5, 0);
  const path = solutionPath(g.maze, g.start, g.goal);
  let cur = g;
  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i]!, to = path[i + 1]!;
    const dir = to.x > from.x ? 'east' : to.x < from.x ? 'west' : to.y > from.y ? 'south' : 'north';
    const r = move(cur, dir as any);
    cur = r.state;
  }
  assert.equal(cur.status, 'won');
});

test('serialize/deserialize round-trips', () => {
  const g = createGame('seed-5', 7, 7, 2);
  const restored = deserializeGame(serializeGame(g));
  assert.equal(restored.doors.length, 2);
  assert.equal(restored.position.x, 0);
});

describe('door secret/hint helpers', () => {
  it('doorSecret matches the scheme used by doorChallenge', () => {
    assert.equal(doorSecret('s', 2), 's:door:2');
  });
  it('doorLeaves derives leaves from doorSecret', () => {
    assert.deepEqual(doorLeaves('s', 1, 3), ['s:door:1:leaf:0', 's:door:1:leaf:1', 's:door:1:leaf:2']);
  });
  it('doorHint returns preimage/key/leaves hints', () => {
    assert.match(doorHint('s', 0, 'hash'), /s:door:0/);
    assert.match(doorHint('s', 0, 'hmac'), /s:door:0/);
    assert.match(doorHint('s', 0, 'merkle', 2), /s:door:0:leaf:1/);
  });
});
