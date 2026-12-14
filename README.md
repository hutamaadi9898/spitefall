# Spitefall

![Nara in spring-powered boots on a gilded walkway above the clouds](public/art/skyward-cover.webp)

Join Nara, a mechanic in spring boots, on a climb up a 500-metre industrial shaft. Big falls can earn **Spite**. Spend it on double-edged relics, then climb again with different physics.

## Play locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Pick the daily or a custom tower on the title screen. The engine starts only after you choose a run. Press **Esc** or tap **Pause** to return to the title without losing the current run in this tab. Starting a replacement run asks first. The Pilot Log remembers your best altitude per seed in this browser.

Click the tower, tap **Jump**, or press **Space**. Below **15 m**, quick jumps aim toward a nearby ledge. If you're directly under the first ledge, a short sideways hop clears the overhang first. The dotted lead previews direction; it doesn't promise a landing.

At **15 m** and above, there is no target assist. Tap **A/D** or **←/→** (the two arrows on touch) to adjust aim. Hold and release **Space** or **Jump** to set power. You can still drag and release for precise aim and power anywhere. Holding at full power for too long can overcharge the spring.

Press **E** or right-click to fire an active relic. From a safe ledge, press **Tab** or click **Spite altar**. Press **V** to replay a qualifying fall, or hold **R** to restart the run without deleting your best altitude. The game needs WebGL2. Daily towers switch at UTC midnight; add `?seed=YOUR_SEED` to share a custom tower. No sign-in or network leaderboard is required.

The [cold-playtest protocol](docs/playtest.md) defines the evidence needed before promoting this build to a wider audience.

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
