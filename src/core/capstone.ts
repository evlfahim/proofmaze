// Capstone 'whole-maze proof' challenge.
// The proof is the canonical serialization of the entire maze; the target is its SHA-256.

import { sha256Hex, type HashChallenge } from './proofs.js';
import type { Maze } from './maze.js';

export function canonicalMaze(maze: Maze): string {
  const cells = maze.cells.map((c) => [c.x, c.y, c.north ? 1 : 0, c.east ? 1 : 0, c.south ? 1 : 0, c.west ? 1 : 0]);
  return JSON.stringify({ seed: maze.seed, width: maze.width, height: maze.height, cells });
}

export function createCapstoneChallenge(maze: Maze): HashChallenge {
  return { kind: 'hash', target: sha256Hex(canonicalMaze(maze)), hint: 'whole-maze proof' };
}

export function capstoneProof(maze: Maze): string {
  return canonicalMaze(maze);
}
