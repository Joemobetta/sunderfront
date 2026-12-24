/* ============================================================================
   SUNDERFRONT — ART FX KIT (Canvas 2D) + TEXTURE PROPS

   LIVE — baked by src/render/textures.ts into the world:
     drawMassNode, drawVentNode, drawShadow.
   Look: Atlantis-tech steampunk — Vale brass/teal-crystal/gold-ley, Gloam
   copper/rust/ember spikes, stone/slate/iron plates, parchment cores.
   Violet: none here (drain elites only, live overlay).
   REFERENCE ONLY — not called by the live game (kept for preview / parity):
     every other function here (projectiles, muzzles, impacts, summon, dome,
     embers, trail, ping, explosion, markers, particles, puffs, beams, radar
     sweep, repair link/aura, Canvas overlay kit, scorch, placement/range
     rings, FX_META/FX_COUNTS). The live world FX are drawn with Pixi Graphics
     in src/art/fx.ts and src/art/overlay.ts.
   ============================================================================ */
import { P, R, C, L } from './models';
import type { Ctx } from './models';
import { BASE, GLOW, INK, TEAM, VALE } from './palette';
import type { TeamArt } from './palette';
/* ============================================================================
   SUNDERFRONT — FULL ARTWORK PASS, PART B: PROJECTILES + EFFECTS + OVERLAY + NODES
   TypeScript twin of fx.js (identical drawing code, typed signatures).
   Bogey, artwork only. Code-drawn, no image files, no generated images.
   Nothing here is posted/deployed; fragment for Joseph's review / integration.

   HOST CONTRACT: same as fx.js — the host provides BASE/INK/GLOW/CYAN, TEAM and
   helpers P/R/C/L (declared below; in the repo these map to textures.ts
   fillPoly/fillRR/circle/line + the P / TEAM_ART palettes). Every draw fn takes
   a CanvasRenderingContext2D and the team object (TEAM[0]/TEAM[1]) as `tm`.
   `time` = continuous seconds; `k` = one-shot progress 0..1 (clamped).
   All randomness is seeded (fxRng); same seed + same time = same frame.

   CANVAS vs PIXI GRAPHICS — chosen split:
   - Texture-bakeable sprites (drawMassNode, drawVentNode, drawShadow, and the
     static frame of any effect) stay Canvas 2D: bake once via textures.ts
     makeTexture(NODE_SIZES.mass/massRich/vent) / makeShadowTexture, exactly
     like the current node/shadow textures.
   - Per-frame effects (projectiles, muzzles, impacts, event FX, beams, overlay)
     are written against Canvas 2D for preview parity with fx.js, but every
     primitive used has a 1:1 Pixi Graphics equivalent already used in
     renderer.ts: arc/ellipse/circle + stroke({width,color,alpha,cap}),
     poly([...]).fill({color,alpha}), moveTo/lineTo chains, roundRect.
     Port = swap ctx calls for Graphics calls on the same layer the repo uses
     today (groundGfx / fxGfx / overlayGfx / decalsGfx — see fx-notes.md for
     the per-function layer map) and convert hex strings to 0x numbers
     (TEAM_COLORS / TEAM_BRIGHT_NUM). Alpha handling (globalAlpha) becomes the
     alpha field of each fill/stroke. shadowBlur glows become a translucent
     disc under the shape (fxGlowDisc already does that without shadowBlur).
   ============================================================================ */

export type MarkerMode = 'move' | 'attack' | 'rally';
export type OrderMode = 'move' | 'attackMove' | 'attack' | 'reclaim' | 'rally';
export type RangeKind = 'radar' | 'repair' | 'build';
export type NodeKind = 'mass' | 'vent';

/* BASE/INK/GLOW/CYAN/TEAM/P/R/C/L defined in Part A above. */
void TEAM; // host parity; draw fns receive the team object as `tm`

/* ---- local palette: the single semantic accents (repo colours, kept) ---- */
const FX_AMBER = VALE.valeGold;      // Mass / reclaim / shell = gold ley
const FX_AMBER_HOT = VALE.emberOrange; // Gloam shell core / exhaust
const FX_RED = VALE.danger;          // danger / enemy commander / low HP
const FX_GREEN = VALE.confirm;       // repair / confirm
const FX_CYAN = VALE.crystal;        // crystal domes / vent / radar sensor
const FX_WHITE = VALE.parchment;     // hot core = parchment
const FX_SMOKE = VALE.ash;           // puffs = ash
const FX_EMBER_RED = VALE.emberRed;  // Gloam embers
const FX_BRASS = VALE.brass;
const FX_BRASS_BRIGHT = VALE.brassBright;
const FX_COPPER = VALE.copper;
const FX_IRON = VALE.iron;
const FX_SLATE = VALE.slate;
const FX_STONE = VALE.stoneLight;
const FX_CRYSTAL_DEEP = VALE.crystalDeep;
const FX_TAU = Math.PI * 2;

/* ---- small deterministic helpers ---- */
function fxClamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
function fxEaseOut(k: number): number { k = fxClamp01(k); return 1 - (1 - k) * (1 - k); }
function fxRng(seed: number): () => number { // LCG, same family as sample rng(); deterministic per seed
  let s = (Math.floor(Math.abs(seed || 1)) % 2147483647) || 1;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
function fxDisc(c: Ctx, x: number, y: number, r: number, col: string, alpha?: number): void {
  if (r <= 0) return;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.beginPath(); c.arc(x, y, r, 0, FX_TAU); c.fillStyle = col; c.fill(); c.restore();
}
function fxRing(c: Ctx, x: number, y: number, r: number, col: string, w: number, alpha?: number): void {
  if (r <= 0) return;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.beginPath(); c.arc(x, y, r, 0, FX_TAU);
  c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.restore();
}
function fxArc(c: Ctx, x: number, y: number, r: number, a0: number, a1: number, col: string, w: number, alpha?: number): void {
  if (r <= 0) return;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha; c.lineCap = 'round';
  c.beginPath(); c.arc(x, y, r, a0, a1);
  c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.restore();
}
function fxLineA(c: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, w: number, alpha?: number): void { // L() with alpha
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha; L(c, x1, y1, x2, y2, col, w); c.restore();
}
function fxDiamond(c: Ctx, x: number, y: number, d: number, fill: string, alpha?: number): void {
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  P(c, [[x, y - d], [x + d, y], [x, y + d], [x - d, y]], fill, INK, 1.6); c.restore();
}
function fxDashedLine(c: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, w: number, alpha: number, dash: number, gap: number, phase?: number): void {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len, uy = dy / len, step = dash + gap;
  let d = -((phase || 0) % step);
  c.save(); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath();
  while (d < len) {
    const a = Math.max(0, d), b = Math.min(len, d + dash);
    if (b > a) { c.moveTo(x1 + ux * a, y1 + uy * a); c.lineTo(x1 + ux * b, y1 + uy * b); }
    d += step;
  }
  c.stroke(); c.restore();
}
function fxDashedCircle(c: Ctx, x: number, y: number, r: number, col: string, w: number, alpha: number, dashes: number, phase?: number): void {
  const step = FX_TAU / dashes;
  c.save(); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < dashes; i++) {
    const a0 = (phase || 0) + i * step;
    c.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r);
    c.arc(x, y, r, a0, a0 + step * 0.56);
  }
  c.stroke(); c.restore();
}
function fxGlowDisc(c: Ctx, x: number, y: number, r: number, col: string, alpha?: number): void { // soft radial glow, texture-bakeable
  if (r <= 0) return;
  const g = c.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.save(); c.globalAlpha = alpha == null ? 0.5 : alpha;
  c.beginPath(); c.arc(x, y, r, 0, FX_TAU); c.fillStyle = g; c.fill(); c.restore();
}

/* ============================================================================
   1 · PROJECTILES  (defs.ts: projectile 'tracer' | 'rocket' | 'shell';
       types.ts Projectile kind is 'rocket'|'shell' — tracer is instant-hit,
       drawn from the 'tracer' sim event, life 0.09s / heavy 0.14s.
       Rocket big variant: renderer p.damage >= 70 — Lancer Missile Rig 88 is
       big, Hail Rocket 48 is not. Shells: Heavy 80 / Artillery 155 / Siege 175.)
   ============================================================================ */

