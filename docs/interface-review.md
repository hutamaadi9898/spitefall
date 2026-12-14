# Front-end and character review

This iteration adds a title, daily and custom entry, a Pilot Log, Help and Settings before the engine loads. Escape and Pause put the current climb in an in-tab pause; it doesn't masquerade as a reloadable save. A new seed requires confirmation if a run is still active. On a device without WebGL2, the title remains usable. MULE-07 replaced the iron-bell model without changing the jump rig, collider, or seeded world.

## Hill-climbing decisions

Reviewers compared the same viewport, seed, and captured state for each proposed change. Keep a change only when it clears the new defect without regressing the earlier checks.

| Test | Baseline | Retained result |
|---|---|---|
| Character at 320 px | The first crawler had a readable visor but copper-dark feet and armor disappeared in the foundry and frozen shaft. | A scorched orange shell, clearer shoe edges and deeper rail shading kept both feet readable without a larger collider. In a fixed Foundry crop the strong orange pixels rose from 62 to 145; in Frozen from 35 to 92. Cyan capture counts stayed 28 and 27 respectively. |
| Title at 320 × 568 | The wordmark covered the crawler's shoes; the first menu version could scroll the footer out of view. | Reframed the crop and held the footer below the main action; the entire starter state and both shoes fit. Tuning the tablet hero moved the 768 px primary button from y=702 to y=640 without losing the feet. |
| Desktop and landscape title | Expanded custom and resume controls moved the desktop wordmark from y=142 to y=50; landscape controls bled into the artwork. | Titled frame anchors at y=142 through expanded desktop states; shortened the 667 px control column. Returning from a climb closes the disclosure and scrolls the title back to its primary action. |
| Flight feedback | Seven similar top blocks competed for attention. Fall/bank signals hit the instruments at narrow sizes, and a weather warning could erase the bank receipt. | One obvious Pause control, quieter auxiliaries, and a dedicated signal row. Across four Chromium dimensions and five states, measured intersecting HUD pairs dropped from nine to zero. Retained the earned-Spite receipt for at least 1.8 real seconds once shown. |
| Keyboard and mobile | Pause/Escape could immediately toggle back in the same key event; the confirmation's two buttons had identical accessible names. | Consume the first Escape only; keep the safe action focused. The active-relic button now respects airborne use and remains usable to release a tether or fold wings. |
| Climb panels | A reroll, purchase, or scrap could remove the focused action. Replay played once with no way to pause or restart. | Move focus to the next safe Altar action, explain unavailable offers, keep Reroll and Back visible at 320 px with a scroll cue, and give replay its own play/pause and time readout. The report keeps its metrics visible while copying or exporting. At 667 × 375 the short report layout fell from 450px of content to 341px, making all four actions visible without scrolling. |

## What remains outside a 10/10 claim

The independent title review landed around 9/10 on desktop and the final 320 px portrait. The in-game HUD passed the checked geometry and interaction cases, but craft is still a review judgment. Automated WCAG A/AA scans cover title, Help, Settings, HUD, and Altar at 1280 and 320 px. The crawler pass peaked at 43 calls and 26,100 triangles against the 80/40,000 scene budgets. Cold title requests exclude both the renderer and physics. A live novice playtest, screen-reader hands-on testing, Safari and Firefox, and physical-device FPS are not certified. Chromium software WebGL and deterministic unit tests are not hardware performance proof. The test suite still covers the original launch, shop, replay exports, tower and summit rules. The browser fixtures do not ship in the production build.
