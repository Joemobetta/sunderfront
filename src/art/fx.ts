/* ============================================================================
   SUNDERFRONT — WORLD FX (live, Pixi Graphics, world space)

   Everything the live game draws on the world FX / ground layers:
   - spawn* builders: turn a simulation event into FX / particle / puff records
     (seeded by the caller's `rand`, so the same events give the same look).
   - draw* functions: draw one record (or one ground feature) onto a Pixi
     Graphics object. The renderer clears the Graphics, moves records forward
     and calls these. No game rules, no state, no visibility checks here.

   Two kinds of entry points:
   1) Event FX   : spawnFireFx, spawnUnderAttackFx, spawnTracerFx,
                   spawnExplosionFx, spawnMoveMarkerFx, spawnStrainSpawnFx,
                   spawnEliteSpawnFx, spawnHealPulseFx, spawnBlightBurstFx,
                   spawnBossFx + drawFxItem (dispatcher).
   2) World dabs : drawBuildBeam, drawReclaimBeam, drawRocket, drawShell,
                   drawPuff, drawParticle, drawNodePulse, drawBlightPatch,
                   drawTelegraph, drawRallyLine, drawRadarRange, drawRepairRange,
                   drawAttackReticle, drawBuildRangeRing, drawPlacementRing,
                   drawScorch, drawDashedCircle, drawDashedLine, drawFlagMarker.

   OVERLAY (selection rings, health bars, blueprints, order lines) lives in
   src/art/overlay.ts. The Canvas 2D preview kit lives in src/art/fx-kit.ts.
   Grid: world units = pixels at zoom 1. Map is 3200 x 2200.
   Look: high-res 64-bit retro medieval Atlantis-tech steampunk. Vale = brass /
   teal crystal / gold ley; Gloam = copper / rust / ember spikes. Violet is
   reserved for drain elites only (via eliteColor) — never general FX.
   Spawn builders, lifetimes, caps and rand call order are untouched; only
   draw code below the builders changes. Per-frame cheap: no canvas/gradient.
   ============================================================================ */
import type { Graphics } from 'pixi.js';
import {
  WORLD,
  TEAM_MAIN,
  TEAM_BRIGHT,
  TEAM_FX,
  eliteColor,
  hexNum,
} from './palette';

const TAU = Math.PI * 2;

/* Vale FX records carry gold, Gloam carry ember (TEAM_FX) — branch on that so
   record shapes/lifetimes stay identical. */
function isValeFx(color: number): boolean { return color === WORLD.gold; }
function accentOf(color: number): number { return isValeFx(color) ? WORLD.crystal : WORLD.copper; }
function trimOf(color: number): number { return isValeFx(color) ? WORLD.brassBright : WORLD.emberOrange; }
/** Small rotated-square spark/rivet — the Atlantis-tech diamond motif. */
function diamond(g: Graphics, x: number, y: number, d: number, color: number, alpha: number): void {
  g.poly([x, y - d, x + d, y, x, y + d, x - d, y]).fill({ color, alpha });
}
/** Short radial ticks on a ring (gear teeth / thorn spikes / rune marks). */
function ringTicks(g: Graphics, x: number, y: number, r0: number, r1: number, n: number, phase: number, color: number, width: number, alpha: number): void {
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * TAU;
    g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0).lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
  }
  g.stroke({ width, color, alpha, cap: 'round' });
}

/** Oldest scorch marks are dropped (decals layer cleared) above this count. */
export const MAX_SCORCH_MARKS = 90;

/* ============================================================================
   RECORD TYPES
   ============================================================================ */

export type Fx =
  | { kind: 'muzzle'; x: number; y: number; color: number; bright: number; t: number; life: number; heavy: boolean }
  | { kind: 'ping'; x: number; y: number; color: number; t: number; life: number }
  | { kind: 'tracer'; x1: number; y1: number; x2: number; y2: number; color: number; t: number; life: number; heavy: boolean }
  | { kind: 'explosion'; x: number; y: number; radius: number; color: number; bright: number; t: number; life: number; big: boolean }
  | { kind: 'marker'; x: number; y: number; color: number; mode: 'move' | 'attack' | 'rally'; t: number; life: number }
  | { kind: 'strainSpawn'; x: number; y: number; t: number; life: number; main: number; glow: number; radius: number }
  | { kind: 'eliteSpawn'; x: number; y: number; t: number; life: number; color: number }
  | { kind: 'healPulse'; x: number; y: number; radius: number; t: number; life: number }
  | { kind: 'blightBurst'; x: number; y: number; radius: number; t: number; life: number }
  | { kind: 'bossPulse'; x: number; y: number; t: number; life: number; color: number; big: boolean };

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  drag: number;
}

export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  grow: number;
  color: number;
  alpha: number;
}

/** A persistent burn ellipse left on the decals layer by an explosion. */
export interface ScorchMark {
  x: number;
  y: number;
  rx: number;
  ry: number;
  alpha: number;
}

/* ============================================================================
   SPAWN BUILDERS (simulation event -> FX records)
   ============================================================================ */

/** Weapon fire: muzzle flash (+ 2 smoke puffs for heavy guns). */
export function spawnFireFx(x: number, y: number, team: number, heavy: boolean, rand: () => number): { fx: Fx; puffs: Puff[] } {
  const puffs: Puff[] = [];
  const fx: Fx = {
    kind: 'muzzle',
    x,
    y,
    color: TEAM_FX[team],
    bright: TEAM_BRIGHT[team],
    t: 0,
    life: heavy ? 0.11 : 0.075,
    heavy,
  };
  if (heavy) {
    for (let i = 0; i < 2; i++) {
      const a = rand() * TAU;
      puffs.push({
        x,
        y,
        vx: Math.cos(a) * 26,
        vy: Math.sin(a) * 26 - 6,
        life: 0.3 + rand() * 0.2,
        maxLife: 0.5,
        size: 4 + rand() * 2,
        grow: 16,
        color: WORLD.smoke,
        alpha: 0.24,
      });
    }
  }
  return { fx, puffs };
}

/** Under-attack ping (red expanding rings + diamond, 2.1 s). */
export function spawnUnderAttackFx(x: number, y: number): Fx {
  return { kind: 'ping', x, y, color: WORLD.danger, t: 0, life: 2.1 };
}

/** Instant tracer beam + spark burst at the hit point. */
export function spawnTracerFx(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  team: number,
  heavy: boolean,
  rand: () => number,
): { fx: Fx; particles: Particle[] } {
  const particles: Particle[] = [];
  const fx: Fx = {
    kind: 'tracer',
    x1,
    y1,
    x2,
    y2,
    color: TEAM_FX[team],
    t: 0,
    life: heavy ? 0.14 : 0.09,
    heavy,
  };
  const n = heavy ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU;
    const sp = 30 + rand() * 90;
    particles.push({
      x: x2,
      y: y2,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.16 + rand() * 0.14,
      maxLife: 0.3,
      size: 1.5 + rand() * 1.8,
      color: rand() > 0.45 ? WORLD.goldBright : WORLD.cream,
      drag: 3.5,
    });
  }
  return { fx, particles };
}

