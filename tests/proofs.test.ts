import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sha256Hex, hmacSha256Hex, hmacSha256Bytes, bytesToHex, utf8,
  buildMerkleTree, merkleRoot, generateMerkleProof, verifyMerkleProof,
  createHashChallenge, createHashChallengeFromTarget, createHmacChallenge, signHmacChallenge,
  createMerkleChallenge, verifyProof,
  type Challenge,
} from '../src/core/proofs.js';
import * as core from '../src/core/index.js';

// ---------- primitives ----------

test('sha256Hex known vectors', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  // two-block message (56 bytes forces a second padding block)
  assert.equal(
    sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  );
});

test('hmacSha256 RFC 4231 vectors', () => {
  // test case 1
  assert.equal(
    bytesToHex(hmacSha256Bytes(new Uint8Array(20).fill(0x0b), utf8('Hi There'))),
    'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7',
  );
  // test case 2
  assert.equal(
    hmacSha256Hex('Jefe', 'what do ya want for nothing?'),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
  );
  // test case 6: key longer than block size is hashed first
  assert.equal(
    bytesToHex(hmacSha256Bytes(
      new Uint8Array(131).fill(0xaa),
      utf8('Test Using Larger Than Block-Size Key - Hash Key First'),
    )),
    '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
  );
});

// ---------- hash preimage ----------

test('hash challenge: valid preimage accepted', () => {
  const ch = createHashChallenge('hunter2', 'a classic password');
  assert.equal(ch.target, sha256Hex('hunter2'));
  assert.equal(ch.hint, 'a classic password');
  const r = verifyProof(ch, 'hunter2');
  assert.equal(r.ok, true);
  assert.match(r.reason, /matches/);
});

test('hash challenge: invalid preimages rejected', () => {
  const ch = createHashChallenge('hunter2');
  assert.equal(verifyProof(ch, 'hunter3').ok, false);
  assert.equal(verifyProof(ch, 'Hunter2').ok, false);
  assert.equal(verifyProof(ch, '').ok, false);
  assert.equal(verifyProof(ch, 42).ok, false);
  assert.equal(verifyProof(ch, null).ok, false);
  // submitting the target digest itself is not a preimage
  assert.equal(verifyProof(ch, ch.target).ok, false);
});

test('hash challenge from target accepts uppercase digest and rejects bad targets', () => {
  const ch = createHashChallengeFromTarget(sha256Hex('door-7').toUpperCase());
  assert.equal(verifyProof(ch, 'door-7').ok, true);
  assert.throws(() => createHashChallengeFromTarget('not-a-digest'));
});

// ---------- HMAC signature ----------

test('hmac challenge does not leak key or signature', () => {
  const ch = createHmacChallenge('open door 3', 'secret-key');
  const json = JSON.stringify(ch);
  assert.ok(!json.includes('secret-key'));
  assert.ok(!json.includes(hmacSha256Hex('secret-key', 'open door 3')));
});

test('hmac challenge: valid signature accepted', () => {
  const ch = createHmacChallenge('open door 3', 'secret-key');
  const proof = signHmacChallenge(ch, 'secret-key');
  assert.equal(proof.signature, hmacSha256Hex('secret-key', 'open door 3'));
  assert.deepEqual(verifyProof(ch, proof), { ok: true, reason: 'signature valid' });
  // uppercase hex signature is accepted too
  assert.equal(verifyProof(ch, { ...proof, signature: proof.signature.toUpperCase() }).ok, true);
});

test('hmac challenge: invalid proofs rejected', () => {
  const ch = createHmacChallenge('open door 3', 'secret-key');
  const good = signHmacChallenge(ch, 'secret-key');

  // wrong key (fails commitment even with a self-consistent signature)
  const wrongKey = signHmacChallenge(ch, 'other-key');
  assert.equal(verifyProof(ch, wrongKey).ok, false);
  assert.match(verifyProof(ch, wrongKey).reason, /commitment/);

  // right key, signature over a different message
  const otherMsg = { key: 'secret-key', signature: hmacSha256Hex('secret-key', 'open door 4') };
  assert.equal(verifyProof(ch, otherMsg).ok, false);
  assert.match(verifyProof(ch, otherMsg).reason, /mismatch/);

  // tampered signature
  const flipped = (good.signature[0] === '0' ? '1' : '0') + good.signature.slice(1);
  assert.equal(verifyProof(ch, { ...good, signature: flipped }).ok, false);

  // malformed shapes
  assert.equal(verifyProof(ch, good.signature).ok, false);
  assert.equal(verifyProof(ch, { key: 'secret-key' }).ok, false);
  assert.equal(verifyProof(ch, { key: 'secret-key', signature: 'deadbeef' }).ok, false);
  assert.equal(verifyProof(ch, { key: '', signature: good.signature }).ok, false);
  assert.equal(verifyProof(ch, null).ok, false);
  assert.equal(verifyProof(ch, []).ok, false);
});

test('hmac challenge rejects empty key at creation', () => {
  assert.throws(() => createHmacChallenge('msg', ''));
});

// ---------- Merkle proof ----------

