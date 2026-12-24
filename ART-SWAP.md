# ART-SWAP.md — replacing Sunderfront's art

You are the artist AI. Sunderfront draws every visual in code. All of it lives in
`src/art/`. Replace the drawing code there; keep the exported names and
signatures; do not touch game rules, AI, balance, audio or HUD behaviour.
The baseline look is "v2 — The Sundered Vale" (Tael theme).

Read this file, then `src/art/index.ts` (`ART_MODULES` + `ART_MANIFEST`). The
manifest lists every visual entry point with its arguments and the sizes and
colours it must respect. This file is the guide you can be given as-is.

---

## 0. Quick start

```bash
npm ci                 # install exact deps (pixi.js, vite, typescript only)
# 1. read: src/art/index.ts, src/art/palette.ts, src/art/world-style.ts
# 2. edit ONLY files in src/art/ (see section 2)
npm run typecheck      # tsc --noEmit, must pass
npm run build          # tsc + vite build -> dist/assets/index-<hash>.js
npm run dev            # play at http://localhost:3000
```

Finish with the checklist in section 5.

---

## 1. Rules a replacement must follow

### 1.1 Code only — no asset files

- No external image, SVG, sprite-sheet, font or audio files. No URLs, no network
  calls, no `fetch`/`Image`/`Audio`. Everything is drawn at runtime with:
  - **Canvas 2D** (`CanvasRenderingContext2D`): models, strain art, terrain,
    texture props, the Canvas FX kit, minimap.
  - **PixiJS v8 `Graphics`**: live world FX and the world overlay.
  - **Inline SVG strings**: HUD icons, Warden icons, tier pips, brand mark,
    strain / doctrine icons and banners.
- Do not add dependencies. The project has `pixi.js` only (plus `vite` and
  `typescript` as dev deps). No CSS/JS frameworks.
- Do not use `Math.random()` in live art. Randomness comes from the `rand`
  callback passed to the `spawn*` functions, or from seeded generators inside
  terrain / strain code. Same seed + same time = same pixels.
- Do not start your own `requestAnimationFrame`, timers or event listeners.
  Animation is driven by the `time` (seconds), `k` (0..1 one-shot progress) or
  `dt` values passed in.

### 1.2 Stable contracts (what you must keep)

- **Export names and signatures are the contract.** They are listed in
  `ART_MANIFEST` (module, `fn`, `args`, `rules`). Keep them. You may add private
  helpers; if you add a public entry point, add an entry to `ART_MANIFEST` too.
- Draw functions are pure: draw only with the context / Graphics you are given.
  Do not read the simulation, DOM state or globals inside a draw function; take
  plain values or small view objects instead (see `views` in `fx.ts`,
  `overlay.ts`, `minimap.ts`).
- Canvas 2D contract: origin `(0,0)` is the entity centre, `+x` is facing /
  right, units are world pixels at zoom 1. The baker sets `lineJoin` and
  `lineCap` to `round`. Draw in the colours from `palette.ts`.
- Pixi contract: draw onto the `Graphics` passed in; coordinates are world
  pixels; the renderer clears the layer every frame. Colours are `0xRRGGBB`
  numbers from `WORLD`, `TEAM_MAIN`, `TEAM_BRIGHT`, `TEAM_FX`.
- Minimap contract: `drawMinimap(ctx, frame)` clears and redraws the whole
  `360 x 248` canvas from a plain `MinimapFrame` that the HUD builds.
- Baked textures: `src/render/textures.ts` bakes art **once per match**
  (`createTextureBank(map)`). Never bake or create canvases in a per-frame path.
  Keep the texture keys and sizes (section 1.3).

### 1.3 Sizes and pivots you must respect

Exact numbers sit next to each entry in `ART_MANIFEST` (`rules` column). The
main ones:

| Thing | Rule |
| --- | --- |
| Model draw box | Centred `(0,0)`, facing `+x`, inside `MODEL_HALF[kind]` (unit 26..40, building 30..40 model units) |
| Sprite world size | `UNIT_VISUAL_SIZE` (e.g. scout 56, tank 64, heavy 96, siege 108, commander 104) and `BUILDING_VISUAL_SIZE` (extractor 96 .. factory 156) |
| Texture bake | Canvas = `2 x visualSize` (min 64 px), context scaled `(visualSize/2) / max(1.18*MODEL_HALF, PART_REACH)`; keys `${team}_${kind}_t${tier}`, `${team}_${kind}_turret_t${tier}`, `${team}_generator_boosted_t${tier}`; 180 textures total |
| Rotating parts | Turret / gun drawn at pivot `(0,0)` with barrel along `+x`; reach `PART_REACH`: tank 42, heavy 50, missile 32, siege 47, commander 47, turret 46, pdd 31. Pivots in `UNIT_TURRET_PIVOT` / `BLD_GUN_PIVOT` |
| Nodes / shadow | Mass 112 px (r 46), rich Mass 124 px (r 52), Vent 100 px (r 42), shadow 96 px, all centred and baked |
| Strain bake | 12 kinds x 3 strains = 36 textures, `STRAIN_BAKE_FACTOR = 0.86` (room for streamers / spikes); `strainTransform(strain)` scales the hull first |
| Terrain | One canvas `3200 x 2200` per map (Ashen Vale, The Riftmere); map outline, nodes and obstacles come from map data |
| Health bars | Unit heights 4.4 / 6 (commander) / 8 (boss); widths from `UNIT_BAR_WIDTH` (boss 110, commander 62, swarm 21 .. siege 52); building 5.4 tall, widths 42..68 |
| Rings | Selection: radius + 15 (building) / + 10 (unit); hover: + 16 / + 11; wreck ring: + 12; blueprint ring: + 9; enemy Commander marker: + 21 + pulse*3 |
| Minimap | Canvas `360 x 248`; node r 3.4 / 2.8; blips 1.7..5.4; blueprint square 5 / 8; building square 6 / 7 / 10 |
| Screens | Phone `390 x 844` and desktop `1440 x 900`. Silhouettes must read at smallest zoom and on the phone |

### 1.4 Theme palette — The Sundered Vale (Tael)

All colours come from `src/art/palette.ts` (`VALE` hex, `WORLD` numeric twins,
`TEAM` / `TEAM_ART`). `STRAIN_PALETTE` in `strain.ts` is the Gloam-strain subset;
`MINIMAP_COLORS` in `minimap.ts` is the minimap set.

| Token | Hex | Use |
| --- | --- | --- |
| `deepMoss` | `#1e3a2f` | Vale body base, neutral base plate (`BASE`) |
| `moss` / `paleMoss` | `#2f5d46` / `#4a7c5c` | Vale shade, ground greens |
| `panel` | `#12241c` | Ink / outlines (`INK`), dark backing |
| `panelEdge` | `#2f5d46` | Panel borders |
| `stone` / `paleStone` | `#6b6f66` / `#9aa08f` | Ruins, rocks, Neutrals |
| `waterTeal` / `shallowTeal` | `#1f6f6b` / `#3fa08f` | Water, deep / shallow |
| `sand` | `#c2b280` | Beaches, paths, dirt |
| `char` | `#2a1f1c` | Gloam body base, scorch, rocket body |
| `rust` | `#8a4a2b` | Gloam shade, closed boss core scar |
| `emberRed` / `emberOrange` | `#b33a26` / `#e06a2c` | Gloam band, shells, shells' trail, fire |
| `valeGold` / `brightGold` | `#e8b84b` / `#ffd97a` | Mass nodes, Vale trim, gold FX, shell core, health mid (`GLOW` = brightGold) |
| `wardCyan` | `#6fd8d2` | Ward domes, Ley vents, radar / sensor, shields (`CYAN`) |
| `ash` | `#7a756e` | Smoke, inactive bars, neutral grey |
| `textCream` / `muted` | `#f2ead8` / `#b8c4b0` | Hot flash cores, rims, text |
| `danger` / `coral` | `#d9534f` / `#e07856` | Danger telegraphs, enemy Commander marker, invalid ring |
| `confirm` | `#57b368` | Repair, heal, valid placement, health high |
| `sickly` | `#8fd14f` | Blight (elite) only |
| `gloamViolet` | `#8a5fc0` | Drain elites only — never strains, never general FX |
| `player` | `#2ea36b` | Vale team band / main |
| `enemy` | `#c93b2a` | Gloam team band / main |

**Faction sets (`TEAM[0]` Vale, `TEAM[1]` Gloam):**

- Vale: body `#1e3a2f`, main `#2ea36b`, dark `#2f5d46`, bright `#ffd97a`,
  trim `#e8b84b`, core `#ffd97a`. Shape language: round plates, pointed roofs,
  clean bands.
- Gloam: body `#2a1f1c`, main `#c93b2a`, dark `#8a4a2b`, bright `#e06a2c`,
  trim `#2a1f1c`, core `#e06a2c`. Shape language: broken / angular roofs,
  spikes, ember glow.

**Colour rules**

- Every model uses three roles: team body, team band (main), one glowing accent
  (`bright` / `core`, or `CYAN` for sensors).
- Health bars: `healthColor(ratio)` → `confirm` above 0.55, `valeGold` above
  0.28, else `danger`.
