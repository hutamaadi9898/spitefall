# Browser runtime performance review

## Changes retained

- Stop the gameplay animation loop in static dialogs, paused replay, the main menu, and hidden tabs. Redraw once for relevant settings/viewport changes, then go idle again. Resume from the next display timestamp, without advancing hidden or menu time. Keep the 120 Hz simulation, its maximum accepted frame delta, and active replay cadence intact.
- Upload only the live matrix and color ranges of instanced draws, not the rest of each preallocated buffer. Capacity is unchanged. No lower detail settings, geometry deletion, or launcher/body changes were used to achieve this reduction.
- Apply Low/Balanced shadow policy independently of viewport size or DPR. Previously, an unchanged DPR of 1 allowed shadow policy to stick to the previous quality when selecting a new one. Resize the backing store once per viewport or effective DPR change.

## Controlled comparison

| Check | Frozen 0.2.0 | Scheduler + active-range candidate |
|---|---:|---:|
| Desktop Base Camp instance uploads per drawn frame | 110,352 bytes | 22,876 bytes (79.3% smaller) |
| Desktop Base Camp draws and triangles | 34 / 23,924 | 34 / 23,924 |
| Help open, modal comparison window | 3 application callbacks / 102 GL draws | 1 settling callback / 34 GL draws |
| Hidden-tab update path (synthetic via visibility event) | Existing screen only relied on browser throttling | 0 application callbacks, 0 GL draws, 0 physics ticks measured |
| Desktop title response-body sum | 221,544 raw / 139,093 recompressed bytes | 221,913 raw / 139,275 recompressed bytes |
| Desktop response-body sum after pressing Start | 5,227,690 raw / 1,960,046 recompressed bytes | 5,228,236 raw / 1,960,300 recompressed bytes |

The counters were collected on the isolated candidate before unrelated visual enhancements. The modal window retained one transition frame; the dedicated browser test waits for that frame and checks that no subsequent draws occur before dismissing Help. A second regression test checks live shadow toggles at DPR 1 without a backing-store size change.

This was headless **SwiftShader**, not a physical mobile device, integrated GPU, or battery/power measurement. GL upload counts and draw counts describe work submitted, not elapsed GPU time. Chromium task/script durations, rAF gaps, and JS heap are recorded by the profiler for local follow-up; the shared cloud had substantial sample-to-sample stalls, so those numbers are not release FPS or memory claims. Transfer estimates recompress each fetched body independently with gzip level 9; these are not a network trace of effective transfer compression.

## Reproduce

```sh
npm ci
VITE_SPITEFALL_QA=1 npm run build
npm run preview -- --port 4174
```

From another terminal, use the available Chromium or install the Playwright browser:

```sh
PROFILE_URL=http://127.0.0.1:4174/ PROFILE_RUNS=2 \
  PW_CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/profile-browser.mjs
```

The panel covers title idle, active Base Camp, a blocking Help dialog, synthetic hidden visibility, held charge, a fixture fall, and reduced-motion mobile emulation. Pass scenario names like `camp-balanced modal-balanced` to run a subset. Use `PW_SOFTWARE_GL=0` for the standard hardware-backed path, and test separate physical-device viewports before drawing hardware conclusions. The fall scenario requires the listed QA build; distribute only a normal production build without that flag.
