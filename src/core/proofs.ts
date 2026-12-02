// Proof challenge types: hash preimage, HMAC signature, Merkle proof.
// Dependency-free: pure-JS SHA-256 / HMAC-SHA256 / Merkle tree.

// ---------- SHA-256 ----------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0ab5, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number { return ((x >>> n) | (x << (32 - n))) >>> 0; }

export function sha256Hex(data: string): string {
  const bytes = new TextEncoder().encode(data);
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array((Math.ceil((bytes.length + 9) / 64) * 64));
  withPad.set(bytes);
  withPad[bytes.length] = 0x80;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 4, bitLen >>> 0, false);
  dv.setUint32(withPad.length - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

  for (let off = 0; off < withPad.length; off += 64) {
    const w = new Uint32Array(64);
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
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
  const out = [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
  return out;
}

// ---------- HMAC-SHA256 ----------
export function hmacSha256Hex(key: string, message: string): string {
  const enc = new TextEncoder();
  const keyBytes = enc.encode(key);
  const blockSize = 64;
  let k = keyBytes;
  if (k.length > blockSize) {
    k = new TextEncoder().encode(sha256Hex(key)); // hex string as bytes (deterministic, simple)
    // simpler: hash raw bytes
    const raw = new Uint8Array(32);
    const hex = sha256Hex(key);
    for (let i = 0; i < 32; i++) raw[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    k = raw;
  }
  const pad = new Uint8Array(blockSize);
  pad.set(k.slice(0, blockSize));
  const ipad = new Uint8Array(blockSize);
  const opad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) { ipad[i] = pad[i]! ^ 0x36; opad[i] = pad[i]! ^ 0x5c; }
  const msg = enc.encode(message);
  const inner = new Uint8Array(blockSize + msg.length);
  inner.set(ipad); inner.set(msg, blockSize);
  const innerHex = sha256HexBytes(inner);
  const outer = new Uint8Array(blockSize + 32);
  outer.set(opad);
  const innerBytes = hexToBytes(innerHex);
  outer.set(innerBytes, blockSize);
  return sha256HexBytes(outer);
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function sha256HexBytes(bytes: Uint8Array): string {
  // reuse sha256Hex by encoding bytes directly
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array((Math.ceil((bytes.length + 9) / 64) * 64));
  withPad.set(bytes);
  withPad[bytes.length] = 0x80;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 4, bitLen >>> 0, false);
  dv.setUint32(withPad.length - 8, Math.floor(bitLen / 0x100000000), false);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  for (let off = 0; off < withPad.length; off += 64) {
    const w = new Uint32Array(64);
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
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
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
}

// ---------- Merkle tree ----------
export interface MerkleNode { hash: string; position: 'left' | 'right' }

export function buildMerkleTree(leaves: string[]): string[] {
  if (leaves.length === 0) throw new Error('merkle tree needs at least one leaf');
  let level = leaves.map((l) => sha256Hex(l));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left; // duplicate odd leaf
      next.push(sha256Hex(left + right));
    }
    level = next;
  }
  return level;
}

export function merkleRoot(leaves: string[]): string {
  return buildMerkleTree(leaves)[0]!;
}

export function generateMerkleProof(leaves: string[], index: number): MerkleNode[] {
  if (index < 0 || index >= leaves.length) throw new Error('index out of range');
  let level = leaves.map((l) => sha256Hex(l));
  let idx = index;
  const proof: MerkleNode[] = [];
  while (level.length > 1) {
    const siblingIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
    const sibling = level[siblingIdx] ?? level[idx]!;
    proof.push({ hash: sibling, position: idx % 2 === 0 ? 'right' : 'left' });
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left;
      next.push(sha256Hex(left + right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return proof;
}

export function verifyMerkleProof(leaf: string, index: number, proof: MerkleNode[], root: string): boolean {
  let hash = sha256Hex(leaf);
  let idx = index;
  for (const node of proof) {
    hash = node.position === 'right' ? sha256Hex(hash + node.hash) : sha256Hex(node.hash + hash);
    idx = Math.floor(idx / 2);
  }
  return hash === root;
}

// ---------- Challenges ----------
export type Challenge =
  | { kind: 'hash'; target: string; hint?: string }
  | { kind: 'hmac'; message: string; key: string; signature: string; hint?: string }
  | { kind: 'merkle'; leaf: string; index: number; root: string; hint?: string };

export interface ProofResult { ok: boolean; reason: string }

export function createHashChallenge(target: string, hint?: string): Challenge {
  return { kind: 'hash', target, hint };
}

export function createHmacChallenge(message: string, key: string, hint?: string): Challenge {
  return { kind: 'hmac', message, key, signature: hmacSha256Hex(key, message), hint };
}

export function createMerkleChallenge(leaves: string[], index: number, hint?: string): Challenge {
  if (index < 0 || index >= leaves.length) throw new Error('index out of range');
  return { kind: 'merkle', leaf: leaves[index]!, index, root: merkleRoot(leaves), hint };
}

export function verifyProof(challenge: Challenge, proof: unknown): ProofResult {
  switch (challenge.kind) {
    case 'hash': {
      if (typeof proof !== 'string' || proof.length === 0) return { ok: false, reason: 'proof must be a non-empty string' };
      const digest = sha256Hex(proof);
      return digest === challenge.target
        ? { ok: true, reason: 'hash preimage matches target' }
        : { ok: false, reason: 'hash mismatch' };
    }
    case 'hmac': {
      if (typeof proof !== 'string' || proof.length === 0) return { ok: false, reason: 'proof must be a signature string' };
      const expected = hmacSha256Hex(challenge.key, challenge.message);
      return proof === expected
        ? { ok: true, reason: 'signature valid' }
        : { ok: false, reason: 'signature mismatch' };
    }
    case 'merkle': {
      if (!Array.isArray(proof)) return { ok: false, reason: 'proof must be an array of MerkleNodes' };
      for (const n of proof) {
        if (typeof n !== 'object' || n === null) return { ok: false, reason: 'invalid MerkleNode' };
        const node = n as MerkleNode;
        if (typeof node.hash !== 'string' || (node.position !== 'left' && node.position !== 'right')) {
          return { ok: false, reason: 'invalid MerkleNode shape' };
        }
      }
      const ok = verifyMerkleProof(challenge.leaf, challenge.index, proof as MerkleNode[], challenge.root);
      return ok ? { ok: true, reason: 'merkle proof valid' } : { ok: false, reason: 'merkle proof invalid' };
    }
  }
}
