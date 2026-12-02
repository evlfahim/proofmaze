// Game state machine: position, locked doors, collected artifacts, win condition.
// Framework-agnostic: no DOM, no timers. Deterministic from the maze seed.

import { generateMaze, cellIndex, openNeighbors, type Maze, type Neighbor } from './maze.js';
import {
  createHashChallenge, createHmacChallenge, createMerkleChallenge,
  sha256Hex, type Challenge,
} from './proofs.js';
import { createVerificationLog, verifyAndLog, type VerificationLog, type VerificationEntry } from './verifier.js';
import type { HashChallenge } from './proofs.js';
import { createCapstoneChallenge, capstoneProof } from './capstone.js';
import { difficultyConfig, type Difficulty } from './difficulty.js';
export type { Difficulty } from './difficulty.js';

export type Direction = 'north' | 'east' | 'south' | 'west';

export interface Point { x: number; y: number }

export interface Door {
  id: string;
  x: number;
  y: number;
  challenge: Challenge;
  artifact: string;
  locked: boolean;
}

export type GameStatus = 'playing' | 'won';

export interface GameState {
  maze: Maze;
  start: Point;
  goal: Point;
  position: Point;
  doors: Door[];
  artifacts: string[];
  log: VerificationLog;
  status: GameStatus;
  moves: number;
  difficulty?: Difficulty;
  capstone?: { challenge: HashChallenge; artifact: string; locked: boolean };
}

export type MoveOutcome =
  | { type: 'moved' }
  | { type: 'blocked' }
  | { type: 'door-locked'; door: Door }
  | { type: 'won' }
  | { type: 'invalid' };

const DIRS: Record<Direction, { dx: number; dy: number }> = {
  north: { dx: 0, dy: -1 },
  east: { dx: 1, dy: 0 },
  south: { dx: 0, dy: 1 },
  west: { dx: -1, dy: 0 },
};

/** BFS path from start to goal (inclusive). */
export function solutionPath(maze: Maze, start: Point, goal: Point): Point[] {
  const key = (x: number, y: number) => y * maze.width + x;
  const prev = new Map<number, number>();
  const seen = new Set<number>([key(start.x, start.y)]);
  const q: Point[] = [start];
  while (q.length > 0) {
    const cur = q.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const n of openNeighbors(maze, cur.x, cur.y)) {
      const k = key(n.x, n.y);
      if (!seen.has(k)) { seen.add(k); prev.set(k, key(cur.x, cur.y)); q.push({ x: n.x, y: n.y }); }
    }
  }
  const path: Point[] = [];
  let k = key(goal.x, goal.y);
  if (!seen.has(k)) return [start, goal];
  while (k !== key(start.x, start.y)) {
    const x = k % maze.width, y = Math.floor(k / maze.width);
    path.unshift({ x, y });
    const p = prev.get(k);
    if (p === undefined) break;
    k = p;
  }
  path.unshift(start);
  return path;
}

/** Shared door secret: `${seed}:door:${index}`. Single source of truth for UI hints/auto-fill. */
export function doorSecret(seed: string, index: number): string {
  return `${seed}:door:${index}`;
}

