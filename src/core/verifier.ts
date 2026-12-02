// Verifier + verification log model.
// Wraps verifyProof and records an ordered, inspectable log of every check.
// Deterministic: timestamps are injected (or omitted) so tests and replays are stable.

import { verifyProof, type Challenge, type ProofResult } from './proofs.js';

export interface VerificationEntry {
  id: number;
  kind: Challenge['kind'] | 'unknown';
  ok: boolean;
  reason: string;
  /** Short, non-secret summary of the challenge (never the proof itself). */
  challengeSummary: string;
  timestamp?: number;
}

export interface VerificationLog {
  entries: VerificationEntry[];
  nextId: number;
}

export function createVerificationLog(): VerificationLog {
  return { entries: [], nextId: 1 };
}

function summarize(challenge: Challenge): string {
  switch (challenge.kind) {
    case 'hash': return `hash target ${challenge.target.slice(0, 12)}…`;
    case 'hmac': return `hmac message "${challenge.message.slice(0, 24)}"`;
    case 'merkle': return `merkle leaf #${challenge.index}`;
    default: return 'unknown challenge';
  }
}

/** Verify a proof and append the outcome to the log. Never throws. */
export function verifyAndLog(
  log: VerificationLog,
  challenge: Challenge,
  proof: unknown,
  timestamp?: number,
): VerificationEntry {
  let result: ProofResult;
  try {
    result = verifyProof(challenge, proof);
  } catch {
    result = { ok: false, reason: 'verifier error' };
  }
  const entry: VerificationEntry = {
    id: log.nextId++,
    kind: (challenge && typeof challenge === 'object' && 'kind' in challenge)
      ? (challenge.kind as VerificationEntry['kind'])
      : 'unknown',
    ok: result.ok === true,
    reason: typeof result.reason === 'string' ? result.reason : 'unknown reason',
    challengeSummary: summarize(challenge),
    ...(timestamp === undefined ? {} : { timestamp }),
  };
  log.entries.push(entry);
  return entry;
}

export function logAccepts(log: VerificationLog): VerificationEntry[] {
  return log.entries.filter((e) => e.ok);
}

export function logRejects(log: VerificationLog): VerificationEntry[] {
  return log.entries.filter((e) => !e.ok);
}

export function clearLog(log: VerificationLog): void {
  log.entries.length = 0;
}

export function serializeLog(log: VerificationLog): string {
  return JSON.stringify({ entries: log.entries, nextId: log.nextId });
}

export function deserializeLog(json: string): VerificationLog {
  const raw = JSON.parse(json) as Partial<VerificationLog>;
  if (!raw || !Array.isArray(raw.entries)) throw new Error('invalid verification log');
  const entries = raw.entries.filter((e): e is VerificationEntry =>
    !!e && typeof e === 'object' && typeof e.id === 'number' && typeof e.ok === 'boolean' && typeof e.reason === 'string',
  );
  const nextId = typeof raw.nextId === 'number' && raw.nextId > 0
    ? raw.nextId
    : entries.reduce((m, e) => Math.max(m, e.id), 0) + 1;
  return { entries, nextId };
}
