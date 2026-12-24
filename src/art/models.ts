import { BASE, CYAN, GLOW, INK, TEAM, TEAM_ART, VALE } from './palette';
import type { Team, TeamArt, Tier } from './palette';
/* ============================================================================
   SUNDERFRONT — ART MODELS v2 · THE SUNDERED VALE (Canvas 2D)

   Swappable model pack: the Warden hero + portrait (3 looks x 2 teams x 3
   tiers), the 12 unit kinds (hull + rotating turret parts), the 10 building
   kinds (base + gun parts), the boosted generator variant, team shape, tier
   overlay, turret tier pips, the dispatcher drawModel() and the texture
   registry registerModelTextures().

   Contract: every draw fn takes (ctx, ..., team, tier) and draws centred on
   (0, 0), facing +x, using only the passed 2D context. Colours come from
   ./palette (VALE / TEAM). Sizes live in MODEL_HALF, UNIT_VISUAL_SIZE and
   BUILDING_VISUAL_SIZE below; pivots in UNIT_TURRET_PIVOT / BLD_GUN_PIVOT.
   Bake glue: src/render/textures.ts. Manifest: src/art/index.ts. Guide:
   ART-SWAP.md. Do not change gameplay values here.
   ============================================================================ */

/* ============================================================================
   Sunderfront — FULL artwork pass, part A: MODELS (Bogey, artwork only)
   TypeScript fragment mirroring models.js body-for-body, with typed
   signatures matching src/render/textures.ts conventions:
   drawX(ctx: CanvasRenderingContext2D, team: Team), centred at 0,0,
   facing +x. Code-drawn Canvas 2D only; no image files, no generated
   images. Three colours per model: team body (deep moss Vale / char Gloam), team band
   (Vale #2ea36b / Gloam #c93b2a), one glowing accent (GLOW or CYAN).
   Shape-first silhouettes, readable at 390x844 phone size.

   Self-contained: constants, TEAM_ART and the P/R/C/L helpers are defined
   below (same values as the sample / TEAM_ART in textures.ts), so this can
   be dropped into textures.ts and the duplicates deleted, or kept as its
   own module. The ONLY external type it may want is Pixi's Texture, and
   only if the host's makeTexture returns one:
     import type { Texture } from 'pixi.js'; // host-side, not required here
   registerModelTextures() therefore takes the host makeTexture(size, draw)
   as a callback parameter and stays generic over its return type.
   Map looks, music/sound and enemy variants are teammates' areas: not here.
   ============================================================================ */

export type WardenLook = 'knight' | 'seer' | 'warden';
export type UnitKind =
  | 'commander' | 'scout' | 'raider' | 'tank' | 'rocket' | 'swarm'
  | 'heavy' | 'artillery' | 'builder' | 'airscout' | 'missile' | 'siege';
export type BuildingKind =
  | 'extractor' | 'extractor2' | 'generator' | 'energyStorage' | 'massStorage'
  | 'factory' | 'radar' | 'repair' | 'turret' | 'pdd';
export type ModelKind = UnitKind | BuildingKind;
export type Ctx = CanvasRenderingContext2D;
/** A part body: receives the resolved team entry. */
export type TeamDraw = (c: Ctx, t: TeamArt) => void;
/** A wrapped part: accepts a team index (repo style) or a team entry. */
export type ModelPartDraw = (c: Ctx, team: Team | TeamArt) => void;


/* Host helpers (identical behaviour to the sample's P/R/C/L). */
export function P(c: Ctx, pts: number[][], fill: string, stroke: string | null = INK, lw = 2): void {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  c.closePath(); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function R(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
}
export function C(c: Ctx, x: number, y: number, r: number, fill: string, glow?: string | null): void {
  if (glow) { c.save(); c.shadowColor = glow; c.shadowBlur = 10; }
  c.beginPath(); c.arc(x, y, r, 0, 7);
  c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  if (glow) c.restore();
}
export function L(c: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, w = 3): void {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}

/* Resolve a team index or TEAM entry to the TEAM entry object. */
function teamOf(team: Team | TeamArt): TeamArt { return typeof team === 'number' ? TEAM[team] : team; }

/* Wrap a {kind: draw(c, teamEntry)} table so every entry also accepts a
   team index. Bodies below always receive the resolved entry as `t`. */
function teamDraws<K extends string>(table: Record<K, TeamDraw>): Record<K, ModelPartDraw> {
  const out = {} as Record<K, ModelPartDraw>;
  for (const k of Object.keys(table) as K[]) {
    out[k] = (c, team) => table[k](c, teamOf(team));
  }
  return out;
}

/* Small shared detail: track/wheel tread ticks inside a rounded rect. */
function tread(c: Ctx, x: number, y: number, w: number, h: number, t: TeamArt): void {
  R(c, x, y, w, h, Math.min(5, h / 2), (t.body ?? BASE));
  for (let dx = x + 7; dx < x + w - 3; dx += 8) L(c, dx, y + 2.5, dx, y + h - 2.5, t.dark, 2.4);
  L(c, x + 3, y + h / 2, x + w - 3, y + h / 2, metal(t), 1.6); /* brass/copper track spine */
  for (let dx = x + 7; dx < x + w - 3; dx += 16) rivet(c, dx, y + h / 2, t, 1.5);
}


/* ============================================================================
   ATLANTIS-TECH STEAMPUNK DETAIL (approved style conversion)
   High-res 64-bit retro medieval: mossy stone plates, brass (Vale) / copper
   (Gloam) rivets, gears and pipes, teal crystal cores (Vale) vs ember
   cracks and spikes (Gloam), gold accents. Shared private helpers only;
   detailModel() is called from drawModel() AND registerModelTextures() so
   merged draws and live baked textures match, turret detail rides in
   turretTierPips(), Warden/generator/teamShape/tierOverlay call their own
   detail in place. Deterministic: no Math.random, no timers/animation.
   All anchors stay inside MODEL_HALF (tier/team markers keep their existing
   1.18x envelope); strokes/rivets are sized to read at 24 px.
   ============================================================================ */
function gloam(t: TeamArt): boolean { return t.id === 1; }
function metal(t: TeamArt): string { return t.trim ?? (gloam(t) ? VALE.copper : VALE.brass); }
function metalHi(t: TeamArt): string { return gloam(t) ? VALE.emberOrange : VALE.brassBright; }
function stoneCol(t: TeamArt): string { return gloam(t) ? VALE.slate : VALE.stoneLight; }
function coreCol(t: TeamArt): string { return t.core ?? GLOW; }
function dot(c: Ctx, x: number, y: number, r: number, fill: string): void {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill();
}
function rivet(c: Ctx, x: number, y: number, t: TeamArt, r = 1.7): void {
  dot(c, x, y, r, metal(t)); dot(c, x - r * 0.3, y - r * 0.3, r * 0.45, metalHi(t));
}
function rivetRow(c: Ctx, x1: number, y1: number, x2: number, y2: number, n: number, t: TeamArt): void {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1);
    rivet(c, x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, t);
  }
}
/* Toothed brass/copper gear with glowing hub — the steampunk signature. */
function gear(c: Ctx, x: number, y: number, r: number, t: TeamArt, teeth = 8): void {
  for (let i = 0; i < teeth; i++) {
    const a = i * Math.PI * 2 / teeth + 0.39;
    L(c, x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68,
         x + Math.cos(a) * r, y + Math.sin(a) * r, metal(t), Math.max(2, r * 0.34));
  }
  c.beginPath(); c.arc(x, y, r * 0.7, 0, 7);
  c.strokeStyle = metal(t); c.lineWidth = Math.max(1.8, r * 0.3); c.stroke();
  c.beginPath(); c.arc(x, y, r * 0.42, 0, 7);
  c.strokeStyle = VALE.iron; c.lineWidth = 1.6; c.stroke();
  dot(c, x, y, Math.max(1.6, r * 0.26), coreCol(t));
}
/* Iron pipe with a brass/copper core line and riveted joints. */
function pipe(c: Ctx, pts: number[][], t: TeamArt, w = 4.2): void {
  for (const [col, lw] of [[VALE.iron, w], [metal(t), w * 0.4]] as [string, number][]) {
    c.beginPath();
    pts.forEach((pt, i) => (i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1])));
    c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  }
  for (const pt of pts) rivet(c, pt[0], pt[1], t, 1.5);
}
/* Faceted crystal shard (Vale teal / Gloam ember), tip along unit (dx,dy). */
function shard(c: Ctx, x: number, y: number, s: number, t: TeamArt, dx = 0, dy = -1): void {
  const px = -dy, py = dx, col = gloam(t) ? VALE.emberOrange : VALE.crystal;
  c.save(); c.shadowColor = col; c.shadowBlur = 7;
  P(c, [[x + dx * s, y + dy * s], [x + px * s * 0.42, y + py * s * 0.42],
        [x - dx * s * 0.35, y - dy * s * 0.35], [x - px * s * 0.42, y - py * s * 0.42]], col, INK, 1.4);
  c.restore();
  L(c, x + dx * s * 0.85, y + dy * s * 0.85, x - dx * s * 0.2, y - dy * s * 0.2,
    gloam(t) ? VALE.brightGold : VALE.textCream, 1.5);
  if (!gloam(t)) L(c, x, y, x + px * s * 0.42, y + py * s * 0.42, VALE.crystalDeep, 1.4);
}
/* Ancient stone plate: pale mossy stone (Vale) / dark slate (Gloam),
   metal-bound edge, corner rivets, one chisel seam. */
function plate(c: Ctx, x: number, y: number, w: number, h: number, t: TeamArt): void {
  c.save(); c.globalAlpha = 0.94;
  c.beginPath(); c.roundRect(x, y, w, h, Math.min(4, h / 2));
  c.fillStyle = stoneCol(t); c.fill();
  c.strokeStyle = metal(t); c.lineWidth = 1.9; c.stroke(); c.restore();
  L(c, x + 3, y + h / 2, x + w - 3, y + h / 2, gloam(t) ? VALE.iron : VALE.paleMoss, 1.5);
  rivet(c, x + 3.4, y + 3.4, t, 1.4); rivet(c, x + w - 3.4, y + 3.4, t, 1.4);
  rivet(c, x + 3.4, y + h - 3.4, t, 1.4); rivet(c, x + w - 3.4, y + h - 3.4, t, 1.4);
}
function moss(c: Ctx, x: number, y: number, s: number): void {
  dot(c, x, y, s * 0.55, VALE.paleMoss); dot(c, x + s * 0.7, y + s * 0.25, s * 0.42, VALE.moss);
  dot(c, x - s * 0.65, y + s * 0.3, s * 0.38, VALE.moss); dot(c, x + s * 0.15, y - s * 0.4, s * 0.34, VALE.paleMoss);
}
function crack(c: Ctx, x: number, y: number, s: number, t: TeamArt): void {
  const pts = [[x - s, y - s * 0.4], [x - s * 0.3, y + s * 0.1], [x + s * 0.25, y - s * 0.25], [x + s, y + s * 0.35]];
  for (const [col, lw] of [[VALE.rust, 2.6], [VALE.emberOrange, 1.5]] as [string, number][]) {
    c.beginPath();
    pts.forEach((pt, i) => (i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1])));
    c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.stroke();
  }
  L(c, x - s * 0.3, y + s * 0.1, x - s * 0.55, y + s * 0.75, VALE.emberOrange, 1.4);
  dot(c, x + s * 0.25, y - s * 0.25, 1.6, coreCol(t));
}
/* Team weathering: living moss (Vale) vs ember cracks (Gloam). */
function weather(c: Ctx, x: number, y: number, s: number, t: TeamArt): void {
  if (gloam(t)) crack(c, x, y, s, t); else moss(c, x, y, s);
}
/* Gloam rear/side spike with copper edge; Vale gets a brass leaf fin. */
function fin(c: Ctx, x: number, y: number, dx: number, dy: number, s: number, t: TeamArt): void {
  const px = -dy, py = dx;
  P(c, [[x + px * s * 0.4, y + py * s * 0.4], [x + dx * s, y + dy * s],
        [x - px * s * 0.4, y - py * s * 0.4]], gloam(t) ? VALE.char : metal(t), INK, 1.5);
  L(c, x, y, x + dx * s * 0.9, y + dy * s * 0.9, metalHi(t), 1.7);
}
/* Visible tier progression at a kind anchor: T1 rivet, T2 gear,
   T3 gear + glowing crystal/ember shard + core ring. */
