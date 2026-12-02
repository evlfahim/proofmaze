import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sha256Hex, hmacSha256Hex, buildMerkleTree, merkleRoot, generateMerkleProof,
  verifyMerkleProof, createHashChallenge, createHmacChallenge, createMerkleChallenge,
  verifyProof,
} from '../src/core/proofs.js';

test('sha256Hex known vector', () => {
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('hmacSha256Hex known vector', () => {
  // RFC 4231 test case 1
  const key = 'Jefe';
  const msg = 'what do ya want for nothing?';
  assert.equal(
    hmacSha256Hex(key, msg),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843'
  );
});

test('hash challenge: valid and invalid preimage', () => {
  const target = sha256Hex('hunter2');
  const ch = createHashChallenge(target);
  assert.equal(verifyProof(ch, 'hunter2').ok, true);
  assert.equal(verifyProof(ch, 'hunter3').ok, false);
  assert.equal(verifyProof(ch, '').ok, false);
  assert.equal(verifyProof(ch, 42).ok, false);
});

test('hmac challenge: valid and invalid signature', () => {
  const ch = createHmacChallenge('message', 'secret-key');
  assert.equal(verifyProof(ch, ch.kind === 'hmac' ? ch.signature : '').ok, true);
  assert.equal(verifyProof(ch, 'deadbeef').ok, false);
  assert.equal(verifyProof(ch, '').ok, false);
});

test('merkle tree: root deterministic and proof verifies', () => {
  const leaves = ['leaf-a', 'leaf-b', 'leaf-c', 'leaf-d', 'leaf-e'];
  const root = merkleRoot(leaves);
  assert.equal(root, buildMerkleTree(leaves)[0]);
  for (let i = 0; i < leaves.length; i++) {
    const proof = generateMerkleProof(leaves, i);
    assert.equal(verifyMerkleProof(leaves[i]!, i, proof, root), true, `proof for leaf ${i}`);
  }
});

test('merkle challenge: valid and invalid proof', () => {
  const leaves = ['alpha', 'beta', 'gamma', 'delta'];
  const ch = createMerkleChallenge(leaves, 2);
  const proof = generateMerkleProof(leaves, 2);
  assert.equal(verifyProof(ch, proof).ok, true);
  const bad = proof.map((n) => ({ ...n, hash: sha256Hex('wrong') }));
  assert.equal(verifyProof(ch, bad).ok, false);
  assert.equal(verifyProof(ch, 'not-an-array').ok, false);
  assert.equal(verifyProof(ch, [{ hash: 123, position: 'left' }]).ok, false);
});

test('merkle proof rejects wrong leaf', () => {
  const leaves = ['a', 'b', 'c', 'd'];
  const root = merkleRoot(leaves);
  const proof = generateMerkleProof(leaves, 0);
  assert.equal(verifyMerkleProof('WRONG', 0, proof, root), false);
});

test('generateMerkleProof out of range throws', () => {
  assert.throws(() => generateMerkleProof(['a'], 5));
});