- Elites: `eliteColor(kind)` → blight `sickly`, mend `confirm`, drain `violet`.
- Tier trim: T1 base plate only; T2 adds pips / markings; T3 enlarges trim,
  adds glow and a core pip. Never replace the silhouette with trim.
- Gloam strain: exactly one tell layered on **every** enemy unit (Hollow
  streamers, Thornback spikes, Ember-Eye optics); T1 base tell, T2 + pips,
  T3 enlarged + glow. Enemy units only; buildings and the Warden get no strain
  variant (enemy Core banner only). No violet in strain art.
- If you change the palette, change `palette.ts` first and keep `WORLD` equal to
  the `VALE` hex values. Keep names stable.

### 1.5 What to edit for what

| To change | Edit | Live entry points |
| --- | --- | --- |
| Colours | `src/art/palette.ts` | `VALE`, `TEAM`, `WORLD`, `TEAM_*`, `healthColor`, `eliteColor` |
| Anim feel, tints, alphas, float text | `src/art/world-style.ts` | `WORLD_STYLE` |
| Units, buildings, Warden, portrait, tier trim, texture bake | `src/art/models.ts` | `warden`, `wardenPortrait`, `UNIT_HULL`, `UNIT_TURRET`, `BLD_BASE`, `BLD_GUN`, `teamShape`, `tierOverlay`, `turretTierPips`, `generatorBoosted`, `drawModel`, `registerModelTextures` |
| Mass / Ley vent node sprites, drop shadow | `src/art/fx-kit.ts` | `drawMassNode`, `drawVentNode`, `drawShadow` |
| Bullets, shells, rockets, muzzle flashes, explosions, pings, markers, beams, ground pulses, telegraphs, placement rings, scorch | `src/art/fx.ts` | `spawn*` builders + `drawFxItem`, `drawRocket`, `drawShell`, `drawBuildBeam`, `drawReclaimBeam`, `drawNodePulse`, `drawBlightPatch`, `drawTelegraph`, `drawRallyLine`, `drawRadarRange`, `drawRepairRange`, `drawAttackReticle`, `drawBuildRangeRing`, `drawPlacementRing` |
| Health bars, selection / hover rings, order lines, radar sweep, repair links, elite / boss auras, wreck rings, blueprint progress, enemy Commander marker | `src/art/overlay.ts` | every `draw*` function there (see manifest) |
| Enemy Gloam strains + AI doctrine banners / icons | `src/art/strain.ts` | `STRAIN_BY_ID`, `strainTransform`, `strainOverlay`, `drawStrainModel`, `strainGlyph`, `strainIcon`, `drawCoreStrainBanner`, `doctrineGlyph`, `drawDoctrineBanner`, `strainIconSvg`, `doctrineIconSvg`, `doctrineBannerSvg` |
| Map canvas (ground, water, ruins, overlay, node beds) | `src/art/terrain.ts` | `drawTerrain(map)` |
| HUD icons, Warden icons, tier pips, brand mark / favicon | `src/art/icons.ts` | `ICONS_FULL`, `WARDEN_ICONS`, `TIER_PIPS`, `iconSvg`, `wardenIconSvg`, `tierPipSvg`, `BRAND_MARK` |
| Minimap | `src/art/minimap.ts` | `MINIMAP_COLORS`, `drawMinimap(ctx, frame)`, size helpers |

The Canvas-2D FX functions in `fx-kit.ts` other than the three texture props are
a **reference preview kit** (not called by the live game). The live equivalents
are in `fx.ts` and `overlay.ts`. Change both if you want the preview kit to stay
in sync.

**Glue files — do not put looks here:**

- `src/render/textures.ts` bakes art once per match and wraps it in Pixi
  textures. Keep its keys and callbacks. Only touch it if you add a new baked
  texture kind.
- `src/render/renderer.ts` owns sprite lifecycle, visibility / fog checks and
  game-state sync, then calls the art functions. It reads visual tunables from
  `WORLD_STYLE`. Edit only for behaviour.
- `src/ui/hud.ts` is DOM HUD. It builds a `MinimapFrame` from game state and
  calls `drawMinimap`; it injects icon / brand SVG strings. Do not restyle the
  HUD here.

### 1.6 Performance, pause, reduced motion

- **Bake once.** Terrain, 180 model textures, 36 strain hulls, 3 nodes and the
  shadow are baked at match start. Per-frame work is only the live draws listed
  in the manifest header.
- **Keep the caps.** `MAX_SCORCH_MARKS = 90` (decals layer clears above it),
  puffs are capped at 180 in the renderer, FX records are removed when
  `t >= life`. Do not create canvases, textures, gradients or big arrays inside
  per-frame functions.
