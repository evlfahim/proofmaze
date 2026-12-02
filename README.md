# ProofMaze

A browser maze where every locked path is opened by a **verifiable proof artifact** — a hash preimage, an HMAC signature, or a ZK-style Merkle/range proof — rather than a key. Solving the maze means producing and checking proofs.

![ProofMaze desktop](docs/screenshots/desktop.png)

![ProofMaze mobile](docs/screenshots/mobile.png)

## Why ProofMaze

Most mazes treat proof as decoration or skip it entirely. ProofMaze makes proof the mechanic: every locked door is a verification challenge, and every verified proof unlocks a path and grants a collectible.

| Approach | Examples | How proof is used |
| --- | --- | --- |
| Generic mazes | Astray 2, nojs-maze | Proof is decoration, not mechanic |
| CLI/tool mazes | privacy-ethereum/maze | Proof is a tool output, never reaches a player |
| Token/miner mazes | smartMaze | Proof-of-work is a side effect, not a gameplay gate |
| BFS-only demos | WasixXD/maze | No verification layer at all |
| **ProofMaze** | — | Proof is the gate: each door requires a verifiable artifact |

## Features

- Procedurally generated maze from a seed (deterministic, shareable via URL hash)
- Proof-gated doors: hash preimage, HMAC signature, and ZK-style Merkle/range proof challenges
- In-browser proof verifier with a visible verification log (accept/reject + reason)
- Artifact collection: each verified proof unlocks a path and grants a collectible
- Difficulty tiers (easy/medium/hard) and a final "proof of the whole maze" capstone
- Local save/progress via localStorage — no backend, no paid services
- Framework-agnostic core (`proofmaze-core`) so it can be wrapped as a plugin
- Accessibility: keyboard-only play, high-contrast mode, reduced motion (stored prefs override OS settings)

## Install and run

```bash
npm install
npm run dev      # start the Vite dev server
npm run build    # type-check + production build
npm test         # run the engine test suite (node --test)
```

Open the printed local URL (default `http://localhost:5173/`). The game generates a random seed on first load; the seed and difficulty are synced in the URL hash, so you can copy the link to share a maze. Progress is saved to `localStorage` per seed.

## How to play

- Move with **arrow keys / WASD** or the on-screen touch pad.
- Locked doors block movement. Move into a door to open the proof prompt.
- Enter the proof (or use **Auto-fill** / **Hint**) and submit. The verifier logs accept/reject with a reason.
- Verified proofs unlock the door and grant a collectible artifact.
- Reach the goal to win; the capstone whole-maze proof challenge prompts automatically on reaching the goal (and can be reopened via the Capstone button).
- Toggle **High contrast** and **Reduced motion** in the toolbar (or via OS settings).

## Testing

```bash
npm test
```

Tests run with the built-in Node test runner via `tsx` and cover maze determinism/connectivity, proof verification (hash/HMAC/Merkle valid+invalid), the verifier log, the game state machine, difficulty tiers, the capstone, save/load, and accessibility helpers.

## Project layout

```
src/core/      framework-agnostic engine (no DOM, no timers)
  maze.ts        seeded recursive-backtracker generator (deterministic)
  proofs.ts      SHA-256 / HMAC / Merkle challenges + verifyProof
  verifier.ts    verification log model (accept/reject + reason)
  game.ts        state machine: position, doors, artifacts, win condition
  difficulty.ts  easy/medium/hard tier configs
  capstone.ts    whole-maze proof challenge
  save.ts        localStorage save/load (seed-scoped, never throws)
  index.ts       public API (proofmaze-core)
src/ui/        browser shell (canvas renderer, DOM controller, styles, a11y)
tests/          node:test unit tests for the engine
```

## Wrapping proofmaze-core as a plugin

The core is dependency-free TypeScript with a typed API exported from `proofmaze-core` (built to `dist/core/index.js` + `.d.ts` via `npm run build:core`). To use it in any host (game engine, docs site, editor sidebar):

```ts
import {
  createGameWithDifficulty, move, submitProof, submitCapstone,
  capstoneProofFor, serializeGame, deserializeGame,
  saveGame, loadGame, clearSave,
  type GameState, type Direction,
} from 'proofmaze-core'; // resolves to dist/core/index.js (types: dist/core/index.d.ts)

let state: GameState = createGameWithDifficulty('my-seed', 'medium');

// move
const { state: next, outcome } = move(state, 'north' as Direction);
state = next;

// when outcome.type === 'door-locked', prompt for a proof and submit:
const { state: after, entry } = submitProof(state, outcome.door.id, proof);
state = after; // entry.ok tells you accept/reject

// capstone
const cap = submitCapstone(state, capstoneProofFor(state));
state = cap.state;

// persistence (any StorageLike: localStorage, in-memory, etc.)
saveGame(state, localStorage, 'my-seed');
const restored = loadGame(localStorage, 'my-seed');
```

Key properties for embedding:

- **Deterministic**: same seed + dimensions ⇒ identical maze and challenges.
- **Framework-agnostic**: no DOM/timers; state is plain JSON (`serializeGame`/`deserializeGame`).
- **Never throws on persistence**: `saveGame`/`loadGame`/`clearSave` swallow storage errors.
- **Inspectable**: every verification appends to `state.log` with a reason.

The package is consumable as-is: `package.json` points `main`/`types`/`exports` at the built `dist/core/index.js` + `.d.ts`, and `npm run build:core` (also run by `npm run build` and `prepublishOnly`) regenerates it. The browser app in `src/ui` is a thin shell over the same API.

## License

MIT
