# Working on Spitefall

- Use the PRD as product requirements. Read the coverage notes before changing a mechanic; the repo does not automatically publish to any distribution platform.
- Keep WebGL rendering separate from the deterministic 120 Hz simulation. Runtime effects belong to the simulation, not wall-clock callbacks.
- Keep every required jump possible with no relics. A rare relic must not be needed to recover a route.
- Build and review by hill climbing: hold the seed, test and hardware constant; change one measurable thing, compare with the baseline, keep improvements only when earlier gates still pass. Add evidence to `docs/verification.md`.
- Use GPT-6.3 Astra with high reasoning effort for delegated Spitefall implementation and independent reviews when available. Match any newer user request.
- Verify `npm run typecheck`, `npm test`, `npm run lint:comments`, `npm run build`, `npm run audit:bundle`, and the Chromium suite before shipping. Never ship a build with `VITE_SPITEFALL_QA=1`.