/** Shared merkle leaf list for a door. */
export function doorLeaves(seed: string, index: number, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${doorSecret(seed, index)}:leaf:${i}`);
}

/** Shared hint text for a door (hash/hmac secret, or merkle leaves). */
export function doorHint(seed: string, index: number, kind: 'hash' | 'hmac' | 'merkle', merkleLeaves = 4): string {
  const secret = doorSecret(seed, index);
  if (kind === 'hash') return `Hint: the preimage is "${secret}"`;
  if (kind === 'hmac') return `Hint: the key is "${secret}"`;
  const leaves = doorLeaves(seed, index, merkleLeaves);
  return `Hint: leaves are ${leaves.map((l) => `"${l}"`).join(', ')}`;
}

function doorChallenge(seed: string, index: number, merkleLeaves = 4): Challenge {
  const secret = doorSecret(seed, index);
  const kind = index % 3;
  if (kind === 0) return createHashChallenge(secret, 'hash preimage');
  if (kind === 1) return createHmacChallenge(`${secret}:message`, secret, 'hmac signature');
  const leaves = doorLeaves(seed, index, merkleLeaves);
  return createMerkleChallenge(leaves, index % leaves.length, 'merkle inclusion');
}

/** Create a fresh game. Doors are placed deterministically along the solution path. */
export function createGame(seed: string, width = 15, height = 15, doorCount = 3, merkleLeaves = 4): GameState {
  const maze = generateMaze(seed, width, height);
  const start = { x: 0, y: 0 };
  const goal = { x: width - 1, y: height - 1 };
  const path = solutionPath(maze, start, goal);
  const interior = path.slice(1, -1);
  const count = Math.min(doorCount, interior.length);
  const doors: Door[] = [];
  for (let i = 0; i < count; i++) {
    const pos = interior[Math.floor(((i + 1) * interior.length) / (count + 1))]!;
    const challenge = doorChallenge(seed, i, merkleLeaves);
    doors.push({
      id: `door-${i}`,
      x: pos.x,
      y: pos.y,
      challenge,
      artifact: `artifact-${i}`,
      locked: true,
    });
  }
  const capstone = {
    challenge: createCapstoneChallenge(maze),
    artifact: 'capstone-whole-maze',
    locked: true,
  };
  return {
    maze, start, goal,
    position: { ...start },
    doors,
    artifacts: [],
    log: createVerificationLog(),
    status: 'playing',
    moves: 0,
    capstone,
  };
}

/** Submit a proof for the capstone whole-maze challenge. */
export function submitCapstone(
  state: GameState,
  proof: unknown,
  timestamp?: number,
): { state: GameState; entry: VerificationEntry } {
  if (!state.capstone) return { state, entry: verifyAndLog(state.log, { kind: 'hash', target: sha256Hex('invalid') }, proof, timestamp) };
  if (!state.capstone.locked) {
    const log = { ...state.log, entries: [...state.log.entries] };
    const entry = verifyAndLog(log, state.capstone.challenge, proof, timestamp);
    return { state: { ...state, log }, entry };
  }
  const log = { ...state.log, entries: [...state.log.entries] };
  const entry = verifyAndLog(log, state.capstone.challenge, proof, timestamp);
  if (entry.ok) {
    const capstone = { ...state.capstone, locked: false };
    const artifacts = state.artifacts.includes(capstone.artifact) ? state.artifacts : [...state.artifacts, capstone.artifact];
    return { state: { ...state, capstone, artifacts, log }, entry };
  }
  return { state: { ...state, log }, entry };
}

/** The canonical proof string for the capstone challenge. */
export function capstoneProofFor(state: GameState): string {
  return capstoneProof(state.maze);
}

export function doorAt(state: GameState, x: number, y: number): Door | undefined {
  return state.doors.find((d) => d.x === x && d.y === y);
}

export function isGoal(state: GameState, x: number, y: number): boolean {
  return state.goal.x === x && state.goal.y === y;
}

/** Attempt to move in a direction. Locked doors block movement. */
export function move(state: GameState, dir: Direction): { state: GameState; outcome: MoveOutcome } {
  if (state.status !== 'playing') return { state, outcome: { type: 'invalid' } };
  const d = DIRS[dir];
  if (!d) return { state, outcome: { type: 'invalid' } };
  const nx = state.position.x + d.dx;
  const ny = state.position.y + d.dy;
  if (nx < 0 || ny < 0 || nx >= state.maze.width || ny >= state.maze.height) {
    return { state, outcome: { type: 'blocked' } };
  }
  const cell = state.maze.cells[cellIndex(state.maze, state.position.x, state.position.y)]!;
  const wall =
    (dir === 'north' && cell.north) || (dir === 'south' && cell.south) ||
    (dir === 'east' && cell.east) || (dir === 'west' && cell.west);
  if (wall) return { state, outcome: { type: 'blocked' } };
  const door = doorAt(state, nx, ny);
  if (door && door.locked) return { state, outcome: { type: 'door-locked', door } };
  const next: GameState = {
    ...state,
    position: { x: nx, y: ny },
    moves: state.moves + 1,
    status: isGoal(state, nx, ny) ? 'won' : 'playing',
  };
  return { state: next, outcome: next.status === 'won' ? { type: 'won' } : { type: 'moved' } };
}

/** Submit a proof for a locked door. On success the door unlocks and the artifact is granted. */
export function submitProof(
  state: GameState,
  doorId: string,
  proof: unknown,
  timestamp?: number,
): { state: GameState; entry: VerificationEntry } {
  const door = state.doors.find((d) => d.id === doorId);
  if (!door) {
    const log = { ...state.log, entries: [...state.log.entries] };
    const entry = verifyAndLog(log, { kind: 'hash', target: sha256Hex('invalid') }, proof, timestamp);
    return { state: { ...state, log }, entry };
  }
  if (!door.locked) {
    const log = { ...state.log, entries: [...state.log.entries] };
    const entry = verifyAndLog(log, door.challenge, proof, timestamp);
    return { state: { ...state, log }, entry };
  }
  const log = { ...state.log, entries: [...state.log.entries] };
  const entry = verifyAndLog(log, door.challenge, proof, timestamp);
  if (entry.ok) {
    const doors = state.doors.map((d) => (d.id === doorId ? { ...d, locked: false } : d));
    const artifacts = state.artifacts.includes(door.artifact) ? state.artifacts : [...state.artifacts, door.artifact];
    return { state: { ...state, doors, artifacts, log }, entry };
  }
  return { state: { ...state, log }, entry };
}

export function serializeGame(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeGame(json: string): GameState {
  const raw = JSON.parse(json) as GameState;
  if (!raw || !raw.maze || !raw.position || !Array.isArray(raw.doors) || !Array.isArray(raw.artifacts)) {
    throw new Error('invalid game state');
  }
  if (!raw.log || !Array.isArray(raw.log.entries)) raw.log = createVerificationLog();
  return raw;
}

export function createGameWithDifficulty(seed: string, difficulty: Difficulty): GameState {
  const cfg = difficultyConfig(difficulty);
  const g = createGame(seed, cfg.width, cfg.height, cfg.doorCount, cfg.merkleLeaves);
  return { ...g, difficulty };
}