/* Tracer: instant beam. k = progress over its 0.09/0.14s life.
   Full-length team halo + white-hot core (repo), plus a bright head segment
   that races muzzle->target in the first half so direction reads at phone size. */
export function projTracer(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, k: number, heavy?: boolean): void {
  const fade = 1 - fxClamp01(k), w = heavy ? 3.4 : 1.9;
  fxLineA(c, x1, y1, x2, y2, (tm.fx ?? tm.main), w + 3.4, fade * 0.22);
  fxLineA(c, x1, y1, x2, y2, FX_WHITE, w, fade * 0.95);
  const head = fxClamp01(k * 2.2), tail = Math.max(0, head - 0.28);
  fxLineA(c, x1 + (x2 - x1) * tail, y1 + (y2 - y1) * tail,
             x1 + (x2 - x1) * head, y1 + (y2 - y1) * head, FX_WHITE, w + 1.6, fade);
  fxDisc(c, x1, y1, (heavy ? 5.4 : 3.4) * (0.4 + 0.6 * fade), FX_WHITE, fade * 0.78);
  fxDisc(c, x2, y2, (heavy ? 4 : 2.6) * (0.4 + 0.6 * fade), (tm.core ?? GLOW), fade * 0.85);
}
export function fxTracer(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, k: number, heavy?: boolean): void { projTracer(c, x1, y1, x2, y2, tm, k, heavy); }

/* Rocket in flight, centred at (x,y) heading `angle`. Dark-base dart body,
   team band, glowing nose; exhaust = amber cone + white-hot core + flicker.
   big (damage>=70): longer/wider body, twin fins, bigger exhaust + glow.
   Smoke puffs behind it are fxPuffs() spawned by the renderer (repo: every
   0.035s) — this fn draws the body + exhaust flame only. */
export function projRocket(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, time: number, big?: boolean): void {
  const s = big ? 1.45 : 1;
  c.save(); c.translate(x, y); c.rotate(angle);
  const flick = 0.85 + 0.3 * Math.sin(time * 47 + x * 0.1);
  // exhaust flame (behind body, -x)
  const vale = tm.main === VALE.player;
  c.save(); c.globalAlpha = 0.42;
  P(c, [[-4 * s, -3.4 * s], [-21 * s * flick, 0], [-4 * s, 3.4 * s]], vale ? FX_CYAN : FX_AMBER_HOT, null);
  c.restore();
  c.save(); c.globalAlpha = 0.92;
  P(c, [[-3 * s, -1.8 * s], [-12 * s * flick, 0], [-3 * s, 1.8 * s]], FX_BRASS_BRIGHT, null);
  c.restore();
  // fins (big = twin swept fins, reads as "heavy missile" by shape alone)
  P(c, [[-8 * s, -2 * s], [-13 * s, -(big ? 8 : 5.5) * s], [-5 * s, -4.5 * s]], tm.trim ?? tm.dark);
  P(c, [[-8 * s, 2 * s], [-13 * s, (big ? 8 : 5.5) * s], [-5 * s, 4.5 * s]], tm.trim ?? tm.dark);
  if (big) { // second fin pair, team colour
    P(c, [[-2 * s, -3 * s], [-6 * s, -8.5 * s], [1 * s, -4.5 * s]], tm.main);
    P(c, [[-2 * s, 3 * s], [-6 * s, 8.5 * s], [1 * s, 4.5 * s]], tm.main);
  }
  // body: dark base dart + team band + glowing nose (repo white body -> base+band)
  P(c, [[11 * s, 0], [2 * s, -3.6 * s], [-8 * s, -3.6 * s], [-8 * s, 3.6 * s], [2 * s, 3.6 * s]], (tm.body ?? BASE));
  P(c, [[4 * s, -3.6 * s], [-3 * s, -3.6 * s], [-3 * s, 3.6 * s], [4 * s, 3.6 * s]], tm.main, null);
  P(c, [[11 * s, 0], [4 * s, -3.6 * s], [4 * s, 3.6 * s]], FX_WHITE);
  fxGlowDisc(c, 11 * s, 0, (big ? 13 : 9), tm.bright, 0.35);
  C(c, 8.5 * s, 0, big ? 2.8 : 2.2, FX_WHITE, tm.bright);
  c.restore();
}

/* Shell in flight. (x,y) = GROUND position; k = age/duration 0..1 (repo arc:
   lift = sin(k*pi) * max(12, duration*38) — pass that height as liftH, or the
   default 34). Draws ground shadow (shrinks at apex), gold/ember trail, glowing
   shell with dark casing band. big = splash>=100 (Siege) vs Heavy/Artillery. */
export function projShell(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, big?: boolean, liftH?: number): void {
  const t = fxClamp01(k), lift = Math.sin(t * Math.PI) * (liftH == null ? 34 : liftH);
  const ux = Math.cos(angle), uy = Math.sin(angle), s = big ? 1.35 : 1;
  // ground shadow: smallest/darkest read of height at apex (repo ellipse)
  c.save(); c.globalAlpha = 0.34;
  c.beginPath();
  c.ellipse(x + 2, y + 3, (4.5 - 1.5 * Math.sin(t * Math.PI)) * s,
            (3 - Math.sin(t * Math.PI)) * s, 0, 0, FX_TAU);
  c.fillStyle = '#2a1f1c'; c.fill(); c.restore();
  // trail, lagging the arc
  fxLineA(c, x - ux * 24 * s, y - uy * 24 * s - lift * 0.8, x, y - lift, (tm.fx ?? tm.main), 4 * s, 0.3);
  fxLineA(c, x - ux * 12 * s, y - uy * 12 * s - lift * 0.92, x, y - lift, (tm.core ?? GLOW), 2 * s, 0.8);
  // shell body: amber glow, hot core, dark band so it is not just a dot
  fxGlowDisc(c, x, y - lift, 15 * s, tm.main === VALE.player ? FX_CYAN : FX_AMBER_HOT, 0.45);
  C(c, x, y - lift, 4.2 * s, (tm.core ?? GLOW), FX_AMBER);
  c.save(); c.translate(x, y - lift); c.rotate(angle);
  P(c, [[-1.5 * s, -4 * s], [1.5 * s, -4 * s], [1.5 * s, 4 * s], [-1.5 * s, 4 * s]], (tm.body ?? BASE), null);
  c.restore();
  fxDisc(c, x - ux * s, y - lift - uy * s, 2 * s, FX_WHITE, 1);
  if (big) fxRing(c, x, y - lift, 8.5 * s, tm.main, 1.8, 0.55); // team halo = siege shell
}

/* ---- Muzzles: one per projectile kind (+ generic fxMuzzle). k = 0..1 over
        repo life 0.075s, heavy 0.11s. `angle` = firing direction. ---- */
export function fxMuzzle(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, heavy?: boolean): void { // generic star flash (repo 'muzzle' fx)
  const fade = 1 - fxClamp01(k), r = heavy ? 15 : 9;
  fxDisc(c, x, y, r * (0.55 + 0.45 * fade), tm.main, fade * 0.4);
  fxDisc(c, x, y, r * 0.5 * fade + 2.2, FX_BRASS_BRIGHT, fade * 0.95);
  for (let i = 0; i < 4; i++) { // 4-point star, one spike along the barrel
    const a = angle + i * Math.PI / 2 + 0.5;
    fxLineA(c, x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35,
               x + Math.cos(a) * r * (0.7 + 0.55 * (1 - fade)),
               y + Math.sin(a) * r * (0.7 + 0.55 * (1 - fade)),
               tm.bright, heavy ? 3 : 2, fade * 0.9);
  }
  if (heavy) fxRing(c, x, y, r * 1.2, tm.main, 2, fade * 0.6);
}
export function muzzleTracer(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, heavy?: boolean): void { fxMuzzle(c, x, y, angle, tm, k, heavy); }