/** Explosion: flash/ring FX + debris particles + smoke puffs + ground scorch mark. */
export function spawnExplosionFx(
  x: number,
  y: number,
  radius: number,
  team: number,
  big: boolean,
  rand: () => number,
): { fx: Fx; particles: Particle[]; puffs: Puff[]; scorch: ScorchMark } {
  const color = TEAM_FX[team];
  const bright = TEAM_BRIGHT[team];
  const fx: Fx = {
    kind: 'explosion',
    x,
    y,
    radius,
    color,
    bright,
    t: 0,
    life: big ? 0.62 : 0.4,
    big,
  };
  const particles: Particle[] = [];
  const pc = big ? 20 : 7;
  for (let i = 0; i < pc; i++) {
    const a = rand() * TAU;
    const sp = (big ? 70 : 40) + rand() * (big ? 260 : 150);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.28 + rand() * (big ? 0.55 : 0.35),
      maxLife: big ? 0.8 : 0.55,
      size: (big ? 2.6 : 1.7) + rand() * (big ? 3.4 : 2.2),
      color: rand() > 0.55 ? WORLD.gold : rand() > 0.4 ? bright : WORLD.cream,
      drag: 2.4,
    });
  }
  const puffs: Puff[] = [];
  const puffCount = big ? 8 : 3;
  for (let i = 0; i < puffCount; i++) {
    const a = rand() * TAU;
    const sp = 12 + rand() * (big ? 55 : 28);
    puffs.push({
      x: x + (rand() - 0.5) * radius * 0.5,
      y: y + (rand() - 0.5) * radius * 0.5,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.55 + rand() * 0.55,
      maxLife: 1.1,
      size: radius * (big ? 0.34 : 0.3) + rand() * radius * 0.2,
      grow: radius * 0.34,
      color: WORLD.smoke,
      alpha: 0.28,
    });
  }
  const sr = big ? radius * 0.95 : Math.max(9, radius * 0.55);
  return { fx, particles, puffs, scorch: { x: x + 2, y: y + 3, rx: sr, ry: sr * 0.74, alpha: big ? 0.34 : 0.22 } };
}

/** Click / order marker: 'move' diamond, 'attack' amber reticle, 'rally' flag. */
export function spawnMoveMarkerFx(x: number, y: number, team: number, mode: 'move' | 'attack' | 'rally'): Fx {
  const color = mode === 'attack' ? WORLD.gold : TEAM_FX[team];
  return { kind: 'marker', x, y, color, mode, t: 0, life: 0.68 };
}

/** Enemy spawn flash in the match strain colour. */
export function spawnStrainSpawnFx(x: number, y: number, mainHex: string, glowHex: string, radius: number): Fx {
  return { kind: 'strainSpawn', x, y, t: 0, life: 0.45, main: hexNum(mainHex), glow: hexNum(glowHex), radius };
}

/** Gloam elite spawn ring + tick crown. */
export function spawnEliteSpawnFx(x: number, y: number, elite: 'blight' | 'mend' | 'drain'): Fx {
  return { kind: 'eliteSpawn', x, y, t: 0, life: 0.9, color: eliteColor(elite) };
}

/** Repair pulse ring. */
export function spawnHealPulseFx(x: number, y: number, radius: number): Fx {
  return { kind: 'healPulse', x, y, radius, t: 0, life: 0.65 };
}

/** Blight patch burst. */
export function spawnBlightBurstFx(x: number, y: number, radius: number): Fx {
  return { kind: 'blightBurst', x, y, radius, t: 0, life: 0.7 };
}

/** Boss events: spawn, phase change, core open/close, boss down. */
export function spawnBossFx(kind: 'spawn' | 'phase' | 'coreOpen' | 'coreClose' | 'down', x: number, y: number): Fx {
  if (kind === 'spawn') return { kind: 'bossPulse', x, y, t: 0, life: 1.4, color: WORLD.emberOrange, big: true };
  if (kind === 'phase') return { kind: 'bossPulse', x, y, t: 0, life: 1.1, color: WORLD.danger, big: true };
  if (kind === 'coreOpen') return { kind: 'bossPulse', x, y, t: 0, life: 0.9, color: WORLD.goldBright, big: false };
  if (kind === 'coreClose') return { kind: 'bossPulse', x, y, t: 0, life: 0.9, color: WORLD.ash, big: false };
  return { kind: 'bossPulse', x, y, t: 0, life: 1.8, color: WORLD.goldBright, big: true };
}

/** Rocket exhaust puff (emitted behind the rocket every 0.035 s by the renderer). */
export function spawnRocketExhaustFx(
  x: number,
  y: number,
  ux: number,
  uy: number,
  rand: () => number,
): Puff {
  return {
    x: x - ux * 8 + (rand() - 0.5) * 4,
    y: y - uy * 8 + (rand() - 0.5) * 4,
    vx: -ux * 24 + (rand() - 0.5) * 16,
    vy: -uy * 24 + (rand() - 0.5) * 16 - 8,
    life: 0.36 + rand() * 0.2,
    maxLife: 0.56,
    size: 3.2 + rand() * 1.8,
    grow: 14,
    color: WORLD.smoke,
    alpha: 0.25,
  };
}

/* ============================================================================
   PRIMITIVES
   ============================================================================ */

export function drawDashedCircle(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  color: number,
  width: number,
  alpha: number,
  dashes: number,
  phase: number,
): void {
  const step = TAU / dashes;
  for (let i = 0; i < dashes; i++) {
    const a0 = phase + i * step;
    const a1 = a0 + step * 0.56;
    g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    g.arc(cx, cy, r, a0, a1);
  }
  g.stroke({ width, color, alpha, cap: 'round' });
}

export function drawDashedLine(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
  width: number,
  alpha: number,
  dash: number,
  gap: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;
  let d = 0;
  while (d < len) {
    const e = Math.min(len, d + dash);
    g.moveTo(x1 + ux * d, y1 + uy * d).lineTo(x1 + ux * e, y1 + uy * e);
    d += dash + gap;
  }
  g.stroke({ width, color, alpha, cap: 'round' });
}

/** Rally flag: pole + pennant + base ring. */
export function drawFlagMarker(g: Graphics, x: number, y: number, color: number, alpha: number): void {
  // Brass pole, swallowtail pennant, finial diamond — medieval standard.
  g.moveTo(x, y).lineTo(x, y - 18).stroke({ width: 3.4, color: WORLD.iron, alpha: alpha * 0.75, cap: 'round' });
  g.moveTo(x, y).lineTo(x, y - 18).stroke({ width: 2, color: WORLD.brass, alpha, cap: 'round' });
  g.poly([x, y - 18, x + 13, y - 14.5, x + 9.5, y - 13, x + 13, y - 11.5, x, y - 8]).fill({ color, alpha });
  g.poly([x, y - 18, x + 13, y - 14.5, x + 9.5, y - 13, x + 13, y - 11.5, x, y - 8]).stroke({ width: 1.2, color: WORLD.iron, alpha: alpha * 0.8, join: 'round' });
  diamond(g, x, y - 19.5, 2.4, trimOf(color), alpha);
  g.circle(x, y, 3.4).stroke({ width: 2, color, alpha });
  diamond(g, x, y, 1.6, WORLD.parchment, alpha);
}

