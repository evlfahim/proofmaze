// Proof challenge types: hash preimage, HMAC signature, Merkle proof.
// Dependency-free: pure-TS SHA-256 / HMAC-SHA256 / Merkle tree, synchronous and
// identical in Node and the browser.

// ---------- encoding helpers ----------
const encoder = new TextEncoder();

export function utf8(s: string): Uint8Array {
  return encoder.encode(s);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  if (!isHex(hex)) throw new Error('invalid hex string');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function isHex(s: string): boolean {
  return s.length % 2 === 0 && /^[0-9a-f]*$/i.test(s);
}

/** True when s is a 64-char lowercase/uppercase hex SHA-256 digest. */
export function isDigestHex(s: unknown): s is string {
  return typeof s === 'string' && s.length === 64 && isHex(s);
}

/** Compare two strings without early exit (avoids trivial timing leaks). */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ---------- SHA-256 ----------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0;
}

/** SHA-256 of raw bytes, returned as 32 raw bytes. */
export function sha256Bytes(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 4, bitLen >>> 0, false);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15]!, w2 = w[i - 2]!;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((x, i) => odv.setUint32(i * 4, x, false));
  return out;
}

/** SHA-256 of the UTF-8 encoding of a string, as lowercase hex. */
export function sha256Hex(data: string): string {
  return bytesToHex(sha256Bytes(utf8(data)));
}

// ---------- HMAC-SHA256 (RFC 2104) ----------
export function hmacSha256Bytes(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256Bytes(key) : key;
  const ipad = new Uint8Array(blockSize + message.length);
  const opad = new Uint8Array(blockSize + 32);
  for (let i = 0; i < blockSize; i++) {
    const kb = k[i] ?? 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(message, blockSize);
  opad.set(sha256Bytes(ipad), blockSize);
  return sha256Bytes(opad);
}

/** HMAC-SHA256 over UTF-8 key and message, as lowercase hex. */
export function hmacSha256Hex(key: string, message: string): string {
  return bytesToHex(hmacSha256Bytes(utf8(key), utf8(message)));
}

// ---------- Merkle tree ----------
// Domain-separated hashing: leaves and internal nodes use different prefixes so an
// internal node can never be passed off as a leaf (second-preimage protection).
// An odd node at the end of a level is paired with itself.

export interface MerkleNode {
  hash: string;
  /** Which side the sibling sits on relative to the running hash. */
  position: 'left' | 'right';
}

export function merkleLeafHash(leaf: string): string {
  return sha256Hex('leaf:' + leaf);
}

export function merkleNodeHash(left: string, right: string): string {
  return sha256Hex('node:' + left.toLowerCase() + right.toLowerCase());
}

/** All levels of the tree, from hashed leaves (index 0) up to the root level. */
export function buildMerkleLevels(leaves: string[]): string[][] {
  if (leaves.length === 0) throw new Error('merkle tree needs at least one leaf');
  const levels: string[][] = [leaves.map(merkleLeafHash)];
  let level = levels[0]!;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left;
      next.push(merkleNodeHash(left, right));
    }
    levels.push(next);
    level = next;
  }
  return levels;
}

/** The top level of the tree (a single-element array holding the root). */
export function buildMerkleTree(leaves: string[]): string[] {
  const levels = buildMerkleLevels(leaves);
  return levels[levels.length - 1]!;
}

export function merkleRoot(leaves: string[]): string {
  return buildMerkleTree(leaves)[0]!;
}

export function generateMerkleProof(leaves: string[], index: number): MerkleNode[] {
  if (!Number.isInteger(index) || index < 0 || index >= leaves.length) {
    throw new Error('index out of range');
  }
  const levels = buildMerkleLevels(leaves);
  const proof: MerkleNode[] = [];
  let idx = index;
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l]!;
    const isLeft = idx % 2 === 0;
    const sibling = isLeft ? (level[idx + 1] ?? level[idx]!) : level[idx - 1]!;
    proof.push({ hash: sibling, position: isLeft ? 'right' : 'left' });
    idx = Math.floor(idx / 2);
  }
  return proof;
}

/**
 * Verify a Merkle inclusion proof. Sibling positions must agree with the bits of
 * `index`, so a proof for one leaf position cannot be replayed at another.
 */
export function verifyMerkleProof(leaf: string, index: number, proof: MerkleNode[], root: string): boolean {
  if (!Number.isInteger(index) || index < 0) return false;
  let hash = merkleLeafHash(leaf);
  let idx = index;
  for (const node of proof) {
    if (!isDigestHex(node.hash)) return false;
    const expected = idx % 2 === 0 ? 'right' : 'left';
    if (node.position !== expected) return false;
    hash = expected === 'right' ? merkleNodeHash(hash, node.hash) : merkleNodeHash(node.hash, hash);
    idx = Math.floor(idx / 2);
  }
  // After consuming the path the index must be fully reduced (path length matches tree depth).
  if (idx !== 0) return false;
  return constantTimeEqual(hash, root.toLowerCase());
}