export function muzzleRocket(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, big?: boolean): void { // launch: backblast cone + smoke ring
  const fade = 1 - fxClamp01(k), s = big ? 1.45 : 1;
  c.save(); c.translate(x, y); c.rotate(angle);
  c.save(); c.globalAlpha = fade * 0.5; // backblast cone behind the tube
  P(c, [[-2 * s, -4 * s], [-(26 + 18 * (1 - fade)) * s, 0], [-2 * s, 4 * s]], FX_AMBER_HOT, null);
  c.restore();
  c.save(); c.globalAlpha = fade * 0.9;
  P(c, [[-2 * s, -2 * s], [-15 * s, 0], [-2 * s, 2 * s]], FX_BRASS_BRIGHT, null);
  c.restore();
  fxDisc(c, 3 * s, 0, 6 * s * fade + 2, FX_WHITE, fade * 0.9); // ignition flash at tube mouth
  c.restore();
  fxRing(c, x, y, (8 + 20 * fxEaseOut(k)) * s, FX_SMOKE, 3.5 * s, fade * 0.45); // smoke ring
  fxRing(c, x, y, (5 + 12 * fxEaseOut(k)) * s, tm.main, 2, fade * 0.6);
}

export function muzzleShell(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, big?: boolean): void { // cannon: big flash + shock ring + debris
  const fade = 1 - fxClamp01(k), s = big ? 1.4 : 1.1;
  fxMuzzle(c, x, y, angle, tm, k, true);
  fxRing(c, x, y, (10 + 26 * fxEaseOut(k)) * s, tm.bright, 2.6, fade * 0.55);
  const rng = fxRng(17 + Math.round(x + y));
  for (let i = 0; i < 6; i++) { // ejecta sparks, biased along barrel
    const a = angle + (rng() - 0.5) * 1.1, d = (12 + rng() * 20) * fxEaseOut(k) * s;
    fxDisc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 1.8, i % 2 ? (tm.core ?? GLOW) : tm.bright, fade);
  }
}

/* ---- Impacts: one per projectile kind. k = 0..1 over impact life. ---- */
export function impactTracer(c: Ctx, x: number, y: number, tm: TeamArt, k: number, heavy?: boolean, seed?: number): void { // spark burst (repo tracer particles)
  const fade = 1 - fxClamp01(k), rng = fxRng(seed == null ? 41 : seed);
  fxDisc(c, x, y, (heavy ? 7 : 4.5) * (0.4 + 0.6 * fade), (tm.core ?? GLOW), fade * 0.85);
  const n = heavy ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const a = rng() * FX_TAU, d = (6 + rng() * (heavy ? 22 : 13)) * fxEaseOut(k);
    fxLineA(c, x + Math.cos(a) * d * 0.4, y + Math.sin(a) * d * 0.4,
               x + Math.cos(a) * d, y + Math.sin(a) * d,
               i % 2 ? FX_WHITE : (tm.core ?? GLOW), 1.8, fade);
  }
  fxRing(c, x, y, 3 + 9 * fxEaseOut(k), tm.main, 1.8, fade * 0.5);
}
export function impactRocket(c: Ctx, x: number, y: number, tm: TeamArt, k: number, big?: boolean, seed?: number): void { // repo rocket hit: explosion r=25, not big
  fxExplosion(c, x, y, big ? 34 : 25, tm, k, big, seed);
}
export function impactShell(c: Ctx, x: number, y: number, radius: number, tm: TeamArt, k: number, big?: boolean, seed?: number): void { // repo shell: radius=splash, big if >=100
  fxExplosion(c, x, y, radius, tm, k, big, seed);
  // lingering scorch ring inside the splash radius (decal itself: scorchDecal)
  fxRing(c, x, y, radius * 0.55, INK, 5, (1 - fxClamp01(k)) * 0.35);
}

/* ============================================================================
   2 · SIGNATURE EFFECTS (Joseph's duty list: summon circles, ward domes,
       embers, trails) — carried from sample 01, same look, fragment form.
   ============================================================================ */
export function fxSummon(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number): void {
  c.save(); c.translate(x, y); c.scale(1, 0.42); // ground ellipse
  c.save(); c.shadowColor = (tm.fxBright ?? tm.bright); c.shadowBlur = 12;
  c.beginPath(); c.arc(0, 0, r, 0, FX_TAU); c.strokeStyle = (tm.fx ?? tm.main); c.lineWidth = 3.5; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.72, 0, FX_TAU); c.strokeStyle = (tm.fxBright ?? tm.bright); c.lineWidth = 2; c.stroke();
  c.restore();
  for (let i = 0; i < 8; i++) { // rotating rune ticks
    const a = time * 1.4 + i * Math.PI / 4;
    L(c, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82,
         Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, (tm.fxBright ?? tm.bright), 3.5);
  }
  for (let i = 0; i < 3; i++) { // counter-rotating inner triangle glyph
    const a = -time * 0.9 + i * 2.1;
    L(c, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55,
         Math.cos(a + 2.1) * r * 0.55, Math.sin(a + 2.1) * r * 0.55, (tm.fx ?? tm.main), 2);
  }
  c.restore();
  const pulse = 0.75 + 0.25 * Math.sin(time * 3); // rising core glow
  fxGlowDisc(c, x, y, r * 0.85 * pulse, (tm.fxBright ?? tm.bright), 0.55);
  for (let i = 0; i < 6; i++) { // motes spiralling up
    const ph = (time * 0.55 + i / 6) % 1;
    fxDisc(c, x + Math.cos(ph * 9 + i) * r * 0.5 * (1 - ph), y - ph * r * 1.15,
           2.6 * (1 - ph) + 0.8, (tm.fxBright ?? tm.bright), 0.9);
  }
}

export function fxDome(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number): void { // ward dome over a building/unit
  const a = 0.16 + 0.06 * Math.sin(time * 2.2);
  c.save(); c.globalAlpha = a;
  c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.closePath();
  c.fillStyle = FX_CYAN; c.fill(); c.restore();
  c.save(); c.shadowColor = FX_CYAN; c.shadowBlur = 10;
  c.beginPath(); c.arc(x, y, r, Math.PI, 0);
  c.strokeStyle = FX_CYAN; c.lineWidth = 3; c.stroke(); c.restore();
  for (const f of [0.45, 0.75]) { // latitude rings
    c.save(); c.globalAlpha = 0.55;
    c.beginPath(); c.ellipse(x, y, r * f, r * f * 0.42, 0, Math.PI, 0);
    c.strokeStyle = FX_CYAN; c.lineWidth = 1.6; c.stroke(); c.restore();
  }
  for (let i = 0; i < 7; i++) { // rim runes
    const an = Math.PI + i * Math.PI / 6;
    fxDisc(c, x + Math.cos(an) * r, y + Math.sin(an) * r, 2.6, i % 2 ? FX_BRASS_BRIGHT : (tm.core ?? FX_CYAN), 0.95);
  }
  c.save(); c.beginPath(); c.ellipse(x, y, r, r * 0.3, 0, 0, FX_TAU);
  c.strokeStyle = FX_CYAN; c.lineWidth = 2.5; c.stroke(); c.restore();
}

export function fxEmbers(c: Ctx, x: number, y: number, w: number, h: number, tm: TeamArt, time: number, seed?: number): void { // rising sparks in a box
  void tm;
  const rng = fxRng(seed == null ? 31 : seed);
  for (let i = 0; i < 26; i++) {
    const bx = rng(), sp = 0.12 + rng() * 0.25, ph = rng(), sz = 1.4 + rng() * 2.2;
    const u = (time * sp + ph) % 1;
    const yy = y + h - u * h, xx = x + bx * w + Math.sin(time * 2 + i) * 7;
    const fade = Math.max(0, 1 - Math.abs(u - 0.5) * 1.6);
    fxDisc(c, xx + u * 12, yy, sz, i % 3 === 0 ? FX_COPPER : i % 3 === 1 ? FX_AMBER_HOT : FX_EMBER_RED, fade);
  }
}

/* Trail/wake behind a moving unit: fading team-colour discs trailing opposite
   `angle`. (Sample drew the raider too; here wake only — host draws the unit.) */
export function fxTrail(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, time: number, len?: number): void {
  const n = 9, step = (len == null ? 117 : len) / n;
  const ux = Math.cos(angle), uy = Math.sin(angle), px = -uy, py = ux;
  for (let i = n; i >= 1; i--) {
    const sway = Math.sin(time * 6 - i * 0.7) * 3;
    fxDisc(c, x - ux * i * step + px * sway, y - uy * i * step + py * sway,
           4 + i * 0.9, (tm.fx ?? tm.main), 0.05 + 0.045 * (n + 1 - i));
  }
  fxGlowDisc(c, x, y, 16, (tm.fxBright ?? tm.bright), 0.3);
}

