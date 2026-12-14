# Spitefall 0.3: movement, readability, and frame work

The comparison baseline is [Spitefall 0.2](https://github.com/hutamaadi9898/spitefall/commit/8ba11fe14d1e8513ade5ad86b74529c6e99602a4). The 0.3 pass changed the presentation, the opening instructions, and the work needed to render a frame. It did not rebalance the tower or change the 120 Hz collision and movement rules.

## Comparison gates

- **Motion:** A fixed takeoff, ascent, descent and landing should read as four distinct moments. Visual compression and recovery must not move the collider. Reduced motion still conveys charge with the visor and HUD, without pose flourishes.
- **Interaction:** Preserve real mouse, keyboard and touch launches; first-jump instructions recover from a miss and stop once the player clears the opening. Keep dialogs accessible and pause, reset, replay and export intact.
- **World:** Compare fixed-seed scenes at the same altitude, viewport and quality. Different biome silhouettes should read without making an unreachable background object look like a platform or collectible.
- **Performance:** Keep title lazy, stay below 80 draw calls and 40,000 triangles at sampled gameplay points, and stay below 2.5 MiB aggregate gzip for the static build. Compare at the same quality rather than quietly lowering it, except in explicit Low-versus-Balanced checks.

Cloud Chromium uses SwiftShader. Work counts and asset sizes are reproducible; frame times on that setup are not a prediction for a Radeon 660M or a particular phone. No human playtest or physical-device benchmark was conducted for this release.

## What the comparisons kept

| Area | Baseline | Retained improvement |
|---|---|---|
| Movement | Charge pose snapped to its target in one 17 ms frame; the first contact barely compressed the body in the fixture. | Charge settles over roughly 67 ms; the legs extend on release, tuck on ascent, and plant while the suspension damps on contact. The final isolated browser run matched all 171 sampled physics frames and its landing exactly. The reduced-motion setting keeps the visor's charge-color cue. |
| Onboarding | A deliberately short pull peaked at 1.09 m, landed back at camp, and permanently hid the hint. | The guide follows the actual control used, returns after a camp miss, and stays out of the way after a settled ledge landing. At 667×375, a short landscape layout now shows all three offers instead of two and removes the initial 144 px scroll in the matched layout fixture. At 560×320, it reduces scroll from 190 to 49 px without clipping offer headings. |
| Background | Identical wall structure repeated; big gold props competed with small actual pickups. Peak at fixed scene positions was 26,072 triangles. | Foundry machinery, Frozen ravine, Glass louvers, and Crown skyline use different silhouettes. The polish removed ambiguous props and reduced the same peak to 17,560 triangles (32.6% less), with a maximum of 42 calls. These renderer fixtures are fixed positions, not a recorded full climb. |
| Frame work | An idle dialog kept drawing; instanced meshes uploaded the full staging buffer each frame. | Stop continuous drawing behind dialogs and on hidden tabs, then resume from the next active frame. At equal Base Camp geometry in the isolated renderer comparison, steady instance-buffer uploads went from 110,352 to 22,876 bytes per drawn frame (79.3% less). See [performance review](performance-review.md) for the counter method. |

The animation comparison holds seed, browser clock, input and frame interval fixed. The environment comparison holds seed, stance, viewport and render quality fixed. Each pass was reviewed against the exact 0.2 release before its changes were combined.