/** Ground scorch ellipse (decals layer). */
export function drawScorch(g: Graphics, x: number, y: number, rx: number, ry: number, alpha: number): void {
  // Layered burn: rust halo, char core, deterministic crack spokes (no rand).
  g.ellipse(x, y, rx, ry).fill({ color: WORLD.copper, alpha: alpha * 0.35 });
  g.ellipse(x, y, rx * 0.82, ry * 0.82).fill({ color: WORLD.scorch, alpha });
  g.ellipse(x, y, rx * 0.45, ry * 0.45).fill({ color: WORLD.iron, alpha: alpha * 0.7 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.256 + rx * 0.01;
    g.moveTo(x + Math.cos(a) * rx * 0.3, y + Math.sin(a) * ry * 0.3)
      .lineTo(x + Math.cos(a + 0.18) * rx * 0.78, y + Math.sin(a + 0.18) * ry * 0.78);
  }
  g.stroke({ width: 1.6, color: WORLD.emberOrange, alpha: alpha * 0.45, cap: 'round' });
}

/* ============================================================================
   EVENT FX DRAW
   ============================================================================ */

function drawMarker(g: Graphics, f: Extract<Fx, { kind: 'marker' }>): void {
  const p = clamp(f.t / f.life, 0, 1);
  const k = 1 - p;
  if (f.mode === 'move') {
    const d = 15 * (0.55 + 0.45 * k);
    g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).stroke({ width: 4.4, color: WORLD.iron, alpha: k * 0.65, join: 'round' });
    g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).stroke({ width: 2.3, color: f.color, alpha: k * 0.95, join: 'round' });
    diamond(g, f.x, f.y, 3.2, accentOf(f.color), k);
    diamond(g, f.x, f.y, 1.5, WORLD.parchment, k);
  } else if (f.mode === 'attack') {
    const r = 18 * (0.72 + 0.28 * (1 - p));
    g.circle(f.x, f.y, r).stroke({ width: 4.6, color: WORLD.iron, alpha: k * 0.6 });
    g.circle(f.x, f.y, r).stroke({ width: 2.4, color: WORLD.brassBright, alpha: k * 0.95 });
    ringTicks(g, f.x, f.y, r - 3, r + 3, 4, Math.PI / 4, WORLD.copper, 2, k * 0.9);
    g.moveTo(f.x - r - 7, f.y).lineTo(f.x - r + 3, f.y).moveTo(f.x + r - 3, f.y).lineTo(f.x + r + 7, f.y);
    g.moveTo(f.x, f.y - r - 7).lineTo(f.x, f.y - r + 3).moveTo(f.x, f.y + r - 3).lineTo(f.x, f.y + r + 7);
    g.stroke({ width: 2.3, color: f.color, alpha: k * 0.95, cap: 'round' });
    g.circle(f.x, f.y, 3).fill({ color: f.color, alpha: k });
  } else {
    drawFlagMarker(g, f.x, f.y, f.color, k * 0.95);
    g.circle(f.x, f.y, 14 + p * 12).stroke({ width: 2, color: f.color, alpha: k * 0.5 });
  }
}