/* ============================================================================
   3 · EVENT FX (renderer Fx union: muzzle / ping / tracer / explosion / marker,
       plus Particle + Puff systems). Lives: muzzle .075/.11, ping 2.1,
       tracer .09/.14, explosion .4/.62, marker .68 seconds.
   ============================================================================ */

/* Under-attack ping: 3 expanding red rings + pulsing diamond (repo). k over 2.1s. */
export function fxPing(c: Ctx, x: number, y: number, tm: TeamArt, k: number, time?: number): void {
  void tm;
  const p = fxClamp01(k), end = 1 - p, t = p * 2.1;
  for (let i = 0; i < 3; i++) {
    const lt = (t - i * 0.42) / 0.85;
    if (lt <= 0 || lt >= 1) continue;
    fxRing(c, x, y, 22 + lt * 95, FX_RED, 3.4 - lt * 1.5, (1 - lt) * 0.9 * (0.5 + 0.5 * end));
  }
  const pulse = 0.55 + 0.45 * Math.sin((time == null ? t : time) * 11);
  const d = 11 + 2 * pulse;
  fxDiamond(c, x, y, d, FX_RED, 0.92 * (0.35 + 0.65 * end));
  fxDisc(c, x, y, 3.2, FX_WHITE, 0.85 * end);
}

/* Explosion: hot flash, team shock ring, bright inner ring; big adds outer
   amber ring + 7 radial debris rays + seeded debris chunks (repo, + chunks). */
export function fxExplosion(c: Ctx, x: number, y: number, radius: number, tm: TeamArt, k: number, big?: boolean, seed?: number): void {
  const p = fxClamp01(k), ease = fxEaseOut(p), fade = 1 - p;
  const rr = radius * (0.25 + 0.85 * ease);
  fxDisc(c, x, y, radius * (0.45 + 0.35 * ease), tm.bright, fade * 0.36);
  fxDisc(c, x, y, radius * (0.2 + 0.3 * ease), FX_BRASS_BRIGHT, fade * 0.62);
  fxRing(c, x, y, rr, tm.main, Math.max(1.2, (big ? 6 : 4) * fade), fade * 0.8);
  fxRing(c, x, y, rr * 0.62, tm.bright, 2.2 * fade + 0.6, fade * 0.6);
  if (big) {
    fxRing(c, x, y, rr * 1.25, FX_BRASS_BRIGHT, 2.2, fade * 0.42);
    for (let i = 0; i < 7; i++) { // radial debris rays
      const a = i * 0.9 + radius;
      fxLineA(c, x + Math.cos(a) * rr * 0.5, y + Math.sin(a) * rr * 0.5,
                 x + Math.cos(a) * rr * (0.9 + (i % 3) * 0.16),
                 y + Math.sin(a) * rr * (0.9 + (i % 3) * 0.16), tm.bright, 2.2, fade * 0.55);
    }
    const rng = fxRng(seed == null ? 97 : seed); // tumbling dark chunks
    for (let i = 0; i < 8; i++) {
      const a = rng() * FX_TAU, d = rr * (0.35 + rng() * 0.75), s = 2.5 + rng() * 3.5;
      c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(a + p * 4); c.globalAlpha = fade;
      P(c, [[-s, -s * 0.6], [s, -s * 0.4], [s * 0.6, s], [-s * 0.7, s * 0.7]], (tm.body ?? BASE));
      c.restore();
    }
  }
}

/* Order markers (repo moveMarker): move = shrinking diamond, attack = reticle,
   rally = flag + expanding ring. Attack marker accent is amber (repo 0xffb35c). */
export function flagMarker(c: Ctx, x: number, y: number, tm: TeamArt, alpha?: number): void { // also the selected-factory rally flag
  const a = alpha == null ? 0.9 : alpha;
  fxLineA(c, x, y, x, y - 18, tm.main, 2.2, a);
  c.save(); c.globalAlpha = a;
  P(c, [[x, y - 18], [x + 13, y - 13], [x, y - 8]], tm.main, INK, 1.6); c.restore();
  fxRing(c, x, y, 3.4, tm.main, 2, a);
}
export function fxMarker(c: Ctx, x: number, y: number, mode: MarkerMode, tm: TeamArt, k: number): void {
  const p = fxClamp01(k), fade = 1 - p;
  if (mode === 'attack') {
    const r = 18 * (0.72 + 0.28 * p), col = FX_AMBER;
    fxRing(c, x, y, r, col, 2.4, fade * 0.95);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      fxLineA(c, x + dx * (r + 7), y + dy * (r + 7), x + dx * (r - 3), y + dy * (r - 3),
                 col, 2.3, fade * 0.95);
    }
    fxDisc(c, x, y, 3, col, fade);
  } else if (mode === 'rally') {
    flagMarker(c, x, y, tm, fade * 0.95);
    fxRing(c, x, y, 14 + p * 12, tm.main, 2, fade * 0.5);
  } else { // move
    const d = 15 * (0.55 + 0.45 * fade);    c.save(); c.globalAlpha = fade * 0.95;
    P(c, [[x, y - d], [x + d, y], [x, y + d], [x - d, y]], 'rgba(0,0,0,0)', tm.main, 2.3);
    c.restore();
    fxDisc(c, x, y, 2.8, tm.main, fade);
  }
}

/* Particle burst, stateless: positions are a pure function of (seed, k) with
   drag easing, so a preview scrub and the game agree. Repo counts: tracer hit
   2/4, explosion 7/20 — pass count; big = faster/larger (repo speeds/sizes). */
export function fxParticles(c: Ctx, x: number, y: number, tm: TeamArt, k: number, seed?: number, count?: number, big?: boolean): void {
  const p = fxClamp01(k), rng = fxRng(seed == null ? 7 : seed);
  const n = count == null ? (big ? 20 : 7) : count;
  for (let i = 0; i < n; i++) {
    const a = rng() * FX_TAU;
    const sp = (big ? 70 : 40) + rng() * (big ? 260 : 150);   // repo px/s
    const life = 0.28 + rng() * (big ? 0.55 : 0.35);           // repo seconds
    const size = (big ? 2.6 : 1.7) + rng() * (big ? 3.4 : 2.2);
    const pick = rng();
    const col = pick > 0.55 ? FX_AMBER : pick > 0.25 ? tm.bright : FX_WHITE;
    const age = p * (big ? 0.8 : 0.55);                        // repo maxLife
    if (age > life) continue;
    const d = sp * (1 - Math.exp(-2.4 * age)) / 2.4;           // drag-integrated travel
    const kk = 1 - age / life;
    fxDisc(c, x + Math.cos(a) * d, y + Math.sin(a) * d,
           size * (0.45 + 0.55 * kk), col, Math.min(1, kk * 1.4));
  }
}

/* Smoke puffs, stateless like fxParticles. Repo sources: heavy muzzle (2),
   explosion (3/8), rocket exhaust trail. scale ~ explosion radius/25. */
export function fxPuffs(c: Ctx, x: number, y: number, k: number, seed?: number, count?: number, scale?: number): void {
  const p = fxClamp01(k), rng = fxRng(seed == null ? 13 : seed);
  const n = count == null ? 6 : count, s = scale == null ? 1 : scale;
  for (let i = 0; i < n; i++) {
    const a = rng() * FX_TAU, sp = (12 + rng() * 40) * s;
    const ox = (rng() - 0.5) * 14 * s, oy = (rng() - 0.5) * 14 * s;
    const size0 = (5 + rng() * 6) * s, age = p * 1.1;          // repo maxLife 1.1
    const d = sp * (1 - Math.exp(-1.6 * age)) / 1.6;
    fxDisc(c, x + ox + Math.cos(a) * d, y + oy + Math.sin(a) * d - age * 9 * s,
           size0 + age * 10 * s, FX_SMOKE, (1 - p) * 0.3);
  }
}

/* ============================================================================
   4 · BEAMS + SENSOR/HEAL LINKS (drawFx build/reclaim, drawOverlay radar/repair)
   ============================================================================ */
