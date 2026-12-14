# Spitefall

![Spitefall foundry key art showing the Bell-Idol](public/art/foundry-key-art.webp)

A browser climber about a spring-loaded iron bell in a 500-metre brutalist shaft. Falling is your currency: bank **Spite**, spend it on double-edged relics, then climb again with different physics.

## Play locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Pull down and slightly left, then release to aim for the first ledge on the right. On keyboard, use **A/D** or **←/→** to aim and hold **Space** to charge. **E** or right-click fires a relic. On a safe ledge, open the **Altar** with its button or Tab from the playfield. **V** opens an available fall replay. Hold **R** to reset to Base Camp, losing the current build but not your recorded altitude for the seed.

Use the on-screen controls on touch devices. The game requires WebGL2. Daily towers switch at UTC midnight; add `?seed=YOUR_SEED` for a custom tower you can share. No sign-in or network leaderboard is required.

## Verify and package

```sh
npm run lint:comments
npm test
npm run build
npm run audit:bundle
npx playwright install chromium
VITE_SPITEFALL_QA=1 npm run test:e2e
npm run build
```

The first build is static. The last command restores a release build after the optional QA fixture test. Serve the resulting `dist/` directory from a static host or run `npm run preview`. Do not open `dist/index.html` directly as a local file.

See the [art notes](docs/art-direction.md) and [verification and scope](docs/verification.md) for the hill-climbing results and what remains unverified.