/** Draw one FX record. `time` is continuous render seconds (for wave/pulse phases). */
export function drawFxItem(g: Graphics, f: Fx, time: number): void {
  if (f.kind === 'muzzle') {
    const k = 1 - clamp(f.t / f.life, 0, 1);
    const r = f.heavy ? 15 : 9;
    g.circle(f.x, f.y, r * (0.55 + 0.45 * k)).fill({ color: accentOf(f.color), alpha: k * 0.38 });
    g.circle(f.x, f.y, r * 0.62 * (0.55 + 0.45 * k)).fill({ color: f.color, alpha: k * 0.45 });
    diamond(g, f.x, f.y, r * 0.42 * k + 2.2, WORLD.parchment, k * 0.95);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.5 + ((f.x + f.y) % 1) * 2;
      g.moveTo(f.x + Math.cos(a) * r * 0.35, f.y + Math.sin(a) * r * 0.35).lineTo(
        f.x + Math.cos(a) * r * (0.7 + 0.55 * (1 - k)),
        f.y + Math.sin(a) * r * (0.7 + 0.55 * (1 - k)),
      );
    }
    g.stroke({ width: f.heavy ? 3 : 2, color: f.bright, alpha: k * 0.9, cap: 'round' });
    for (let i = 0; i < 4; i++) { // spark diamonds at spike tips
      const a = i * 1.57 + 0.5 + ((f.x + f.y) % 1) * 2;
      diamond(g, f.x + Math.cos(a) * r * (0.85 + 0.4 * (1 - k)), f.y + Math.sin(a) * r * (0.85 + 0.4 * (1 - k)), f.heavy ? 2.6 : 1.9, trimOf(f.color), k * 0.9);
    }
    if (f.heavy) {
      g.circle(f.x, f.y, r * 1.2).stroke({ width: 2, color: WORLD.brass, alpha: k * 0.65 });
      ringTicks(g, f.x, f.y, r * 1.05, r * 1.35, 8, 0.4, accentOf(f.color), 2, k * 0.7);
    }
  } else if (f.kind === 'ping') {
    const p = clamp(f.t / f.life, 0, 1);
    const end = 1 - p;
    for (let i = 0; i < 3; i++) {
      const lt = (f.t - i * 0.42) / 0.85;
      if (lt <= 0 || lt >= 1) continue;
      const rr = 22 + lt * 95;
      g.circle(f.x, f.y, rr).stroke({ width: 3.4 - lt * 1.5, color: f.color, alpha: (1 - lt) * 0.9 * (0.5 + 0.5 * end) });
    }
    const pulse = 0.55 + 0.45 * Math.sin(time * 11);
    const d = 11 + 2 * pulse;
    g.poly([f.x, f.y - d - 3, f.x + d + 3, f.y, f.x, f.y + d + 3, f.x - d - 3, f.y]).fill({ color: WORLD.iron, alpha: 0.7 * end });
    g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).fill({ color: f.color, alpha: 0.92 * (0.35 + 0.65 * end) });
    g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).stroke({ width: 1.8, color: WORLD.parchment, alpha: 0.9 * end, join: 'round' });
    diamond(g, f.x, f.y, 3.4, WORLD.parchment, 0.9 * end);
    ringTicks(g, f.x, f.y, d + 5, d + 10, 4, 0, f.color, 2.4, 0.8 * end);
  } else if (f.kind === 'tracer') {
    const prog = clamp(f.t / f.life, 0, 1);
    const k = 1 - prog;
    const width = f.heavy ? 3.4 : 1.9;
    g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width: width + 4.6, color: accentOf(f.color), alpha: k * 0.2, cap: 'round' });
    g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width: width + 1.8, color: f.color, alpha: k * 0.55, cap: 'round' });
    g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width, color: WORLD.parchment, alpha: k * 0.95, cap: 'round' });
    // Bright racing head segment (v2 art: races muzzle -> target in the first half)
    const head = clamp(prog * 2.2, 0, 1);
    const tail = Math.max(0, head - 0.28);
    g.moveTo(f.x1 + (f.x2 - f.x1) * tail, f.y1 + (f.y2 - f.y1) * tail)
      .lineTo(f.x1 + (f.x2 - f.x1) * head, f.y1 + (f.y2 - f.y1) * head)
      .stroke({ width: width + 1.6, color: WORLD.white, alpha: k, cap: 'round' });
    diamond(g, f.x1, f.y1, (f.heavy ? 5.4 : 3.4) * (0.4 + 0.6 * k), WORLD.parchment, k * 0.85);
    diamond(g, f.x2, f.y2, (f.heavy ? 4.6 : 3) * (0.4 + 0.6 * k), trimOf(f.color), k * 0.9);
  } else if (f.kind === 'explosion') {
    const p = clamp(f.t / f.life, 0, 1);
    const ease = 1 - Math.pow(1 - p, 2);
    const radius = f.radius * (0.25 + 0.85 * ease);
    // Hot flash: copper/rust smoke shoulder, team flash, parchment core
    g.circle(f.x, f.y, f.radius * (0.6 + 0.4 * ease)).fill({ color: WORLD.copper, alpha: (1 - p) * 0.22 });
    g.circle(f.x, f.y, f.radius * (0.45 + 0.35 * ease)).fill({ color: f.bright, alpha: (1 - p) * 0.38 });
    diamond(g, f.x, f.y, f.radius * (0.2 + 0.28 * ease), WORLD.parchment, (1 - p) * 0.7);
    // Shock rings: brass/crystal (Vale) or copper/ember (Gloam), gear ticks
    g.circle(f.x, f.y, radius).stroke({ width: Math.max(1.2, (f.big ? 6 : 4) * (1 - p)), color: f.color, alpha: (1 - p) * 0.85 });
    g.circle(f.x, f.y, radius * 0.62).stroke({ width: 2.2 * (1 - p) + 0.6, color: accentOf(f.color), alpha: (1 - p) * 0.65 });
    ringTicks(g, f.x, f.y, radius * 0.92, radius * 1.08, f.big ? 12 : 8, f.radius, trimOf(f.color), 2.2, (1 - p) * 0.7);
    if (f.big) {
      g.circle(f.x, f.y, radius * 1.25).stroke({ width: 2.2, color: WORLD.blastRim, alpha: (1 - p) * 0.42 });
      // Radial debris rays
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9 + f.radius;
        const r0 = radius * 0.5;
        const r1 = radius * (0.9 + (k % 3) * 0.16);
        g.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0).lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
      }
      g.stroke({ width: 2.2, color: f.bright, alpha: (1 - p) * 0.55, cap: 'round' });
    }
  } else if (f.kind === 'marker') {
    drawMarker(g, f);
  } else if (f.kind === 'strainSpawn') {
    const t = clamp(f.t / f.life, 0, 1);
    const fade = 1 - t;
    // Expanding ground ring in the strain colour
    g.ellipse(f.x, f.y + f.radius * 0.55, f.radius * (0.35 + t * 0.95), f.radius * (0.14 + t * 0.36)).stroke({ width: 3.4 - t * 1.6, color: f.main, alpha: fade * 0.95 });
    // Short vertical flash column at the start
    g.moveTo(f.x, f.y + 4).lineTo(f.x, f.y - f.radius * (1.2 + 1.6 * t)).stroke({ width: 5 * fade + 1, color: f.glow, alpha: fade * fade * 0.8, cap: 'round' });
    g.circle(f.x, f.y, f.radius * (0.5 + 0.5 * t)).stroke({ width: 2, color: f.glow, alpha: fade * 0.8 });
    ringTicks(g, f.x, f.y, f.radius * (0.55 + 0.5 * t), f.radius * (0.72 + 0.55 * t), 8, t * 1.2, f.main, 2.4, fade * 0.85);
    diamond(g, f.x, f.y - f.radius * 0.4, 4 * fade + 1.5, f.glow, fade);
  } else if (f.kind === 'eliteSpawn') {
    const t = clamp(f.t / f.life, 0, 1);
    const fade = 1 - t;
    const rr = 26 + t * 74;
    g.circle(f.x, f.y, rr).stroke({ width: 3.4 * fade + 1, color: f.color, alpha: fade * 0.9 });
    g.circle(f.x, f.y, rr * 0.6).stroke({ width: 2, color: f.color, alpha: fade * 0.6 });
    // Small crown of ticks above the unit
    for (let i = -1; i <= 1; i++) {
      g.poly([f.x + i * 10 - 4, f.y - 46, f.x + i * 10, f.y - 60 - 6 * fade, f.x + i * 10 + 4, f.y - 46]).fill({ color: f.color, alpha: fade });
    }
    ringTicks(g, f.x, f.y, rr * 0.82, rr * 0.98, 10, t * 2, f.color, 2.2, fade * 0.8);
    diamond(g, f.x, f.y, 5 * fade + 2, f.color, fade);
    diamond(g, f.x, f.y, 2.2, WORLD.parchment, fade);
  } else if (f.kind === 'healPulse') {
    const t = clamp(f.t / f.life, 0, 1);
    const fade = 1 - t;
    g.circle(f.x, f.y, Math.max(4, f.radius * (0.35 + 0.65 * t))).stroke({ width: 3 * fade + 1, color: WORLD.confirm, alpha: fade * 0.75 });
    g.circle(f.x, f.y, Math.max(3, f.radius * 0.55 * t)).fill({ color: WORLD.crystal, alpha: fade * 0.12 });
    const pr = 6 * fade + 3;
    g.moveTo(f.x - pr, f.y).lineTo(f.x + pr, f.y).moveTo(f.x, f.y - pr).lineTo(f.x, f.y + pr);
    g.stroke({ width: 3, color: WORLD.parchment, alpha: fade * 0.9, cap: 'round' });
  } else if (f.kind === 'blightBurst') {
    const t = clamp(f.t / f.life, 0, 1);
    const fade = 1 - t;
    g.circle(f.x, f.y, f.radius * (0.3 + 0.7 * t)).fill({ color: WORLD.sickly, alpha: fade * 0.16 });
    g.circle(f.x, f.y, f.radius * (0.3 + 0.7 * t)).stroke({ width: 3.4 * fade + 1, color: WORLD.sickly, alpha: fade * 0.85 });
    ringTicks(g, f.x, f.y, f.radius * (0.3 + 0.7 * t), f.radius * (0.42 + 0.78 * t), 9, 0.3, WORLD.sickly, 2.4, fade * 0.8);
  } else if (f.kind === 'bossPulse') {
    const t = clamp(f.t / f.life, 0, 1);
    const fade = 1 - t;
    const base = f.big ? 90 : 54;
    g.circle(f.x, f.y, base * (0.4 + 1.5 * t)).stroke({ width: (f.big ? 6 : 3.4) * fade + 1, color: f.color, alpha: fade * 0.85 });
    ringTicks(g, f.x, f.y, base * (0.4 + 1.5 * t), base * (0.5 + 1.62 * t), f.big ? 14 : 10, t * 1.5, WORLD.copper, 2.6, fade * 0.75);
    if (f.big) g.circle(f.x, f.y, base * (0.25 + 1.0 * t)).stroke({ width: 2.6, color: WORLD.brassBright, alpha: fade * 0.65 });
    diamond(g, f.x, f.y, (f.big ? 9 : 6) * fade + 2, f.color, fade * 0.9);
  }
}