- **Off-screen / fog.** The renderer skips dead entities and entities not
  visible to the local team. Never draw from game state directly; the renderer
  already filtered. Art code must be stateless so skipping a frame or an entity
  costs nothing.
- **Pause.** When the browser tab is hidden, a solo match pauses
  (`document.hidden` → `pauseGame` in `src/app.ts`) and the frame loop stops. An
  online match keeps running in lockstep, so per-frame art must be cheap and
  must use the passed `dt` / `time`, never a frame counter.
- **Reduced motion.** The DOM HUD respects `@media (prefers-reduced-motion:
  reduce)` in `src/style.css`. World art has no reduced-motion switch today.
  Keep world motion gentle and local: pulses, arcs, slow sweeps. No strobing, no
  full-screen flashes, no camera shake, nothing on a large area faster than
  about 5 Hz. Drive every animation from the `time` / `k` / `dt` arguments so a
  switch can scale them later.
- **Phone.** Target `390 x 844` at 60 fps. The HUD is DOM above the canvas; do
  not draw HUD panels in world art.

### 1.7 Do not change

- `src/game/*` (simulation, AI, defs, map layout and node placement), `src/audio/*`,
  `src/net/*`, `worker/*`.
- Gameplay values: costs, build times, HP, damage, ranges, speeds, cooldowns,
  caps, AI, economy. `TIER = 1` is gameplay-driven. `UNIT_VISUAL_SIZE`,
  `BUILDING_VISUAL_SIZE`, `MODEL_HALF`, pivots, bar offsets and `hit`/effect
  lifetimes in `fx.ts` / `overlay.ts` are visual — change them only to match
  your new art, and check nothing clips.
- HUD DOM structure, text, buttons, flow, online protocol, save/seed logic.
- If a new visual needs a value that lives in game code, take it as an argument
  from the renderer / HUD instead of reading game state in `src/art/`.

---

## 2. Files to replace

```
src/art/palette.ts     colours, team sets, health / elite colour rules
src/art/world-style.ts tints, alphas, pop / bob, float text
src/art/models.ts      Warden + portrait, units, buildings, tiers, bake registry
src/art/fx-kit.ts      LIVE node + shadow sprites; reference Canvas FX kit
src/art/fx.ts          live world FX (spawn builders + Pixi draws, ground dabs)
src/art/overlay.ts     live overlay (bars, rings, auras, order lines, blueprints)
src/art/strain.ts      Gloam strains + doctrine art + inline SVGs
src/art/terrain.ts     Tael map canvas (3200 x 2200)
src/art/icons.ts       HUD icons, Warden icons, tier pips, brand mark (SVG strings)
src/art/minimap.ts     minimap canvas (360 x 248)
src/art/index.ts       manifest + barrel exports (update it if you add entries)
```

Glue you normally do not edit: `src/render/textures.ts`,
`src/render/renderer.ts`, `src/ui/hud.ts`.

---

## 3. How to test

### 3.1 Typecheck and build

```bash
npm run typecheck    # tsc --noEmit — must exit 0 (strict, noUnusedLocals)
npm run build        # tsc + vite build — must exit 0, writes dist/
```

If `textures.ts` or the renderer needs a new export, typecheck fails until the
contract is restored. Do not silence errors with `any` or by deleting checks.

### 3.2 Browser suite (37 checks)

The maintainer runs a 37-check Playwright browser suite against a running build
(`npm run preview` or the live preview). It is not checked into this repo (it
needs Playwright, which is not a project dependency). It must stay **37/37 with
zero console errors and zero page errors**:

- start screen on desktop `1440 x 900` and phone `390 x 844`, briefing, Solo
  Normal and Solo Hard, both maps
- phone layout: no scroll in match, BOX / CMD reachable, deck buttons >= 44 px,
  strain / doctrine banner shown
- in-match HUD, command card, select / move / attack / build / queue, pause,
  minimap click, resource and army counters
- Online 1v1: create room + link, join, both ready, start, match running on both
  clients, lockstep close, zero console errors on both pages
- zero console / page errors on every page

Note: the headless test VM renders in software at about 10 fps. The check
`desktop: fight state sane` expects more than 25 simulation seconds after a
24-second wait and can miss by a second or two on a slow machine. Re-run before
calling it a regression.

### 3.3 Proving "the look did not change" (restructure only)