function tierBits(c: Ctx, t: TeamArt, tier: Tier, x: number, y: number, r = 6): void {
  if (tier >= 2) gear(c, x, y, r, t);
  else rivet(c, x, y, t, 2);
  if (tier === 3) {
    c.save(); c.shadowColor = coreCol(t); c.shadowBlur = 9;
    c.beginPath(); c.arc(x, y, r + 2.6, 0, 7);
    c.strokeStyle = coreCol(t); c.lineWidth = 2; c.stroke(); c.restore();
    shard(c, x, y - r - 3, r * 0.95, t);
  }
}
/* Brass/copper socket collar: riveted ring around a turret/gun socket. */
function collar(c: Ctx, x: number, y: number, r: number, t: TeamArt, tier: Tier): void {
  c.beginPath(); c.arc(x, y, r, 0, 7);
  c.strokeStyle = metal(t); c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(x, y, r - 2.6, 0, 7);
  c.strokeStyle = gloam(t) ? VALE.rust : VALE.crystalDeep; c.lineWidth = 1.6; c.stroke();
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.52;
    rivet(c, x + Math.cos(a) * r, y + Math.sin(a) * r, t, 1.5);
  }
  if (tier === 3) { shard(c, x - r, y, 6, t, -1, 0); shard(c, x + r, y, 6, t, 1, 0); }
}

/* Per-kind on-body detail. Anchors avoid turret/gun pivots and glowing
   cores so merged and split-baked art both stay readable. */
function detailModel(c: Ctx, kind: ModelKind, t: TeamArt, tier: Tier): void {
  const g = gloam(t);
  switch (kind) {
    case 'commander':
      plate(c, -23, 2, 9, 13, t); plate(c, 14, 2, 9, 13, t);
      collar(c, 0, -5, 11, t, tier);
      pipe(c, [[-18, 16], [0, 19], [18, 16]], t);
      weather(c, -19, -12, 4, t); weather(c, 19, 20, 3.4, t);
      tierBits(c, t, tier, -18, 9, 5.5); tierBits(c, t, tier, 18, 9, 5.5);
      break;
    case 'scout':
      band2(c, 16, -4.5, 16, 4.5, t); rivetRow(c, 8, 0, -12, 0, 4, t);
      pipe(c, [[2, -6], [-14, -14]], t, 3.4); pipe(c, [[2, 6], [-14, 14]], t, 3.4);
      weather(c, -16, -13, 3.6, t); weather(c, -16, 13, 3.6, t);
      fin(c, -20, 0, -1, 0, 7, t);
      tierBits(c, t, tier, -7, 0, 5);
      break;
    case 'raider':
      rivetRow(c, -22, -22, -4, -9, 4, t); rivetRow(c, -22, 22, -4, 9, 4, t);
      pipe(c, [[-20, -20], [-2, -7], [12, -3]], t, 3.4);
      pipe(c, [[-20, 20], [-2, 7], [12, 3]], t, 3.4);
      band2(c, 20, -3.5, 20, 3.5, t); band2(c, 26, -3, 26, 3, t);
      weather(c, -14, -18, 3.8, t); weather(c, -14, 18, 3.8, t);
      tierBits(c, t, tier, -3, -13, 5); tierBits(c, t, tier, -3, 13, 5);
      if (tier === 3) { shard(c, -23, -24, 6, t, -0.7, -0.7); shard(c, -23, 24, 6, t, -0.7, 0.7); }
      break;
    case 'tank':
      collar(c, -2, 0, 13, t, tier);
      plate(c, 15, -7, 9, 14, t);
      rivetRow(c, -18, -10, 10, -10, 5, t); rivetRow(c, -18, 10, 10, 10, 5, t);
      pipe(c, [[-19, -6], [-19, 6]], t, 3.6);
      weather(c, -16, -16, 4, t); weather(c, 12, 16, 3.6, t);
      tierBits(c, t, tier, -16, 0, 5.5);
      break;
    case 'rocket':
      band2(c, -2, -14, -2, 14, t); band2(c, 12, -14, 12, 14, t);
      plate(c, -23, -6, 10, 12, t);
      pipe(c, [[-17, 8], [-6, 12], [8, 12]], t, 3.4);
      weather(c, 14, -11, 3.6, t); weather(c, -20, 11, 3.4, t);
      tierBits(c, t, tier, -17, -11, 5);
      if (tier === 3) shard(c, 5, -16, 6.5, t);
      break;
    case 'swarm':
      for (const [x, y, s] of [[15, 0, 1], [-13, -15, 0.82], [-13, 15, 0.82]]) {
        band2(c, x + 6 * s, y - 3.4 * s, x + 6 * s, y + 3.4 * s, t);
        rivet(c, x - 4 * s, y, t, 1.5);
        weather(c, x - 8 * s, y - 5 * s, 2.8, t);
      }
      tierBits(c, t, tier, 15, -9, 4.6);
      if (tier === 3) shard(c, -13, 0, 6, t, -1, 0);
      break;
    case 'heavy':
      collar(c, -4, 0, 16.5, t, tier);
      plate(c, 21, -8, 10, 16, t); plate(c, -26, -15, 11, 8, t); plate(c, -26, 7, 11, 8, t);
      rivetRow(c, -24, -13, 16, -13, 6, t); rivetRow(c, -24, 13, 16, 13, 6, t);
      pipe(c, [[-25, -9], [-25, 9]], t);
      weather(c, -20, -20, 4.4, t); weather(c, 18, 20, 4, t);
      tierBits(c, t, tier, 24, -17, 5.5); tierBits(c, t, tier, 24, 17, 5.5);
      break;
    case 'artillery':
      collar(c, -4, 0, 14.5, t, tier);
      band2(c, 16, -9.5, 19, -1, t); band2(c, 27, -13.5, 30, -5, t);
      plate(c, -24, 13, 12, 8, t); plate(c, -24, -21, 12, 8, t);
      pipe(c, [[-20, 16], [-8, 6]], t, 3.6); pipe(c, [[-20, -16], [-8, -6]], t, 3.6);
      weather(c, -18, 20, 3.8, t); weather(c, 6, 14, 3.4, t);
      tierBits(c, t, tier, -4, 17, 5.5);
      break;
    case 'builder':
      plate(c, -22, -16, 13, 9, t); plate(c, -22, 7, 13, 9, t);
      rivetRow(c, -20, -3, 14, -3, 6, t);
      pipe(c, [[-18, 12], [4, 12], [14, 4]], t, 3.6);
      band2(c, 17, -19, 22, -12, t); /* crane-arm brass joint band */
      weather(c, -16, -12, 3.8, t); weather(c, 10, 13, 3.4, t);
      tierBits(c, t, tier, 6, -10, 5.5);
      if (tier === 3) shard(c, 34, -16, 6, t, 0.7, -0.7);
      break;
    case 'airscout':
      collar(c, 0, 0, 10.5, t, tier);
      rivetRow(c, 20, 0, -20, 0, 5, t);
      pipe(c, [[0, -18], [0, -11]], t, 3.2); pipe(c, [[0, 11], [0, 18]], t, 3.2);
      weather(c, -12, -10, 3.4, t); weather(c, -12, 10, 3.4, t);
      tierBits(c, t, tier, -17, 0, 4.6);
      if (tier === 3) { shard(c, 0, -20, 6, t); shard(c, 0, 20, 6, t, 0, 1); }
      break;
    case 'missile':
      band2(c, -14, -13, -14, 13, t); band2(c, 8, -13, 8, 13, t);
      plate(c, -26, -13, 11, 8, t); plate(c, 12, 5, 10, 8, t);
      pipe(c, [[-22, 10], [0, 10], [18, 4]], t, 3.6);
      weather(c, -20, -9, 3.8, t); weather(c, 16, -10, 3.4, t);
      tierBits(c, t, tier, -21, 3, 5.5);
      if (tier === 3) shard(c, 20, -12, 6, t, 0.7, -0.7);
      break;
    case 'siege':
      collar(c, -6, 0, 18.5, t, tier);
      plate(c, 24, -9, 10, 18, t); plate(c, -28, -17, 12, 9, t); plate(c, -28, 8, 12, 9, t);
      rivetRow(c, -26, -15, 20, -15, 7, t); rivetRow(c, -26, 15, 20, 15, 7, t);
      pipe(c, [[-27, -10], [-27, 10]], t);
      weather(c, -22, -22, 4.6, t); weather(c, 20, 22, 4.2, t);
      tierBits(c, t, tier, 27, -19, 5.5); tierBits(c, t, tier, 27, 19, 5.5);
      break;
    case 'extractor':
      plate(c, -24, 8, 13, 12, t); plate(c, 11, 8, 13, 12, t);
      band2(c, -13, 6, 13, 6, t); band2(c, -8, -10, 8, -10, t);
      pipe(c, [[14, 22], [10, 2], [4, -16]], t, 3.6);
      rivetRow(c, -26, 26, 26, 26, 7, t);
      weather(c, -17, 16, 4, t); weather(c, 8, -20, 3.4, t);
      tierBits(c, t, tier, -13, 14, 5.5);
      if (tier === 3) shard(c, 0, -27, 7, t);
      break;
    case 'extractor2':
      plate(c, -29, 6, 14, 14, t); plate(c, 15, 6, 14, 14, t);
      band2(c, -17, -6, 17, -6, t); band2(c, -12, -24, 12, -24, t);
      pipe(c, [[-24, 22], [-18, 0], [-10, -20]], t, 3.6);
      pipe(c, [[24, 22], [18, 0], [10, -20]], t, 3.6);
      rivetRow(c, -31, 26, 31, 26, 8, t);
      weather(c, -22, 14, 4.2, t); weather(c, 20, -16, 3.6, t);
      tierBits(c, t, tier, 0, -14, 5.5);
      if (tier === 3) { shard(c, -10, -29, 6.5, t); shard(c, 10, -29, 6.5, t); }
      break;
    case 'generator':
      rivetRow(c, -20, 24, 20, 24, 6, t);
      weather(c, -22, 14, 4, t); weather(c, 22, -14, 3.6, t);
      tierBits(c, t, tier, -19, -19, 5.5); tierBits(c, t, tier, 19, 19, 5.5);
      break;
    case 'energyStorage':
      plate(c, -19, -28, 10, 13, t); plate(c, 9, -28, 10, 13, t);
      plate(c, -19, 15, 10, 13, t); plate(c, 9, 15, 10, 13, t);
      pipe(c, [[-15, -24], [-15, 24]], t, 3.6); pipe(c, [[15, -24], [15, 24]], t, 3.6);
      shard(c, -15, 8, 5.5, t); shard(c, 15, 8, 5.5, t);
      weather(c, -13, 24, 3.6, t); weather(c, 12, -22, 3.4, t);
      tierBits(c, t, tier, 0, 23, 5.5);
      if (tier === 3) shard(c, 0, -32, 6, t);
      break;
    case 'massStorage':
      rivetRow(c, -24, -7, 24, -7, 7, t);
      pipe(c, [[-25, -4], [-25, 24]], t, 3.6); pipe(c, [[25, -4], [25, 24]], t, 3.6);
      plate(c, -27, 12, 11, 13, t); plate(c, 16, 12, 11, 13, t);
      L(c, -18, -16, 0, -27, metal(t), 2.4); L(c, 18, -16, 0, -27, metal(t), 2.4); /* roof ribs */
      weather(c, -16, -13, 4, t); weather(c, 18, 20, 3.6, t);
      tierBits(c, t, tier, 0, -17, 5.5);
      break;
    case 'factory':
      plate(c, -37, -22, 15, 9, t); plate(c, 22, -22, 15, 9, t);
      plate(c, -37, 8, 13, 15, t); plate(c, 24, 8, 13, 15, t);
      rivetRow(c, -34, -16, 34, -16, 9, t);
      pipe(c, [[-30, 20], [-30, -8], [-20, -14]], t, 3.8);
      pipe(c, [[30, 20], [29, -12], [29, -30]], t, 3.8); /* feed pipe to stack */
      band2(c, -17, -7, 17, -7, t);
      weather(c, -30, -18, 4.2, t); weather(c, 32, 20, 3.8, t);
      tierBits(c, t, tier, -24, -2, 6); tierBits(c, t, tier, 24, -2, 6);
      if (tier === 3) { shard(c, -34, -25, 6.5, t); shard(c, 12, -25, 6.5, t); }
      break;
    case 'radar':
      plate(c, -20, 17, 13, 9, t); plate(c, 7, 17, 13, 9, t);
      pipe(c, [[-6, 26], [-2, 6], [2, -6]], t, 3.6);
      rivetRow(c, -19, 29.5, 19, 29.5, 6, t);
      for (let i = 0; i < 5; i++) { /* brass dish-rim rivets */
        const a = -0.25 + i * 0.58;
        rivet(c, 7 + Math.cos(a) * 24, -14 + Math.sin(a) * 24, t, 1.6);
      }
      weather(c, -13, 21, 3.8, t); weather(c, 14, 21, 3.4, t);
      tierBits(c, t, tier, 0, 18, 5.5);
      if (tier === 3) shard(c, 21, -30, 6.5, t, 0.6, -0.8);
      break;
    case 'repair':
      plate(c, -29, -19, 12, 9, t); plate(c, 17, -19, 12, 9, t);
      plate(c, -29, 14, 11, 11, t); plate(c, 18, 14, 11, 11, t);
      pipe(c, [[-24, -8], [-24, 12]], t, 3.6); pipe(c, [[24, -8], [24, 12]], t, 3.6);
      rivetRow(c, -26, -16, 26, -16, 7, t);
      weather(c, -22, 20, 3.8, t); weather(c, 22, -14, 3.4, t);
      tierBits(c, t, tier, -23, 2, 5.5); tierBits(c, t, tier, 23, 2, 5.5);
      break;
    case 'turret':
      collar(c, 0, -14, 12, t, tier);
      plate(c, -22, 10, 12, 15, t); plate(c, 10, 10, 12, 15, t);
      pipe(c, [[-14, 24], [-11, 2]], t, 3.6); pipe(c, [[14, 24], [11, 2]], t, 3.6);
      rivetRow(c, -24, 29.5, 24, 29.5, 7, t);
      weather(c, -16, 17, 4, t); weather(c, 16, 4, 3.4, t);
      if (g) { fin(c, -19, -2, -1, -0.4, 9, t); fin(c, 19, -2, 1, -0.4, 9, t); }
      tierBits(c, t, tier, 0, 13, 5.5);
      break;
    case 'pdd':
      collar(c, 0, -6, 11, t, tier);
      plate(c, -20, 12, 11, 13, t); plate(c, 9, 12, 11, 13, t);
      pipe(c, [[-13, 24], [-10, 4]], t, 3.6); pipe(c, [[13, 24], [10, 4]], t, 3.6);
      rivetRow(c, -22, 29.5, 22, 29.5, 6, t);
      weather(c, -14, 18, 3.8, t); weather(c, 14, 6, 3.4, t);
      if (g) { fin(c, -17, 0, -1, -0.4, 8, t); fin(c, 17, 0, 1, -0.4, 8, t); }
      tierBits(c, t, tier, 0, 16, 5.5);
      break;
  }
}
/* Metal strap/band across a barrel, tube bank or hull seam. */
function band2(c: Ctx, x1: number, y1: number, x2: number, y2: number, t: TeamArt): void {
  L(c, x1, y1, x2, y2, metal(t), 3.6);
  L(c, x1, y1, x2, y2, metalHi(t), 1.5);
  rivet(c, x1, y1, t, 1.5); rivet(c, x2, y2, t, 1.5);
}
/* Warden overlay: stone pauldron plates, brass/copper rivets + gear clasp,
   crystal chest gem, moss (Vale) / ember cracks (Gloam), gear detail. */