export function buildBeam(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, time: number, seed?: number): void { // worker -> blueprint
  const pulse = 0.72 + 0.28 * Math.sin(time * 16 + (seed || 0));
  fxLineA(c, x1, y1, x2, y2, tm.main, 7, 0.16 * pulse);
  fxLineA(c, x1, y1, x2, y2, tm.bright, 2.4, 0.8 * pulse);
  for (let i = 0; i < 3; i++) { // energy motes travelling to the site, arcing up
    const t = (time * 1.5 + i / 3 + ((seed || 0) % 5) * 0.07) % 1;
    const wob = Math.sin(t * Math.PI) * 9;
    fxDisc(c, x1 + (x2 - x1) * t + wob * 0.3, y1 + (y2 - y1) * t - wob,
           2 + Math.sin(time * 22 + i * 2) * 0.6, (tm.core ?? GLOW), 0.9);
  }
  for (let i = 0; i < 4; i++) { // construction sparks orbiting the site
    const a = time * 1.8 + i * Math.PI / 2 + (seed || 0);
    fxDisc(c, x2 + Math.cos(a) * 22, y2 + Math.sin(a) * 17.6, 1.8, tm.bright, 0.8);
  }
  fxGlowDisc(c, x1, y1, 13, tm.bright, 0.4); // emitter glow
}

export function reclaimBeam(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, time: number, seed?: number, inRange?: boolean): void {
  // (x1,y1)=wreck, (x2,y2)=worker: Mass motes flow wreck -> worker (repo).
  if (inRange === false) { // out of reach: dashed amber intent line only
    fxDashedLine(c, x2, y2, x1, y1, FX_AMBER, 1.6, 0.28, 9, 8, time * 18);
    return;
  }
  const pulse = 0.7 + 0.3 * Math.sin(time * 15 + (seed || 0));
  fxLineA(c, x1, y1, x2, y2, FX_AMBER, 6, 0.16 * pulse);
  fxLineA(c, x1, y1, x2, y2, (tm.core ?? GLOW), 2.2, 0.8 * pulse);
  for (let i = 0; i < 5; i++) {
    const t = (time * 1.9 + i / 5 + ((seed || 0) % 7) * 0.05) % 1;
    const side = Math.sin(t * Math.PI) * 12;
    fxDisc(c, x1 + (x2 - x1) * t + side * 0.35, y1 + (y2 - y1) * t - side,
           2.4 + Math.sin(time * 20 + i) * 0.7, i % 2 ? (tm.core ?? GLOW) : FX_AMBER, 0.95);
  }
  fxRing(c, x2, y2, 8 + 2 * Math.sin(time * 9 + (seed || 0)), tm.main, 2, 0.45);
}

export function radarSweep(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, seed?: number): void { // rotating sweep wedge + blips
  const a0 = time * 1.5 + (seed || 0);
  c.save(); c.globalAlpha = 0.13; // swept wedge
  c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a0, a0 + 1.0); c.closePath();
  c.fillStyle = FX_CYAN; c.fill(); c.restore();
  fxArc(c, x, y, r, a0, a0 + 1.0, tm.bright, 4, 0.5);        // repo leading arc (r=38 in game)
  fxLineA(c, x, y, x + Math.cos(a0 + 1.0) * r, y + Math.sin(a0 + 1.0) * r, tm.bright, 2, 0.65);
  fxDisc(c, x, y, 3, tm.bright, 0.9);
  const rng = fxRng(seed == null ? 53 : seed); // blips flash as the sweep passes
  for (let i = 0; i < 4; i++) {
    const ba = rng() * FX_TAU, bd = r * (0.35 + rng() * 0.55);
    let rel = (a0 + 1.0 - ba) % FX_TAU; if (rel < 0) rel += FX_TAU;
    const glow = Math.max(0, 1 - rel / 1.6);
    if (glow > 0.02) fxDisc(c, x + Math.cos(ba) * bd, y + Math.sin(ba) * bd, 2.6, FX_CYAN, glow);
  }
}

export function repairLink(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, time: number, seed?: number): void { // repair bay -> damaged ally
  void tm;
  fxDashedLine(c, x1, y1, x2, y2, FX_GREEN, 1.6, 0.32, 8, 7, -time * 22);
  const ph = (time * 1.4 + ((seed || 0) % 6) * 0.21) % 1;    // healing mote (repo)
  fxDisc(c, x1 + (x2 - x1) * ph, y1 + (y2 - y1) * ph, 3.4, FX_WHITE, 0.9);
  // plus-sign sparkle at the patient end, so "healing" reads by shape
  const tw = 0.6 + 0.4 * Math.sin(time * 5 + (seed || 0));
  fxLineA(c, x2 - 5 * tw, y2 - 12, x2 + 5 * tw, y2 - 12, FX_GREEN, 2.4, 0.9);
  fxLineA(c, x2, y2 - 12 - 5 * tw, x2, y2 - 12 + 5 * tw, FX_GREEN, 2.4, 0.9);
}
export function repairAura(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, seed?: number): void { // pulsing ring on the bay itself (repo)
  void tm;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.4 + (seed || 0));
  fxRing(c, x, y, r + pulse * 5, FX_GREEN, 2.4, 0.25 + pulse * 0.25);
}

/* ============================================================================
   5 · OVERLAY (drawOverlay + drawGround): rings, order lines, bars, markers.
       Radii are entity radius + repo offsets, passed in by the caller.
   ============================================================================ */
export function selectionRing(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, commander?: boolean): void {
  fxRing(c, x, y, r + 5, tm.main, 5, 0.17);                  // repo halo
  fxRing(c, x, y, r, tm.bright, 2.6, 0.95);
  // corner ticks so selection reads even where the ring crosses bright art
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2 + (commander ? time * 0.7 : 0);
    const rr = commander ? r + 9 : r + 4;
    fxLineA(c, x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1),
               x + Math.cos(a) * rr, y + Math.sin(a) * rr, tm.bright, 2.6, 0.85);
  }
}
export function hoverRing(c: Ctx, x: number, y: number, r: number, time: number): void {
  fxRing(c, x, y, r, FX_WHITE, 1.8, 0.42 + 0.14 * Math.sin(time * 5));
}
export function orderLine(c: Ctx, x1: number, y1: number, x2: number, y2: number, mode: OrderMode, tm: TeamArt, time: number): void {
  // repo colours: move shallow teal, attackMove gold, attack ember orange, reclaim gold
  const col = mode === 'attackMove' ? FX_AMBER : mode === 'attack' ? '#e06a2c'
            : mode === 'reclaim' ? FX_AMBER : mode === 'rally' ? FX_GREEN : FX_CRYSTAL_DEEP;
  fxDashedLine(c, x1, y1, x2, y2, col, 1.6, mode === 'rally' ? 0.5 : 0.26,
               mode === 'rally' ? 14 : 9, mode === 'rally' ? 10 : 8, -time * 26);
  if (mode === 'rally') flagMarker(c, x2, y2, tm, 0.9);
  else fxDiamond(c, x2, y2, 5, col, 0.8); // destination pip
}

/* Health bar centred at (x,y), width w. Fill = team colour, amber <=32%,
   red <=16% (repo healthColor). Segment pips at 25/50/75% when w>=38 (repo
   centre tick, extended); commander adds the chevron pip above (repo). */
export function healthBar(c: Ctx, x: number, y: number, w: number, ratio: number, tm: TeamArt, commander?: boolean, highlight?: boolean): void {
  const h = commander ? 6 : 4.4, pct = fxClamp01(ratio);
  const col = pct > 0.32 ? tm.main : pct > 0.16 ? FX_AMBER : FX_RED;
  R(c, x - w / 2 - 1.6, y - h / 2 - 1.6, w + 3.2, h + 3.2, 3, 'rgba(18,36,28,0.78)');
  if (highlight) {
    c.save(); c.globalAlpha = 0.9; c.strokeStyle = FX_BRASS; c.lineWidth = 1.6;
    c.beginPath(); c.roundRect(x - w / 2 - 1.6, y - h / 2 - 1.6, w + 3.2, h + 3.2, 3);
    c.stroke(); c.restore();
  }
  const fw = w * pct;
  if (fw > 0.5) {
    c.save(); c.beginPath(); c.roundRect(x - w / 2, y - h / 2, fw, h, 2);
    c.fillStyle = col; c.globalAlpha = 0.96; c.fill();
    c.beginPath(); c.roundRect(x - w / 2, y - h / 2, fw, Math.max(1.2, h * 0.36), 2);
    c.fillStyle = FX_WHITE; c.globalAlpha = 0.22; c.fill(); c.restore();
  }
  if (w >= 38) for (const f of [0.25, 0.5, 0.75]) { // segment pips
    fxLineA(c, x - w / 2 + w * f, y - h / 2 + 0.6, x - w / 2 + w * f, y + h / 2 - 0.6,
               '#12241c', 1, 0.4);
  }
  if (commander) { // chevron pip above the bar (repo)
    P(c, [[x - 4, y - h / 2 - 7], [x, y - h / 2 - 12], [x + 4, y - h / 2 - 7],
          [x, y - h / 2 - 3]], tm.bright, INK, 1.2);
  }
}

