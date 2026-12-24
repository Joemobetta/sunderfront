/* ============================================================================
   SUNDERFRONT — ART MANIFEST (one file that lists every visual entry point)

   Read this first, then ART-SWAP.md at the repo root.
   The whole visual layer lives in src/art/. Game logic (src/game/*), AI,
   balance, audio (src/audio/*) and HUD behaviour (src/ui/hud.ts DOM) do not
   contain art decisions.

   HOW TO READ THE TABLE
   - module : file to edit (all under src/art/ unless stated)
   - fn     : exported name (function, table, constant or type)
   - draws  : what it draws (or what data it provides)
   - args   : arguments and their meaning
   - rules  : sizes / colours / limits it must respect
   - status : 'live'      = called by the running game every match
              'reference' = kept for preview/parity only; NOT called live
              'data'      = colours, sizes or style constants
              'glue'      = game-side caller; do not put looks here

   LIVE DRAW PATH (what actually appears on screen)
   Match start -> src/render/textures.ts createTextureBank(map):
     drawTerrain(map)                         -> terrain texture (3200 x 2200)
     registerModelTextures(...)               -> 180 model textures (units,
                                                  buildings, turrets, boosted gen)
       uses teamShape, tierOverlay, UNIT_HULL, UNIT_TURRET, BLD_BASE, BLD_GUN,
       turretTierPips, generatorBoosted, drawModel
     drawMassNode / drawVentNode / drawShadow -> node + shadow textures
     strainTransform + strainOverlay + UNIT_HULL -> 36 strained Gloam hulls
   Every frame -> src/render/renderer.ts:
     drawGround       -> drawNodePulse, drawBlightPatch, drawTelegraph,
                         drawRallyLine, drawRadarRange, drawRepairRange,
                         drawAttackReticle, drawBuildRangeRing, drawPlacementRing
     drawFx           -> spawn* builders (from events) + drawFxItem, drawPuff,
                         drawParticle, drawRocket, drawShell, drawBuildBeam,
                         drawReclaimBeam, drawScorch
     drawOverlay      -> drawRadarSweep, drawRepairAura, drawRepairLink,
                         drawEliteAura, drawBossAura, drawWreckRing,
                         drawBlueprintProgress, drawMoveOrderLine,
                         drawAttackOrderLine, drawReclaimOrderLine,
                         drawHoverRing, drawSelectionRing,
                         drawEnemyCommanderMarker, drawUnitHealthBar,
                         drawBuildingHealthBar
     sprite sync      -> WORLD_STYLE tints, alphas, pop/bob, float text
   HUD (src/ui/hud.ts) -> iconSvg, BRAND_MARK, wardenIconSvg, tierPipSvg,
                          strainIconSvg, doctrineIconSvg, drawMinimap
   ============================================================================ */
export * from './palette';
export * from './world-style';
export * from './models';
export * from './fx-kit';
export * from './fx';
export * from './overlay';
export * from './strain';
export * from './terrain';
export * from './icons';
export * from './minimap';

export type ArtStatus = 'live' | 'reference' | 'data' | 'glue';

export interface ArtEntry {
  module: string;
  fn: string;
  draws: string;
  args: string;
  rules: string;
  status: ArtStatus;
}

export interface ArtModule {
  file: string;
  role: string;
  status: ArtStatus;
}

/** Files of the art layer and the game-side glue, with their role. */
export const ART_MODULES: ArtModule[] = [
  { file: 'src/art/palette.ts', role: 'Colour tokens: VALE (hex), TEAM / TEAM_ART (faction sets), WORLD (Pixi numbers + fixed FX tints), TEAM_MAIN / TEAM_BRIGHT / TEAM_FX, TIER, hexNum, healthColor, eliteColor', status: 'data' },
  { file: 'src/art/world-style.ts', role: 'WORLD_STYLE: sprite tints, alphas, pop / bob motion, shadow sizes, ghost alpha, floating-text style', status: 'data' },
  { file: 'src/art/models.ts', role: 'Warden + portrait, 12 unit kinds (hull + turret parts), 10 building kinds (base + gun parts), boosted generator, team shape, tier overlay, turret pips, drawModel, registerModelTextures, sizes, pivots', status: 'live' },
  { file: 'src/art/fx-kit.ts', role: 'LIVE: texture props drawMassNode, drawVentNode, drawShadow. REFERENCE ONLY: Canvas 2D FX preview kit (projectiles, explosions, Canvas overlay kit, FX_META/FX_COUNTS)', status: 'live' },
  { file: 'src/art/fx.ts', role: 'Live world FX on Pixi Graphics: event spawn builders + event draws, projectiles, beams, puffs, particles, ground features, scorch', status: 'live' },
  { file: 'src/art/overlay.ts', role: 'Live overlay on Pixi Graphics: health bars, selection / hover rings, enemy Commander marker, order lines, radar sweep, repair links, elite / boss auras, wreck rings, blueprint progress', status: 'live' },
  { file: 'src/art/strain.ts', role: 'Gloam strain art: STRAIN_BY_ID, strainTransform, strainOverlay, drawStrainModel, glyphs, icons, banners, fxStrainSpawn, doctrine glyphs / banners, inline SVG strings', status: 'live' },
  { file: 'src/art/terrain.ts', role: 'Baked Atlantis-steampunk map canvas: light walkable lanes/pads, dark blocked discs, causeway, node beds (drawTerrain)', status: 'live' },
  { file: 'src/art/icons.ts', role: 'UI icon set (43 icons), Warden icons, tier pips, ICON_META, BRAND_MARK favicon: inline SVG strings', status: 'live' },
  { file: 'src/art/minimap.ts', role: 'Minimap canvas (360 x 248): terrain thumbnail, nodes, radar circles, blueprints, buildings, units, enemy Commander warning, wrecks, ping, camera box', status: 'live' },
  { file: 'src/render/textures.ts', role: 'Bake glue: runs the Canvas 2D art once per match and wraps results in Pixi textures. Keep names/keys; see src/art/index.ts header', status: 'glue' },
  { file: 'src/render/renderer.ts', role: 'Sprite lifecycle + game-state sync. It calls src/art/fx.ts, overlay.ts, palette.ts, world-style.ts; edit only for behaviour, not for looks', status: 'glue' },
  { file: 'src/ui/hud.ts', role: 'DOM HUD. Builds MinimapFrame and calls drawMinimap; injects iconSvg / BRAND_MARK / strain and doctrine SVGs', status: 'glue' },
];