function detailWarden(c: Ctx, t: TeamArt, look: string, tier: Tier): void {
  plate(c, -55, -20, 30, 13, t); plate(c, 25, -20, 30, 13, t);
  rivetRow(c, -48, -13, -32, -13, 3, t); rivetRow(c, 32, -13, 48, -13, 3, t);
  pipe(c, [[-30, 8], [0, 24], [30, 8]], t, 4); /* chest chain-pipe */
  shard(c, 0, 40, 13, t); /* faceted crystal/ember chest core */
  gear(c, 0, 54, tier >= 2 ? 8 : 6, t); /* belt gear clasp */
  weather(c, -34, 52, 6, t); weather(c, 34, 52, 6, t);
  weather(c, -14, -30, 4.5, t);
  if (tier >= 2) { gear(c, -40, -14, 8, t); gear(c, 40, -14, 8, t); }
  if (tier === 3) { shard(c, -40, -30, 9, t, -0.4, -0.9); shard(c, 40, -30, 9, t, 0.4, -0.9); }
  if (look === 'knight') { /* shield stone face + gear boss */
    plate(c, -56, 18, 20, 30, t); gear(c, -46, 36, 7, t);
  } else { /* staff brass bands + orbiting crystal shards */
    const sx = look === 'seer' ? 45 : -47, sy = look === 'seer' ? -62 : -50;
    band2(c, sx - 4, sy + 26, sx + 5, sy + 22, t);
    band2(c, sx - 2, sy + 52, sx + 7, sy + 48, t);
    shard(c, sx - 9, sy - 4, 6.5, t, -0.7, -0.7);
    shard(c, sx + 9, sy - 4, 6.5, t, 0.7, -0.7);
    if (tier === 3) shard(c, sx, sy - 17, 9, t);
  }
}
/* Portrait frame: gear-tooth halo ring, rivets, cardinal crystal shards. */
function detailPortrait(c: Ctx, t: TeamArt, tier: Tier): void {
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    L(c, Math.cos(a) * 102, -6 + Math.sin(a) * 102, Math.cos(a) * 110, -6 + Math.sin(a) * 110,
      metal(t), 3.4);
    if (i % 3 === 0) rivet(c, Math.cos(a) * 96, -6 + Math.sin(a) * 96, t, 2);
  }
  shard(c, 0, -106, 9, t); shard(c, 0, 96, 9, t, 0, 1);
  shard(c, -102, -6, 9, t, -1, 0); shard(c, 102, -6, 9, t, 1, 0);
  weather(c, -78, 82, 8, t); weather(c, 78, 82, 8, t);
  if (tier >= 2) { gear(c, -88, -72, 11, t); gear(c, 88, -72, 11, t); }
  if (tier === 3) { gear(c, -88, 66, 11, t); gear(c, 88, 66, 11, t); }
}
/* Generator ring: stone segment plates, gear teeth, crystal/ember ring. */
function detailGenerator(c: Ctx, t: TeamArt, boosted: boolean): void {
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + 0.26;
    L(c, Math.cos(a) * 24.5, Math.sin(a) * 24.5, Math.cos(a) * 28.5, Math.sin(a) * 28.5, metal(t), 3.6);
    rivet(c, Math.cos(a + 0.26) * 23.5, Math.sin(a + 0.26) * 23.5, t, 1.6);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.PI / 6;
    shard(c, Math.cos(a) * 25, Math.sin(a) * 25, boosted ? 8 : 6, t, Math.cos(a), Math.sin(a));
  }
  weather(c, -18, 18, 4.4, t); weather(c, 18, -18, 4, t);
  if (boosted) gear(c, 0, 0, 15, t, 12);
}
/* teamShape enrichment: riveted brass arc + moss (Vale) / ember-cracked
   copper spike ring (Gloam); stone roof ribs on buildings. Behind model. */
function detailTeamShape(c: Ctx, t: TeamArt, s: number, building: boolean): void {
  if (!gloam(t)) {
    for (let i = 0; i < 7; i++) {
      const a = 0.3 + i * (Math.PI - 0.6) / 6;
      rivet(c, Math.cos(a) * s * 0.98, s * 0.6 + Math.sin(a) * s * 0.34, t, 1.7);
    }
    moss(c, -s * 0.88, s * 0.72, 4.4); moss(c, s * 0.88, s * 0.72, 4.4);
    if (building) {
      rivetRow(c, -s * 0.7, -s * 0.72, 0, -s * 1.06, 4, t);
      rivetRow(c, 0, -s * 1.06, s * 0.7, -s * 0.72, 4, t);
      moss(c, -s * 0.45, -s * 0.78, 4.2);
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const a = 0.25 + i * (Math.PI - 0.5) / 6;
      dot(c, Math.cos(a) * s * 0.92, s * 0.6 + Math.sin(a) * s * 0.3, 2, VALE.emberOrange);
      rivet(c, Math.cos(a) * s * 1.02, s * 0.6 + Math.sin(a) * s * 0.4, t, 1.5);
    }
    crack(c, -s * 0.7, s * 0.78, 5, t); crack(c, s * 0.7, s * 0.78, 5, t);
    if (building) {
      rivetRow(c, -s * 0.8, -s * 0.6, s * 0.8, -s * 0.6, 6, t);
      crack(c, 0, -s * 0.82, 5.5, t);
    }
  }
}
/* tierOverlay enrichment: riveted stone/metal trim plates, plate gears,
   crystal/ember crown facets (T3). Drawn behind the model. */
function detailTierOverlay(c: Ctx, t: TeamArt, tier: Tier, s: number): void {
  rivetRow(c, -s * 0.62, -s * 0.85, s * 0.55, -s * 0.85, 5, t);
  rivetRow(c, -s * 0.62, s * 0.85, s * 0.55, s * 0.85, 5, t);
  gear(c, -s * 0.82, -s * 0.85, 5.5, t); gear(c, -s * 0.82, s * 0.85, 5.5, t);
  weather(c, s * 0.78, -s * 0.6, 4, t); weather(c, s * 0.78, s * 0.6, 4, t);
  if (tier === 3) {
    shard(c, -s * 0.45, -s * 0.96, 5.5, t); shard(c, s * 0.45, -s * 0.96, 5.5, t);
    shard(c, 0, -s * 0.95, 6, t); /* tip stays inside the 1.18x crown envelope */
    for (let i = 0; i < 12; i++) { /* gear teeth on the glow ring */
      const a = i * Math.PI / 6;
      L(c, Math.cos(a) * s * 0.88, Math.sin(a) * s * 0.88,
           Math.cos(a) * s * 0.96, Math.sin(a) * s * 0.96, metal(t), 2.6);
    }
  }
}

/* ============================================================================
   WARDEN HERO — Knight / Seer / Warden looks, T1-T3.
   One shared body/helm language, three readable silhouettes
   (plume + shield / hood + orb staff / horn helm + spear), glowing visor
   eyes instead of facial detail so it survives small sizes.
   Drawn in a ~116 x 164 box centred at 0,0 (portrait scales it up).
   ============================================================================ */
export const WARDEN_LOOKS: { id: WardenLook; name: string; role: string }[] = [
  { id: 'knight', name: 'Knight', role: 'POINTED HELM · SHIELD' },
  { id: 'seer', name: 'Seer', role: 'HOOD · GOLD ORB' },
  { id: 'warden', name: 'Warden', role: 'HOOD · STAFF · HALO' },
];