/** Puff cloud: radius = p.size, alpha fades with life. Call after moving p. */
export function drawPuff(g: Graphics, p: Puff): void {
  const a = (p.life / p.maxLife) * p.alpha;
  g.circle(p.x, p.y, p.size).fill({ color: WORLD.slate, alpha: a * 0.75 });
  g.circle(p.x - p.size * 0.22, p.y - p.size * 0.28, p.size * 0.62).fill({ color: p.color, alpha: a });
  g.circle(p.x + p.size * 0.18, p.y - p.size * 0.42, p.size * 0.3).fill({ color: WORLD.parchment, alpha: a * 0.35 });
}

/** Spark particle: shrinks and brightens as it ages. Call after moving p. */
export function drawParticle(g: Graphics, p: Particle): void {
  const k = p.life / p.maxLife;
  diamond(g, p.x, p.y, p.size * (0.55 + 0.65 * k), p.color, Math.min(1, k * 1.4));
  diamond(g, p.x, p.y, p.size * 0.32 * k + 0.4, WORLD.parchment, Math.min(1, k * 1.2));
}

/* ============================================================================
   PROJECTILES
   ============================================================================ */

export interface RocketView {
  x: number;
  y: number;
  tx: number;
  ty: number;
  team: number;
  damage: number;
}

/** Unit vector from rocket to target (for the exhaust puffs). */
export function rocketAim(p: { x: number; y: number; tx: number; ty: number }): { ux: number; uy: number; len: number } {
  const dx = p.tx - p.x;
  const dy = p.ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  return { ux: dx / len, uy: dy / len, len };
}

/** Rocket dart + fins + exhaust (big = Lancer Missile: damage >= 70, scale 1.35). */
export function drawRocket(g: Graphics, p: RocketView): void {
  const bigRocket = p.damage >= 70;
  const { ux, uy } = rocketAim(p);
  const teamColor = TEAM_FX[p.team];
  const bright = TEAM_BRIGHT[p.team];
  const vale = p.team === 0;
  const hull = vale ? WORLD.brass : WORLD.copper;
  const fin = vale ? WORLD.brassBright : WORLD.rocketFin;
  const flame = vale ? WORLD.crystal : WORLD.emberOrange;
  const s = bigRocket ? 1.35 : 1;
  const px = -uy;
  const py = ux;
  const bx = p.x - ux * 8 * s;
  const by = p.y - uy * 8 * s;
  // Exhaust: ember cone + hot inner core
  const tailX = p.x - ux * 20 * s;
  const tailY = p.y - uy * 20 * s;
  g.moveTo(tailX, tailY).lineTo(p.x - ux * 4 * s, p.y - uy * 4 * s).stroke({ width: (bigRocket ? 7 : 5) * 1, color: flame, alpha: 0.42, cap: 'round' });
  g.moveTo(p.x - ux * 11 * s, p.y - uy * 11 * s).lineTo(p.x - ux * 3 * s, p.y - uy * 3 * s).stroke({ width: bigRocket ? 2.8 : 2.2, color: WORLD.rocketCore, alpha: 0.92, cap: 'round' });
  // Fins (dark base; big adds a second swept pair in team colour)
  g.poly([bx + px * 2 * s, by + py * 2 * s, bx - ux * 5 * s + px * (bigRocket ? 8 : 5.5) * s, by - uy * 5 * s + py * (bigRocket ? 8 : 5.5) * s, bx + ux * 3 * s + px * 4.5 * s, by + uy * 3 * s + py * 4.5 * s]).fill({ color: fin, alpha: 1 });
  g.poly([bx + px * 2 * s, by + py * 2 * s, bx - ux * 5 * s + px * (bigRocket ? 8 : 5.5) * s, by - uy * 5 * s + py * (bigRocket ? 8 : 5.5) * s, bx + ux * 3 * s + px * 4.5 * s, by + uy * 3 * s + py * 4.5 * s]).stroke({ width: 1.4, color: WORLD.iron, alpha: 0.8, join: 'round' });
  g.poly([bx - px * 2 * s, by - py * 2 * s, bx - ux * 5 * s - px * (bigRocket ? 8 : 5.5) * s, by - uy * 5 * s - py * (bigRocket ? 8 : 5.5) * s, bx + ux * 3 * s - px * 4.5 * s, by + uy * 3 * s - py * 4.5 * s]).fill({ color: fin, alpha: 1 });
  g.poly([bx - px * 2 * s, by - py * 2 * s, bx - ux * 5 * s - px * (bigRocket ? 8 : 5.5) * s, by - uy * 5 * s - py * (bigRocket ? 8 : 5.5) * s, bx + ux * 3 * s - px * 4.5 * s, by + uy * 3 * s - py * 4.5 * s]).stroke({ width: 1.4, color: WORLD.iron, alpha: 0.8, join: 'round' });
  if (bigRocket) {
    g.poly([p.x + ux * 5 * s, p.y + uy * 5 * s, p.x + ux * 5 * s + px * 4.5 * s + ux * 6 * s, p.y + uy * 5 * s + py * 4.5 * s + uy * 6 * s, p.x + ux * 10 * s + px * 8.5 * s, p.y + uy * 10 * s + py * 8.5 * s]).fill({ color: bright, alpha: 0.9 });
    g.poly([p.x + ux * 5 * s, p.y + uy * 5 * s, p.x + ux * 5 * s - px * 4.5 * s + ux * 6 * s, p.y + uy * 5 * s - py * 4.5 * s + uy * 6 * s, p.x + ux * 10 * s - px * 8.5 * s, p.y + uy * 10 * s - py * 8.5 * s]).fill({ color: bright, alpha: 0.9 });
  }
  // Body: dark dart + team band + cream nose
  g.poly([p.x + ux * 11 * s, p.y + uy * 11 * s, p.x + ux * 2 * s + px * 3.6 * s, p.y + uy * 2 * s + py * 3.6 * s, bx + px * 3.6 * s, by + py * 3.6 * s, bx - px * 3.6 * s, by - py * 3.6 * s, p.x + ux * 2 * s - px * 3.6 * s, p.y + uy * 2 * s - py * 3.6 * s]).fill({ color: hull, alpha: 1 });
  g.poly([p.x + ux * 4 * s + px * 3.6 * s, p.y + uy * 4 * s + py * 3.6 * s, p.x - ux * 3 * s + px * 3.6 * s, p.y - uy * 3 * s + py * 3.6 * s, p.x - ux * 3 * s - px * 3.6 * s, p.y - uy * 3 * s - py * 3.6 * s, p.x + ux * 4 * s - px * 3.6 * s, p.y + uy * 4 * s - py * 3.6 * s]).fill({ color: teamColor, alpha: 1 });
  g.poly([p.x + ux * 11 * s, p.y + uy * 11 * s, p.x + ux * 4 * s + px * 3.6 * s, p.y + uy * 4 * s + py * 3.6 * s, p.x + ux * 4 * s - px * 3.6 * s, p.y + uy * 4 * s - py * 3.6 * s]).fill({ color: WORLD.parchment, alpha: 1 });
  g.circle(p.x + ux * 8.5 * s, p.y + uy * 8.5 * s, bigRocket ? 7 : 5).fill({ color: flame, alpha: 0.32 });
  diamond(g, p.x + ux * 8.5 * s, p.y + uy * 8.5 * s, bigRocket ? 3.2 : 2.5, vale ? WORLD.crystal : WORLD.emberOrange, 0.98);
  diamond(g, p.x + ux * 8.5 * s, p.y + uy * 8.5 * s, 1.3, WORLD.parchment, 0.98);
  // rivets along the casing band
  g.circle(p.x - ux * 1 * s + px * 2.2 * s, p.y - uy * 1 * s + py * 2.2 * s, 0.9 * s).fill({ color: WORLD.iron, alpha: 0.85 });
  g.circle(p.x - ux * 1 * s - px * 2.2 * s, p.y - uy * 1 * s - py * 2.2 * s, 0.9 * s).fill({ color: WORLD.iron, alpha: 0.85 });
}