/* Blueprint progress: dark track ring + team arc from top (repo ringR =
   def.radius+9), brighter while a builder is actively working; head pip. */
export function blueprintArc(c: Ctx, x: number, y: number, r: number, progress: number, tm: TeamArt, active: boolean, time: number): void {
  const p = fxClamp01(progress);
  fxRing(c, x, y, r, '#12241c', 4.2, 0.62);
  if (p > 0.002) {
    fxArc(c, x, y, r, -Math.PI / 2, -Math.PI / 2 + FX_TAU * p,
          active ? tm.bright : tm.main, 4.2, active ? 0.96 : 0.62);
    const a = -Math.PI / 2 + FX_TAU * p;
    fxDisc(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 3.2, (tm.core ?? GLOW), active ? 0.95 : 0.5);
  }
  if (active) { // working sparkle at top of the arc
    const tw = 0.5 + 0.5 * Math.sin(time * 6);
    fxDisc(c, x, y - r, 2 + 2 * tw, FX_WHITE, 0.5 + 0.4 * tw);
  }
}
export function blueprintBar(c: Ctx, x: number, y: number, w: number, progress: number, tm: TeamArt, active: boolean): void { // repo drawBar above site
  const p = fxClamp01(progress), h = 5;
  R(c, x - w / 2 - 1.6, y - h / 2 - 1.6, w + 3.2, h + 3.2, 3, 'rgba(18,36,28,0.78)');
  if (w * p > 0.5) {
    c.save(); c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w * p, h, 2);
    c.fillStyle = active ? tm.main : FX_SMOKE; c.globalAlpha = 0.96; c.fill(); c.restore();
  }
}
export function pausedTicks(c: Ctx, x: number, y: number, scale: number, time: number): void { // "paused" || above an inactive blueprint
  const s = scale == null ? 1 : scale;
  const a = 0.7 + 0.15 * Math.sin(time * 3);
  fxLineA(c, x - 4 * s, y - 3 * s, x - 4 * s, y + 3 * s, FX_STONE, 2.6 * s, a);
  fxLineA(c, x + 4 * s, y - 3 * s, x + 4 * s, y + 3 * s, FX_STONE, 2.6 * s, a);
}

/* Wreck ring: amber arc = Mass left (repo r = wreck.radius+12), pulsing
   diamond pip on top, white ring on hover. */
export function wreckRing(c: Ctx, x: number, y: number, r: number, frac: number, time: number, hover?: boolean, seed?: number): void {
  const f = fxClamp01(frac);
  fxRing(c, x, y, r, '#12241c', 5, 0.5);
  if (f > 0.005) fxArc(c, x, y, r, -Math.PI / 2, -Math.PI / 2 + FX_TAU * f, FX_AMBER, 3.2, 0.86);
  const pulse = 0.7 + 0.3 * Math.sin(time * 4 + (seed || 0));
  fxDiamond(c, x, y - r - 7, 5, GLOW, 0.85 * pulse);
  if (hover) fxRing(c, x, y, r + 6, FX_WHITE, 2.2, 0.75);
}

/* Enemy Commander marker (scouted): rotating red dashed ring + halo +
   bouncing diamond + chevron below it (repo). r = commander radius. */
export function enemyCommanderMarker(c: Ctx, x: number, y: number, r: number, time: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
  const rr = r + 21 + pulse * 3;
  fxDashedCircle(c, x, y, rr, FX_RED, 2.6, 0.55 + pulse * 0.35, 8, time * 0.8);
  fxRing(c, x, y, rr + 7, FX_RED, 5, 0.12 + pulse * 0.08);
  const my = y - r - 50 - pulse * 4, d = 9;
  fxDiamond(c, x, my, d, FX_RED, 0.95);
  fxDisc(c, x, my, 3.4, FX_COPPER, 0.95); fxDisc(c, x, my, 1.6, FX_WHITE, 0.95); /* copper core — violet is drain-only */
  c.save(); c.globalAlpha = 0.9; c.strokeStyle = FX_RED; c.lineWidth = 2.6;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 5, my + 17); c.lineTo(x, my + 23); c.lineTo(x + 5, my + 17);
  c.stroke(); c.restore();
}

/* ---- Ground-layer extras (drawGround / decals) ---- */
export function nodePulse(c: Ctx, x: number, y: number, r: number, kind: NodeKind, rich: boolean, time: number, seed?: number): void { // free-node pulse ring
  const col = kind === 'vent' ? FX_CYAN : FX_AMBER;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.3 + (seed || 0) * 1.17);
  fxRing(c, x, y, r + 7 + pulse * 3.5, col, 2.2, 0.24 + pulse * 0.2);
  if (kind === 'mass' && rich) fxRing(c, x, y, r + 14 + pulse * 3.5, col, 1.5, 0.12 + pulse * 0.12);
}
export function attackReticle(c: Ctx, x: number, y: number, time: number): void { // attack-move cursor reticle (repo)
  const r = 15 + Math.sin(time * 6) * 2, col = FX_AMBER;
  fxRing(c, x, y, r, col, 2, 0.9);
  fxDisc(c, x, y, 2.4, col, 0.95);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    fxLineA(c, x + dx * (r + 6), y + dy * (r + 6), x + dx * (r - 3), y + dy * (r - 3), col, 2, 0.9);
  }
}
export function placementRing(c: Ctx, x: number, y: number, r: number, valid: boolean, snapped: boolean, time: number): void { // building placement ghost ring
  void time;
  const col = valid ? FX_GREEN : FX_RED;
  fxDisc(c, x, y, r, col, 0.1);
  fxRing(c, x, y, r, col, 2.6, 0.95);
  fxDisc(c, x, y, 5, col, 0.8);
  if (snapped) fxRing(c, x, y, 46, valid ? FX_AMBER : FX_RED, 1.8, 0.55);
  if (!valid) { // red X (repo)
    const rr = r + 6;
    fxLineA(c, x - rr, y - rr, x + rr, y + rr, FX_RED, 3.2, 0.85);
    fxLineA(c, x + rr, y - rr, x - rr, y + rr, FX_RED, 3.2, 0.85);
  }
}
export function rangeRing(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, kind: RangeKind, emphasize?: boolean): void {
  // kind: 'radar' dashed cyan/red sensor, 'repair' green circle, 'build' dashed team
  if (kind === 'repair') {
    fxRing(c, x, y, r, FX_GREEN, emphasize ? 2.4 : 1.6, emphasize ? 0.36 : 0.13);
  } else if (kind === 'build') {
    fxDashedCircle(c, x, y, r, tm.main, 2, emphasize ? 0.5 : 0.34, 34, time * 0.08);
  } else {
    fxDashedCircle(c, x, y, r, FX_CYAN, emphasize ? 2.6 : 1.6, emphasize ? 0.4 : 0.13, 78, time * 0.05);
  }
}
export function scorchDecal(c: Ctx, x: number, y: number, r: number, alpha?: number, seed?: number): void { // persistent scorch under explosion/wreck
  const a = alpha == null ? 0.3 : alpha;
  c.save(); c.globalAlpha = a * 0.5;
  c.beginPath(); c.ellipse(x + 2, y + 3, r, r * 0.74, 0, 0, FX_TAU);
  c.fillStyle = FX_COPPER; c.fill(); c.restore();
  c.save(); c.globalAlpha = a;
  c.beginPath(); c.ellipse(x + 2, y + 3, r * 0.82, r * 0.6, 0, 0, FX_TAU);
  c.fillStyle = '#2a1f1c'; c.fill(); c.restore();
  const rng = fxRng(seed == null ? 23 : seed); // cracked edge ticks
  for (let i = 0; i < 7; i++) {
    const ang = rng() * FX_TAU, r0 = r * (0.55 + rng() * 0.2), r1 = r * (0.9 + rng() * 0.25);
    fxLineA(c, x + Math.cos(ang) * r0, y + Math.sin(ang) * r0 * 0.74,
               x + Math.cos(ang) * r1, y + Math.sin(ang) * r1 * 0.74, INK, 2, a * 0.9);
  }
}
export function damageFlash(c: Ctx, x: number, y: number, r: number, k: number, tm: TeamArt): void { // hit feedback ring (repo: sprite tint+scale pop)
  const fade = 1 - fxClamp01(k);
  fxRing(c, x, y, r * (0.8 + 0.35 * fxEaseOut(k)), FX_BRASS_BRIGHT, 3, fade * 0.8);
  fxDisc(c, x, y, r * 0.7, tm.bright, fade * 0.18);
}

