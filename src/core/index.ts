export const CORE_VERSION = '0.1.0';
export function smoke(): string {
  return 'proofmaze-core ok';
}
export * from './maze.js';
export * from './proofs.js';
export * from './verifier.js';
export * from './game.js';