export interface ShellView {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  age: number;
  duration: number;
  splash: number;
  team: number;
}

/** Arced shell: ground shadow, ember/gold trail, hot core (big = splash >= 100, scale 1.35). */
export function drawShell(g: Graphics, p: ShellView): void {
  const t = clamp(p.age / p.duration, 0, 1);
  const lift = Math.sin(t * Math.PI) * Math.max(12, p.duration * 38);
  const bigShell = p.splash >= 100;
  const s = bigShell ? 1.35 : 1;
  const totalDx = p.tx - p.sx;
  const totalDy = p.ty - p.sy;
  const totalLen = Math.hypot(totalDx, totalDy) || 1;
  const ux = totalDx / totalLen;
  const uy = totalDy / totalLen;
  // Shadow on ground
  g.ellipse(p.x + 2, p.y + 3, Math.max(0.5, (4.5 - 1.5 * Math.sin(t * Math.PI)) * s), Math.max(0.5, (3 - Math.sin(t * Math.PI)) * s)).fill({ color: WORLD.shellShadow, alpha: 0.34 });
  const vale = p.team === 0;
  const glow = vale ? WORLD.crystal : WORLD.emberOrange;
  const casing = vale ? WORLD.brass : WORLD.copper;
  // Trail: ley-crystal (Vale) / ember (Gloam)
  g.moveTo(p.x - ux * 24 * s, p.y - uy * 24 * s - lift * 0.8).lineTo(p.x, p.y - lift).stroke({ width: 4 * s, color: glow, alpha: 0.3, cap: 'round' });
  g.moveTo(p.x - ux * 12 * s, p.y - uy * 12 * s - lift * 0.92).lineTo(p.x, p.y - lift).stroke({ width: 2 * s, color: WORLD.brassBright, alpha: 0.85, cap: 'round' });
  // Shell body: glow, brass/copper casing, diamond core, iron band
  g.circle(p.x, p.y - lift, 15 * s).fill({ color: glow, alpha: 0.22 });
  g.circle(p.x, p.y - lift, 4.6 * s).fill({ color: casing, alpha: 1 });
  g.circle(p.x, p.y - lift, 4.6 * s).stroke({ width: 1.6, color: WORLD.iron, alpha: 1 });
  diamond(g, p.x, p.y - lift, 3 * s, vale ? WORLD.crystal : WORLD.emberOrange, 1);
  diamond(g, p.x - ux * 1 * s, p.y - lift - uy * 1 * s, 1.4 * s, WORLD.parchment, 1);
  if (bigShell) {
    g.circle(p.x, p.y - lift, 8.5 * s).stroke({ width: 1.8, color: TEAM_FX[p.team], alpha: 0.55 });
  }
}

/* ============================================================================
   BEAMS (construction, reclaim)
   ============================================================================ */

/** Emitter offsets from the worker centre along (facing - 0.5): Commander 20, others 13 (+ radius). */
export const BUILD_EMITTER = { commander: 20, other: 13 } as const;

export interface BuildBeamWorker {
  x: number;
  y: number;
  facing: number;
  radius: number;
  kind: string;
}

export interface BuildBeamTarget {
  x: number;
  y: number;
  id: number;
  radius: number;
}

/** Worker -> blueprint beam, travelling motes and site sparks. */
export function drawBuildBeam(g: Graphics, worker: BuildBeamWorker, bp: BuildBeamTarget, team: number, time: number): void {
  const color = TEAM_FX[team];
  const bright = TEAM_BRIGHT[team];
  const emitterAngle = worker.facing - 0.5;
  const emitterDist = worker.radius + (worker.kind === 'commander' ? BUILD_EMITTER.commander : BUILD_EMITTER.other);
  const ex = worker.x + Math.cos(emitterAngle) * emitterDist;
  const ey = worker.y + Math.sin(emitterAngle) * emitterDist;
  const pulse = 0.72 + 0.28 * Math.sin(time * 16 + bp.id);
  const beam = team === 0 ? WORLD.crystal : WORLD.emberOrange;
  g.moveTo(ex, ey).lineTo(bp.x, bp.y).stroke({ width: 8, color: beam, alpha: 0.18 * pulse, cap: 'round' });
  g.moveTo(ex, ey).lineTo(bp.x, bp.y).stroke({ width: 3.6, color, alpha: 0.35 * pulse, cap: 'round' });
  g.moveTo(ex, ey).lineTo(bp.x, bp.y).stroke({ width: 1.8, color: WORLD.parchment, alpha: 0.85 * pulse, cap: 'round' });
  diamond(g, ex, ey, 4.5, team === 0 ? WORLD.brassBright : WORLD.copper, 0.95);
  for (let k = 0; k < 3; k++) {
    const t = (time * 1.5 + k / 3 + (bp.id % 5) * 0.07) % 1;
    const px = ex + (bp.x - ex) * t;
    const py = ey + (bp.y - ey) * t;
    const wobble = Math.sin(t * Math.PI) * 9;
    diamond(g, px + wobble * 0.3, py - wobble, 2.6 + Math.sin(time * 22 + k * 2) * 0.6, k % 2 ? WORLD.brassBright : WORLD.crystal, 0.95);
  }
  // Construction sparks around the site
  for (let k = 0; k < 4; k++) {
    const a = time * 1.8 + k * (Math.PI / 2) + bp.id;
    const rr = bp.radius * 0.55 + ((k * 7 + bp.id) % 4) * 3;
    g.circle(bp.x + Math.cos(a) * rr, bp.y + Math.sin(a) * rr * 0.8, 1.8).fill({ color: bright, alpha: 0.8 });
  }
}