/* ============================================================================
   6 · TEXTURE-LAYER SPRITES (textures.ts: nodes mass/massRich/vent + shadow).
       Bakeable: draw once at time=0 into NODE_SIZES canvases (112/124/100)
       centred, or per-frame at (x,y,r). Dark base + ONE accent (gold Mass,
       ward-cyan vent) — nodes are neutral, so no team band; shape carries meaning:
       jagged crystal cluster = Mass, ringed vent with swirl core = energy.
   ============================================================================ */
export function drawMassNode(c: Ctx, x: number, y: number, r: number, rich: boolean, time?: number, seed?: number): void {
  const t = time || 0; void seed; // layout is fixed-formula (repo), seed reserved
  // Ancient Atlantis plate: slate octagon, stone rim, brass inlay ring + rivets
  fxGlowDisc(c, x, y + 1, r, INK, 0.55);
  const plate: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    plate.push([x + Math.cos(a) * r * 0.94, y + 1 + Math.sin(a) * r * 0.86]);
  }
  P(c, plate, FX_SLATE, INK, 3);
  const inner: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    inner.push([x + Math.cos(a) * r * 0.8, y + 1 + Math.sin(a) * r * 0.72]);
  }
  P(c, inner, FX_IRON, FX_STONE, 1.6);
  fxRing(c, x, y + 1, r * 0.68, FX_BRASS, 2.4, 0.85);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    fxDisc(c, x + Math.cos(a) * r * 0.87, y + 1 + Math.sin(a) * r * 0.79, 2.2, FX_BRASS_BRIGHT, 0.95);
    fxLineA(c, x + Math.cos(a) * r * 0.68, y + 1 + Math.sin(a) * r * 0.62,
               x + Math.cos(a) * r * 0.8, y + 1 + Math.sin(a) * r * 0.72, FX_BRASS, 2, 0.7);
  }
  c.save(); c.beginPath(); c.ellipse(x, y + 1, r * 0.62, r * 0.56, 0, 0, FX_TAU);
  c.fillStyle = 'rgba(42,31,28,0.5)'; c.fill(); c.restore();
  for (let i = 0; i < 9; i++) { // cracks, alternating gold-lit / dark (repo)
    const a = i * 0.71 + (rich ? 4.7 : 2.3);
    fxLineA(c, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4,
               x + Math.cos(a - 0.03) * r * 0.86, y + Math.sin(a - 0.03) * r * 0.86,
               i % 2 ? INK : FX_AMBER, i % 2 ? 2.6 : 1.8, i % 2 ? 0.7 : 0.35);
  }
  fxGlowDisc(c, x, y, r * (rich ? 0.72 : 0.58), FX_AMBER, 0.5); // warm ground glow
  const count = rich ? 8 : 6, shards = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * FX_TAU + (rich ? 1.41 : 0.69);
    const dist = r * (0.1 + ((i * 7 + (rich ? 3 : 1)) % 4) * 0.034);
    shards.push({ x: x + Math.cos(a) * dist, y: y + Math.sin(a) * dist, ang: a,
                  len: r * ((rich ? 0.58 : 0.48) + ((i * 5) % 4) * 0.036),
                  wid: r * ((rich ? 0.19 : 0.164) - (i % 3) * 0.022) });
  }
  shards.sort((p, q) => p.len - q.len);
  const crystal = (cx: number, cy: number, ang: number, len: number, wid: number, bright: number): void => {
    c.save(); c.translate(cx, cy); c.rotate(ang);
    const base = len * 0.12;
    c.save(); c.shadowColor = FX_AMBER; c.shadowBlur = rich ? 10 : 7;
    P(c, [[base, -wid * 0.28], [len * 0.42, -wid / 2], [len * 0.86, -wid * 0.22], [len, 0],
          [len * 0.58, wid * 0.36], [base, wid * 0.28]],
      bright > 0.95 ? FX_BRASS_BRIGHT : rich ? FX_AMBER : FX_AMBER, INK, 1.7);
    c.restore();
    P(c, [[base, 0], [len * 0.58, wid * 0.36], [len, 0], [len * 0.86, -wid * 0.22],
          [len * 0.42, -wid / 2]], 'rgba(154,90,52,0.5)', 'rgba(42,31,28,0.6)', 1.1); // facet
    fxLineA(c, base + 1, -wid * 0.12, len - 2.5, -0.6, FX_WHITE, 1.6, 0.8);       // parchment edge light
    c.restore();
  };
  for (const s of shards) crystal(s.x, s.y, s.ang, s.len, s.wid, 0.8);
  crystal(x, y + 1, -Math.PI / 2 + 0.22, r * (rich ? 0.64 : 0.54),
          r * (rich ? 0.25 : 0.216), 1.05); // dominant centre crystal
  for (let i = 0; i < (rich ? 7 : 4); i++) { // sparkle motes (twinkle if time given)
    const a = i * 1.7 + (rich ? 4.7 : 2.3), rr = r * (0.4 + ((i * 11) % 17) / 50);
    const tw = t ? 0.55 + 0.45 * Math.sin(t * 3 + i * 1.9) : 1;
    fxDisc(c, x + Math.cos(a) * rr, y + Math.sin(a) * rr, 1.7, i % 3 === 0 ? FX_CYAN : GLOW, tw);
  }
  if (rich) { // rich = double gold arc brackets (repo) — reads "more" by shape
    fxArc(c, x, y + 1, r * 0.86, 0.4, 1.4, FX_BRASS_BRIGHT, 2.2, 0.5);
    fxArc(c, x, y + 1, r * 0.86, 3.5, 4.5, FX_BRASS_BRIGHT, 2.2, 0.35);
    fxArc(c, x, y + 1, r * 0.95, 2.2, 2.9, FX_AMBER, 2.6, 0.55);
    fxArc(c, x, y + 1, r * 0.95, 5.3, 6.0, FX_AMBER, 2.6, 0.55);
  }
}