// ---------- Challenges ----------
// A challenge holds only public data; the proof the player submits is the secret part.
//  - hash:   target = sha256(secret);          proof = secret (string)
//  - hmac:   keyCommitment = sha256(key);      proof = { key, signature } where
//            signature = HMAC-SHA256(key, message)
//  - merkle: root of a leaf set + leaf/index;  proof = MerkleNode[] inclusion path

export interface HashChallenge {
  kind: 'hash';
  target: string;
  hint?: string;
}

export interface HmacChallenge {
  kind: 'hmac';
  message: string;
  keyCommitment: string;
  hint?: string;
}

export interface MerkleChallenge {
  kind: 'merkle';
  leaf: string;
  index: number;
  root: string;
  hint?: string;
}

export type Challenge = HashChallenge | HmacChallenge | MerkleChallenge;
export type ChallengeKind = Challenge['kind'];

export interface HmacProof {
  key: string;
  signature: string;
}

export interface ProofResult {
  ok: boolean;
  reason: string;
}

function withHint<T extends object>(base: T, hint?: string): T & { hint?: string } {
  return hint === undefined ? (base as T & { hint?: string }) : { ...base, hint };
}

/** Build a hash-preimage challenge from the secret preimage. */
export function createHashChallenge(secret: string, hint?: string): HashChallenge {
  return withHint({ kind: 'hash' as const, target: sha256Hex(secret) }, hint);
}

/** Build a hash-preimage challenge directly from a known target digest. */
export function createHashChallengeFromTarget(target: string, hint?: string): HashChallenge {
  if (!isDigestHex(target)) throw new Error('target must be a 64-char hex SHA-256 digest');
  return withHint({ kind: 'hash' as const, target: target.toLowerCase() }, hint);
}

/** Build an HMAC challenge: prove knowledge of `key` by signing `message` with it. */
export function createHmacChallenge(message: string, key: string, hint?: string): HmacChallenge {
  if (key.length === 0) throw new Error('hmac key must be non-empty');
  return withHint({ kind: 'hmac' as const, message, keyCommitment: sha256Hex(key) }, hint);
}

/** Produce the proof a player holding `key` would submit for an HMAC challenge. */
export function signHmacChallenge(challenge: HmacChallenge, key: string): HmacProof {
  return { key, signature: hmacSha256Hex(key, challenge.message) };
}

/** Build a Merkle inclusion challenge for leaves[index]. */
export function createMerkleChallenge(leaves: string[], index: number, hint?: string): MerkleChallenge {
  if (!Number.isInteger(index) || index < 0 || index >= leaves.length) {
    throw new Error('index out of range');
  }
  return withHint({ kind: 'merkle' as const, leaf: leaves[index]!, index, root: merkleRoot(leaves) }, hint);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function verifyHash(challenge: HashChallenge, proof: unknown): ProofResult {
  if (typeof proof !== 'string' || proof.length === 0) {
    return { ok: false, reason: 'proof must be a non-empty string' };
  }
  return constantTimeEqual(sha256Hex(proof), challenge.target.toLowerCase())
    ? { ok: true, reason: 'hash preimage matches target' }
    : { ok: false, reason: 'hash mismatch: sha256(proof) does not equal target' };
}

function verifyHmac(challenge: HmacChallenge, proof: unknown): ProofResult {
  if (!isRecord(proof) || typeof proof.key !== 'string' || typeof proof.signature !== 'string') {
    return { ok: false, reason: 'proof must be { key: string, signature: string }' };
  }
  if (proof.key.length === 0) return { ok: false, reason: 'key must be non-empty' };
  if (!isDigestHex(proof.signature)) {
    return { ok: false, reason: 'signature must be a 64-char hex HMAC-SHA256 tag' };
  }
  if (!constantTimeEqual(sha256Hex(proof.key), challenge.keyCommitment.toLowerCase())) {
    return { ok: false, reason: 'key does not match commitment' };
  }
  const expected = hmacSha256Hex(proof.key, challenge.message);
  return constantTimeEqual(proof.signature.toLowerCase(), expected)
    ? { ok: true, reason: 'signature valid' }
    : { ok: false, reason: 'signature mismatch' };
}

function verifyMerkle(challenge: MerkleChallenge, proof: unknown): ProofResult {
  if (!Array.isArray(proof)) return { ok: false, reason: 'proof must be an array of MerkleNodes' };
  for (const n of proof) {
    if (!isRecord(n) || !isDigestHex(n.hash) || (n.position !== 'left' && n.position !== 'right')) {
      return { ok: false, reason: 'invalid MerkleNode shape' };
    }
  }
  return verifyMerkleProof(challenge.leaf, challenge.index, proof as MerkleNode[], challenge.root)
    ? { ok: true, reason: 'merkle proof valid' }
    : { ok: false, reason: 'merkle proof does not lead to root' };
}

/** Check a submitted proof against a challenge. Never throws on malformed input. */
export function verifyProof(challenge: Challenge, proof: unknown): ProofResult {
  switch (challenge.kind) {
    case 'hash':
      return verifyHash(challenge, proof);
    case 'hmac':
      return verifyHmac(challenge, proof);
    case 'merkle':
      return verifyMerkle(challenge, proof);
    default: {
      const kind = (challenge as { kind?: unknown }).kind;
      return { ok: false, reason: `unknown challenge kind: ${String(kind)}` };
    }
  }
}
