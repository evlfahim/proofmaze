import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createVerificationLog, verifyAndLog, logAccepts, logRejects, clearLog,
  serializeLog, deserializeLog,
} from '../src/core/verifier.js';
import {
  createHashChallenge, createHmacChallenge, signHmacChallenge,
  createMerkleChallenge, generateMerkleProof,
} from '../src/core/proofs.js';

test('verifyAndLog records accept and reject entries', () => {
  const log = createVerificationLog();
  const ch = createHashChallenge('hunter2');
  const ok = verifyAndLog(log, ch, 'hunter2', 1000);
  const bad = verifyAndLog(log, ch, 'wrong', 1001);
  assert.equal(ok.ok, true);
  assert.equal(bad.ok, false);
  assert.equal(log.entries.length, 2);
  assert.equal(log.entries[0]!.id, 1);
  assert.equal(log.entries[1]!.id, 2);
  assert.equal(log.entries[0]!.timestamp, 1000);
  assert.equal(logAccepts(log).length, 1);
  assert.equal(logRejects(log).length, 1);
});

test('verifyAndLog never throws on garbage input', () => {
  const log = createVerificationLog();
  const entry = verifyAndLog(log, { kind: 'hash', target: 'zz' } as never, null);
  assert.equal(entry.ok, false);
  assert.equal(log.entries.length, 1);
});

test('log is serializable and deserializable', () => {
  const log = createVerificationLog();
  verifyAndLog(log, createHashChallenge('s'), 's', 5);
  verifyAndLog(log, createHmacChallenge('m', 'k'), signHmacChallenge(createHmacChallenge('m', 'k'), 'k'), 6);
  const restored = deserializeLog(serializeLog(log));
  assert.equal(restored.entries.length, 2);
  assert.equal(restored.nextId, log.nextId);
  const next = verifyAndLog(restored, createHashChallenge('s'), 's');
  assert.equal(next.id, 3);
});

test('clearLog empties entries but keeps id sequence', () => {
  const log = createVerificationLog();
  verifyAndLog(log, createHashChallenge('s'), 's');
  clearLog(log);
  assert.equal(log.entries.length, 0);
  const e = verifyAndLog(log, createHashChallenge('s'), 's');
  assert.equal(e.id, 2);
});

test('merkle challenge summary and entry kind', () => {
  const leaves = ['a', 'b', 'c', 'd'];
  const ch = createMerkleChallenge(leaves, 2);
  const log = createVerificationLog();
  const proof = generateMerkleProof(leaves, 2);
  const e = verifyAndLog(log, ch, proof);
  assert.equal(e.kind, 'merkle');
  assert.equal(e.ok, true);
  assert.match(e.challengeSummary, /merkle leaf #2/);
});
