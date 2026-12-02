# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-02

First public release.

### Added
- Seeded procedural maze generation (recursive backtracker) — deterministic and shareable via URL hash.
- Proof-gated doors: hash preimage, HMAC signature, and ZK-style Merkle/range proof challenges.
- In-browser proof verifier with a visible verification log (accept/reject + reason).
- Artifact collection: each verified proof unlocks a path and grants a collectible.
- Difficulty tiers (easy/medium/hard) and a final "proof of the whole maze" capstone challenge.
- Local save/progress via localStorage (seed-scoped, never throws).
- Framework-agnostic `proofmaze-core` package (typed API, built to `dist/core/index.js` + `.d.ts`).
- Browser UI: canvas renderer, keyboard/WASD + touch pad movement, door-interaction prompt, auto-fill/hint helpers.
- Accessibility: keyboard-only play, high-contrast mode, reduced motion (stored prefs override OS media queries).
- Capstone prompt auto-opens on reaching the goal.
