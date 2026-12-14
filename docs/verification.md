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

## 0.5 playability pass

A separate Astra 6.3 High judge evaluated fresh-entry actions, a learner's ability to follow and correct a jump, preservation of deeper precision, and whether the Spite hook was understandable. No agent score is treated as player retention.

| Round | Matched result | Call |
|---|---|---|
| 0.4 baseline | A fresh click made no jump. An immediate Space or Jump tap reached roughly 1.0 m and fell back to camp. A 60 or 450 ms button release missed. A correctly timed full first jump did not teach the opposite second jump. A reasonable weak pull put the player underneath the ledge, where the standard next pull missed. | Too much input learning before the first meaningful decision. |
| Point-to-aim challenger | Direct mouse and touch pointing reached the two opening ledges in a separate prototype. It gave clear positional intent but left the original keyboard action and relied on a fixed-power point shot. | Keep the lesson about readable aim; do not use as the default patch. |
| Tap-to-jump revisions | The first button candidate removed useful keyboard power control farther up the tower. A second attempt restored some range but still silently solved aim. Both failed the deeper-mastery gate. | Reject. |
| Revised starter only | Ten matched keyboard/touch timing checks (0, 60, 120, 450, 950 ms per input) reached the 3.4 m ledge. Three quick actions settled at 3.4, 7.4 and 11.2 m on the shared seed. From four shifted camp origins, the default control recovered in one or two taps; the right-side cases needed a visible reposition hop rather than passing through the slab. At 15 m on the manual controls, a tap is again minimum power and a hold increases it without a solver changing direction. | Retain. Keep precision drag, touch cancellation, no checkpoint, and the original Rapier route and fall rules. |

Browser fixtures use real pointer, key and native touch events and a QA-only fixed-tick advance for comparable landings. Production does not export that advance. The test of “do strangers keep playing?” remains the [cold-player protocol](playtest.md): don't declare a breakout from automation. Spite from a fall starts at 12 m and the first payout may not buy a relic. That delay remains the next hypothesis, not a reason to lower fall costs without observing players.

### Environment and character hill climb

- Foundry gained layered, fastened furnace machinery and weathered wall joints; Frozen gained recessed, ice-streaked spillways. On the same seed, an independent matched 390/1280 review preferred the weathered pass to both the first detail pass and the 0.4 world. The first pass hid too much of the new detail off-axis. The retained background stays behind the playable silhouette. Glass, Crown and Summit world art were not redesigned. The isolated world fixture peaked at 42 draws and 22,288 triangles (0.4: 42 and 21,104); the new materials are generated at runtime and add no texture downloads.
- The cover came from two ImageGen directions: a crouched mechanic on the railing and an upright mechanic against the shaft light. The standing image reads well on its own; the independent judge preferred the larger face and clear boot silhouettes of the crouch once both were in the actual 1280, 320 and 667 layouts. The runtime files are WebP at 40,560 B desktop and 22,370 B mobile. The fixed title, labels and menu remain live HTML, not lettering in the cover.
- Nara's in-game model uses authored 3D meshes. A second pass lightened the face and separated her raised goggles from her eyes at phone scale. The actor-only native-input comparison preserved all 169 player snapshots and the same 3.4 m landing. Resting soles stay planted; the charge crouch, release, tuck, landing and reduced-motion cue remain distinct. No collision, save or replay-format migration was required.

## 0.5.1: Nara's articulated rig

The cover is the model reference, not an image mapped onto a billboard. The in-game model uses separate torso, neck, shoulder, elbow, wrist, hip, knee, ankle and toe pivots, with hinged spring boots and two-link inverse kinematics to plant the soles. The dark asymmetric bob, amber clip, cyan goggles, rust-orange stand collar, navy cargo legs and utility pouch carry across from the illustration. At normal phone scale these are silhouette and color cues, not portrait-level detail.

The first 390px review retained the rig and rejected its dark face. The next pass kept the smaller, more natural proportions, increased contrast at the face and collar and separated the goggles from the eyes. Charge lowers the pelvis without lifting both boots. Launch extends the body and tilts the limbs, the lead boot tucks during ascent, and landing absorbs and releases weight. An actual bounce trace exposed a missed soft landing event; retaining recent approach speed lets the visual pose respond after the brief bounce without feeding it into the controller.

Only rendering uses those poses. The player body and its dimensions, slopes, controls and fall-replay format are unchanged. Reduced motion keeps the charge cue, with less crouch and no hair or harness sway. Replay uses the time and state from the clip rather than the player's current aim. It does not invent the live pose's unsaved bounce history.

## 0.6: Anime presentation

This pass changes the art direction, not the simulation. The existing cover is the style reference. Nara uses authored cel color panels, selected ink shapes and hard garment folds. A toon-material-only prototype was rejected: at playable size it still looked like a smoothly shaded miniature. The selected treatment keeps the 0.5.1 joint hierarchy, collision and timing intact.

A separate 2D painted layer depicts each of the four shaft biomes behind the playable sets. The atlas is ImageGen artwork selected as a background, not a rendered screenshot, and is shipped as one 22,390-byte WebP. Comparison against a procedural-only cel scene favored the painted version at mobile and desktop. The playable ledges retain hard lips and strong material cues; the backdrop has no collision or interaction. It loads after Start, with the procedural sky as fallback. Under Reduce Motion the tile camera drift stops. The HUD uses flat ink-colored plates and readable status accents without moving its controls.

Ordinary jumps replace spark trails with short drawn takeoff crescents, speed strokes and a brief landing accent. Aim dots and large-impact cues are unchanged. The decorative strokes are disabled in reduced motion and replay.