export function drawVentNode(c: Ctx, x: number, y: number, r: number, time?: number, seed?: number): void {
  const t = time || 0;
  fxGlowDisc(c, x, y + 1, r, '#2a1f1c', 0.6); // scorched base
  const plate: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 + 0.2;
    plate.push([x + Math.cos(a) * r * 0.94, y + 1 + Math.sin(a) * r * 0.88]);
  }
  P(c, plate, FX_SLATE, INK, 3);
  fxRing(c, x, y + 1, r * 0.86, FX_BRASS, 2.4, 0.85);
  c.save(); c.beginPath(); c.ellipse(x, y + 1, r * 0.8, r * 0.74, 0, 0, FX_TAU);
  c.fillStyle = 'rgba(18,36,28,0.5)'; c.fill(); c.restore();
  const poly = (rr: number, n: number, rot: number, fill: string, stroke: string, lw: number): void => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * FX_TAU;
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
    }
    P(c, pts, fill, stroke, lw);
  };
  poly(r * 0.8, 10, 0.2, FX_IRON, FX_BRASS, 3.2);            // brass containment ring
  poly(r * 0.68, 10, 0.2, FX_SLATE, 'rgba(57,213,192,0.5)', 1.6);
  for (let i = 0; i < 5; i++) { // ring segments
    const a = (i / 5) * FX_TAU + 0.35 + t * 0.15;
    fxArc(c, x, y, r * 0.74, a, a + 0.62, i % 2 ? FX_COPPER : FX_CRYSTAL_DEEP, 4.4, 1);
  }
  for (let i = 0; i < 8; i++) { // intake slots with cyan slit
    const a = (i / 8) * FX_TAU + 0.15;
    c.save(); c.translate(x, y); c.rotate(a);
    R(c, r * 0.34, -r * 0.062, r * 0.24, r * 0.124, 2, FX_IRON);
    fxLineA(c, r * 0.4, 0, r * 0.52, 0, FX_CYAN, 1.3, 0.5);
    c.restore();
  }
  fxGlowDisc(c, x, y, r * 0.52, FX_CYAN, 0.55);
  C(c, x, y, r * 0.4, FX_BRASS, FX_BRASS_BRIGHT);                  // brass core collar
  C(c, x, y, r * 0.37, FX_CRYSTAL_DEEP, FX_CYAN);                  // deep crystal well
  C(c, x, y, r * 0.31, FX_CYAN, FX_CYAN);
  C(c, x, y, r * 0.18, FX_CYAN, null);
  for (let i = 0; i < 3; i++) { // swirl arcs (rotate slowly if time given)
    const a = i * 2.09 + t * 0.8;
    fxArc(c, x, y, r * (0.16 + i * 0.05), a, a + 1.35, 'rgba(31,111,107,0.65)', 2.2, 1);
  }
  fxDisc(c, x, y, r * 0.084, FX_WHITE, 1);
  for (let i = 0; i < 10; i++) { // bolts
    const a = (i / 10) * FX_TAU + 0.2 + Math.PI / 10;
    fxDisc(c, x + Math.cos(a) * r * 0.63, y + Math.sin(a) * r * 0.63, 1.7, FX_BRASS_BRIGHT, 0.95);
  }
  for (const [dx, dy] of [[-0.56, -0.48], [0.58, -0.44], [-0.54, 0.5], [0.54, 0.52]]) {
    fxDisc(c, x + dx * r, y + dy * r, 1.9, FX_CYAN, 0.95);     // corner crystal nodes
  }
  void seed;
}

/* Soft elliptical drop shadow (repo makeShadowTexture 96x96 radial, sprite
   alpha 0.82 ground / 0.5 flying). Bake once, scale per entity; or draw live. */
export function drawShadow(c: Ctx, x: number, y: number, w: number, h: number, alpha?: number): void {
  c.save(); c.translate(x, y); c.scale(1, h / w);
  const g = c.createRadialGradient(0, 0, w * 0.04, 0, 0, w / 2);
  g.addColorStop(0, 'rgba(10,18,20,0.66)');
  g.addColorStop(0.55, 'rgba(10,18,20,0.34)');
  g.addColorStop(1, 'rgba(10,18,20,0)');
  c.globalAlpha = alpha == null ? 0.82 : alpha;
  c.beginPath(); c.arc(0, 0, w / 2, 0, FX_TAU); c.fillStyle = g; c.fill();
  c.restore();
}

/* ============================================================================
   PREVIEW META + COUNTS (host page builds one card per entry; key = draw id)
   ============================================================================ */
export const FX_META: ReadonlyArray<readonly [string, string, string]> = [
  ['tracer', 'Tracer projectile', 'Instant beam, racing head · life 0.09s'],
  ['tracerHeavy', 'Tracer — heavy', 'Commander/turret weight · life 0.14s'],
  ['rocket', 'Rocket projectile', 'Hail Rocket (dmg 48) · fins, exhaust flame'],
  ['rocketBig', 'Rocket — big', 'Lancer Missile (dmg 88 ≥ 70) · twin fins'],
  ['shell', 'Shell projectile', 'Arced shell, ground shadow, gold/ember trail'],
  ['shellBig', 'Shell — big', 'Titan Mortar splash 100 · team halo'],
  ['muzzleTracer', 'Muzzle — tracer', '4-point star flash'],
  ['muzzleRocket', 'Muzzle — rocket', 'Backblast cone + smoke ring'],
  ['muzzleShell', 'Muzzle — shell', 'Cannon flash, shock ring, ejecta'],
  ['impactTracer', 'Impact — tracer', 'Spark burst'],
  ['impactRocket', 'Impact — rocket', 'Explosion r25 (big r34)'],
  ['impactShell', 'Impact — shell', 'Splash explosion + scorch ring'],
  ['summon', 'Summon circle', 'Rotating rune ring, rising motes'],
  ['dome', 'Ward dome', 'Translucent dome, rim runes'],
  ['embers', 'Embers', 'Rising team-tinted sparks'],
  ['trail', 'Trail / wake', 'Fading team-colour wake'],
  ['ping', 'Under-attack ping', 'Red expanding rings + diamond · 2.1s'],
  ['explosion', 'Explosion — small', 'Flash, shock ring, inner ring'],
  ['explosionBig', 'Explosion — big', '+ outer ring, debris rays/chunks'],
  ['markerMove', 'Marker — move', 'Shrinking diamond'],
  ['markerAttack', 'Marker — attack', 'Amber reticle'],
  ['markerRally', 'Marker — rally', 'Flag + expanding ring'],
  ['particles', 'Particles', 'Seeded burst, drag easing'],
  ['puffs', 'Smoke puffs', 'Seeded drifting smoke'],
  ['buildBeam', 'Build beam', 'Worker → blueprint, motes, sparks'],
  ['reclaimBeam', 'Reclaim beam', 'Wreck → worker Mass motes (dashed = out of range)'],
  ['radarSweep', 'Radar sweep', 'Rotating wedge, arc, blips'],
  ['repairLink', 'Repair link', 'Dashed heal link, mote, plus sparkle'],
  ['selectionRing', 'Selection ring', 'Team ring + corner ticks (Commander ticks rotate)'],
  ['hoverRing', 'Hover ring', 'Thin white ring'],
  ['orderLine', 'Order line', 'Dashed, colour by order mode'],
  ['healthBar', 'Health bar', 'Team/amber/red, segment pips, Commander chevron'],
  ['blueprintArc', 'Blueprint arc + bar', 'Progress ring, head pip, bar'],
  ['wreckRing', 'Wreck ring', 'Amber Mass-left arc + pip'],
  ['pausedTicks', 'Paused ticks', '|| over inactive blueprint'],
  ['enemyCommander', 'Enemy Commander marker', 'Red dashed ring, diamond, chevron'],
  ['massNode', 'Mass node', 'Gold-ley crystals on brass-inlaid stone plate (112px)'],
  ['massRichNode', 'Mass node — rich', 'Bigger cluster, arc brackets (124px)'],
  ['ventNode', 'Vent node', 'Brass containment ring, crystal swirl core (100px)'],
  ['shadow', 'Drop shadow', 'Soft ellipse, bakeable 96px'],
  ['nodePulse', 'Node pulse', 'Free-node ground pulse ring'],
  ['attackReticle', 'Attack reticle', 'Attack-move cursor'],
  ['placementRing', 'Placement ring', 'Valid/invalid ghost ring + X'],
  ['rangeRing', 'Range ring', 'Radar / repair / build radius'],
  ['scorch', 'Scorch decal', 'Persistent burn ellipse + cracks'],
];
export const FX_COUNTS: Readonly<Record<string, number>> = {
  previewCards: 45,
  drawFunctions: 44,       // exported draw fns incl. aliases fxTracer/muzzleTracer
  projectileKinds: 3,      // tracer / rocket / shell (defs.ts)
  projectileVariants: 6,   // tracer, tracerHeavy, rocket, rocketBig, shell, shellBig
  muzzles: 3, impacts: 3, markers: 3,
  signatureFx: 4,          // summon, dome, embers, trail
  eventFx: 5,              // muzzle, ping, tracer, explosion, marker (renderer Fx union)
  beamsAndLinks: 4,        // build, reclaim, radar sweep, repair link (+repair aura)
  overlay: 8,              // selection, hover, order line, health bar, blueprint arc,
                           // wreck ring, paused ticks, enemy commander marker
  groundExtras: 5,         // node pulse, attack reticle, placement, range ring, scorch
  nodeSprites: 3,          // mass, massRich, vent (+ shadow = 4 texture sprites)
};