export function warden(c: Ctx, look: WardenLook | 'portrait', team: Team | TeamArt, tier: Tier = 1): void {
  const t = teamOf(team);
  tier = tier || 1;
  if (look === 'portrait') look = 'warden'; /* sample alias: portrait = Warden look */
  /* Hero halo ring at every tier (Tael: heroes halo ring) — gold Vale,
     ember Gloam; T3 adds the larger banner halo behind. */
  c.save(); c.shadowColor = t.core ?? GLOW; c.shadowBlur = 10;
  c.beginPath(); c.ellipse(0, -64, 36, 12, 0, 0, 7);
  c.strokeStyle = t.id === 1 ? (t.fx ?? t.main) : (t.trim ?? GLOW); c.lineWidth = 3.4; c.stroke(); c.restore();
  C(c, 0, -76, 3.2, t.core ?? GLOW, t.core ?? GLOW);
  /* T3: banner poles + team banners behind the hero + halo ring
     (silhouette elements, read at phone size). */
  if (tier === 3) {
    for (const sx of [-1, 1]) {
      L(c, sx * 58, 70, sx * 58, -78, (t.body ?? BASE), 5);
      P(c, [[sx * 58, -78], [sx * 58, -30], [sx * 34, -54]], t.main);
      P(c, [[sx * 58, -70], [sx * 58, -38], [sx * 42, -54]], t.trim ?? GLOW);
      C(c, sx * 58, -82, 4.5, (t.core ?? GLOW), t.bright);
    }
    c.save(); c.shadowColor = t.bright; c.shadowBlur = 14;
    c.beginPath(); c.arc(0, -6, 84, 0, 7);
    c.strokeStyle = t.fx ?? t.main; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
  /* Cloak / torso / pauldrons. */
  P(c, [[-52, 74], [-40, -6], [-16, -26], [16, -26], [40, -6], [52, 74], [24, 60], [0, 70], [-24, 60]], (t.body ?? BASE));
  P(c, [[-52, 74], [-40, -6], [-28, -16], [-30, 58]], t.dark);
  P(c, [[52, 74], [40, -6], [28, -16], [30, 58]], t.dark);
  P(c, [[-18, -18], [18, -18], [24, 34], [0, 52], [-24, 34]], t.main); /* cloak chest panel */
  L(c, -18, -18, -24, 34, t.trim ?? GLOW, 3); L(c, 18, -18, 24, 34, t.trim ?? GLOW, 3);
  C(c, -40, -8, 17, (t.body ?? BASE)); C(c, 40, -8, 17, (t.body ?? BASE));
  P(c, [[-56, -14], [-40, -24], [-24, -14], [-30, -2], [-50, -2]], t.main);
  P(c, [[56, -14], [40, -24], [24, -14], [30, -2], [50, -2]], t.main);
  C(c, -40, -12, 3, (t.core ?? GLOW), t.bright); C(c, 40, -12, 3, (t.core ?? GLOW), t.bright); /* pauldron studs */
  /* Helm / hood by look. */
  if (look === 'knight') {
    P(c, [[-20, -22], [-16, -58], [0, -70], [16, -58], [20, -22], [10, -14], [-10, -14]], (t.body ?? BASE));
    P(c, [[0, -70], [6, -52], [0, -44], [-6, -52]], t.main);
    L(c, -14, -40, -14, -22, t.dark, 3); L(c, 14, -40, 14, -22, t.dark, 3); /* helm cheek guards */
    L(c, 0, -70, 0, -88, t.trim ?? GLOW, 7); C(c, 0, -90, 5, (t.core ?? GLOW), t.bright); /* plume */
  } else if (look === 'seer') {
    P(c, [[-26, -14], [-22, -56], [0, -76], [22, -56], [26, -14], [12, -24], [-12, -24]], (t.body ?? BASE));
    P(c, [[-26, -14], [-22, -56], [0, -76], [6, -60], [-12, -30], [-14, -14]], t.dark);
    P(c, [[26, -14], [22, -56], [12, -62], [14, -30], [16, -14]], t.dark);
    C(c, 0, -62, 6, (t.core ?? GLOW), t.bright); C(c, 0, -62, 2.6, (t.body ?? BASE), null); /* brow gem */
  } else { /* warden: hood + circlet (same family as Seer) */
    P(c, [[-27, -12], [-23, -54], [0, -78], [23, -54], [27, -12], [13, -23], [-13, -23]], (t.body ?? BASE));
    P(c, [[-27, -12], [-23, -54], [0, -78], [7, -60], [-13, -29], [-15, -12]], t.dark);
    P(c, [[27, -12], [23, -54], [13, -61], [15, -29], [17, -12]], t.dark);
    L(c, -17, -46, 0, -54, t.trim ?? GLOW, 3.4); L(c, 0, -54, 17, -46, t.trim ?? GLOW, 3.4); /* circlet */
    C(c, 0, -52, 5, (t.core ?? GLOW), t.bright);
  }
  /* Face shadow + glowing visor eyes (no facial detail to lose at small size). */
  P(c, [[-15, -34], [15, -34], [12, -8], [0, -2], [-12, -8]], INK);
  L(c, -11, -24, -3, -24, t.bright, 4); L(c, 3, -24, 11, -24, t.bright, 4);
  if (look === 'seer') L(c, 0, -18, 0, -8, t.bright, 3);
  /* Gorget, chest team band, glowing core. */
  P(c, [[-16, -10], [16, -10], [20, 2], [-20, 2]], t.dark);
  P(c, [[-24, 16], [24, 16], [18, 28], [-18, 28]], t.main);
  C(c, 0, 40, 9, (t.core ?? GLOW), t.bright); C(c, 0, 40, 4, (t.body ?? BASE), null);
  L(c, -13, 52, 13, 52, t.trim ?? GLOW, 3.5); /* belt line */
  /* T2+: bright pauldron trim, cloak hem band, larger core.
     T3: crown spikes + core ring (banners/halo drawn behind, above). */
  if (tier >= 2) {
    P(c, [[-56, -14], [-40, -24], [-24, -14], [-30, -6], [-50, -6]], t.trim ?? GLOW);
    P(c, [[56, -14], [40, -24], [24, -14], [30, -6], [50, -6]], t.trim ?? GLOW);
    P(c, [[-30, 58], [30, 58], [24, 70], [-24, 70]], t.main);
    C(c, 0, 40, tier === 3 ? 7 : 5.5, (t.core ?? GLOW), t.bright);
  }
  if (tier === 3) {
    for (const dx of [-14, 0, 14]) P(c, [[dx - 5, -66], [dx, -86], [dx + 5, -66]], t.trim ?? GLOW);
    C(c, 0, -88, 4, (t.core ?? GLOW), t.bright);
    c.save(); c.shadowColor = t.bright; c.shadowBlur = 10;
    c.beginPath(); c.arc(0, 40, 15, 0, 7);
    c.strokeStyle = t.bright; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
  /* Signature gear per look, drawn last so it overlaps the cloak. */
  if (look === 'knight') { /* tower shield */
    P(c, [[-58, 20], [-34, 12], [-34, 52], [-46, 66], [-58, 52]], (t.body ?? BASE));
    P(c, [[-52, 24], [-40, 19], [-40, 48], [-46, 56], [-52, 48]], t.main);
    L(c, -52, 24, -40, 19, t.trim ?? GLOW, 2.6); L(c, -52, 24, -52, 48, t.trim ?? GLOW, 2.6);
    C(c, -46, 36, 4.5, (t.core ?? GLOW), t.bright);
  }
  if (look === 'seer') { /* orb staff */
    L(c, 48, 66, 42, -52, (t.body ?? BASE), 6);
    L(c, 48, 66, 42, -52, t.dark, 2.5);
    C(c, 41, -62, 11, (t.body ?? BASE)); C(c, 41, -62, 6, t.core ?? GLOW, t.bright); C(c, 38, -65, 2, (t.core ?? GLOW), t.bright);
  }
  if (look === 'warden') { /* staff with gold orb (ember for Gloam) */
    L(c, -50, 66, -44, -38, (t.body ?? BASE), 6);
    L(c, -50, 66, -44, -38, t.trim ?? GLOW, 2.5);
    C(c, -43, -50, 12, (t.body ?? BASE)); C(c, -43, -50, 7, t.core ?? GLOW, t.bright);
    C(c, -46, -53, 2.2, VALE.textCream, t.bright);
    L(c, -55, -38, -31, -38, t.trim ?? GLOW, 3); /* orb cradle */
  }
  detailWarden(c, t, look, tier); /* Atlantis-tech plates/gears/crystal */
}

/* Larger, more detailed bust for briefing/HUD use: backdrop halo ring,
   Warden scaled up, plus portrait-only detail (clasp chain, gem facets,
   pauldron rivets, cloak clasp) that would be noise at sprite size.
   Drawn in a ~230 x 250 box centred at 0,0. */
export function wardenPortrait(c: Ctx, look: WardenLook | 'portrait', team: Team | TeamArt, tier: Tier = 1): void {
  const t = teamOf(team);
  tier = tier || 1;
  /* Backdrop: double halo ring + rune ticks (team colour only). */
  c.save(); c.shadowColor = t.bright; c.shadowBlur = 16;
  c.beginPath(); c.arc(0, -6, 108, 0, 7); c.strokeStyle = t.id === 1 ? (t.fx ?? t.main) : (t.trim ?? GLOW); c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(0, -6, 96, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2; c.stroke();
  c.restore();
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    L(c, Math.cos(a) * 99, -6 + Math.sin(a) * 99, Math.cos(a) * 105, -6 + Math.sin(a) * 105, t.bright, 3);
  }
  c.save(); c.translate(0, 8); c.scale(1.42, 1.42);
  warden(c, look, t, tier);
  c.restore();
  /* Portrait-only detail, in portrait coordinates over the scaled bust. */
  for (const sx of [-1, 1]) { /* pauldron rivet rows */
    for (let i = 0; i < 3; i++) C(c, sx * (52 + i * 13), -6 + i * 4, 2.6, (t.core ?? GLOW), t.bright);
  }
  L(c, -30, 6, 0, 26, t.trim ?? GLOW, 2.5); L(c, 30, 6, 0, 26, t.trim ?? GLOW, 2.5); /* clasp chain */
  P(c, [[0, 20], [8, 32], [0, 46], [-8, 32]], (t.core ?? GLOW)); /* faceted chest gem */
  P(c, [[0, 20], [8, 32], [0, 32]], t.bright);
  C(c, 0, 32, 3, (t.body ?? BASE), null);
  L(c, -44, 96, 44, 96, t.trim ?? GLOW, 4); /* cloak hem rule */
  for (const dx of [-32, -16, 0, 16, 32]) C(c, dx, 96, 2.8, (t.core ?? GLOW), t.bright);
  detailPortrait(c, t, tier); /* gear-tooth halo + crystal frame */
}

/* ============================================================================
   UNITS — Commander + 11. Merged draw in UNITS; split hull/turret parts in
   UNIT_HULL / UNIT_TURRET for tank, heavy, missile, siege, commander
   (the kinds whose turret rotates independently in textures.ts).
   Hull = body WITHOUT turret. Turret = turret alone, centred on its pivot
   (0,0), barrel/rack facing +x. Merged UNITS composes hull + turret at the
   hull pivot, so merged and split art can never drift apart.
   Non-split kinds appear in UNIT_HULL as their full body (no turret part).
   ============================================================================ */
export const UNIT_TURRET: Partial<Record<UnitKind, ModelPartDraw>> = teamDraws({
  tank(c, t) {
    C(c, 0, 0, 11, (t.body ?? BASE)); C(c, 0, 0, 7.5, t.dark);
    P(c, [[-9, -6], [6, -6], [10, 0], [6, 6], [-9, 6]], t.main);
    R(c, 6, -3, 30, 6, 3, (t.body ?? BASE)); /* barrel */
    R(c, 28, -4.5, 7, 9, 2, (t.body ?? BASE)); /* muzzle brake */
    C(c, 38, 0, 3.5, (t.core ?? GLOW), t.bright);
    C(c, -4, 0, 3, (t.core ?? GLOW), t.bright); /* turret core pip */
    L(c, -8, -8, -14, -16, t.main, 2.5); C(c, -14, -16, 2.2, t.bright, t.bright); /* antenna */
  },
  heavy(c, t) {
    C(c, 0, 0, 15, (t.body ?? BASE)); C(c, 0, 0, 11, t.dark);
    P(c, [[-12, -9], [9, -9], [13, 0], [9, 9], [-12, 9]], t.main);
    R(c, 9, -4.5, 34, 9, 4, (t.body ?? BASE)); /* main barrel */
    R(c, 36, -6.5, 8, 13, 2.5, (t.body ?? BASE)); /* muzzle brake */
    C(c, 46, 0, 4, (t.core ?? GLOW), t.bright);
    R(c, -2, -13, 16, 5, 2, (t.body ?? BASE)); /* coaxial stub */
    C(c, 15, -10.5, 2.4, (t.core ?? GLOW), t.bright);
    C(c, -3, 0, 5, (t.core ?? GLOW), t.bright); C(c, -3, 0, 2.2, (t.body ?? BASE), null);
  },
  missile(c, t) {
    R(c, -20, -12, 42, 24, 4, (t.body ?? BASE)); /* rack housing, tubes facing +x */
    P(c, [[-20, -12], [22, -12], [22, -6], [-20, -6]], t.main);
    for (const y of [-3, 5]) {
      R(c, -14, y, 34, 6.5, 3, t.dark); /* launch tube */
      P(c, [[20, y], [31, y + 3.2], [20, y + 6.5]], (t.core ?? GLOW)); /* missile tip */
      L(c, 14, y + 1, 14, y + 5.5, t.main, 2.5);
    }
    C(c, -15, 7, 3, CYAN, t.bright); /* targeting eye */
    L(c, -18, -12, -24, -20, t.main, 2.5); C(c, -24, -20, 2.2, t.bright, t.bright);
  },
  siege(c, t) {
    C(c, 0, 0, 17, (t.body ?? BASE)); C(c, 0, 0, 12, t.dark);
    P(c, [[-14, -10], [10, -10], [15, 0], [10, 10], [-14, 10]], t.main);
    L(c, 6, 0, 38, 0, (t.body ?? BASE), 14); /* mortar barrel, straight +x on the pivot */
    L(c, 6, 0, 38, 0, t.dark, 5);
    C(c, 40, 0, 6.5, (t.body ?? BASE)); C(c, 40, 0, 4, (t.core ?? GLOW), t.bright); /* muzzle ring + glow */
    C(c, -4, 0, 4.5, (t.core ?? GLOW), t.bright);
    P(c, [[-16, -14], [-6, -20], [-2, -12]], t.main); /* recoil fin */
    P(c, [[-16, 14], [-6, 20], [-2, 12]], t.main);
  },
  commander(c, t) {
    /* Upper gun housing centred on the pivot; crest fin + core ride with it. */
    P(c, [[-13, 10], [-10, -12], [2, -18], [14, -10], [15, 10], [6, 14], [-6, 14]], (t.body ?? BASE));
    P(c, [[-10, -12], [2, -18], [14, -10], [10, -4], [-6, -4]], t.main);
    P(c, [[-3, -18], [2, -30], [7, -18], [4, -10], [0, -10]], t.main); /* crest */
    C(c, 2, -31, 3.4, (t.core ?? GLOW), t.bright);
    R(c, 10, -5, 30, 7.5, 3, (t.body ?? BASE)); /* arm cannon */
    R(c, 34, -6.5, 7, 10.5, 2, (t.body ?? BASE));
    C(c, 43, -1.2, 3.6, (t.core ?? GLOW), t.bright);
    C(c, 0, 4, 6.5, (t.core ?? GLOW), t.bright); C(c, 0, 4, 2.8, (t.body ?? BASE), null); /* core */
    L(c, -11, 6, -17, 14, t.main, 3); /* shoulder strut */
  },
});

/* Hull pivot (where the turret centre sits) + merged pose angle per split kind. */
export const UNIT_TURRET_PIVOT: Partial<Record<UnitKind, { x: number; y: number; angle: number }>> = {
  tank: { x: -2, y: 0, angle: 0 },
  heavy: { x: -4, y: 0, angle: 0 },
  missile: { x: -2, y: -4, angle: -0.5 },
  siege: { x: -6, y: 0, angle: -0.27 },
  commander: { x: 0, y: -4, angle: 0 },
};

export const UNIT_HULL: Record<UnitKind, ModelPartDraw> = teamDraws({
  commander(c, t) {
    P(c, [[-24, 18], [-19, -8], [-8, -16], [10, -16], [20, -8], [24, 18], [10, 24], [-10, 24]], (t.body ?? BASE));
    P(c, [[-24, 18], [-19, -8], [-13, -8], [-14, 18]], t.main); /* side armour */
    P(c, [[24, 18], [20, -8], [14, -8], [15, 18]], t.main);
    P(c, [[-14, 12], [15, 12], [15, 19], [-14, 19]], t.dark); /* waist band */
    C(c, 0, -6, 8, INK); /* empty turret socket ring */
    c.beginPath(); c.arc(0, -6, 8, 0, 7); c.strokeStyle = t.main; c.lineWidth = 2.5; c.stroke();
    tread(c, -25, 19, 15, 9, t); tread(c, 10, 19, 15, 9, t); /* feet/tracks */
    C(c, -18, 6, 2.6, (t.core ?? GLOW), t.bright); C(c, 18, 6, 2.6, (t.core ?? GLOW), t.bright);
  },
  scout(c, t) { /* Dart Scout: needle dart, swept fins */
    P(c, [[30, 0], [4, -8], [-22, -20], [-14, -4], [-24, 0], [-14, 4], [-22, 20], [4, 8]], (t.body ?? BASE));
    P(c, [[30, 0], [8, -4], [-12, 0], [8, 4]], t.main);
    P(c, [[-14, -4], [-22, -20], [-8, -7]], t.dark);
    P(c, [[-14, 4], [-22, 20], [-8, 7]], t.dark);
    L(c, 18, 0, -10, 0, t.bright, 2);
    C(c, 6, 0, 4, CYAN, t.bright); C(c, -18, 0, 2.6, CYAN, t.bright); /* sensor + tail light */
  },
  raider(c, t) { /* Wasp Raider: twin swept wings, stinger gun */
    P(c, [[-4, -6], [-26, -26], [-10, -28], [8, -10]], t.main);
    P(c, [[-4, 6], [-26, 26], [-10, 28], [8, 10]], t.main);
    P(c, [[-8, -9], [-22, -23], [-12, -24], [2, -11]], t.dark);
    P(c, [[-8, 9], [-22, 23], [-12, 24], [2, 11]], t.dark);
    P(c, [[26, 0], [2, -9], [-20, -5], [-20, 5], [2, 9]], (t.body ?? BASE));
    P(c, [[14, -3], [-8, -3], [-8, 3], [14, 3]], t.main);
    L(c, 16, 0, 31, 0, (t.body ?? BASE), 4); C(c, 32, 0, 2.6, (t.core ?? GLOW), t.bright); /* stinger */
    C(c, -16, 0, 4, (t.core ?? GLOW), t.bright); C(c, 8, 0, 2.6, (t.core ?? GLOW), t.bright);
  },
  tank(c, t) { /* Striker Tank hull: twin tracks, wedge glacis, empty ring */
    tread(c, -26, -21, 52, 11, t); tread(c, -26, 10, 52, 11, t);
    P(c, [[-20, -12], [14, -12], [25, 0], [14, 12], [-20, 12]], (t.body ?? BASE));
    P(c, [[-20, -5], [17, -5], [21, 0], [17, 5], [-20, 5]], t.main);
    C(c, -2, 0, 10, INK);
    c.beginPath(); c.arc(-2, 0, 10, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    L(c, -18, -9, -10, -9, (t.core ?? GLOW), 2.5); L(c, -18, 9, -10, 9, (t.core ?? GLOW), 2.5); /* rear lights */
  },
  rocket(c, t) { /* Hail Rocket: triple tube bank on wheeled chassis */
    R(c, -24, -15, 44, 30, 5, (t.body ?? BASE));
    P(c, [[-24, -15], [20, -15], [20, -7], [-24, -7]], t.main);
    P(c, [[-24, 8], [20, 8], [20, 15], [-24, 15]], t.dark);
    for (const y of [-9.5, 0, 9.5]) {
      R(c, -6, y - 3.5, 34, 7, 3, (t.body ?? BASE));
      R(c, 22, y - 4.2, 6, 8.4, 2, t.dark); /* tube mouth */
      C(c, 29, y, 3.2, (t.core ?? GLOW), t.bright);
    }
    C(c, -17, 0, 5, CYAN, t.bright); /* guidance eye */
    tread(c, -23, 14, 15, 8, t); tread(c, 4, 14, 15, 8, t);
  },
  swarm(c, t) { /* Gnat Swarm: three darts in triangle formation */
    for (const [x, y, s] of [[15, 0, 1], [-13, -15, 0.82], [-13, 15, 0.82]]) {
      P(c, [[x + 16 * s, y], [x - 10 * s, y - 8 * s], [x - 6 * s, y], [x - 10 * s, y + 8 * s]], (t.body ?? BASE));
      P(c, [[x + 16 * s, y], [x, y - 3.5 * s], [x, y + 3.5 * s]], t.main);
      P(c, [[x - 6 * s, y - 3 * s], [x - 13 * s, y - 10 * s], [x - 4 * s, y - 1 * s]], t.dark);
      P(c, [[x - 6 * s, y + 3 * s], [x - 13 * s, y + 10 * s], [x - 4 * s, y + 1 * s]], t.dark);
      C(c, x + 2 * s, y, 2.6, (t.core ?? GLOW), t.bright);
    }
  },
  heavy(c, t) { /* Bastion Heavy hull: wide double tracks, slab sides */
    tread(c, -33, -27, 66, 14, t); tread(c, -33, 13, 66, 14, t);
    P(c, [[-27, -16], [20, -16], [33, 0], [20, 16], [-27, 16]], (t.body ?? BASE));
    P(c, [[-27, -7], [25, -7], [29, 0], [25, 7], [-27, 7]], t.main);
    P(c, [[-27, -16], [-12, -16], [-12, -10], [-24, -10]], t.dark); /* slab armour */
    P(c, [[-27, 16], [-12, 16], [-12, 10], [-24, 10]], t.dark);
    C(c, -4, 0, 13.5, INK);
    c.beginPath(); c.arc(-4, 0, 13.5, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 3; c.stroke();
    for (const y of [-11, 11]) C(c, 24, y, 2.6, (t.core ?? GLOW), t.bright); /* headlights */
  },
  artillery(c, t) { /* Longbow Artillery: braced tripod, long elevated barrel */
    P(c, [[-26, 22], [-6, -4], [8, 22]], (t.body ?? BASE)); /* rear brace legs */
    P(c, [[-26, -22], [-6, 4], [8, -22]], (t.body ?? BASE));
    L(c, -22, 18, 2, 18, t.dark, 3.5); L(c, -22, -18, 2, -18, t.dark, 3.5);
    C(c, -24, 22, 4.5, (t.body ?? BASE)); C(c, -24, -22, 4.5, (t.body ?? BASE)); /* brace feet */
    C(c, -4, 0, 12, (t.body ?? BASE)); C(c, -4, 0, 8, t.dark);
    P(c, [[-15, -6], [8, -6], [8, 6], [-15, 6]], t.main);
    L(c, 2, 0, 43, -15, (t.body ?? BASE), 7.5); /* barrel, elevated */
    L(c, 2, 0, 43, -15, t.main, 2.5);
    L(c, 30, -10.5, 36, -12.5, (t.body ?? BASE), 10); /* recoil sleeve */
    C(c, 44, -15.5, 4, (t.core ?? GLOW), t.bright);
    C(c, -8, 0, 3.4, (t.core ?? GLOW), t.bright);
  },
  builder(c, t) { /* Sapper Engineer: crane claw + sensor eye */
    R(c, -23, -17, 41, 34, 6, (t.body ?? BASE));
    P(c, [[-23, -17], [18, -17], [18, -8], [-23, -8]], t.main);
    P(c, [[-23, 9], [18, 9], [18, 17], [-23, 17]], t.dark);
    L(c, -18, 0, 12, 0, t.dark, 3); /* hull seam */
    L(c, 6, -10, 30, -27, (t.body ?? BASE), 6.5); /* crane arm */
    L(c, 6, -10, 30, -27, t.main, 2.5);
    L(c, 30, -27, 35, -13, (t.body ?? BASE), 5);
    P(c, [[28, -13], [41, -13], [34.5, -2]], (t.core ?? GLOW)); /* claw */
    C(c, -11, 3, 6, CYAN, t.bright); C(c, -11, 3, 2.6, (t.body ?? BASE), null); /* sensor eye */
    C(c, 8, 3, 3, (t.core ?? GLOW), t.bright);
    tread(c, -22, 16, 16, 9, t); tread(c, 2, 16, 16, 9, t);
  },
  airscout(c, t) { /* Zephyr Air Scout: rotor diamond */
    P(c, [[25, 0], [0, -21], [-25, 0], [0, 21]], (t.body ?? BASE));
    P(c, [[25, 0], [0, -8], [-16, 0], [0, 8]], t.main);
    P(c, [[0, -21], [7, -8], [-7, -8]], t.dark);
    P(c, [[0, 21], [7, 8], [-7, 8]], t.dark);
    L(c, -15, -15, 15, 15, t.bright, 2); L(c, 15, -15, -15, 15, t.bright, 2); /* rotor cross */
    C(c, 0, 0, 7.5, (t.body ?? BASE)); C(c, 0, 0, 4.2, CYAN, t.bright);
    C(c, 19, 0, 2.4, CYAN, t.bright); C(c, -19, 0, 2.4, (t.core ?? GLOW), t.bright);
  },
  missile(c, t) { /* Lancer Missile Rig hull: low chassis, empty rack mount */
    R(c, -27, -14, 49, 28, 5, (t.body ?? BASE));
    P(c, [[-27, 5], [22, 5], [22, 14], [-27, 14]], t.main);
    P(c, [[-27, -14], [22, -14], [22, -8], [-27, -8]], t.dark);
    R(c, -16, -7, 26, 11, 3, INK); /* rack socket */
    c.beginPath(); c.roundRect(-16, -7, 26, 11, 3);
    c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    C(c, 15, -2, 3.4, CYAN, t.bright); /* guidance eye */
    tread(c, -25, 13, 16, 9, t); tread(c, 5, 13, 16, 9, t);
  },
  siege(c, t) { /* Titan Mortar hull: widest tracks, armoured ring */
    tread(c, -35, -29, 70, 15, t); tread(c, -35, 14, 70, 15, t);
    P(c, [[-29, -18], [24, -18], [35, 0], [24, 18], [-29, 18]], (t.body ?? BASE));
    P(c, [[-29, -8], [27, -8], [31, 0], [27, 8], [-29, 8]], t.main);
    P(c, [[-29, -18], [-14, -18], [-14, -11], [-26, -11]], t.dark);
    P(c, [[-29, 18], [-14, 18], [-14, 11], [-26, 11]], t.dark);
    C(c, -6, 0, 15.5, INK);
    c.beginPath(); c.arc(-6, 0, 15.5, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 3; c.stroke();
    for (const y of [-13, 13]) C(c, 26, y, 2.8, (t.core ?? GLOW), t.bright);
  },
});

/* Merged units: split kinds compose hull + turret at the pivot/pose;
   every other kind is its hull body. Same (c, team) signature throughout. */
export const UNITS = {} as Record<UnitKind, ModelPartDraw>;
for (const k of Object.keys(UNIT_HULL) as UnitKind[]) {
  UNITS[k] = (c: Ctx, team: Team | TeamArt) => {
    const t = teamOf(team);
    teamShape(c, t, MODEL_HALF[k], false);
    UNIT_HULL[k](c, t);
    const turret = UNIT_TURRET[k];
    if (turret) {
      const p = UNIT_TURRET_PIVOT[k] as { x: number; y: number; angle: number };
      c.save(); c.translate(p.x, p.y); c.rotate(p.angle);
      turret(c, t); c.restore();
    }
  };
}

export const UNIT_META: [UnitKind, string, string][] = [
  ['commander', 'Commander', 'BUILDER · WAR MACHINE'],
  ['scout', 'Dart Scout', 'FAST RECON'],
  ['raider', 'Wasp Raider', 'FAST RAIDER'],
  ['tank', 'Striker Tank', 'LINE ARMOR'],
  ['rocket', 'Hail Rocket', 'SIEGE · LONG RANGE'],
  ['swarm', 'Gnat Swarm', 'CHEAP SWARM'],
  ['heavy', 'Bastion Heavy', 'ARMORED SIEGE'],
  ['artillery', 'Longbow Artillery', 'LONG-RANGE ARTILLERY'],
  ['builder', 'Sapper Engineer', 'FIELD BUILDER · RECLAIM'],
  ['airscout', 'Zephyr Air Scout', 'AIR SCOUT'],
  ['missile', 'Lancer Missile Rig', 'LONG-RANGE MISSILE'],
  ['siege', 'Titan Mortar', 'HEAVY SIEGE'],
];

/* ============================================================================
   BUILDINGS — 10. Merged draw in BLD; turret/pdd split into BLD_BASE
   (tower without gun) + BLD_GUN (gun alone, centred on its pivot, facing
   +x; the pdd fan is symmetric about +x so it can rotate to aim, and the
   merged pose rotates it upright). Generator has a boosted variant.
   ============================================================================ */
export const BLD_GUN: Partial<Record<BuildingKind, ModelPartDraw>> = teamDraws({
  turret(c, t) { /* Sentry gun: housing + one long barrel */
    C(c, 0, 0, 14, (t.body ?? BASE)); C(c, 0, 0, 8.5, t.dark);
    P(c, [[-11, -7], [7, -7], [11, 0], [7, 7], [-11, 7]], t.main);
    R(c, 7, -4, 33, 8, 3, (t.body ?? BASE));
    R(c, 33, -5.5, 7, 11, 2, (t.body ?? BASE)); /* muzzle brake */
    C(c, 42, 0, 4, (t.core ?? GLOW), t.bright);
    C(c, -3, 0, 3.4, (t.core ?? GLOW), t.bright);
    L(c, -9, -9, -15, -17, t.main, 2.5); C(c, -15, -17, 2.2, t.bright, t.bright);
  },
  pdd(c, t) { /* Pulse point-defence: dome + 5-barrel fan about +x */
    c.beginPath(); c.arc(0, 0, 16, -Math.PI / 2, Math.PI / 2); c.closePath();
    c.fillStyle = BASE; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.arc(0, 0, 11, -Math.PI / 2, Math.PI / 2); c.closePath();
    c.fillStyle = t.dark; c.fill();
    for (const a of [-0.85, -0.42, 0, 0.42, 0.85]) {
      L(c, Math.cos(a) * 9, Math.sin(a) * 9, Math.cos(a) * 27, Math.sin(a) * 27, (t.body ?? BASE), 4.5);
      C(c, Math.cos(a) * 28, Math.sin(a) * 28, 2.4, (t.core ?? GLOW), t.bright);
    }
    C(c, 2, 0, 4.5, (t.core ?? GLOW), t.bright); C(c, 2, 0, 2, (t.body ?? BASE), null);
  },
});

/* Gun pivot + merged pose angle per split building. */
export const BLD_GUN_PIVOT: Partial<Record<BuildingKind, { x: number; y: number; angle: number }>> = {
  turret: { x: 0, y: -14, angle: 0 },
  pdd: { x: 0, y: -6, angle: -Math.PI / 2 },
};

/* Generator, normal and boosted. Boosted = wider glow ring, longer
   radiators, bright core, orbiting charge pips — same three colours. */
function generatorDraw(c: Ctx, t: TeamArt, boosted: boolean): void {
  if (boosted) {
    c.save(); c.shadowColor = t.bright; c.shadowBlur = 16;
    c.beginPath(); c.arc(0, 0, 33, 0, 7); c.strokeStyle = t.main; c.lineWidth = 3; c.stroke();
    c.restore();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + 0.39;
      C(c, Math.cos(a) * 33, Math.sin(a) * 33, 3, (t.core ?? GLOW), t.bright); /* charge pips */
    }
  }
  for (let i = 0; i < 6; i++) { /* radiator fins */
    const a = i * Math.PI / 3, r1 = boosted ? 30 : 24, r2 = boosted ? 40 : 32;
    L(c, Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, t.main, boosted ? 6 : 5);
    if (boosted) C(c, Math.cos(a) * r2, Math.sin(a) * r2, 2.8, t.bright, t.bright);
  }
  C(c, 0, 0, 27, (t.body ?? BASE));
  C(c, 0, 0, 20, t.dark);
  c.beginPath(); c.arc(0, 0, 20, 0, 7); c.strokeStyle = t.main; c.lineWidth = 2.5; c.stroke();
  if (boosted) C(c, 0, 0, 13, t.main, t.bright);
  detailGenerator(c, t, boosted); /* stone ring, gear teeth, crystal ring */
  P(c, [[4, -16], [-8, 3], [-1, 3], [-4, 16], [9, -4], [2, -4]], (t.core ?? GLOW)); /* bolt */
  if (boosted) P(c, [[4, -16], [2, -4], [9, -4]], t.bright);
}
export function generatorBoosted(c: Ctx, team: Team | TeamArt): void { generatorDraw(c, teamOf(team), true); }
export function drawGeneratorVariant(c: Ctx, team: Team | TeamArt, boosted: boolean): void { generatorDraw(c, teamOf(team), !!boosted); }

export const BLD_BASE: Record<BuildingKind, ModelPartDraw> = teamDraws({
  extractor(c, t) { /* Mass Extractor: drill spire */
    P(c, [[-26, 24], [0, -29], [26, 24]], (t.body ?? BASE));
    P(c, [[-13, 2], [0, -29], [13, 2], [6, 2], [0, -15], [-6, 2]], t.main);
    L(c, -16, 12, 16, 12, t.dark, 3.5); /* cross brace */
    L(c, 0, -6, 0, 20, (t.body ?? BASE), 6); /* drill shaft */
    P(c, [[-6, 14], [6, 14], [0, 25]], (t.core ?? GLOW)); /* drill bit */
    C(c, 0, -24, 3.4, (t.core ?? GLOW), t.bright);
    R(c, -30, 22, 60, 8, 3, (t.body ?? BASE));
    C(c, -22, 26, 2.4, t.bright, t.bright); C(c, 22, 26, 2.4, t.bright, t.bright);
  },
  extractor2(c, t) { /* Deep Extractor: twin-shaft trapezoid */
    P(c, [[-31, 24], [-13, -31], [13, -31], [31, 24]], (t.body ?? BASE));
    P(c, [[-19, -2], [-9, -31], [9, -31], [19, -2], [9.5, -2], [5, -19], [-5, -19], [-9.5, -2]], t.main);
    L(c, -20, 12, 20, 12, t.dark, 3.5);
    L(c, -8, 0, -8, 20, (t.body ?? BASE), 5); L(c, 8, 0, 8, 20, (t.body ?? BASE), 5); /* twin shafts */
    P(c, [[-13, 15], [-3, 15], [-8, 25]], (t.core ?? GLOW));
    P(c, [[3, 15], [13, 15], [8, 25]], (t.core ?? GLOW));
    C(c, 0, 6, 5.5, (t.core ?? GLOW), t.bright); C(c, 0, 6, 2.4, (t.body ?? BASE), null);
    R(c, -35, 22, 70, 8, 3, (t.body ?? BASE));
    C(c, -27, 26, 2.4, t.bright, t.bright); C(c, 27, 26, 2.4, t.bright, t.bright);
  },
  generator(c, t) { generatorDraw(c, t, false); },
  energyStorage(c, t) { /* Energy Bank: cell tower */
    R(c, -20, -29, 40, 58, 9, (t.body ?? BASE));
    P(c, [[-20, -13], [20, -13], [20, 1], [-20, 1]], t.main);
    P(c, [[-20, 18], [20, 18], [20, 29], [-20, 29]], t.dark);
    for (const y of [-21, 8, 13]) L(c, -12, y, 12, y, CYAN, 3.5); /* charge bars */
    C(c, 0, -6, 4.5, (t.core ?? GLOW), t.bright);
    L(c, 0, -29, 0, -37, (t.body ?? BASE), 4); C(c, 0, -39, 3.4, CYAN, t.bright); /* terminal */
  },
  massStorage(c, t) { /* Mass Vault: gabled storehouse */
    P(c, [[-29, -10], [0, -31], [29, -10], [29, 27], [-29, 27]], (t.body ?? BASE));
    P(c, [[-29, -10], [0, -31], [29, -10], [17, -10], [0, -21], [-17, -10]], t.main);
    L(c, -29, -3, 29, -3, t.dark, 3.5); /* eave line */
    R(c, -13, -1, 26, 28, 3, t.dark); /* vault door */
    L(c, 0, -1, 0, 27, (t.body ?? BASE), 3);
    C(c, 0, 13, 6, (t.core ?? GLOW), t.bright); C(c, 0, 13, 2.6, (t.body ?? BASE), null); /* door core */
    C(c, 0, -26, 3, (t.core ?? GLOW), t.bright);
    R(c, -33, 25, 66, 7, 3, (t.body ?? BASE));
  },
  factory(c, t) { /* Land Factory: wide hall, build door, stack */
    R(c, -39, -24, 78, 51, 6, (t.body ?? BASE));
    P(c, [[-39, -24], [39, -24], [39, -13], [-39, -13]], t.main);
    P(c, [[-39, 18], [39, 18], [39, 27], [-39, 27]], t.dark);
    R(c, -17, -7, 34, 34, 3, INK); /* build door */
    P(c, [[-17, 27], [0, 3], [17, 27]], t.dark); /* unit silhouette inside */
    L(c, 0, 3, 0, 27, (t.body ?? BASE), 3);
    C(c, 0, -18.5, 4, (t.core ?? GLOW), t.bright);
    for (const x of [-30, 30]) { L(c, x, -8, x, 14, t.dark, 3.5); C(c, x, -10, 2.6, (t.core ?? GLOW), t.bright); }
    R(c, 24, -36, 10, 13, 2, (t.body ?? BASE)); /* exhaust stack */
    P(c, [[24, -36], [34, -36], [34, -31], [24, -31]], t.main);
    C(c, 29, -40, 3.5, (t.core ?? GLOW), t.bright);
  },
  radar(c, t) { /* Radar Array: dish on mast */
    P(c, [[-9, 28], [0, -8], [9, 28]], (t.body ?? BASE));
    L(c, -6, 16, 6, 16, t.dark, 3.5); L(c, -4, 4, 4, 4, t.dark, 3.5); /* mast braces */
    P(c, [[-9, 28], [9, 28], [6, 20], [-6, 20]], t.main);
    c.beginPath(); c.arc(7, -14, 24, -0.4, 2.2); /* dish */
    c.strokeStyle = t.main; c.lineWidth = 7; c.stroke();
    c.beginPath(); c.arc(7, -14, 24, -0.4, 2.2);
    c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
    c.beginPath(); c.arc(7, -14, 16, -0.2, 2.0);
    c.strokeStyle = t.dark; c.lineWidth = 3; c.stroke();
    L(c, 0, -8, 19, -25, (t.body ?? BASE), 4); /* feed arm */
    C(c, 21, -27, 4.5, (t.core ?? GLOW), t.bright); /* feed horn */
    C(c, 0, 10, 3.2, CYAN, t.bright);
    R(c, -23, 26, 46, 7, 3, (t.body ?? BASE));
  },
  repair(c, t) { /* Repair Bay: cross-marked dock */
    R(c, -31, -21, 62, 48, 7, (t.body ?? BASE));
    P(c, [[-31, -21], [31, -21], [31, -11], [-31, -11]], t.main);
    P(c, [[-31, 19], [31, 19], [31, 27], [-31, 27]], t.dark);
    P(c, [[-5, -3], [5, -3], [5, 5], [13, 5], [13, 15], [5, 15], [5, 23], [-5, 23], [-5, 15], [-13, 15], [-13, 5], [-5, 5]], (t.core ?? GLOW)); /* repair cross */
    for (const x of [-23, 23]) { L(c, x, -6, x, 14, t.dark, 3.5); C(c, x, 18, 3.4, t.bright, t.bright); }
    C(c, 0, -16, 3.4, (t.core ?? GLOW), t.bright);
  },
  turret(c, t) { /* Sentry Turret tower (gun split out in BLD_GUN.turret) */
    P(c, [[-24, 28], [-14, -12], [14, -12], [24, 28]], (t.body ?? BASE));
    P(c, [[-19, 7], [19, 7], [22, 19], [-22, 19]], t.main);
    P(c, [[-16, -12], [16, -12], [17, -4], [-17, -4]], t.dark); /* collar */
    C(c, 0, -14, 9, INK); /* gun socket */
    c.beginPath(); c.arc(0, -14, 9, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    L(c, -12, 0, -15, 24, t.dark, 3); L(c, 12, 0, 15, 24, t.dark, 3); /* buttresses */
    C(c, 0, 13, 3.2, (t.core ?? GLOW), t.bright);
    R(c, -29, 26, 58, 7, 3, (t.body ?? BASE));
  },
  pdd(c, t) { /* Pulse Point-Defence tower (gun split out in BLD_GUN.pdd) */
    P(c, [[-22, 28], [-16, -6], [16, -6], [22, 28]], (t.body ?? BASE));
    P(c, [[-18, 11], [18, 11], [20, 21], [-20, 21]], t.main);
    P(c, [[-17, -6], [17, -6], [18, 1], [-18, 1]], t.dark); /* collar */
    C(c, 0, -6, 8, INK); /* gun socket */
    c.beginPath(); c.arc(0, -6, 8, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    L(c, -11, 4, -14, 24, t.dark, 3); L(c, 11, 4, 14, 24, t.dark, 3);
    C(c, 0, 16, 3.2, (t.core ?? GLOW), t.bright);
    R(c, -27, 26, 54, 7, 3, (t.body ?? BASE));
  },
});

/* Merged buildings: split kinds compose base + gun at the pivot/pose. */
export const BLD = {} as Record<BuildingKind, ModelPartDraw>;
for (const k of Object.keys(BLD_BASE) as BuildingKind[]) {
  BLD[k] = (c: Ctx, team: Team | TeamArt) => {
    const t = teamOf(team);
    teamShape(c, t, MODEL_HALF[k], true);
    BLD_BASE[k](c, t);
    const gun = BLD_GUN[k];
    if (gun) {
      const p = BLD_GUN_PIVOT[k] as { x: number; y: number; angle: number };
      c.save(); c.translate(p.x, p.y); c.rotate(p.angle);
      gun(c, t); c.restore();
    }
  };
}

export const BLD_META: [BuildingKind, string, string][] = [
  ['extractor', 'Mass Extractor', 'ECONOMY · MASS'],
  ['extractor2', 'Deep Extractor', 'TIER 2 · RICH MASS'],
  ['generator', 'Energy Generator', 'ECONOMY · ENERGY'],
  ['energyStorage', 'Energy Bank', 'STORAGE · ENERGY'],
  ['massStorage', 'Mass Vault', 'STORAGE · MASS'],
  ['factory', 'Land Factory', 'PRODUCTION'],
  ['radar', 'Radar Array', 'SENSOR'],
  ['repair', 'Repair Bay', 'SUPPORT · REPAIR'],
  ['turret', 'Sentry Turret', 'DEFENSE · LONG RANGE'],
  ['pdd', 'Pulse Point-Defence', 'DEFENSE · FAST FIRE'],
];

/* ============================================================================
   TEAM SHAPE LANGUAGE (Tael, Area 1 "The Sundered Vale") — colour-blind team
   read, drawn BEHIND the model at every tier (core shape never changes):
   Vale/player = smooth gold ground arc + pointed gold leaf, pointed roof;
   Gloam/enemy = broken ember spike ring + rear jagged spikes, broken roof.
   Big core first (model), one accent second (this marker + team band).
   ============================================================================ */
export function teamShape(c: Ctx, team: Team | TeamArt, halfExtent: number, building = false): void {
  const t = teamOf(team), s = halfExtent, enemy = t.id === 1;
  const trim = t.trim ?? GLOW, core = t.core ?? GLOW, fx = t.fx ?? t.main;
  if (building) { /* roof backdrop: pointed (Vale) vs broken/jagged (Gloam) */
    if (!enemy) {
      P(c, [[-s * 0.94, -s * 0.6], [0, -s * 1.14], [s * 0.94, -s * 0.6],
            [s * 0.7, -s * 0.6], [0, -s * 0.9], [-s * 0.7, -s * 0.6]], t.dark);
      L(c, -s * 0.94, -s * 0.6, 0, -s * 1.14, trim, 3.2);
      L(c, 0, -s * 1.14, s * 0.94, -s * 0.6, trim, 3.2);
      C(c, 0, -s * 1.14, 3, core, core);
    } else {
      P(c, [[-s * 0.94, -s * 0.52], [-s * 0.56, -s * 0.96], [-s * 0.3, -s * 0.66],
            [0, -s * 1.1], [s * 0.28, -s * 0.68], [s * 0.56, -s * 1.0], [s * 0.94, -s * 0.52],
            [s * 0.68, -s * 0.52], [s * 0.4, -s * 0.76], [s * 0.08, -s * 0.6],
            [-s * 0.22, -s * 0.78], [-s * 0.52, -s * 0.58], [-s * 0.68, -s * 0.52]], t.body ?? BASE);
      L(c, -s * 0.94, -s * 0.52, -s * 0.56, -s * 0.96, fx, 3);
      L(c, 0, -s * 1.1, s * 0.28, -s * 0.68, fx, 3);
      L(c, s * 0.56, -s * 1.0, s * 0.94, -s * 0.52, fx, 3);
      C(c, 0, -s * 1.1, 3, core, core);
    }
  }
  if (!enemy) { /* smooth gold ground arc + pointed leaf (rounded/pointed) */
    c.save(); c.shadowColor = core; c.shadowBlur = 8;
    c.beginPath(); c.ellipse(0, s * 0.6, s * 0.98, s * 0.34, 0, 0.15, Math.PI - 0.15);
    c.strokeStyle = trim; c.lineWidth = 3.4; c.lineCap = 'round'; c.stroke(); c.restore();
    P(c, [[s * 0.66, -s * 0.66], [s * 1.04, -s * 1.0], [s * 0.96, -s * 0.48]], trim);
    C(c, s * 0.84, -s * 0.72, 2.4, core, core);
  } else { /* broken ember spike ring + rear jagged spikes */
    for (let i = 0; i < 7; i++) {
      const a = 0.25 + i * (Math.PI - 0.5) / 6;
      const bx = Math.cos(a) * s * 0.92, by = s * 0.6 + Math.sin(a) * s * 0.3;
      const tx = Math.cos(a) * s * 1.14, ty = s * 0.6 + Math.sin(a) * s * 0.48;
      const px = -Math.sin(a) * s * 0.09, py = Math.cos(a) * s * 0.05;
      P(c, [[bx - px, by - py], [tx, ty], [bx + px, by + py]], fx);
    }
    for (const dy of [-0.42, 0, 0.42]) {
      P(c, [[-s * 0.82, dy * s - s * 0.13], [-s * 1.16, dy * s], [-s * 0.82, dy * s + s * 0.13]], fx);
    }
    C(c, -s * 0.9, -s * 0.62, 2.6, core, core);
  }
  detailTeamShape(c, t, s, building);
}

/* ============================================================================
   TIERS (Tael spec) — same silhouette family, core shape never changes:
   T1 plain · T2 trim band + one extra accent · T3 full trim + glow.
   Vale trim = gold; Gloam trim = char with ember core/fx glow.
   Overlay only, drawn AROUND the model (call before the model draw).
   s = half-extent. Split textures: overlay on hull/base only,
   turretTierPips on the turret/gun so nothing doubles when it rotates.
   ============================================================================ */
export function tierOverlay(c: Ctx, team: Team | TeamArt, tier: Tier, halfExtent: number): void {
  const t = teamOf(team), s = halfExtent;
  if (!tier || tier < 2) return;
  const trim = t.trim ?? GLOW, core = t.core ?? GLOW, fx = t.fx ?? t.main;
  if (tier === 3) { /* full trim + glow ring, crown, banner */
    c.save(); c.shadowColor = t.fxBright ?? t.bright; c.shadowBlur = 12;
    c.beginPath(); c.arc(0, 0, s * 0.92, 0, 7);
    c.strokeStyle = fx; c.lineWidth = 2.5; c.stroke(); c.restore();
    for (const dx of [-0.45, 0, 0.45]) {
      P(c, [[dx * s - 5, -s * 0.78], [dx * s, -s * 1.18], [dx * s + 5, -s * 0.78]], trim);
    }
    C(c, 0, -s * 1.18, 3.2, core, core);
    L(c, -s * 0.95, s * 0.55, -s * 0.95, -s * 0.85, t.body ?? BASE, 3.5);
    P(c, [[-s * 0.95, -s * 0.85], [-s * 0.95, -s * 0.35], [-s * 0.45, -s * 0.6]], t.main);
    L(c, -s * 0.95, -s * 0.85, -s * 0.45, -s * 0.6, trim, 2.4);
    C(c, -s * 0.95, -s * 0.88, 2.8, core, core);
  }
  /* T2+ trim band: top/bottom trim plates, rear chevron, accent pips. */
  P(c, [[-s * 0.7, -s * 0.98], [s * 0.35, -s * 0.98], [s * 0.7, -s * 0.72], [-s * 0.35, -s * 0.72]], trim);
  P(c, [[-s * 0.7, s * 0.98], [s * 0.35, s * 0.98], [s * 0.7, s * 0.72], [-s * 0.35, s * 0.72]], trim);
  L(c, -s * 0.7, -s * 0.98, s * 0.35, -s * 0.98, core, 2.2);
  L(c, -s * 0.7, s * 0.98, s * 0.35, s * 0.98, core, 2.2);
  P(c, [[-s * 0.85, -s * 0.28], [-s * 0.55, 0], [-s * 0.85, s * 0.28],
        [-s * 0.68, s * 0.28], [-s * 0.42, 0], [-s * 0.68, -s * 0.28]], t.main);
  C(c, s * 0.55, -s * 0.85, 3, core, core);
  C(c, s * 0.55, s * 0.85, 3, core, core);
  if (tier === 3) C(c, 0, 0, 4, core, core);
  detailTierOverlay(c, t, tier, s);
}

/* Split turret/gun marker: team shape pip at every tier (Vale smooth gold
   arc-dot, Gloam ember rear spike), T2 trim pips, T3 core pips + trim fin.
   Rotates cleanly with the part; no ring/banner. */
export function turretTierPips(c: Ctx, team: Team | TeamArt, tier: Tier): void {
  const t = teamOf(team);
  const trim = t.trim ?? GLOW, core = t.core ?? GLOW, fx = t.fx ?? t.main;
  /* Atlantis-tech turret detail (all tiers): riveted housing ring, rear
     pipe, moss/crack weathering; T2 gear collar, T3 crystal/ember shards.
     Stays inside PART_REACH (rear -19, sides +-17) so barrels never clip. */
  c.beginPath(); c.arc(0, 0, 13.5, 0, 7);
  c.strokeStyle = metal(t); c.lineWidth = 2.4; c.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + 0.39;
    rivet(c, Math.cos(a) * 13.5, Math.sin(a) * 13.5, t, 1.5);
  }
  pipe(c, [[-12, 8], [-6, 13], [4, 13]], t, 3.4);
  weather(c, -10, -10, 3.4, t);
  if (t.id === 1) P(c, [[-11, -4], [-18, 0], [-11, 4]], fx);
  else { c.beginPath(); c.arc(-12, 0, 5, 0.6, Math.PI * 2 - 0.6);
         c.strokeStyle = trim; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
         C(c, -12, 0, 2, core, core); }
  if (!tier || tier < 2) { rivet(c, -8, -11, t, 2); rivet(c, -8, 11, t, 2); return; }
  gear(c, 0, 0, 16.5, t, 10); /* T2+ gear collar around the housing */
  const col = tier === 3 ? core : trim;
  C(c, -8, -11, 2.8, col, core); C(c, -8, 11, 2.8, col, core);
  shard(c, 6, -14, 5.5, t); shard(c, 6, 14, 5.5, t, 0, 1);
  if (tier === 3) {
    P(c, [[-13, -5], [-19, 0], [-13, 5]], trim);
    shard(c, -14, -9, 6, t, -0.7, -0.7); shard(c, -14, 9, 6, t, -0.7, 0.7);
    c.save(); c.shadowColor = core; c.shadowBlur = 9;
    c.beginPath(); c.arc(0, 0, 18, 0, 7);
    c.strokeStyle = core; c.lineWidth = 1.9; c.stroke(); c.restore();
  }
}


/* ============================================================================
   DISPATCHER + SIZES + COUNTS
   Half-extents match the drawn silhouettes; visual sizes mirror
   UNIT_VISUAL_SIZE / BUILDING_VISUAL_SIZE in textures.ts.
   ============================================================================ */
export const MODEL_HALF: Record<ModelKind, number> = {
  commander: 36, scout: 30, raider: 30, tank: 34, rocket: 32, swarm: 30,
  heavy: 40, artillery: 40, builder: 36, airscout: 26, missile: 36, siege: 40,
  extractor: 32, extractor2: 36, generator: 34, energyStorage: 30,
  massStorage: 32, factory: 40, radar: 34, repair: 32, turret: 36, pdd: 32,
};
export const UNIT_VISUAL_SIZE: Record<UnitKind, number> = {
  scout: 56, raider: 60, tank: 64, rocket: 64, heavy: 96, artillery: 86,
  builder: 60, airscout: 66, swarm: 44, missile: 74, siege: 108, commander: 104,
};
export const BUILDING_VISUAL_SIZE: Record<BuildingKind, number> = {
  extractor: 96, extractor2: 110, generator: 92, energyStorage: 86,
  massStorage: 88, factory: 156, radar: 100, repair: 92, turret: 88, pdd: 82,
};
export const UNIT_KINDS: UnitKind[] = UNIT_META.map((m) => m[0]);
export const BUILDING_KINDS: BuildingKind[] = BLD_META.map((m) => m[0]);
export const MODEL_KINDS: ModelKind[] = [...UNIT_KINDS, ...BUILDING_KINDS]; /* all 22 kinds */

/* Draw any of the 22 kinds (merged hull+turret / base+gun) with its tier
   look, centred at 0,0 facing +x. kind 'generatorBoosted' is accepted as an
   extra alias for the boosted generator (not one of the 22 roster kinds). */
export function drawModel(c: Ctx, kind: ModelKind | 'generatorBoosted', team: Team | TeamArt, tier: Tier = 1): void {
  const t = teamOf(team);
  tier = tier || 1;
  if (kind === 'generatorBoosted') {
    teamShape(c, t, MODEL_HALF.generator + 8, true);
    tierOverlay(c, t, tier, MODEL_HALF.generator + 8);
    generatorBoosted(c, t);
    detailModel(c, 'generator', t, tier);
  } else if ((UNITS as Partial<Record<ModelKind, ModelPartDraw>>)[kind]) {
    tierOverlay(c, t, tier, MODEL_HALF[kind as ModelKind]);
    (UNITS as Partial<Record<ModelKind, ModelPartDraw>>)[kind]?.(c, t);
    detailModel(c, kind as ModelKind, t, tier);
    const p = UNIT_TURRET_PIVOT[kind as UnitKind];
    if (p && UNIT_TURRET[kind as UnitKind]) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.angle);
      turretTierPips(c, t, tier); c.restore();
    }
  } else if ((BLD as Partial<Record<ModelKind, ModelPartDraw>>)[kind]) {
    tierOverlay(c, t, tier, MODEL_HALF[kind as ModelKind]);
    (BLD as Partial<Record<ModelKind, ModelPartDraw>>)[kind]?.(c, t);
    detailModel(c, kind as ModelKind, t, tier);
    const p = BLD_GUN_PIVOT[kind as BuildingKind];
    if (p && BLD_GUN[kind as BuildingKind]) {
      c.save(); c.translate(p.x, p.y); c.rotate(p.angle);
      turretTierPips(c, t, tier); c.restore();
    }
  } else {
    throw new Error('drawModel: unknown kind "' + kind + '"');
  }
  if (tier === 3) C(c, 0, 0, 3.4, (t.core ?? GLOW), t.bright); /* core pip on top */
}

/* Exact counts, computed from the tables above so they cannot drift.
   registeredTextures = per team x tier: 12 unit hull/merged + 5 unit
   turrets + 10 building base/merged + 2 building guns + 1 boosted
   generator = 30, x 2 teams x 3 tiers = 180. */
export const MODEL_COUNTS = {
  unitKinds: UNIT_KINDS.length,                 /* 12 */
  buildingKinds: BUILDING_KINDS.length,         /* 10 */
  totalKinds: MODEL_KINDS.length,               /* 22 */
  teams: 2,
  tiers: 3,
  mergedVariants: MODEL_KINDS.length * 2 * 3,   /* 132 = 22 x 2 x 3 */
  boostedGeneratorVariants: 2 * 3,              /* 6, extra alias kind */
  unitHullParts: Object.keys(UNIT_HULL).length, /* 12 (7 full bodies + 5 hulls) */
  unitTurretParts: Object.keys(UNIT_TURRET).length, /* 5 */
  buildingBaseParts: Object.keys(BLD_BASE).length,  /* 10 (8 full + 2 bases) */
  buildingGunParts: Object.keys(BLD_GUN).length,    /* 2 */
  generatorVariants: 2,                         /* normal + boosted */
  wardenLooks: WARDEN_LOOKS.length,             /* 3 */
  wardenVariants: WARDEN_LOOKS.length * 2 * 3,  /* 18 */
  wardenPortraitVariants: WARDEN_LOOKS.length * 2 * 3, /* 18 */
  texturesPerTeamTier: 12 + 5 + 10 + 2 + 1,     /* 30 */
  registeredTextures: 30 * 2 * 3,               /* 180 */
};

/* Convenience bundle for hosts that prefer one namespace object. */
export const MODELS = {
  WARDEN_LOOKS, warden, wardenPortrait,
  UNITS, UNIT_HULL, UNIT_TURRET, UNIT_TURRET_PIVOT, UNIT_META, UNIT_KINDS,
  BLD, BLD_BASE, BLD_GUN, BLD_GUN_PIVOT, BLD_META, BUILDING_KINDS,
  generatorBoosted, drawGeneratorVariant,
  teamShape, tierOverlay, turretTierPips, drawModel,
  MODEL_KINDS, MODEL_HALF, UNIT_VISUAL_SIZE, BUILDING_VISUAL_SIZE, MODEL_COUNTS,
};

/* ============================================================================
   REPO-NAMED EXPORTS — drop-in replacements for the draw functions in
   src/render/textures.ts (same names/signatures), plus the Warden.
   Hull/base exports exclude the rotating part, exactly as the repo splits
   them; merged art is UNITS / BLD / drawModel above.
   ============================================================================ */
export function drawScout(ctx: Ctx, team: Team): void { UNIT_HULL.scout(ctx, TEAM_ART[team]); }
export function drawRaider(ctx: Ctx, team: Team): void { UNIT_HULL.raider(ctx, TEAM_ART[team]); }
export function drawRocketUnit(ctx: Ctx, team: Team): void { UNIT_HULL.rocket(ctx, TEAM_ART[team]); }
export function drawSwarm(ctx: Ctx, team: Team): void { UNIT_HULL.swarm(ctx, TEAM_ART[team]); }
export function drawArtillery(ctx: Ctx, team: Team): void { UNIT_HULL.artillery(ctx, TEAM_ART[team]); }
export function drawBuilder(ctx: Ctx, team: Team): void { UNIT_HULL.builder(ctx, TEAM_ART[team]); }
export function drawAirscout(ctx: Ctx, team: Team): void { UNIT_HULL.airscout(ctx, TEAM_ART[team]); }
export function drawTankHull(ctx: Ctx, team: Team): void { UNIT_HULL.tank(ctx, TEAM_ART[team]); }
export function drawTankTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.tank?.(ctx, TEAM_ART[team]); }
export function drawHeavyHull(ctx: Ctx, team: Team): void { UNIT_HULL.heavy(ctx, TEAM_ART[team]); }
export function drawHeavyTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.heavy?.(ctx, TEAM_ART[team]); }
export function drawMissileHull(ctx: Ctx, team: Team): void { UNIT_HULL.missile(ctx, TEAM_ART[team]); }
export function drawMissileTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.missile?.(ctx, TEAM_ART[team]); }
export function drawSiegeHull(ctx: Ctx, team: Team): void { UNIT_HULL.siege(ctx, TEAM_ART[team]); }
export function drawSiegeTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.siege?.(ctx, TEAM_ART[team]); }
export function drawCommanderHull(ctx: Ctx, team: Team): void { UNIT_HULL.commander(ctx, TEAM_ART[team]); }
export function drawCommanderTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.commander?.(ctx, TEAM_ART[team]); }
export function drawExtractor(ctx: Ctx, team: Team): void { BLD_BASE.extractor(ctx, TEAM_ART[team]); }
export function drawExtractor2(ctx: Ctx, team: Team): void { BLD_BASE.extractor2(ctx, TEAM_ART[team]); }
export function drawGenerator(ctx: Ctx, team: Team, boosted: boolean): void {
  drawGeneratorVariant(ctx, TEAM_ART[team], boosted);
}
export function drawEnergyStorage(ctx: Ctx, team: Team): void { BLD_BASE.energyStorage(ctx, TEAM_ART[team]); }
export function drawMassStorage(ctx: Ctx, team: Team): void { BLD_BASE.massStorage(ctx, TEAM_ART[team]); }
export function drawFactory(ctx: Ctx, team: Team): void { BLD_BASE.factory(ctx, TEAM_ART[team]); }
export function drawRadar(ctx: Ctx, team: Team): void { BLD_BASE.radar(ctx, TEAM_ART[team]); }
export function drawRepair(ctx: Ctx, team: Team): void { BLD_BASE.repair(ctx, TEAM_ART[team]); }
export function drawTurretBase(ctx: Ctx, team: Team): void { BLD_BASE.turret(ctx, TEAM_ART[team]); }
export function drawTurretGun(ctx: Ctx, team: Team): void { BLD_GUN.turret?.(ctx, TEAM_ART[team]); }
export function drawPddBase(ctx: Ctx, team: Team): void { BLD_BASE.pdd(ctx, TEAM_ART[team]); }
export function drawPddGun(ctx: Ctx, team: Team): void { BLD_GUN.pdd?.(ctx, TEAM_ART[team]); }
export function drawWarden(ctx: Ctx, look: WardenLook, team: Team, tier: Tier = 1): void {
  warden(ctx, look, TEAM_ART[team], tier);
}
export function drawWardenPortrait(ctx: Ctx, look: WardenLook, team: Team, tier: Tier = 1): void {
  wardenPortrait(ctx, look, TEAM_ART[team], tier);
}