/** Every visual entry point, grouped by module. Edit the listed `fn` in `module`. */
export const ART_MANIFEST: ArtEntry[] = [
  /* ------------------------------------------------------------------ palette */
  { module: 'palette.ts', fn: 'VALE', status: 'data', draws: 'Hex palette for all Canvas 2D and SVG art (incl. Atlantis-steampunk brass/copper/crystal/stoneLight/slate/iron/parchment)', args: 'none (const object)', rules: 'Single source of hex hues. Vale moss/stone + brass trim + crystal core; Gloam char/rust + copper trim + ember core. Violet is enemy Drain elites only' },
  { module: 'palette.ts', fn: 'TEAM / TEAM_ART', status: 'data', draws: 'Faction colour sets: TEAM[0] Vale, TEAM[1] Gloam; TEAM_ART = {0, 1}', args: 'TeamArt: main, bright, dark, name + optional id, body, trim, core, fx, fxBright', rules: 'Every model draw reads body / main / dark / bright / core. Keep team 0 and 1 clearly different in hue and value' },
  { module: 'palette.ts', fn: 'BASE / INK / GLOW / CYAN', status: 'data', draws: 'Shorthand hex tokens: deepMoss body base, panel ink outline, brightGold glow, wardCyan accent', args: 'none', rules: 'Must stay members of VALE' },
  { module: 'palette.ts', fn: 'WORLD', status: 'data', draws: 'Numeric (0xRRGGBB) twin of VALE for Pixi layers + fixed FX tints (rocketFin, rocketBody, rocketCore, shellShadow, shellTrail, muzzleHot, explosionHot, pingRim, commanderRim, blastRim, repairMote, patchInner)', args: 'none', rules: 'Keep values equal to VALE where a hex twin exists' },
  { module: 'palette.ts', fn: 'TEAM_MAIN / TEAM_BRIGHT / TEAM_FX', status: 'data', draws: 'Per-team numeric sets [team0, team1]: rings + health accents / highlights / FX base', args: 'none', rules: 'Length 2, indexed by team 0 | 1' },
  { module: 'palette.ts', fn: 'TIER', status: 'data', draws: 'Art tier shown in game = 1 (T2/T3 textures exist and are baked)', args: 'none', rules: 'Gameplay value; do not change in an art swap' },
  { module: 'palette.ts', fn: 'hexNum', status: 'live', draws: 'Converts "#rrggbb" to 0xrrggbb for Pixi', args: '(hex: string) -> number', rules: 'Used for strain spawn colours from STRAIN_BY_ID' },
  { module: 'palette.ts', fn: 'healthColor', status: 'live', draws: 'Health bar fill colour from HP ratio', args: '(ratio 0..1) -> number', rules: '> 0.55 confirm green; > 0.28 vale gold; else danger red' },
  { module: 'palette.ts', fn: 'eliteColor', status: 'live', draws: 'Gloam elite aura colour', args: "(kind: 'blight' | 'mend' | 'drain') -> number", rules: 'blight = sickly green, mend = confirm green, drain = violet' },

  /* -------------------------------------------------------------- world-style */
  { module: 'world-style.ts', fn: 'WORLD_STYLE', status: 'data', draws: 'Sprite look constants: shadows (unit 3.05x2.15 r, flying 4.1x3.1 r, building 2.95x2.25 r, boss x1.75), hit flash tint 0xfff0e0, pop 0.62->1 over 0.24 s (unit) / 0.8->1 over 0.34 s (building), fly lift 12 + bob 2.4, blueprint ghost tint/alpha, wreck tint 0x55635a + alpha 0.78..0.42, ghost alpha 0.86/0.42, float text', args: 'none (const object)', rules: 'Alphas 0..1, sizes are multiples of entity radius, tints are 0xRRGGBB' },

  /* ------------------------------------------------------------------- models */
  { module: 'models.ts', fn: 'P', status: 'live', draws: 'Filled polygon with optional ink outline', args: '(ctx, pts: number[][], fill, stroke = INK, lw = 2)', rules: 'Canvas 2D path helper used by every model' },
  { module: 'models.ts', fn: 'R', status: 'live', draws: 'Rounded rectangle in model space (centre-based when drawn around 0,0)', args: '(ctx, x, y, w, h, r, fill)', rules: '2 px ink outline' },
  { module: 'models.ts', fn: 'C', status: 'live', draws: 'Circle with ink outline and optional glow', args: '(ctx, x, y, r, fill, glow?)', rules: '1.6 px ink outline; glow radius 10 blur' },
  { module: 'models.ts', fn: 'L', status: 'live', draws: 'Round-capped line', args: '(ctx, x1, y1, x2, y2, col, w = 3)', rules: 'Line cap round' },
  { module: 'models.ts', fn: 'WARDEN_LOOKS', status: 'live', draws: 'The 3 Warden looks: knight, seer, warden (+ name, role text)', args: 'none', rules: 'Order and ids are used by HUD buttons and icons' },
  { module: 'models.ts', fn: 'warden', status: 'live', draws: 'Warden hero for a look / team / tier (Knight: plume + shield, Seer: hood + orb staff, Warden: horn helm + spear). HUD icons come from icons.ts', args: '(ctx, look: knight | seer | warden | portrait, team: 0|1|TeamArt, tier = 1)', rules: 'Drawn in a ~116 x 164 box centred on (0,0); signature plate + tier trim; 3 tiers' },
  { module: 'models.ts', fn: 'wardenPortrait', status: 'live', draws: 'Large Warden portrait (same 3 looks, scaled up with backdrop frame)', args: '(ctx, look, team, tier = 1)', rules: 'Must fit a square canvas centred on (0,0); keep the look silhouette' },
  { module: 'models.ts', fn: 'UNIT_HULL', status: 'live', draws: 'Unit bodies, 12 kinds: commander, scout, raider, tank, rocket, swarm, heavy, artillery, builder, airscout, missile, siege; includes hull-only bodies for kinds with a rotating turret (tank, heavy, missile, siege, commander)', args: 'UNIT_HULL[kind](ctx, team: 0|1|TeamArt)', rules: 'Centred (0,0), facing +x, within MODEL_HALF[kind] (26..40). 3 colours: body, team band, one accent' },
  { module: 'models.ts', fn: 'UNIT_TURRET', status: 'live', draws: 'Rotating unit turrets for 5 kinds: tank, heavy, missile, siege, commander', args: 'UNIT_TURRET[kind](ctx, team)', rules: 'Pivot at (0,0), barrel along +x, no larger than its hull half-extent; reach must fit UNIT_TURRET_PIVOT + PART_REACH' },
  { module: 'models.ts', fn: 'UNIT_TURRET_PIVOT', status: 'live', draws: 'Turret pivot in model space per turret kind: { x, y, angle }', args: 'none', rules: 'Rotating part is drawn at this offset; reach <= 42/50/32/47/47 px (PART_REACH)' },
  { module: 'models.ts', fn: 'BLD_BASE', status: 'live', draws: 'Building bodies, 10 kinds: extractor, extractor2, generator, energyStorage, massStorage, factory, radar, repair, turret, pdd; turret + pdd are bases only', args: 'BLD_BASE[kind](ctx, team)', rules: 'Centred (0,0), top-down-ish, within MODEL_HALF[kind] (30..40); Vale pointed / Gloam broken roofs' },
  { module: 'models.ts', fn: 'BLD_GUN', status: 'live', draws: 'Rotating building guns for turret and pdd', args: 'BLD_GUN[kind](ctx, team)', rules: 'Pivot (0,0), barrel along +x, reach <= 46 px (turret) / 31 px (pdd)' },
  { module: 'models.ts', fn: 'BLD_GUN_PIVOT', status: 'live', draws: 'Gun pivot in model space per building kind: { x, y, angle }', args: 'none', rules: 'Gun sits at this offset on the base; buildings do not rotate' },
  { module: 'models.ts', fn: 'generatorBoosted', status: 'live', draws: 'Boosted generator body (normal generator + extra coil, glow, bolts)', args: '(ctx, team)', rules: 'Same centre/orientation as generator; baked as generator_boosted_t{n}' },
  { module: 'models.ts', fn: 'drawGeneratorVariant', status: 'live', draws: 'Generator normal or boosted', args: '(ctx, team, boosted: boolean)', rules: 'boosted = true must match generatorBoosted' },
  { module: 'models.ts', fn: 'UNITS / UNIT_META', status: 'live', draws: 'Merged unit draw table (hull + turret facing +x) and roster metadata [kind, name, role]', args: 'UNITS[kind](ctx, team)', rules: 'Roster order in UNIT_META defines UNIT_KINDS; do not reorder' },
  { module: 'models.ts', fn: 'BLD / BLD_META', status: 'live', draws: 'Merged building draw table and metadata [kind, name, role]', args: 'BLD[kind](ctx, team)', rules: 'Roster order in BLD_META defines BUILDING_KINDS; do not reorder' },
  { module: 'models.ts', fn: 'teamShape', status: 'live', draws: 'Team base plate under every baked model (Vale round, Gloam angular) with team band', args: '(ctx, team, halfExtent: number, building = false)', rules: 'halfExtent = MODEL_HALF[kind] (+8 for boosted generator); stays inside the baked square' },
  { module: 'models.ts', fn: 'tierOverlay', status: 'live', draws: 'Tier trim: T1 none/base, T2 extra pips/markings, T3 enlarged trim + glow', args: '(ctx, team, tier: 1|2|3, halfExtent)', rules: 'Layered over teamShape, never replaces the silhouette; T3 keeps core pip in registerModelTextures' },
  { module: 'models.ts', fn: 'turretTierPips', status: 'live', draws: 'Tier pips on rotating turret / gun textures (T2, T3)', args: '(ctx, team, tier)', rules: 'Must stay within the turret reach (PART_REACH)' },
  { module: 'models.ts', fn: 'MODEL_HALF', status: 'live', draws: 'Half-extent in model units of each of the 22 kinds', args: 'Record<ModelKind, number>', rules: 'Commander 36, scout 30, raider 30, tank 34, rocket 32, swarm 30, heavy 40, artillery 40, builder 36, airscout 26, missile 36, siege 40; extractor 32, extractor2 36, generator 34, energyStorage 30, massStorage 32, factory 40, radar 34, repair 32, turret 36, pdd 32' },
  { module: 'models.ts', fn: 'UNIT_VISUAL_SIZE', status: 'live', draws: 'World size in px of the unit sprite', args: 'Record<UnitKind, number>', rules: 'scout 56, raider 60, tank 64, rocket 64, heavy 96, artillery 86, builder 60, airscout 66, swarm 44, missile 74, siege 108, commander 104' },
  { module: 'models.ts', fn: 'BUILDING_VISUAL_SIZE', status: 'live', draws: 'World size in px of the building sprite', args: 'Record<BuildingKind, number>', rules: 'extractor 96, extractor2 110, generator 92, energyStorage 86, massStorage 88, factory 156, radar 100, repair 92, turret 88, pdd 82' },
  { module: 'models.ts', fn: 'drawModel', status: 'live', draws: 'Any of the 22 kinds merged with teamShape + tierOverlay (+ core pip at tier 3); accepts kind generatorBoosted', args: '(ctx, kind: ModelKind | generatorBoosted, team, tier = 1)', rules: 'Same look as the baked textures; throws on unknown kind' },
  { module: 'models.ts', fn: 'registerModelTextures', status: 'live', draws: 'Bakes all model textures into a bank: per team x tier 12 hulls + 5 turrets + 10 bases + 2 guns + 1 boosted generator = 30; total 180', args: '(bank: Record<string, T>, makeTexture: (size, draw) => T) -> number', rules: 'Keys: `${team}_${kind}_t${tier}`, `${team}_${kind}_turret_t${tier}`, `${team}_generator_boosted_t${tier}`. Texture size = visual size, bake scale = (size/2) / max(1.18*MODEL_HALF, PART_REACH)' },
  { module: 'models.ts', fn: 'MODELS / MODEL_COUNTS', status: 'data', draws: 'Namespace bundle of the model exports and exact counts (22 kinds, 180 textures, 18 Warden + 18 portrait variants)', args: 'none', rules: 'Counts are computed from the tables; keep them equal to the tables' },
  { module: 'models.ts', fn: 'drawScout .. drawWardenPortrait (repo-named wrappers)', status: 'live', draws: 'Drop-in wrappers with the old textures.ts names: drawScout, drawRaider, drawRocketUnit, drawSwarm, drawArtillery, drawBuilder, drawAirscout, drawTankHull, drawTankTurret, drawHeavyHull, drawHeavyTurret, drawMissileHull, drawMissileTurret, drawSiegeHull, drawSiegeTurret, drawCommanderHull, drawCommanderTurret, drawExtractor, drawExtractor2, drawGenerator, drawEnergyStorage, drawMassStorage, drawFactory, drawRadar, drawRepair, drawTurretBase, drawTurretGun, drawPddBase, drawPddGun, drawWarden, drawWardenPortrait', args: '(ctx, team: 0|1) or (ctx, look, team, tier) for Warden', rules: 'Thin wrappers over UNIT_HULL / UNIT_TURRET / BLD_BASE / BLD_GUN / warden' },

  /* ------------------------------------------------------------- fx-kit (live) */
  { module: 'fx-kit.ts', fn: 'drawMassNode', status: 'live', draws: 'Iron (Mass) node: scorched crater, cracks, crystal cluster; rich = 8 shards + gold arc brackets; optional twinkle by time', args: '(ctx, x, y, r, rich: boolean, time?, seed?)', rules: 'Baked at 112 px (normal, r = 46) and 124 px (rich, r = 52), centred; gold #e8b84b / #ffd97a crystals on deepMoss + char' },
  { module: 'fx-kit.ts', fn: 'drawVentNode', status: 'live', draws: 'Ley vent node: ringed containment well with cyan slit core and swirl arcs', args: '(ctx, x, y, r, time?, seed?)', rules: 'Baked at 100 px (r = 42), centred; wardCyan accent on deepMoss' },
  { module: 'fx-kit.ts', fn: 'drawShadow', status: 'live', draws: 'Soft elliptical drop shadow', args: '(ctx, x, y, w, h, alpha?)', rules: 'Baked at 96 x 96 px, centred, no fill colour outside black gradient; sprite alpha applied by WORLD_STYLE' },

  /* ------------------------------------------------------- fx-kit (reference) */
  { module: 'fx-kit.ts', fn: 'projTracer (alias fxTracer)', status: 'reference', draws: 'Canvas 2D preview of a tracer beam, racing head, muzzle/target pips', args: '(ctx, x1, y1, x2, y2, tm: TeamArt, k 0..1, heavy?)', rules: 'Live equivalent: drawFxItem with kind tracer. Same palette and line weights' },
  { module: 'fx-kit.ts', fn: 'projRocket', status: 'reference', draws: 'Preview of a rocket: fins, team band, cream nose, exhaust', args: '(ctx, x, y, angle, tm, time, big?)', rules: 'Live equivalent: drawRocket (big = damage >= 70, 1.35x)' },
  { module: 'fx-kit.ts', fn: 'projShell', status: 'reference', draws: 'Preview of an arced shell: ground shadow, trail, glow, core pip', args: '(ctx, x, y, angle, tm, k, big?, liftH?)', rules: 'Live equivalent: drawShell (big = splash >= 100, 1.35x)' },
  { module: 'fx-kit.ts', fn: 'fxMuzzle (alias muzzleTracer) / muzzleRocket / muzzleShell', status: 'reference', draws: 'Preview muzzle flashes: star flash / backblast cone + smoke ring / cannon flash + shock ring + debris', args: '(ctx, x, y, angle, tm, k, heavy? or big?)', rules: 'Live equivalent: drawFxItem kind muzzle (heavy sets radius 15 / 9)' },
  { module: 'fx-kit.ts', fn: 'impactTracer / impactRocket / impactShell', status: 'reference', draws: 'Preview impact bursts: sparks / explosion r 25 (big 34) / splash explosion + scorch ring', args: '(ctx, x, y, tm, k, heavy? / big?, seed?) or (ctx, x, y, radius, tm, k, big?, seed?)', rules: 'Live equivalents: drawFxItem tracer sparks particles + explosion' },
  { module: 'fx-kit.ts', fn: 'fxSummon / fxDome / fxEmbers / fxTrail', status: 'reference', draws: 'Preview signature FX: rotating rune summon circle, ward dome with rim runes, rising team embers, fading wake', args: '(ctx, x, y, r | w,h, tm, time, seed? | len?)', rules: 'Cyan = ward, gold = Vale, ember = Gloam' },
  { module: 'fx-kit.ts', fn: 'fxPing', status: 'reference', draws: 'Preview under-attack ping: red expanding rings + diamond, 2.1 s', args: '(ctx, x, y, tm, k, time?)', rules: 'Live equivalent: spawnUnderAttackFx / drawFxItem kind ping' },
  { module: 'fx-kit.ts', fn: 'fxExplosion', status: 'reference', draws: 'Preview explosion: flash, shock ring, inner ring; big adds outer ring + debris rays', args: '(ctx, x, y, radius, tm, k, big?, seed?)', rules: 'Live equivalent: spawnExplosionFx / drawFxItem kind explosion' },
  { module: 'fx-kit.ts', fn: 'flagMarker', status: 'reference', draws: 'Preview rally flag (pole + pennant + base ring)', args: '(ctx, x, y, tm, alpha?)', rules: 'Live equivalent: drawFlagMarker' },
  { module: 'fx-kit.ts', fn: 'fxMarker', status: 'reference', draws: 'Preview order marker: move diamond, attack reticle, rally flag + ring', args: "(ctx, x, y, mode: 'move'|'attack'|'rally', tm, k)", rules: 'Live equivalent: spawnMoveMarkerFx / drawFxItem kind marker' },
  { module: 'fx-kit.ts', fn: 'fxParticles / fxPuffs', status: 'reference', draws: 'Preview seeded spark burst / drifting smoke puffs', args: '(ctx, x, y, tm, k, seed?, count?, big?) / (ctx, x, y, k, seed?, count?, scale?)', rules: 'Seeded: same seed + k = same frame. Live: drawParticle / drawPuff' },
  { module: 'fx-kit.ts', fn: 'buildBeam / reclaimBeam', status: 'reference', draws: 'Preview build beam (worker to blueprint + motes + sparks) / reclaim beam (wreck to worker Mass motes, dashed when out of range)', args: '(ctx, x1, y1, x2, y2, tm, time, seed?, inRange?)', rules: 'Live equivalents: drawBuildBeam / drawReclaimBeam' },
  { module: 'fx-kit.ts', fn: 'radarSweep / repairLink / repairAura', status: 'reference', draws: 'Preview radar wedge + blips / heal link + plus sparkle / heal pulse ring', args: '(ctx, x, y, r, tm, time, seed?) / (ctx, x1, y1, x2, y2, tm, time, seed?) / (ctx, x, y, r, tm, time, seed?)', rules: 'Live equivalents: drawRadarSweep / drawRepairLink / drawRepairAura' },
  { module: 'fx-kit.ts', fn: 'selectionRing / hoverRing / orderLine', status: 'reference', draws: 'Preview selection ring (+ Commander ticks), hover ring, order lines by mode (move, attackMove, attack, reclaim, rally)', args: '(ctx, x, y, r, tm, time, commander?) / (ctx, x, y, r, time) / (ctx, x1, y1, x2, y2, mode, tm, time)', rules: 'Live equivalents: drawSelectionRing / drawHoverRing / drawMoveOrderLine / drawAttackOrderLine / drawReclaimOrderLine' },
  { module: 'fx-kit.ts', fn: 'healthBar', status: 'reference', draws: 'Preview health bar: team/amber/red fill, quarter pips, Commander chevron, highlight', args: '(ctx, x, y, w, ratio, tm, commander?, highlight?)', rules: 'Live equivalent: drawBar / drawUnitHealthBar (widths in UNIT_BAR_WIDTH)' },
  { module: 'fx-kit.ts', fn: 'blueprintArc / blueprintBar / pausedTicks', status: 'reference', draws: 'Preview blueprint progress ring + head pip, bar above site, paused "||" ticks', args: '(ctx, x, y, r, progress, tm, active, time) / (ctx, x, y, w, progress, tm, active) / (ctx, x, y, scale, time)', rules: 'Live equivalent: drawBlueprintProgress' },
  { module: 'fx-kit.ts', fn: 'wreckRing / enemyCommanderMarker / nodePulse', status: 'reference', draws: 'Preview wreck reclaim arc, enemy Commander marker, free-node pulse ring', args: '(ctx, x, y, r, frac, time, hover?, seed?) / (ctx, x, y, r, time) / (ctx, x, y, r, kind, rich, time, seed?)', rules: 'Live equivalents: drawWreckRing / drawEnemyCommanderMarker / drawNodePulse' },
  { module: 'fx-kit.ts', fn: 'attackReticle / placementRing / rangeRing / scorchDecal / damageFlash', status: 'reference', draws: 'Preview attack-move reticle, placement ghost ring (valid/invalid + snapped), range ring (radar/repair/build), burn decal, hit ring', args: '(ctx, x, y, ...) see signatures in file', rules: 'Live equivalents: drawAttackReticle / drawPlacementRing / drawRadarRange / drawRepairRange / drawBuildRangeRing / drawScorch' },
  { module: 'fx-kit.ts', fn: 'FX_META / FX_COUNTS', status: 'data', draws: 'Preview card list (45 cards: id, title, caption) and counts for the Canvas FX kit', args: 'none', rules: 'Descriptive only' },

  /* ---------------------------------------------------------------- fx (live) */
  { module: 'fx.ts', fn: 'MAX_SCORCH_MARKS', status: 'data', draws: 'Cap on explosion scorch marks kept on the decals layer = 90', args: 'none', rules: 'Renderer clears the decals layer above this count' },
  { module: 'fx.ts', fn: 'spawnFireFx', status: 'live', draws: 'Muzzle flash record (+ 2 smoke puffs for heavy guns)', args: '(x, y, team, heavy, rand) -> { fx, puffs }', rules: 'Life 0.075 s (0.11 heavy); colour TEAM_FX / TEAM_BRIGHT of the team; puff size 4..6, grow 16' },
  { module: 'fx.ts', fn: 'spawnUnderAttackFx', status: 'live', draws: 'Under-attack ping record', args: '(x, y) -> Fx', rules: 'Danger red 0xd9534f, life 2.1 s' },
  { module: 'fx.ts', fn: 'spawnTracerFx', status: 'live', draws: 'Tracer beam record + 2 (light) / 4 (heavy) hit sparks', args: '(x1, y1, x2, y2, team, heavy, rand) -> { fx, particles }', rules: 'Life 0.09 s (0.14 heavy); sparks 1.5..3.3 px, gold/cream, maxLife 0.3 s' },
  { module: 'fx.ts', fn: 'spawnExplosionFx', status: 'live', draws: 'Explosion record + 7 / 20 debris particles + 3 / 8 smoke puffs + scorch mark', args: '(x, y, radius, team, big, rand) -> { fx, particles, puffs, scorch }', rules: 'Life 0.4 s (0.62 big); scorch at radius*0.55 (min 9) / radius*0.95, alpha 0.22 / 0.34' },
  { module: 'fx.ts', fn: 'spawnMoveMarkerFx', status: 'live', draws: 'Order marker record: move / attack / rally', args: "(x, y, team, mode) -> Fx", rules: 'Life 0.68 s; attack marker gold 0xe8b84b, else TEAM_FX[team]' },
  { module: 'fx.ts', fn: 'spawnStrainSpawnFx', status: 'live', draws: 'Enemy spawn flash in the match strain colour', args: '(x, y, mainHex, glowHex, radius) -> Fx', rules: 'Life 0.45 s; radius = UNIT_VISUAL_SIZE[kind] * 0.3 (renderer); colours from STRAIN_BY_ID' },
  { module: 'fx.ts', fn: 'spawnEliteSpawnFx', status: 'live', draws: 'Gloam elite spawn ring + tick crown', args: "(x, y, elite: 'blight'|'mend'|'drain') -> Fx", rules: 'Life 0.9 s; colour eliteColor(elite); ring 26 -> 100 px' },
  { module: 'fx.ts', fn: 'spawnHealPulseFx', status: 'live', draws: 'Repair pulse ring', args: '(x, y, radius) -> Fx', rules: 'Life 0.65 s; confirm green 0x57b368' },
  { module: 'fx.ts', fn: 'spawnBlightBurstFx', status: 'live', draws: 'Blight patch burst', args: '(x, y, radius) -> Fx', rules: 'Life 0.7 s; sickly green 0x8fd14f' },
  { module: 'fx.ts', fn: 'spawnBossFx', status: 'live', draws: 'Tide Leviathan pulse: spawn / phase / coreOpen / coreClose / down', args: "(kind, x, y) -> Fx", rules: 'Life 1.4 / 1.1 / 0.9 / 0.9 / 1.8 s; big ring base 90 px, small 54 px; colours emberOrange / danger / goldBright / ash / goldBright' },
  { module: 'fx.ts', fn: 'spawnRocketExhaustFx', status: 'live', draws: 'Rocket exhaust smoke puff', args: '(x, y, ux, uy, rand) -> Puff', rules: '6 rand calls; size 3.2..5, grow 14, ash smoke, alpha 0.25, life 0.56 s' },
  { module: 'fx.ts', fn: 'drawFxItem', status: 'live', draws: 'Dispatches one Fx record: muzzle, ping, tracer, explosion, marker, strainSpawn, eliteSpawn, healPulse, blightBurst, bossPulse', args: '(g: Graphics, f: Fx, time: seconds)', rules: 'Record t = age; clamp t/life 0..1. Keep team colours, ring sizes and flash tints as in fx.ts' },
  { module: 'fx.ts', fn: 'drawPuff / drawParticle', status: 'live', draws: 'One smoke puff (alpha fades with life) / one spark (shrinks 0.45..1, alpha up to 1 at k*1.4)', args: '(g, p: Puff) / (g, p: Particle)', rules: 'Call after the renderer moves the record each frame' },
  { module: 'fx.ts', fn: 'rocketAim', status: 'live', draws: 'Unit vector + distance from rocket to its target', args: '({ x, y, tx, ty }) -> { ux, uy, len }', rules: 'len >= 1' },
  { module: 'fx.ts', fn: 'drawRocket', status: 'live', draws: 'Rocket dart: exhaust cones, fins, team band, cream nose, glow + hot pip', args: '(g, p: { x, y, tx, ty, team, damage })', rules: 'Big when damage >= 70: scale 1.35, twin team fins, larger glow; body 22 * s px long' },
  { module: 'fx.ts', fn: 'drawShell', status: 'live', draws: 'Arced shell: ground shadow, ember + gold trail, glow 15 px, hot core 4.2 px, cream pip, casing band; big adds team ring', args: '(g, p: { x, y, sx, sy, tx, ty, age, duration, splash, team })', rules: 'Big when splash >= 100 (scale 1.35); lift = sin(pi*t) * max(12, duration*38)' },
  { module: 'fx.ts', fn: 'drawBuildBeam', status: 'live', draws: 'Worker -> blueprint beam (7 px glow + 2.4 px bright line), 3 travelling motes, 4 site sparks', args: '(g, worker: { x, y, facing, radius, kind }, bp: { x, y, id, radius }, team, time)', rules: 'Emitter at worker.radius + 20 (commander) / 13 (other) along facing - 0.5; pulse 0.72..1 at 16 rad/s' },
  { module: 'fx.ts', fn: 'drawReclaimBeam', status: 'live', draws: 'Wreck -> worker Mass beam: gold glow + bright line, 5 motes, worker ring; dashed gold line when out of range', args: '(g, wreck: { x, y }, worker: { x, y, id, team }, inRange, time)', rules: 'Range check stays in the renderer; in range uses gold 0xe8b84b / 0xffd97a' },
  { module: 'fx.ts', fn: 'drawNodePulse', status: 'live', draws: 'Free-node ground pulse ring (Iron gold, vent cyan; rich Iron adds 7 px second ring)', args: '(g, node: { x, y, radius, id, type, richness }, time)', rules: 'Pulse 0.5 + 0.5 sin(time*2.3 + id*1.17); ring at radius + 7 + pulse*3.5' },
  { module: 'fx.ts', fn: 'drawBlightPatch', status: 'live', draws: 'Blight elite death patch: sickly fill + 3 rings, shrinking inner ring', args: '(g, p: { x, y, radius, ttl, maxTtl, id }, time)', rules: 'Sickly 0x8fd14f, inner 0xb7e06a, shrink ring confirm green' },
  { module: 'fx.ts', fn: 'drawTelegraph', status: 'live', draws: 'Danger telegraph: lane (rectangle), swipe (2.3 rad wedge), slam (radius 96) or charge (unit radius + 26 ring + reach line)', args: '(g, t: TelegraphView | null, ux, uy, uRadius, uRange)', rules: 'Danger red fill 0.1 / stroke 0.75, coral edge; p = t/dur; charge reach = range * 1.2' },
  { module: 'fx.ts', fn: 'drawRallyLine', status: 'live', draws: 'Factory rally point: dashed team line from building edge + flag', args: '(g, sx, sy, x, y, color)', rules: 'Dash 14 / gap 10, width 2, alpha 0.5; flag alpha 0.9' },
  { module: 'fx.ts', fn: 'drawRadarRange', status: 'live', draws: 'Radar Array sensor circle (dashed)', args: '(g, x, y, radius, color, emphasize, phase)', rules: '78 dashes; width 2.6 / 1.6, alpha 0.4 / 0.13; phase = time * 0.05 + building id; radius = sensorRadius ?? 900' },
  { module: 'fx.ts', fn: 'drawRepairRange', status: 'live', draws: 'Repair Bay radius circle', args: '(g, x, y, radius, emphasize)', rules: 'Confirm green; width 2.4 / 1.6, alpha 0.36 / 0.13; radius = repairRadius ?? 320' },
  { module: 'fx.ts', fn: 'drawAttackReticle', status: 'live', draws: 'Attack-move cursor reticle: gold ring r 15 +- 2, centre dot, 4 ticks', args: '(g, x, y, time)', rules: 'Gold 0xe8b84b, stroke 2 px' },
  { module: 'fx.ts', fn: 'drawBuildRangeRing', status: 'live', draws: 'Builder range circle while placing a building', args: '(g, x, y, range, color, alpha, phase)', rules: '34 dashes, width 2; alpha 0.5 (builder) / 0.34 (commander); phase = time * 0.08; range 300 / 470' },
  { module: 'fx.ts', fn: 'drawPlacementRing', status: 'live', draws: 'Building placement ring: fill 0.1, ring 2.6 px, centre dot, optional 46 px snap ring, red X when invalid', args: '(g, x, y, radius, valid, snapped)', rules: 'Valid confirm green 0x57b368, invalid danger red 0xd9534f, snap gold' },
  { module: 'fx.ts', fn: 'drawScorch / drawDashedCircle / drawDashedLine / drawFlagMarker', status: 'live', draws: 'Primitives: burn ellipse (scorch 0x0b1512), dashed circle (56% arc), dashed line (round caps), rally flag', args: '(g, ...) see signatures in file', rules: 'Shared by fx.ts and overlay.ts; keep calling convention (Graphics, world px)' },

  /* ----------------------------------------------------------- overlay (live) */
  { module: 'overlay.ts', fn: 'drawBar', status: 'live', draws: 'Shared bar: dark backing, colour fill, top highlight strip, quarter pips at width >= 34, cream/white border', args: '(g, cx, cy, width, ratio, color, height, highlight = false)', rules: 'Corner radius <= 3; border inset 1.8 px; highlight border 1.8 px white 0.95, else 1.4 px cream 0.72' },
  { module: 'overlay.ts', fn: 'UNIT_BAR_WIDTH / UNIT_BAR_YOFF / BUILDING_BAR_WIDTH', status: 'data', draws: 'Bar width (px) and vertical offset (px) per unit / building kind; boss 110 x 64, commander 62 x 37, squad 21..52 x 18..42; factory 68, others 42..50', args: 'Record<string, number>', rules: 'Must stay readable at 390 px phone width; fallback 25 / 22 / 42' },
  { module: 'overlay.ts', fn: 'drawUnitHealthBar', status: 'live', draws: 'Unit health bar + Commander chevron, elite diamond pip, boss crown + side pips', args: '(g, u: { x, y, kind, team, hp, maxHp, isBoss, enraged, elite }, selected, hovered)', rules: 'Bar heights 4.4 / 6 (commander) / 8 (boss); healthColor(pct); highlight when selected, hovered or elite; the renderer hides full-HP bars outside combat' },
  { module: 'overlay.ts', fn: 'drawBuildingHealthBar', status: 'live', draws: 'Building health bar (height 5.4 px, centred radius + 26 factory / 20 other px above)', args: '(g, b: { x, y, radius, kind, team, hp, maxHp }, selected, hovered)', rules: 'Width from BUILDING_BAR_WIDTH; healthColor(pct); highlight when selected or hovered' },
  { module: 'overlay.ts', fn: 'drawRadarSweep', status: 'live', draws: 'Radar Array sweep wedge over the building: 38 px radius, wedge + rim arc + centre dot', args: '(g, x, y, id, time)', rules: 'wardCyan 0x6fd8d2; wedge 0.55 rad at 1.5 rad/s + id; fill 0.14, arc 0.55, dot 0.9' },
  { module: 'overlay.ts', fn: 'drawRepairAura', status: 'live', draws: 'Repair Bay self pulse ring (radius 36 + pulse * 5)', args: '(g, x, y, id, time)', rules: 'Confirm green, width 2.4, alpha 0.25..0.5' },
  { module: 'overlay.ts', fn: 'drawRepairLink', status: 'live', draws: 'Repair Bay -> patient link: dashed line, travelling mote, plus-sign sparkle at patient', args: '(g, bx, by, ex, ey, linkIndex 1..6, time)', rules: 'Confirm green; mote 3.4 px 0xb8ffe0; plus at ey - 12, half-arm 0.6..1.0 * 5 px; renderer limits to 6 links to damaged allies in repairRadius' },
  { module: 'overlay.ts', fn: 'drawEliteAura', status: 'live', draws: 'Gloam elite aura: blight thorn crown, mend rings + plus, drain violet tendrils; fleeing zigzag above', args: '(g, u: { x, y, radius, id, kind, elite, fleeing }, time)', rules: 'rr = radius + 24 (siege/heavy) or 16; blight sickly, mend confirm, drain violet 0x8a5fc0; mend ring 120 + pulse*14' },
  { module: 'overlay.ts', fn: 'drawBossAura', status: 'live', draws: 'Tide Leviathan aura rings, chest core at facing * 34 (open = gold flash + dashed ring + white core; closed = rust scar), selected dashed ring at radius + 52', args: '(g, u: { x, y, radius, facing, id, enraged, coreOpen }, time, selected)', rules: 'Envelope emberOrange 0xe06a2c, danger red when enraged; outer ring radius + 30 + pulse*6, enraged + 46 + pulse*8' },
  { module: 'overlay.ts', fn: 'drawWreckRing', status: 'live', draws: 'Wreck reclaim ring: dark base, gold arc for reclaimable Iron left, pulsing diamond pip, cream hover ring', args: '(g, w: { x, y, radius, id, frac, hovered }, time)', rules: 'Ring at radius + 12; base 5 px 0.5, arc 3.2 px gold 0.86; pip at r + 7, 5 px half-width' },
  { module: 'overlay.ts', fn: 'drawBlueprintProgress', status: 'live', draws: 'Blueprint ring at radius + 9 (dark base, team arc, head pip), bar 25 px above site, paused "||" ticks 31 px above when inactive', args: '(g, bp: { x, y, kind, radius, progress, team }, active, time)', rules: 'Bar width 62 (factory) / 46; arc 4.2 px bright when active (0.96) else team FX (0.62); idle bar ash 0x7a756e' },
  { module: 'overlay.ts', fn: 'drawMoveOrderLine', status: 'live', draws: 'Move / attack-move order: dashed line + 10 px destination diamond', args: '(g, x1, y1, x2, y2, attackMove, team)', rules: 'Dash 9 / gap 8, width 1.8, alpha 0.3; gold for attack-move, TEAM_FX[team] for move; diamond 0.8' },
  { module: 'overlay.ts', fn: 'drawAttackOrderLine', status: 'live', draws: 'Attack order: coral dashed line + dashed target ring', args: '(g, x1, y1, tx, ty, targetRadius, time)', rules: 'Coral 0xe07856; target ring at radius + 8, 12 dashes, phase time * 1.4' },
  { module: 'overlay.ts', fn: 'drawReclaimOrderLine', status: 'live', draws: 'Reclaim order: gold dashed line to the wreck', args: '(g, x1, y1, x2, y2)', rules: 'Gold 0xe8b84b, width 1.8, alpha 0.32' },
  { module: 'overlay.ts', fn: 'drawHoverRing', status: 'live', draws: 'Hover ring: thin cream ring at radius + 16 (building) / + 11 (unit)', args: '(g, x, y, radius, isBuilding, time)', rules: 'Width 1.8, alpha 0.42 + 0.14 sin(time * 5)' },
  { module: 'overlay.ts', fn: 'drawSelectionRing', status: 'live', draws: 'Selection ring: team halo (radius + 8, 5 px, 0.16), white ring (+ 3, 2.2 px), team-bright ring (2.6 px); Commander adds 4 rotating white ticks', args: '(g, e: { x, y, radius, team, isBuilding, isCommander }, time)', rules: 'Offset + 15 building / + 10 unit; ticks from radius + 2 to + 10 at 0.7 rad/s' },
  { module: 'overlay.ts', fn: 'drawEnemyCommanderMarker', status: 'live', draws: 'Scouted enemy Commander marker: dashed red ring, red halo, red diamond + rim + dot + chevron above', args: '(g, x, y, radius, time)', rules: 'Ring at radius + 21 + pulse * 3, 8 dashes, phase time * 0.8; marker 50 px above radius; danger red + cream rim 0xfff2ea' },

  /* -------------------------------------------------------------------- strain */
  { module: 'strain.ts', fn: 'STRAIN_PALETTE / STRAINS / STRAIN_BY_ID', status: 'data', draws: 'Strain colour subset and the 3 strains (hollow, thornback, emberEye): main, glow, trim, name, tell text', args: 'Record<StrainId, StrainArt>', rules: 'Tael palette only; no violet (reserved for Drain elites); enemy side only' },
  { module: 'strain.ts', fn: 'STRAIN_FAST_KINDS / STRAIN_EXTRA_ARMOR_KINDS / STRAIN_RANGED_KINDS', status: 'data', draws: 'Unit kind groups that get the longest streamers (fast), extra armour (heavy/siege/tank) and largest optics (ranged) per strain', args: 'UnitKind[]', rules: 'Kinds must exist in UNIT_KINDS' },
  { module: 'strain.ts', fn: 'strainTransform', status: 'live', draws: 'Silhouette scale (scaleX, scaleY) applied to the enemy hull under the strain', args: "(strain: StrainId) -> { scaleX, scaleY }", rules: 'Baked with 0.86 bake factor so streamers / spikes fit the texture' },
  { module: 'strain.ts', fn: 'strainOverlay', status: 'live', draws: 'One small consistent tell on every enemy unit: silhouette trim + tint (Hollow streamers, Thornback spikes, Ember-Eye optics), layered over T1-T3', args: '(ctx, strain, kind: UnitKind, tier = 2)', rules: 'Layer over hull, never replace the silhouette; T1 base tell, T2 + pips, T3 enlarged + glow; baked 36 hulls (12 kinds x 3 strains, tier 1)' },
  { module: 'strain.ts', fn: 'drawStrainModel', status: 'live', draws: 'Merged preview of a strained unit (hull + strainOverlay) in the enemy team colours', args: '(ctx, kind, strain, tier = 2)', rules: 'Not baked (bake uses strainTransform + hull + strainOverlay); keep parity' },
  { module: 'strain.ts', fn: 'strainGlyph / strainIcon / drawCoreStrainBanner', status: 'live', draws: 'Strain banner glyph (size px), filled icon (size px), Core banner art (strain name plate + wave)', args: '(ctx, strain, size) / (ctx, strain, size) / (ctx, strain, wave = 0)', rules: 'Must read at HUD size; Canvas 2D, centred on (0,0)' },
  { module: 'strain.ts', fn: 'fxStrainSpawn', status: 'live', draws: 'Canvas preview of the strain spawn flash (ring + column)', args: '(ctx, strain, t01 0..1, radius)', rules: 'Live game uses spawnStrainSpawnFx / drawFxItem kind strainSpawn with the same colours' },
  { module: 'strain.ts', fn: 'DOCTRINES / DOCTRINE_BY_ID / doctrineGlyph / drawDoctrineBanner', status: 'live', draws: 'AI doctrine art for aggressor, turtle, swarm: glyph (size px) and banner (w x h, default 340 x 84)', args: '(ctx, doctrine, size) / (ctx, doctrine, w = 340, h = 84)', rules: 'Canvas 2D, centred on (0,0)' },
  { module: 'strain.ts', fn: 'strainIconSvg / doctrineIconSvg / doctrineBannerSvg', status: 'live', draws: 'Inline SVG strings for HUD: strain icon, doctrine icon, doctrine banner', args: '(strain) / (doctrine) / (doctrine) -> string', rules: 'Must return a complete <svg> ... </svg> string; no external files or URLs; uses STRAIN_PALETTE hex colours' },
  { module: 'strain.ts', fn: 'STRAIN_COUNTS / STRAIN_ART', status: 'data', draws: 'Strain counts and namespace bundle', args: 'none', rules: 'Descriptive' },

  /* ------------------------------------------------------------------- terrain */
  { module: 'terrain.ts', fn: 'drawTerrain', status: 'live', draws: 'Atlantis-steampunk map as a 3200 x 2200 canvas; walkability clarity: light walkable ground/lanes/bridges/pads, dark blocked water/cliff/forest/ruin/crystal discs at exact obstacle footprints; seeded by map.id', args: '(map: MapData) -> HTMLCanvasElement', rules: 'Must return the full 3200 x 2200 canvas; map outline / nodes / obstacles come from the map data, do not move gameplay terrain. Palette: VALE parchment/stoneLight walkable, brass lane inlay, crystal/ember accents, dark blocked discs. What you see is where you can walk' },

  /* --------------------------------------------------------------------- icons */
  { module: 'icons.ts', fn: 'ICONS_FULL', status: 'live', draws: '43 HUD / command-card icons as inline SVG strings, keyed by name', args: 'Record<string, string>', rules: 'Each value a complete <svg viewBox="0 0 24 24">... string with currentColor / palette hex; no external images' },
  { module: 'icons.ts', fn: 'WARDEN_ICONS', status: 'live', draws: 'Warden look icons keyed knight, seer, warden', args: 'Record<string, string>', rules: 'Inline SVG strings, same viewBox as ICONS' },
  { module: 'icons.ts', fn: 'TIER_PIPS', status: 'live', draws: 'Tier pips keyed 1, 2, 3', args: 'Record<string, string>', rules: 'Inline SVG strings' },
  { module: 'icons.ts', fn: 'ICON_META', status: 'data', draws: 'Icon metadata list: name, label, group, silhouette notes', args: 'IconMeta[]', rules: 'Keep names equal to ICONS_FULL keys' },
  { module: 'icons.ts', fn: 'iconSvg / wardenIconSvg / tierPipSvg', status: 'live', draws: 'Lookup helpers returning the SVG string (fallback = generic glyph when the key is missing)', args: '(name: string) -> string', rules: 'Never return undefined; HUD injects the result with innerHTML' },
  { module: 'icons.ts', fn: 'BRAND_MARK', status: 'live', draws: 'SUNDERFRONT brand mark SVG (viewBox 0 0 36 36), also used for the favicon and start screen', args: 'string', rules: 'Inline SVG only, no <script>, no external href' },

  /* ------------------------------------------------------------------- minimap */
  { module: 'minimap.ts', fn: 'MINIMAP_COLORS', status: 'data', draws: 'Minimap colour set: pale parchment walkable backdrop, dark blocked terrain, gold/cyan nodes with pale cores, outlined team blips, radar, wreck amber, ping, camera box, brass frame', args: 'none', rules: 'Keep light=walkable / dark=blocked contrast and team colours readable at 360x248' },
  { module: 'minimap.ts', fn: 'drawMinimap', status: 'live', draws: 'Whole minimap frame: terrain thumbnail, dim veil, nodes (r 3.4 mass / 2.8 vent), radar ellipses, blueprint squares, building squares, unit blips, scouted enemy Commander warning, wreck rings, under-attack ping, camera viewport box', args: '(ctx: CanvasRenderingContext2D, f: MinimapFrame)', rules: 'Canvas is 360 x 248 CSS px (HUD #minimap); map 3200 x 2200 scaled to fit. Order: terrain -> veil -> nodes -> radars -> blueprints -> buildings -> units -> wrecks -> ping -> camera. Sizes: blip 1.7..5.4 px, blueprint square 5 / 8, building square 6 / 7 / 10, enemy Commander ring 7.5 + pulse*2.5' },
  { module: 'minimap.ts', fn: 'MinimapFrame / minimapUnitRadius / minimapBlueprintSize / minimapBuildingSize', status: 'live', draws: 'Plain frame interface (no game logic) + size helpers used by the HUD to build it', args: 'see minimap.ts', rules: 'HUD fills the frame; drawMinimap only draws' },
];

/** Count of manifest entries by status (handy for docs / checks). */
export const ART_MANIFEST_COUNTS = {
  total: ART_MANIFEST.length,
  live: ART_MANIFEST.filter((e) => e.status === 'live').length,
  reference: ART_MANIFEST.filter((e) => e.status === 'reference').length,
  data: ART_MANIFEST.filter((e) => e.status === 'data').length,
  modules: ART_MODULES.length,
};
