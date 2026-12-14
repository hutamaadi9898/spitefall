# Verification and scope

## How the team hill-climbed

The reviewers kept inputs fixed for each comparison, changed a concrete variable, and reran earlier gates. Ratings were not used as a substitute for measurable outcomes.

| Surface | Baseline | Retained improvement |
|---|---|---|
| Opening landing | The same full-charge launch touched the first ledge, then slid back to base. On one fixed seven-pull panel, 1/7 pulls settled. | Contact tangent damping gave 4/7 on the same panel. The wider authored entrance was retained only after 39/39 intended openers settled across three dates on a separate panel; vertical controls stayed deliberate misses (3/3). |
| Fall impacts | One 45 m Rapier fall emitted six impact events, including repeated solver responses. | Per-contact debouncing preserved the trajectory and reduced it to two distinct impacts. |
| First draft | At 103 Spite across 1,000 seeded openings, 724 had two affordable choices, 149 paid rerolls left no affordable choice, and 53 opening drafts all occupied the same slot. | Same seed panel: 1,000, 0, and 0 respectively. A stricter draft candidate was discarded after it failed to show all 24 relics in the coverage panel. |
| Relic recovery | One anchored loadout was still hanging after 3,000 ticks; slime bounced for 2,803. | Manual/automatic tether release and a rebound cap brought those builds to 899 and 1,055 ticks. All 24 plus the base build settled within 1,514 ticks on that 45 m chute. |
| Opening composition | Wall stencil and HUD repeated a vertical launch prompt; empty Back and Base sockets shared a B. | The HUD now teaches the actual diagonal pull; each socket has a distinct engraved silhouette. The first main ledge has ivory brackets instead of competing with the optional gold shard. |

## What the tests establish

- Physics: 3,600 fixed simulation ticks and ten launches replay identically; base landing is consistent at equivalent ticks under 30/60/120 Hz schedules, including a clamped long pause. Tests cover coyote time, CCD, breakable ledges, slope rules and effects.
- Tower: 40 authored chunks (80 including mirrors); 32 chunks plus gates and landings per run. Analytic clearance checks cover 365 daily layouts. Three isolated Rapier test ascents reached 500 m in 152 actual jumps apiece without resetting, using relics, or teleporting. Gate phase tests show safe windows for the checked trajectories; the long ascent tests isolate the static rules from live weather, relics and gate knockback.
- Economy: 24 relics and eight named combinations, including overlapping-socket pairs, budget gates, real paid refunds and repeat-band decay. The effects are interactive implementations; they are not claims that all emergent combinations have been human-playtested.
- Rendering: clouds run software WebGL2, so draw-call/triangle and archive gates are meaningful, but the sampled scene peaked at 40 draw calls and 23,938 triangles, but frame timing on a Radeon 660M, iPhone, or other physical device is not certified. Browser automation uses a QA-only fixed-tick advance to avoid depending on SwiftShader frame cadence; drag, keyboard, focus, the Altar and export still enter through the real browser UI. The placement fixture is not compiled into a normal build.

## Release boundaries

The browser game includes a local daily best, custom seeds, four biomes, six weather patterns, four gate encounters, a 500 m summit, real replay/WebM capture where the browser supports it, and a portrait PNG run card. Gate hazards use deterministic moving contact volumes and impulses, not the four separate articulated rigid-body mechanisms proposed in the long-term design. The current implementation does not have a network leaderboard, ghost race, paid unlocks, endless mode, distribution accounts, telemetry, or a Steam/Tauri port. There is no claim of measured retention, human completion time, or physical-device FPS.

The game uses a time-limited spring tether and impulse-based hook instead of articulated grapple constraints. The glide toggles on/off, and a ram uses the existing fragile surfaces rather than a separate barrier system. Overlapping-slot synergies occupy an otherwise free mount.

## 0.4 visual pass

See [the art workbench](art-workbench.md) for source art, independent Astra judge decisions, matched scene and title transfer comparisons, and physical-device limitations.