/* ============================================================================
   TEXTURE REGISTRATION
   Registers, for every team (0|1) and tier (1|2|3):
     `${team}_${kind}_t${tier}`            hull (split kinds) / merged body
     `${team}_${kind}_turret_t${tier}`     unit turret / building gun part
     `${team}_generator_boosted_t${tier}`  boosted generator
   = 30 keys per team-tier, 180 total (MODEL_COUNTS.registeredTextures).
   Tier overlay rides on the hull/base texture; turret/gun textures get
   turretTierPips instead, so nothing doubles when the part rotates.
   Art is authored around MODEL_HALF extents; each texture is scaled so the
   full tier silhouette (crown at 1.18 x half, or the turret barrel reach)
   fits the repo visual size without clipping, hull and turret at the SAME
   scale so the parts stay registered. The host makeTexture(size, draw)
   must centre the origin (textures.ts makeTexture already does:
   scale + translate(size/2, size/2)) and return whatever the bank stores
   (SpriteTexture in the repo). Returns the number of textures registered.
   Warden textures are NOT registered: no size/hook exists in the repo yet
   (briefing/HUD/Commander-skin decision is Joseph's) — drawWarden /
   drawWardenPortrait are ready to register once that lands.
   ============================================================================ */
export type MakeTexture<T = unknown> = (size: number, draw: (ctx: Ctx) => void) => T;

