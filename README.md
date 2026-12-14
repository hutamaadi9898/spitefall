# Spitefall

![Spitefall field-print key art showing the MULE-07 salvage crawler](public/art/field-cover.webp)

Pilot MULE-07, a spring-legged salvage crawler, up a 500-metre brutalist shaft. Falling is your currency: bank **Spite**, spend it on double-edged relics, then climb again with different physics.

## Play locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Pick the daily or a custom tower on the title screen. The engine starts only after you choose a run. Press **Esc** or tap **Pause** to return to the title without losing the current run in this tab. Starting a replacement run asks first. The Pilot Log remembers your best altitude per seed in this browser.

Pull down and slightly left, then release to aim for the first ledge on the right. On keyboard, use **A/D** or **←/→** to aim and hold **Space** to charge. **E** or right-click fires a relic. On a safe ledge, open the **Altar** with its button or Tab from the playfield. **V** opens an available fall replay. Hold **R** to reset to Base Camp, losing the current build but not your recorded altitude for the seed.

Use the on-screen controls on touch devices. The first-jump guide adapts to mouse, keyboard or touch and returns if your opening jump sends you back to Base Camp. The game requires WebGL2. Daily towers switch at UTC midnight; add `?seed=YOUR_SEED` for a custom tower you can share. No sign-in or network leaderboard is required.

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

See [the 0.4 art workbench](docs/art-workbench.md) for the generated media and judge decisions. See [the 0.3 comparison](docs/motion-world-performance.md) and the [runtime profile](docs/performance-review.md) for this update. See the [UI review](docs/interface-review.md), [art notes](docs/art-direction.md) and [verification and scope](docs/verification.md) for the hill-climbing results and what remains unverified.