export interface ReclaimBeamWreck {
  x: number;
  y: number;
}

export interface ReclaimBeamWorker {
  x: number;
  y: number;
  id: number;
  team: number;
}

/** Wreck -> worker Mass beam (gold motes) when in range; gold dashed line when out of range. */
export function drawReclaimBeam(g: Graphics, wreck: ReclaimBeamWreck, worker: ReclaimBeamWorker, inRange: boolean, time: number): void {
  if (inRange) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 15 + worker.id);
    const color = TEAM_MAIN[worker.team];
    g.moveTo(wreck.x, wreck.y).lineTo(worker.x, worker.y).stroke({ width: 7, color: WORLD.brass, alpha: 0.2 * pulse, cap: 'round' });
    g.moveTo(wreck.x, wreck.y).lineTo(worker.x, worker.y).stroke({ width: 2.2, color: WORLD.goldBright, alpha: 0.8 * pulse, cap: 'round' });
    for (let k = 0; k < 5; k++) {
      const t = (time * 1.9 + k / 5 + (worker.id % 7) * 0.05) % 1;
      const px = wreck.x + (worker.x - wreck.x) * t;
      const py = wreck.y + (worker.y - wreck.y) * t;
      const side = Math.sin(t * Math.PI) * 12;
      diamond(g, px + side * 0.35, py - side, 3 + Math.sin(time * 20 + k) * 0.7, k % 2 === 0 ? WORLD.brass : WORLD.brassBright, 0.95);
    }
    g.circle(worker.x, worker.y, 8 + 2 * Math.sin(time * 9 + worker.id)).stroke({ width: 2, color, alpha: 0.45 });
  } else {
    drawDashedLine(g, worker.x, worker.y, wreck.x, wreck.y, WORLD.gold, 1.6, 0.28, 9, 8);
  }
}

/* ============================================================================
   GROUND FEATURES
   ============================================================================ */

export interface NodeFxView {
  x: number;
  y: number;
  radius: number;
  id: number;
  type: 'mass' | 'vent';
  richness: number;
}

/** Free-node ground pulse ring (Iron = vale gold, Ley vent = ward cyan; rich Iron has a second ring). */
export function drawNodePulse(g: Graphics, node: NodeFxView, time: number): void {
  const color = node.type === 'mass' ? WORLD.brassBright : WORLD.crystal;
  const phase = time * 2.3 + node.id * 1.17;
  const pulse = 0.5 + 0.5 * Math.sin(phase);
  const rad = node.radius + 7 + pulse * 3.5;
  g.circle(node.x, node.y, rad).stroke({ width: 2.4, color, alpha: 0.3 + pulse * 0.25 });
  ringTicks(g, node.x, node.y, rad - 3, rad + 3, 8, phase * 0.3, node.type === 'mass' ? WORLD.brass : WORLD.crystalDeep, 2.2, 0.35 + pulse * 0.3);
  if (node.type === 'mass' && node.richness > 1) {
    g.circle(node.x, node.y, rad + 7).stroke({ width: 1.8, color: WORLD.gold, alpha: 0.18 + pulse * 0.16 });
    diamond(g, node.x, node.y - rad - 7, 3.4, WORLD.brassBright, 0.5 + pulse * 0.4);
  }
}

export interface BlightPatchView {
  x: number;
  y: number;
  radius: number;
  ttl: number;
  maxTtl: number;
  id: number;
}

/** Blight elite death patch: sickly pulsing burn ring that shrinks over its lifetime. */
export function drawBlightPatch(g: Graphics, p: BlightPatchView, time: number): void {
  const k = clamp(p.ttl / Math.max(0.01, p.maxTtl), 0, 1);
  const pulse = 0.5 + 0.5 * Math.sin(time * 6 + p.id);
  g.circle(p.x, p.y, p.radius).fill({ color: WORLD.sickly, alpha: 0.1 + 0.06 * pulse });
  g.circle(p.x, p.y, p.radius).stroke({ width: 3, color: WORLD.sickly, alpha: 0.35 + 0.35 * k });
  g.circle(p.x, p.y, p.radius * (0.45 + 0.3 * pulse)).stroke({ width: 2, color: WORLD.patchInner, alpha: 0.3 + 0.3 * k });
  g.circle(p.x, p.y, p.radius * k).stroke({ width: 1.6, color: WORLD.confirm, alpha: 0.4 });
  ringTicks(g, p.x, p.y, p.radius * 0.92, p.radius * 1.04, 9, p.id, WORLD.sickly, 2.4, 0.35 + 0.35 * k);
}

export interface TelegraphView {
  kind: 'charge' | 'slam' | 'swipe' | 'lane';
  t: number;
  dur: number;
  angle: number;
  x?: number;
  y?: number;
  radius?: number;
  length?: number;
  width?: number;
}

