# Spitefall 0.4 art workbench

## Brief

The 0.3 interface was functional, but its cinematic splash and many small HUD boxes did not suit the game. For this pass, the menu is a printed field guide and the in-game UI is a small set of fabricated instruments. World materials should be more specific to the shaft, without making props look interactive or changing collision.

## Generated media used by the game

The shipped WebPs were made with the built-in OpenAI ImageGen tool, then cropped or encoded as needed for browser delivery. They are not mockups layered onto a screenshot.

- `public/art/field-cover.webp` and `public/art/field-cover-mobile.webp`: base the protagonist's orange shell, cyan visor and two coil-spring legs on MULE-07, render a restrained rust-and-graphite industrial screenprint, with a large cable and a slit of light in a sheer shaft. No text, border or control art. The two files share the composition.
- `public/art/hud-rail.webp`, `hud-meter.webp`, and `hud-deck.webp`: orthographic faceplates with real transparent edges; use scuffed powder coat, a single orange service strip, an embossed meter recess and one screw-fastened deck. No printed numerals, labels, or light-up decoration.
- `public/art/field-stock.webp`: low-contrast matte bookbinder stock, a few pressed marks and intentionally quiet near-black grain for Help, Settings, the Altar, records and reports.

Actual altitude, Spite, charge, equipment and all controls remain dynamic, selectable or keyboard focusable as appropriate. No actionable text is baked into an image. Forced-color mode is allowed to replace decorative artwork.

## Judge and acceptance

An independent GPT-6.3 Astra High judge compared randomly relabeled, matched browser frames and revealed variants after recording choices. Its rubric separated craft, gameplay readability, world depth and relative runtime cost. No candidate could trade away a functioning control, foreground surface cue, or a performance gate for a prettier image. Fixed altitudes are camera/renderer fixtures, not a played climb. Browser timing is not a physical GPU FPS or battery benchmark.

The first world texture candidate was rejected. Its ledges were more rounded but the material lift muted hazard stripes and glass direction cues; at play distance the side walls still read flat. The next pass needed clear marks on playable surfaces and large-depth details placed behind them.

The first title draft was also rejected: the isolated inset and underlined navigation made a real game look like a generic web page. Its earlier mobile action was worth keeping, but the desktop composition needed the illustration to occupy the frame and one clearly dominant launch action.

The first art-backed HUD scored higher for craft, but hid the visible word “Spite.” That failed the new-player scan. The next version restores the word and keeps the icon, value, and label in a single compact instrument group rather than adding another box.

The judge retained the second world pass: the Foundry riser and its bolted unions create a readable nearer layer; the Frozen spillway sits behind the ice; glass direction and steel hazard stripes read again. At the matched 320 CSS-pixel views, tread-luminance spread (90th–10th percentile) recovered from 8 to 42 in Foundry, 9 to 39 in Frozen, and 7 to 45 in Glass; v0.3 measured 37, 34, and 31. The retained world sample peaks at 42 draws and 21,104 triangles (previously 42 and 17,560). It adds visible geometry within budget, not fewer triangles. Six face-aware deck atlases and one wall map use 819,200 texels total versus 1,572,864 for the previous six maps. No runtime world-image downloads were added.

The compact HUD retains all three generated hardware panels; its rail narrowed from 860 to 752 CSS px without adding new modules. Spite is named again. Ready, charging, and a five-digit wallet/two-synergy/replay/fall stress fixture had no intersections or page-width overflow at 320×568, 667×375, and 960×640. Native touch targets are at least 44 CSS px in the sampled states. The 390 and 1280 browser captures were separately judged for art and readability.

The combined browser performance panel samples six altitudes at both Low and Balanced on two viewport sizes. In that panel, the updated build peaks at 42 calls and 20,812 triangles; steady live-range buffer writes are unchanged at every comparison point, including 22,876 bytes per frame at Balanced Camp. Matched fresh-title estimates dropped 18% desktop and 42% mobile with one correctly selected WebP and no HUD or game engine requested until Start. Gzip estimates are calculated from response bodies, not observed bandwidth, and mobile was emulated.

The final desktop-only seam blend won the judge's three-way title comparison after the hard-edge intermediate. The compact portrait and landscape layouts stayed unblended, so the mobile primary action remains higher on screen. The final judge accepted the retained menu, HUD, and world at 3/4 for craft, orientation, and scene depth; that is a relative rubric result, not a perfect score or a human playtest.