test('merkle root is deterministic and order-sensitive', () => {
  const leaves = ['leaf-a', 'leaf-b', 'leaf-c', 'leaf-d', 'leaf-e'];
  const root = merkleRoot(leaves);
  assert.equal(root, merkleRoot([...leaves]));
  assert.equal(root, buildMerkleTree(leaves)[0]);
  assert.equal(buildMerkleTree(leaves).length, 1);
  assert.match(root, /^[0-9a-f]{64}$/);
  assert.notEqual(root, merkleRoot(['leaf-b', 'leaf-a', 'leaf-c', 'leaf-d', 'leaf-e']));
  assert.throws(() => merkleRoot([]));
});

test('merkle proofs verify for every leaf across tree sizes', () => {
  for (let n = 1; n <= 9; n++) {
    const leaves = Array.from({ length: n }, (_, i) => `leaf-${i}`);
    const root = merkleRoot(leaves);
    for (let i = 0; i < n; i++) {
      const proof = generateMerkleProof(leaves, i);
      assert.equal(verifyMerkleProof(leaves[i]!, i, proof, root), true, `n=${n} i=${i}`);
    }
  }
});

test('merkle proof rejects wrong leaf, wrong index, wrong root, bad path', () => {
  const leaves = ['a', 'b', 'c', 'd'];
  const root = merkleRoot(leaves);
  const proof = generateMerkleProof(leaves, 0);
  assert.equal(verifyMerkleProof('WRONG', 0, proof, root), false);
  assert.equal(verifyMerkleProof('a', 1, proof, root), false);
  assert.equal(verifyMerkleProof('a', 0, proof, merkleRoot(['a', 'b', 'c', 'e'])), false);
  assert.equal(verifyMerkleProof('a', 0, proof.slice(0, 1), root), false); // truncated
  assert.equal(verifyMerkleProof('a', 0, [...proof, proof[0]!], root), false); // extended
  assert.equal(verifyMerkleProof('a', -1, proof, root), false);
});

test('merkle proof cannot be replayed with flipped positions', () => {
  const leaves = ['a', 'b', 'c', 'd'];
  const root = merkleRoot(leaves);
  const proof = generateMerkleProof(leaves, 1);
  const flipped = proof.map((n) => ({ ...n, position: n.position === 'left' ? 'right' as const : 'left' as const }));
  assert.equal(verifyMerkleProof('b', 1, flipped, root), false);
});

test('internal node cannot be passed off as a leaf', () => {
  const leaves = ['a', 'b', 'c', 'd'];
  const root = merkleRoot(leaves);
  const proof = generateMerkleProof(leaves, 0);
  // level-1 node over (a, b) presented as a leaf with the remaining path
  const upper = proof.slice(1);
  const fakeLeaf = sha256Hex('leaf:a') + sha256Hex('leaf:b');
  assert.equal(verifyMerkleProof(fakeLeaf, 0, upper, root), false);
});

test('generateMerkleProof / createMerkleChallenge out of range throws', () => {
  assert.throws(() => generateMerkleProof(['a'], 5));
  assert.throws(() => generateMerkleProof(['a', 'b'], -1));
  assert.throws(() => generateMerkleProof(['a', 'b'], 0.5));
  assert.throws(() => createMerkleChallenge(['a', 'b'], 2));
});

test('merkle challenge: valid proof accepted', () => {
  const leaves = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
  const ch = createMerkleChallenge(leaves, 2, 'third artifact');
  assert.equal(ch.leaf, 'gamma');
  assert.equal(ch.root, merkleRoot(leaves));
  assert.deepEqual(verifyProof(ch, generateMerkleProof(leaves, 2)), { ok: true, reason: 'merkle proof valid' });
});

test('merkle challenge: invalid proofs rejected', () => {
  const leaves = ['alpha', 'beta', 'gamma', 'delta'];
  const ch = createMerkleChallenge(leaves, 2);
  const proof = generateMerkleProof(leaves, 2);
  const bad = proof.map((n) => ({ ...n, hash: sha256Hex('wrong') }));
  assert.equal(verifyProof(ch, bad).ok, false);
  assert.equal(verifyProof(ch, generateMerkleProof(leaves, 1)).ok, false);
  assert.equal(verifyProof(ch, []).ok, false);
  assert.equal(verifyProof(ch, 'not-an-array').ok, false);
  assert.equal(verifyProof(ch, [{ hash: 123, position: 'left' }]).ok, false);
  assert.equal(verifyProof(ch, [{ hash: proof[0]!.hash, position: 'up' }]).ok, false);
  assert.equal(verifyProof(ch, [{ hash: 'zz', position: 'left' }]).ok, false);
  assert.equal(verifyProof(ch, [null]).ok, false);
});

// ---------- dispatcher ----------

test('verifyProof never throws on garbage and rejects unknown kinds', () => {
  const challenges: Challenge[] = [
    createHashChallenge('x'),
    createHmacChallenge('m', 'k'),
    createMerkleChallenge(['a', 'b'], 0),
  ];
  const garbage: unknown[] = [undefined, null, 0, '', 'x', [], {}, [1, 2], { key: 1 }];
  for (const ch of challenges) {
    for (const g of garbage) {
      assert.doesNotThrow(() => verifyProof(ch, g));
    }
  }
  const unknown = { kind: 'zk' } as unknown as Challenge;
  assert.equal(verifyProof(unknown, 'x').ok, false);
});

test('proof API is re-exported from core index', () => {
  assert.equal(typeof core.verifyProof, 'function');
  assert.equal(typeof core.createHashChallenge, 'function');
  assert.equal(typeof core.createHmacChallenge, 'function');
  assert.equal(typeof core.createMerkleChallenge, 'function');
});