## 0.7: Skyward presentation and animation

The supplied bright fantasy key art is a reference for light, color and rendering, not a source of characters or logos. The new original Nara illustration and four painted biomes were generated for Spitefall. The terrain is now an open-air ivory and teal set against sky and cloud. Three matched world passes compared brighter procedural shapes, new painted scenes, and a refined painted pass that made the Base Camp structure coherent and left clearer negative space behind the Glassworks jumping lane. The sky paintings do not define playable geometry. The one 160,236-byte atlas stays lazy, with a daylight fallback.

A bright scene exposed an actual readability regression: the mint marks on the first-jump forecast became faint against white clouds. The retained forecast uses a dark rim around the colored core in the same batch, without changing any trajectory values. The lighter menu and darker slate HUD were judged separately, so the play controls retain contrast against the bright scene. Only the matching cover variant loads before Start.

Nara keeps the original bob, goggles, tool belt, spring boots and collision envelope. The new cover and rig use an original teal-and-ivory outfit with brass fittings and an orange scarf. The scarf has linked shoulder, mid and tip joints, each with separately bounded follow-through. The rig is visual only. The choreography distinguishes preparation, takeoff, ascent, apex, descent, touchdown and settle. Reduced Motion retains the game cues and suppresses the scarf flourish. Replays reconstruct their own poses rather than borrowing the current live aim. No input, gravity, collision, or saved replay format change is required.

The pickup's warm core also keeps a thin navy silhouette under daylight. Its shape, rotation, visibility and collection rules remain the same. Additional character comparisons softened sleeve and hair contours and kept indigo shadows from collapsing to black, without moving a pivot. The high-resolution model previews are real rig renders from a closer camera; they are not the normal gameplay view. The pose checks cover a real opening jump plus a recorded chute fall and replay, not every possible relic combination or a physical-device performance benchmark.

## 0.8: Illustrated Nara

The bright Skyward world is unchanged. This pass addresses the blocky character silhouette rather than recoloring it again. Eight original anime illustrations were developed from Nara's own cover, with the same bob, goggles, scarf, coat and spring boots. The two early sheets were rejected because their nominal alpha still drew a pale matte. The clean cutouts are registered at a common scale in one 169,820-byte WebP, with separate grounded and air pivots. The image uses linear, mipmapped filtering, not pixel sampling. The image loads only after Start. If it fails, the existing animated model stays visible instead of disappearing.

A separate pose selector listens to the actual movement and contact. It distinguishes ready, preload, push, rise, apex, brace, land and recover. It keeps the contact pose through tiny solver hops; on a genuine rebound it reads the new flight. Each pose uses one illustration rather than fading two incompatible boot outlines together. Small pose orientation and position follow the live course. The 3D rig still advances and drives the equipped socket markers; the visual change does not replace the physics body. Replay reads existing recorded samples by absolute time, and Reduced Motion preserves required cues with simpler posing.

The illustration retains its incoming direction through contact, rather than flipping when the next automatic aim appears. A turn can occur during recovery. The landing check includes the solver’s brief rebound and real bounce-pad impacts at different render cadences.

## 0.9: Larger Nara and expanded character motion

Nara's visible size is 28% larger, with the same foot contact, camera, aim guide, and collision body. The 3D fallback scales around its support point too. One post-Start WebP (1,344 by 1,176, 354,306 bytes) packs 48 registered drawings: eight prior key poses, 32 new regular drawings, and eight for hard impact and getting up. The nine idle drawings include a planted breathing cycle, a glance, and a blink. Reduce Motion keeps one drawing per cue.

The six original animation source sheets were generated against Nara's existing original cutouts: planted breathing/glance/blink; progressive charge and leg drive; ascent and tuck; descent, brace, and contact; forward sprawl and kneeling recovery; asymmetric falling and post-impact settle. Prompts preserve the teal goggles and waistcoat, short bob, scarf, work pants, and spring boots, with consistent canvas, three-quarter facing and actual alpha.

A descent of at least 12 m with qualifying contact can trigger a presentation-only sprawl. A short airborne rebound must finish before the prone drawings play on the surface. A new jump cancels the flourish immediately; controls and rewards do not wait on the animation. A replay can show the finishing motion on its last grounded frame without changing the recorded samples or replay format.

## 0.9.1: Normal-speed motion and UI audit

For motion, the acceptance view is the full game canvas at its normal camera and original speed. Compare the same daily seed, quick Space tap, and controlled 55 m drop. The zoomed slow-motion detail from 0.9 is not an acceptance view.

The ordinary launch no longer displays grounded crouch drawings in midair; sustained descent settles into one braced silhouette instead of cycling the kicking drawings. On a qualifying hard landing with a small rebound, a tucked recoil starts with the first bounce and follows the actual body height. The prone sequence plays only near the actual support, finishes faster, and no longer shows the passive jump arc while Nara is down. A new jump remains available as soon as physics permits. Reduced Motion retains its short static cue. There are no changes to collision, jump trajectory, rewards, or the replay format.

The UI pass covers 320 px and 390 px portrait, 667 × 375 landscape with simulated device cutouts, and desktop keyboard, mouse, and dialogs. The short landscape title keeps its primary actions reachable, and Altar uses the actual cutout-safe viewport. Tab still opens Altar on a safe ledge; Shift+Tab goes to the run controls without activating a relic. Canceling a nested reset or report returns to Settings and leaves the simulation paused. Replay removes the live game from the tab order and returns focus to the control that opened it.

Browser QA uses Chromium and simulated mobile viewports, not physical-device GPU or notch measurements. The final motion clip is 30 sampled game frames per second, played at the same rate, with no digital crop, close-up, or speed change.