During the art-layer restructure every art function was hashed pixel-for-pixel
before and after the move: 672 checks covering all 22 kinds x 2 teams x 3 tiers,
all three Warden looks + portraits, every hull / turret / base / gun part,
`teamShape`, `tierOverlay`, all 180 baked model textures, the node / shadow
props, the whole Canvas FX kit, 36 strain bakes + strain models + glyphs +
banners + SVG strings, both terrain canvases, all 43 icons, Warden icons, tier
pips and the brand mark. All 672 hashes matched.

To repeat that check: run `npm run dev`, open the page with Playwright, dynamic
`import('/src/art/<module>.ts')`, draw each function into an offscreen canvas at
fixed size / scale / time and compare `getImageData` hashes. For a real art
swap, pixels are supposed to change — use the shots below instead.

### 3.4 Shots

Capture the same set before and after your change and compare by eye:

- start screen: desktop `1440 x 900` and phone `390 x 844`
- in-match HUD + a fight: desktop and phone
- online lobby (desktop)

The previous set is kept in `shots/` when present. Look for:

- every module changed, not only one (terrain, units, buildings, nodes, FX,
  overlay bars / rings, minimap, icons, brand mark)
- units and buildings readable against the terrain; team colours clearly
  different; Gloam units show the strain tell; enemy Core shows the strain
  banner
- Vale roofs pointed / round, Gloam broken / angular; Mass nodes gold, Ley vents
  cyan; selection ring + health bars readable on both teams
- phone shots: nothing clipped, HUD still sits above the canvas

### 3.5 Short manual smoke test

1. `npm run dev`, open `http://localhost:3000`, start Solo Normal.
2. Commander, starting units, buildings, nodes and terrain look right.
3. Build an Iron Extractor, a Land Factory, queue scouts / tanks / rocket units
   and watch a fight: muzzle flashes, tracers, rockets, shells, explosions,
   health bars, selection rings, order lines, wreck rings, blueprint ring + bar.
4. Find an enemy unit: strain tell visible; check the minimap (nodes, blips,
   radar circle, camera box).
5. Check the HUD cards and the start screen: icons and brand mark render.
6. Browser console: zero errors.

### 3.6 Live preview

After deploying the built `dist/` to the preview site, open it, start a match
and confirm the new bundle is served (new `index-<hash>.js`) with zero console
errors.

---

## 4. Swap recipes

- **Terrain only** — edit `terrain.ts` `drawTerrain(map)`. Keep `3200 x 2200`
  and the map data (outline, obstacles, node beds). Node sprites stay gold /
  cyan so they read on your ground.
- **Models only** — edit `models.ts` (`UNIT_HULL`, `UNIT_TURRET`, `BLD_BASE`,
  `BLD_GUN`, `warden`, `wardenPortrait`, `teamShape`, `tierOverlay`,
  `turretTierPips`, `generatorBoosted`). Stay inside `MODEL_HALF`, keep pivots
  and `PART_REACH`. Strain art layers on top of `UNIT_HULL`, so keep a clear
  silhouette for the 12 unit kinds.
- **FX only** — edit `fx.ts` (world FX + ground dabs), `overlay.ts` (bars,
  rings, auras, blueprints, order lines) and the three props in `fx-kit.ts`.
  Keep record lifetimes, caps and `spawn*` call order of `rand`.
- **Strain / doctrine only** — edit `strain.ts`. Keep three strains
  (`hollow`, `thornback`, `emberEye`), `STRAIN_ART_ID` mapping in
  `src/render/textures.ts` (`husk` → `hollow`, `thornback` → `thornback`,
  `embereye` → `emberEye`), enemy-only rule, and the SVG exports.
- **UI only** — edit `icons.ts`. Keep the icon keys used by the HUD
  (`ICON_META` names == `ICONS_FULL` keys) and the `BRAND_MARK` viewBox.
  Minimap art is `minimap.ts`.
- **Full redo** — change `palette.ts` first, then models, terrain, FX, overlay,
  strain, icons, minimap. Re-bake is automatic at match start. Update
  `ART_MANIFEST` rules if you change sizes.

---

## 5. Definition of done

- [ ] Only files in `src/art/` changed (plus `src/art/index.ts` if you added an
      entry point). No game, AI, balance, audio, net or HUD-behaviour edits.
- [ ] Every export name in `ART_MANIFEST` still exists with the same signature.
- [ ] No external image / audio / font files, no new dependencies, no
      `Math.random()` in live art, no own RAF / timers.
- [ ] `npm run typecheck` exits 0; `npm run build` exits 0.
- [ ] Browser suite 37/37 with zero console errors on a local preview build.
- [ ] New shots taken and compared with the old set (start, fight desktop +
      phone, lobby).
- [ ] Live preview serves the new bundle and shows zero console errors.