/* Furthest reach of each rotating part from its pivot (barrel/tip extent),
   so turret textures scale identically to their hull and never clip. */
const PART_REACH: Partial<Record<ModelKind, number>> = {
  tank: 42, heavy: 50, missile: 32, siege: 47, commander: 47, turret: 46, pdd: 31,
};

export function registerModelTextures<T>(
  bank: Record<string, T>,
  makeTexture: MakeTexture<T>,
): number {
  let registered = 0;
  const put = (key: string, size: number, scale: number, draw: (ctx: Ctx) => void): void => {
    bank[key] = makeTexture(size, (ctx) => { ctx.scale(scale, scale); draw(ctx); });
    registered++;
  };
  for (const team of [0, 1] as Team[]) {
    const t = TEAM_ART[team];
    for (const tier of [1, 2, 3] as Tier[]) {
      for (const kind of UNIT_KINDS) {
        const size = UNIT_VISUAL_SIZE[kind];
        const scale = (size / 2) / Math.max(1.18 * MODEL_HALF[kind], PART_REACH[kind] ?? 0);
        put(`${team}_${kind}_t${tier}`, size, scale, (ctx) => {
          teamShape(ctx, t, MODEL_HALF[kind], false);
          tierOverlay(ctx, t, tier, MODEL_HALF[kind]);
          UNIT_HULL[kind](ctx, t);
          detailModel(ctx, kind, t, tier);
          if (tier === 3) C(ctx, 0, 0, 3.4, (t.core ?? GLOW), t.bright);
        });
        const turret = UNIT_TURRET[kind];
        if (turret) {
          put(`${team}_${kind}_turret_t${tier}`, size, scale, (ctx) => {
            turret(ctx, t);
            turretTierPips(ctx, t, tier);
          });
        }
      }
      for (const kind of BUILDING_KINDS) {
        const size = BUILDING_VISUAL_SIZE[kind];
        const scale = (size / 2) / Math.max(1.18 * MODEL_HALF[kind], PART_REACH[kind] ?? 0);
        put(`${team}_${kind}_t${tier}`, size, scale, (ctx) => {
          teamShape(ctx, t, MODEL_HALF[kind], true);
          tierOverlay(ctx, t, tier, MODEL_HALF[kind]);
          BLD_BASE[kind](ctx, t);
          detailModel(ctx, kind, t, tier);
          if (tier === 3) C(ctx, 0, 0, 3.4, (t.core ?? GLOW), t.bright);
        });
        const gun = BLD_GUN[kind];
        if (gun) {
          put(`${team}_${kind}_turret_t${tier}`, size, scale, (ctx) => {
            gun(ctx, t);
            turretTierPips(ctx, t, tier);
          });
        }
      }
      const genSize = BUILDING_VISUAL_SIZE.generator;
      const genScale = (genSize / 2) / (1.18 * (MODEL_HALF.generator + 8));
      put(`${team}_generator_boosted_t${tier}`, genSize, genScale, (ctx) => {
        teamShape(ctx, t, MODEL_HALF.generator + 8, true);
        tierOverlay(ctx, t, tier, MODEL_HALF.generator + 8);
        generatorBoosted(ctx, t);
        detailModel(ctx, 'generator', t, tier);
        if (tier === 3) C(ctx, 0, 0, 3.4, (t.core ?? GLOW), t.bright);
      });
    }
  }
  return registered;
}


