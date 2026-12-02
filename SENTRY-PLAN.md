# ProofMaze

> A browser maze where every locked path is opened by a verifiable proof artifact (hash preimage, signature, or ZK-style proof) rather than a key, so solving the maze means producing and checking proofs.

Task: ProofMaze: browser maze where proof artifacts unlock paths; better than generic mazes by making proof the mechanic #game #web _(idea from Jarvis)_

## Why it is better than what exists
- Generic mazes (Astray 2, nojs-maze) that treat proof as decoration, not mechanic
- CLI/tool mazes (privacy-ethereum/maze) that never reach a player
- Token/miner mazes (smartMaze) that use proof-of-work as a side effect, not a gameplay gate
- BFS-only demos (WasixXD/maze) with no verification layer

## Features
- Procedurally generated maze from a seed (deterministic, shareable)
- Proof-gated doors: hash preimage, HMAC signature, and ZK-style Merkle/range proof challenges
- In-browser proof verifier with a visible verification log (accept/reject + reason)
- Artifact collection: each verified proof unlocks a path and grants a collectible
- Multiple difficulty tiers (proof size/complexity) and a final 'proof of the whole maze' capstone
- Local save/progress via localStorage, no backend, no paid services
- Core engine as a framework-agnostic library so it can be wrapped as a plugin

## Stack
TypeScript + Vite + plain HTML/CSS/JS (no paid services); Node test runner for the engine; browser UI consumes the same engine package

## Becoming a plugin
Core logic (maze generation, proof challenges, verifier, state machine) lives in a dependency-free 'proofmaze-core' package with a typed API; the browser app is a thin shell. Wrap as a plugin by importing the core and rendering its state in any host (e.g., a game engine, a docs site, or an editor sidebar).

## Steps
- [x] 1. Scaffold project: npm init, add TypeScript, Vite, and a test runner; commit a passing smoke test
- [x] 2. Implement maze generator (seeded DFS/recursive backtracker) with unit tests for determinism and connectivity
- [x] 3. Run `npm test` and fix any failures in src/core/proofs.ts and tests/proofs.test.ts (verify hash preimage, HMAC, and Merkle valid/invalid cases)
- [x] 4. Run `npm run build` and confirm the proof API is exported from src/core/index.ts with no type errors
- [x] 5. Commit step 3 and update PLAN.md (mark step 3 done, add log entry)
- [x] 6. Implement verifier + verification log model with unit tests
- [x] 7. Implement game state machine (position, locked doors, collected artifacts, win condition) with unit tests
- [x] 8. Build browser UI: canvas/DOM maze renderer, keyboard/touch movement, door-interaction prompt
- [x] 9. Wire UI to core: render doors, prompt for proof input, show verification log and artifacts
- [x] 10. Add difficulty tiers and the capstone 'whole-maze proof' challenge
- [x] 11. Add localStorage save/load and seed sharing via URL hash
- [x] 12. Add accessibility pass: keyboard-only play, high-contrast mode, reduced motion
- [x] 13. Write README: how to run locally, how to test, and how to wrap proofmaze-core as a plugin
- [x] 14. Fix package.json: point main/exports/types at a built core entry (e.g. dist/core/index.js + .d.ts) and add a build step for proofmaze-core
- [ ] 15. Make a11y stored prefs win over OS media queries (stored value overrides, not OR)
- [ ] 16. Trigger the capstone prompt automatically on reaching the goal
- [ ] 17. Export a shared door-secret/hint helper from proofmaze-core and use it in the UI instead of re-deriving the secret