/** Danger telegraph: coral/red ring, lane or swipe that fills over the cast time. */
export function drawTelegraph(
  g: Graphics,
  t: TelegraphView | null | undefined,
  ux: number,
  uy: number,
  uRadius: number,
  uRange: number | undefined,
): void {
  if (!t || t.dur <= 0) return;
  const p = clamp(t.t / t.dur, 0, 1);
  const col = WORLD.danger;
  const ax = t.x ?? ux;
  const ay = t.y ?? uy;
  if (t.kind === 'lane') {
    const len = t.length ?? 420;
    const halfW = (t.width ?? 70) / 2;
    const a = t.angle;
    const dxu = Math.cos(a);
    const dyu = Math.sin(a);
    const px = -dyu;
    const py = dxu;
    const quad = (l0: number, l1: number) => [
      ax + dxu * l0 + px * halfW, ay + dyu * l0 + py * halfW,
      ax + dxu * l1 + px * halfW, ay + dyu * l1 + py * halfW,
      ax + dxu * l1 - px * halfW, ay + dyu * l1 - py * halfW,
      ax + dxu * l0 - px * halfW, ay + dyu * l0 - py * halfW,
    ];
    g.poly(quad(0, len)).fill({ color: col, alpha: 0.12 });
    g.poly(quad(0, len)).stroke({ width: 2.4, color: col, alpha: 0.72 });
    g.poly(quad(0, len * p)).fill({ color: col, alpha: 0.34 });
    g.poly(quad(len * p - 6, len * p + 6)).fill({ color: WORLD.coral, alpha: 0.9 });
    // chevron teeth along the lane edges (direction reads on phone)
    for (let i = 1; i <= 4; i++) {
      const d0 = (len * i) / 5;
      g.moveTo(ax + dxu * d0 + px * halfW, ay + dyu * d0 + py * halfW).lineTo(ax + dxu * (d0 + 14), ay + dyu * (d0 + 14)).lineTo(ax + dxu * d0 - px * halfW, ay + dyu * d0 - py * halfW);
    }
    g.stroke({ width: 2.2, color: WORLD.coral, alpha: 0.55, join: 'round', cap: 'round' });
  } else if (t.kind === 'swipe') {
    const r = t.radius ?? 150;
    const a0 = t.angle - 1.15;
    const sweep = 2.3;
    g.moveTo(ax, ay).arc(ax, ay, r, a0, a0 + sweep).closePath().fill({ color: col, alpha: 0.1 });
    g.moveTo(ax, ay).arc(ax, ay, r, a0, a0 + sweep).closePath().stroke({ width: 2.6, color: col, alpha: 0.7 });
    if (p > 0.01) {
      g.moveTo(ax, ay).arc(ax, ay, r, a0, a0 + sweep * p).closePath().fill({ color: col, alpha: 0.32 });
      const aTip = a0 + sweep * p;
      g.moveTo(ax, ay).lineTo(ax + Math.cos(aTip) * r, ay + Math.sin(aTip) * r).stroke({ width: 3, color: WORLD.coral, alpha: 0.95, cap: 'round' });
      ringTicks(g, ax, ay, r - 8, r, 7, a0, WORLD.coral, 2.2, 0.7);
    }
  } else {
    const r = t.kind === 'slam' ? (t.radius ?? 96) : uRadius + 26;
    g.circle(ax, ay, r).fill({ color: col, alpha: 0.1 });
    g.circle(ax, ay, r).stroke({ width: 2.6, color: col, alpha: 0.75 });
    if (p > 0.01) {
      g.circle(ax, ay, r * p).fill({ color: col, alpha: 0.32 });
      g.circle(ax, ay, r * p).stroke({ width: 2.6, color: WORLD.coral, alpha: 0.95 });
      ringTicks(g, ax, ay, r - 7, r + 2, 12, 0.2, WORLD.coral, 2.4, 0.75);
      diamond(g, ax, ay, 5, WORLD.parchment, 0.85);
    }
    if (t.kind === 'charge') {
      const reach = (uRange ?? 180) * 1.2;
      g.moveTo(ux, uy)
        .lineTo(ux + Math.cos(t.angle) * reach, uy + Math.sin(t.angle) * reach)
        .stroke({ width: 1.8, color: col, alpha: 0.3 + 0.4 * p, cap: 'round' });
    }
  }
}

/** Factory rally point: dashed team line from the building edge + flag at the rally point. */
export function drawRallyLine(g: Graphics, sx: number, sy: number, x: number, y: number, color: number): void {
  drawDashedLine(g, sx, sy, x, y, color, 2, 0.5, 14, 10);
  drawFlagMarker(g, x, y, color, 0.9);
}

/** Radar sensor ring (dashed, 78 dashes; phase = time * 0.05 + building id). */
export function drawRadarRange(g: Graphics, x: number, y: number, radius: number, color: number, emphasize: boolean, phase: number): void {
  drawDashedCircle(g, x, y, radius, color, emphasize ? 2.8 : 1.8, emphasize ? 0.45 : 0.16, 78, phase);
  ringTicks(g, x, y, radius - 6, radius + 6, 4, phase, WORLD.crystal, emphasize ? 3 : 2, emphasize ? 0.8 : 0.35);
  diamond(g, x, y - radius, emphasize ? 4.5 : 3, WORLD.brassBright, emphasize ? 0.9 : 0.4);
}

/** Repair Bay radius circle. */
export function drawRepairRange(g: Graphics, x: number, y: number, radius: number, emphasize: boolean): void {
  g.circle(x, y, radius).stroke({ width: emphasize ? 2.6 : 1.8, color: WORLD.confirm, alpha: emphasize ? 0.42 : 0.16 });
  ringTicks(g, x, y, radius - 5, radius + 5, 8, 0.4, WORLD.crystal, 2, emphasize ? 0.6 : 0.25);
}

/** Attack-move cursor reticle. */
export function drawAttackReticle(g: Graphics, x: number, y: number, time: number): void {
  const r = 15 + Math.sin(time * 6) * 2;
  g.circle(x, y, r).stroke({ width: 4.4, color: WORLD.iron, alpha: 0.6 });
  g.circle(x, y, r).stroke({ width: 2.2, color: WORLD.brassBright, alpha: 0.95 });
  diamond(g, x, y, 3.4, WORLD.copper, 0.95);
  diamond(g, x, y, 1.6, WORLD.parchment, 0.95);
  g.moveTo(x - r - 6, y).lineTo(x - r + 3, y).moveTo(x + r - 3, y).lineTo(x + r + 6, y);
  g.moveTo(x, y - r - 6).lineTo(x, y - r + 3).moveTo(x, y + r - 3).lineTo(x, y + r + 6);
  g.stroke({ width: 2.2, color: WORLD.brassBright, alpha: 0.95, cap: 'round' });
}

/** Builder range circle shown while placing a building (34 dashes; phase = time * 0.08). */
export function drawBuildRangeRing(g: Graphics, x: number, y: number, range: number, color: number, alpha: number, phase: number): void {
  drawDashedCircle(g, x, y, range, color, 2.2, alpha, 34, phase);
  ringTicks(g, x, y, range - 5, range + 5, 4, phase, WORLD.brass, 2.4, Math.min(1, alpha + 0.25));
}

/** Building placement ring: valid = confirm green, invalid = danger red with an X; snapped adds a 46px gold ring. */
export function drawPlacementRing(g: Graphics, x: number, y: number, radius: number, valid: boolean, snapped: boolean): void {
  const color = valid ? WORLD.confirm : WORLD.danger;
  g.circle(x, y, radius + 5).fill({ color: valid ? WORLD.crystal : color, alpha: 0.12 });
  g.circle(x, y, radius + 5).stroke({ width: 4.8, color: WORLD.iron, alpha: 0.55 });
  g.circle(x, y, radius + 5).stroke({ width: 2.6, color, alpha: 0.98 });
  ringTicks(g, x, y, radius - 1, radius + 11, 4, Math.PI / 4, valid ? WORLD.brassBright : WORLD.danger, 3, 0.95);
  diamond(g, x, y, 5.5, color, 0.9);
  diamond(g, x, y, 2.4, WORLD.parchment, 0.9);
  if (snapped) {
    g.circle(x, y, 46).stroke({ width: 2, color: valid ? WORLD.brassBright : WORLD.danger, alpha: 0.65 });
    ringTicks(g, x, y, 40, 52, 4, 0, valid ? WORLD.brass : WORLD.danger, 2.4, 0.7);
  }
  if (!valid) {
    const r = radius + 11;
    g.moveTo(x - r, y - r).lineTo(x + r, y + r);
    g.moveTo(x + r, y - r).lineTo(x - r, y + r);
    g.stroke({ width: 3.2, color: WORLD.danger, alpha: 0.85, cap: 'round' });
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
