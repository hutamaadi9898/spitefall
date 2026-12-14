# Art direction and assets

Spitefall is a narrow brutalist diorama, not an illustration behind a platformer. The MULE-07 salvage crawler reads as a low armored rectangle: burnt-orange plates, a pale cyan sensor bar, two visible spring legs, and a stance that visibly compresses before launch. The floor lead-in is marked with an arrow and stencil. Main-route lips use open ivory brackets; gold diamond shapes indicate optional pickups. Reinforced steel, cracked glass, ice, concrete, bounce and crumble surfaces use different edge shapes, metal trim and generated textures, not color alone.

The four biomes use different forms as well as different lighting temperatures: foundry flywheels, frozen spillway icicles, angular prism furnaces, and open crown piers. Background bracing and edge wear stop behind the main path. Geometry and texture atlases are generated at runtime and nonessential parts are instanced; there are no model or texture downloads during the ascent.

- `src/visual.ts`: procedural crawler chassis, paired spring feet and four physical mounts, six surface looks, four shaft sets, physical relic mount shapes, ember and impact accents.
- `src/relicArt.ts`: 24 original SVG specimen glyphs, individually drawn for the HUD and Altar.
- `src/foley.ts`: synthesized spring, impact, wind, purchase and reward sounds.
- `public/icon.svg` and `index.html`: crawler mark, custom wordmark, socket and navigation symbols.
- `public/art/crawler-title.webp` and `public/art/crawler-title-portrait.webp`: generated key art with separate crop/format for portrait, used in the title, loading, and Help. This is illustrative key art, not a gameplay screenshot. Created with the built-in OpenAI image generation tool. Brief: a burnt-orange box-shaped maintenance crawler with a cyan visor and twin shock-loaded feet on a concrete landing high in a brutalist hydroelectric shaft, an amber work light beneath a cool opening, clear silhouette, and dark negative space for the menu. The artwork itself contains no text.

Font and runtime dependency licenses are in `public/licenses/`.
