/* ============================================================================
   SUNDERFRONT — WORLD OVERLAY (live, Pixi Graphics, world space)

   Everything drawn ABOVE the sprites for readability:
   - health bars (units + buildings) and the shared drawBar helper
   - selection ring, hover ring, enemy Commander marker
   - order lines (move / attack-move / attack / reclaim) and rally flag
   - selection-only ground helpers: radar sweep, repair aura + links
   - Gloam elite auras, Tide Leviathan (boss) aura + core weak point
   - wreck reclaim ring, blueprint progress ring + bar + paused ticks

   The renderer decides WHICH entities are visible/selected and calls the
   function for each; every function here only draws. Health bar colours come
   from healthColor() in ./palette; elite colours from eliteColor().
   DEPTH ORDER (renderer): ground features -> radar sweeps/repair links ->
   elite/boss auras -> wreck rings -> blueprint progress -> order lines ->
   hover ring -> selection rings -> enemy Commander marker -> unit bars ->
   building bars. Keep this order when adding effects.
   ============================================================================ */
import type { Graphics } from 'pixi.js';
import {
  WORLD,
  TEAM_MAIN,
  TEAM_BRIGHT,
  TEAM_FX,
  eliteColor,
  healthColor,
} from './palette';
import { drawDashedCircle, drawDashedLine } from './fx';

const TAU = Math.PI * 2;

/* ============================================================================
   HEALTH BAR (shared)
   ============================================================================ */

/** White-bordered health bar with green-to-gold-to-red fill, quarter pips, highlight. */
export function drawBar(
  g: Graphics,
  cx: number,
  cy: number,
  width: number,
  ratio: number,
  color: number,
  height: number,
  highlight = false,
): void {
  const x = cx - width / 2;
  const y = cy - height / 2;
  const r = Math.min(height / 2, 3);
  g.roundRect(x - 1.8, y - 1.8, width + 3.6, height + 3.6, r + 1.2).fill({ color: WORLD.dark, alpha: 0.8 });
  const w = Math.max(0, width * clamp(ratio, 0, 1));
  if (w > 0.5) {
    g.roundRect(x, y, w, height, r).fill({ color, alpha: 0.96 });
    g.roundRect(x, y, w, Math.max(1.2, height * 0.34), r).fill({ color: WORLD.white, alpha: 0.24 });
  }
  if (width >= 34) {
    for (const f of [0.25, 0.5, 0.75]) {
      g.moveTo(x + width * f, y + 0.6).lineTo(x + width * f, y + height - 0.6).stroke({ width: 1, color: WORLD.dark, alpha: 0.5 });
    }
  }
  // White border (brighter when highlighted).
  g.roundRect(x - 1.8, y - 1.8, width + 3.6, height + 3.6, r + 1.2).stroke({
    width: highlight ? 1.8 : 1.4,
    color: highlight ? WORLD.white : WORLD.cream,
    alpha: highlight ? 0.95 : 0.72,
  });
}

/** Bar width in px per unit kind (keep phone-readable at 390px wide). */
export const UNIT_BAR_WIDTH: Readonly<Record<string, number>> = {
  boss: 110,
  commander: 62,
  siege: 52,
  heavy: 42,
  missile: 38,
  artillery: 38,
  tank: 33,
  rocket: 31,
  builder: 28,
  raider: 28,
  swarm: 21,
  scout: 25,
  airscout: 25,
};
/** Bar centre offset in px above the unit centre per unit kind. */
export const UNIT_BAR_YOFF: Readonly<Record<string, number>> = {
  boss: 64,
  commander: 37,
  siege: 42,
  heavy: 33,
  missile: 30,
  artillery: 31,
  tank: 25,
  airscout: 42,
  swarm: 18,
  scout: 22,
  rocket: 22,
  builder: 22,
  raider: 22,
};
/** Bar width in px per building kind. */
export const BUILDING_BAR_WIDTH: Readonly<Record<string, number>> = {
  factory: 68,
  extractor2: 50,
  radar: 50,
  massStorage: 50,
  extractor: 48,
  generator: 48,
  repair: 48,
  energyStorage: 42,
  turret: 42,
  pdd: 42,
};

export interface UnitBarView {
  x: number;
  y: number;
  kind: string;
  team: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  enraged: boolean;
  elite: 'blight' | 'mend' | 'drain' | null;
}

/** Unit health bar + Commander chevron / elite diamond / boss crown + side pips. */
export function drawUnitHealthBar(g: Graphics, u: UnitBarView, selected: boolean, hovered: boolean): void {
  const isCommander = u.kind === 'commander';
  const pct = clamp(u.hp / u.maxHp, 0, 1);
  const w = u.isBoss ? UNIT_BAR_WIDTH.boss : (UNIT_BAR_WIDTH[u.kind] ?? 25);
  const yOff = u.isBoss ? UNIT_BAR_YOFF.boss : (UNIT_BAR_YOFF[u.kind] ?? 22);
  const color = healthColor(pct);
  drawBar(g, u.x, u.y - yOff, w, pct, color, u.isBoss ? 8 : isCommander ? 6 : 4.4, selected || hovered || !!u.elite);
  if (isCommander) {
    // Commander chevron pip above bar
    g.poly([u.x - 4, u.y - yOff - 10, u.x, u.y - yOff - 15, u.x + 4, u.y - yOff - 10, u.x, u.y - yOff - 6]).fill({ color: TEAM_BRIGHT[u.team], alpha: 0.95 });
  }
  if (u.elite) {
    const ec = eliteColor(u.elite);
    g.poly([u.x, u.y - yOff - 15, u.x + 5, u.y - yOff - 10, u.x, u.y - yOff - 5, u.x - 5, u.y - yOff - 10]).fill({ color: ec, alpha: 0.95 });
  }
  if (u.isBoss) {
    const col = u.enraged ? WORLD.danger : WORLD.emberOrange;
    g.poly([u.x, u.y - yOff - 18, u.x + 7, u.y - yOff - 10, u.x, u.y - yOff - 4, u.x - 7, u.y - yOff - 10]).fill({ color: col, alpha: 0.95 });
    for (const dx of [-1, 1]) {
      g.poly([u.x + dx * 110 - 5, u.y - yOff - 10, u.x + dx * 110, u.y - yOff + 2, u.x + dx * 110 + 5, u.y - yOff - 10]).fill({ color: col, alpha: 0.9 });
    }
  }
}

export interface BuildingBarView {
  x: number;
  y: number;
  radius: number;
  kind: string;
  team: number;
  hp: number;
  maxHp: number;
}

/** Building health bar: 5.4px tall, centred radius + 26 (factory) / 20 px above the building. */
export function drawBuildingHealthBar(g: Graphics, b: BuildingBarView, selected: boolean, hovered: boolean): void {
  const pct = clamp(b.hp / b.maxHp, 0, 1);
  const w = BUILDING_BAR_WIDTH[b.kind] ?? 42;
  const yOff = b.radius + (b.kind === 'factory' ? 26 : 20);
  drawBar(g, b.x, b.y - yOff, w, pct, healthColor(pct), 5.4, selected || hovered);
}

/* ============================================================================
   BUILDING AURAS (selection only)
   ============================================================================ */

/** Radar Array sweep wedge: 38px radius, rotating wedge + rim arc + centre dot. */
export function drawRadarSweep(g: Graphics, x: number, y: number, id: number, time: number): void {
  const a0 = time * 1.5 + id;
  g.moveTo(x, y).arc(x, y, 38, a0 - 0.55, a0).closePath().fill({ color: WORLD.wardCyan, alpha: 0.14 });
  g.arc(x, y, 38, a0 - 0.55, a0).stroke({ width: 4, color: WORLD.wardCyan, alpha: 0.55, cap: 'round' });
  g.circle(x, y, 3).fill({ color: WORLD.wardCyan, alpha: 0.9 });
}

/** Repair Bay self pulse ring: radius 36 + pulse * 5. */
export function drawRepairAura(g: Graphics, x: number, y: number, id: number, time: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.4 + id);
  g.circle(x, y, 36 + pulse * 5).stroke({ width: 2.4, color: WORLD.confirm, alpha: 0.25 + pulse * 0.25 });
}

/** One Repair Bay -> patient link: dashed line, travelling mote, plus-sign sparkle at the patient. */
export function drawRepairLink(g: Graphics, bx: number, by: number, ex: number, ey: number, linkIndex: number, time: number): void {
  const ph = (time * 1.4 + linkIndex * 0.21) % 1;
  drawDashedLine(g, bx, by, ex, ey, WORLD.confirm, 1.6, 0.36, 8, 7);
  g.circle(bx + (ex - bx) * ph, by + (ey - by) * ph, 3.4).fill({ color: WORLD.repairMote, alpha: 0.9 });
  // plus-sign sparkle at the patient end
  const tw = 0.6 + 0.4 * Math.sin(time * 5 + linkIndex);
  g.moveTo(ex - 5 * tw, ey - 12).lineTo(ex + 5 * tw, ey - 12).moveTo(ex, ey - 12 - 5 * tw).lineTo(ex, ey - 12 + 5 * tw);
  g.stroke({ width: 2.4, color: WORLD.confirm, alpha: 0.9, cap: 'round' });
}

/* ============================================================================
   UNIT AURAS (Gloam elites + Tide Leviathan boss)
   ============================================================================ */

export interface EliteView {
  x: number;
  y: number;
  radius: number;
  id: number;
  kind: string;
  elite: 'blight' | 'mend' | 'drain';
  fleeing: boolean;
}

/** Gloam elite aura: blight = thorn crown, mend = heal rings + plus, drain = violet tendrils; fleeing = zigzag. */
export function drawEliteAura(g: Graphics, u: EliteView, time: number): void {
  const ec = eliteColor(u.elite);
  const rr = u.radius + (u.kind === 'siege' || u.kind === 'heavy' ? 24 : 16);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4 + u.id);
  g.circle(u.x, u.y, rr + 4 + pulse * 2).stroke({ width: 2.6, color: ec, alpha: 0.45 + 0.3 * pulse });
  if (u.elite === 'blight') {
    // thorn crown above the unit
    const cy = u.y - rr - 26 - pulse * 2;
    for (let i = -1; i <= 1; i++) {
      g.poly([u.x + i * 9 - 4, cy + 8, u.x + i * 9, cy - 6, u.x + i * 9 + 4, cy + 8]).fill({ color: ec, alpha: 0.95 });
    }
    g.poly([u.x - 15, cy + 9, u.x + 15, cy + 9, u.x, cy + 14]).fill({ color: WORLD.sickly, alpha: 0.9 });
  } else if (u.elite === 'mend') {
    // soft mend aura ring + plus sign
    g.circle(u.x, u.y, 120 + pulse * 14).stroke({ width: 1.8, color: WORLD.confirm, alpha: 0.12 + 0.1 * pulse });
    g.circle(u.x, u.y, rr + 10 + pulse * 3).stroke({ width: 2, color: WORLD.confirm, alpha: 0.35 + 0.3 * pulse });
    const py = u.y - rr - 28;
    g.moveTo(u.x - 6, py).lineTo(u.x + 6, py).moveTo(u.x, py - 6).lineTo(u.x, py + 6);
    g.stroke({ width: 3.4, color: WORLD.confirm, alpha: 0.95, cap: 'round' });
  } else {
    // Drain: violet tendrils curling around the ring
    for (let i = 0; i < 4; i++) {
      const a = time * 1.4 + i * (Math.PI / 2) + u.id * 0.3;
      const r0 = rr + 6;
      const r1 = rr + 20 + pulse * 4;
      g.moveTo(u.x + Math.cos(a) * r0, u.y + Math.sin(a) * r0);
      g.arc(u.x, u.y, r1, a, a + 0.6);
      g.stroke({ width: 2.6, color: WORLD.violet, alpha: 0.75, cap: 'round' });
    }
    g.circle(u.x, u.y, rr + 3).stroke({ width: 2.2, color: WORLD.violet, alpha: 0.5 + 0.25 * pulse });
  }
  if (u.fleeing) {
    const py = u.y - rr - 22;
    g.poly([u.x - 16, py, u.x - 6, py - 8, u.x + 4, py, u.x + 14, py - 8]).stroke({ width: 2.6, color: WORLD.violet, alpha: 0.9, cap: 'round', join: 'round' });
  }
}

export interface BossView {
  x: number;
  y: number;
  radius: number;
  facing: number;
  id: number;
  enraged: boolean;
  coreOpen: number;
}

/** Tide Leviathan aura: ember/red rings; chest core at facing * 34 (open = bright gold dashed, closed = dim scar); selection ring. */
export function drawBossAura(g: Graphics, u: BossView, time: number, selected: boolean): void {
  const env = u.enraged ? WORLD.danger : WORLD.emberOrange;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2 + u.id);
  g.circle(u.x, u.y, u.radius + 30 + pulse * 6).stroke({ width: 3, color: env, alpha: 0.35 + 0.25 * pulse });
  if (u.enraged) g.circle(u.x, u.y, u.radius + 46 + pulse * 8).stroke({ width: 2, color: WORLD.danger, alpha: 0.3 + 0.25 * pulse });
  // Chest core weak point: glows bright gold while open for double damage.
  if (u.coreOpen > 0) {
    const cx = u.x + Math.cos(u.facing) * 34;
    const cy = u.y + Math.sin(u.facing) * 34;
    const cp = 0.5 + 0.5 * Math.sin(time * 9);
    g.circle(cx, cy, 34 + cp * 6).fill({ color: WORLD.goldBright, alpha: 0.22 + 0.12 * cp });
    drawDashedCircle(g, cx, cy, 30 + cp * 4, WORLD.goldBright, 3, 0.95, 10, time * 1.8);
    g.circle(cx, cy, 15 + cp * 3).fill({ color: WORLD.cream, alpha: 0.95 });
    g.circle(cx, cy, 8).fill({ color: WORLD.white, alpha: 1 });
  } else {
    // Closed core: dim ember scar so players learn where it opens.
    const cx = u.x + Math.cos(u.facing) * 34;
    const cy = u.y + Math.sin(u.facing) * 34;
    g.circle(cx, cy, 14).fill({ color: WORLD.rust, alpha: 0.55 });
    g.circle(cx, cy, 14).stroke({ width: 2, color: WORLD.emberOrange, alpha: 0.55 });
  }
  if (selected) drawDashedCircle(g, u.x, u.y, u.radius + 52, WORLD.goldBright, 2.4, 0.6, 16, time * 0.7);
}

/* ============================================================================
   WRECKS + BLUEPRINTS
   ============================================================================ */

export interface WreckFxView {
  x: number;
  y: number;
  radius: number;
  id: number;
  frac: number;
  hovered: boolean;
}

/** Wreck reclaim ring: outer ring shows reclaimable Iron left (gold arc + diamond pip); amber hover ring. */
export function drawWreckRing(g: Graphics, w: WreckFxView, time: number): void {
  const frac = w.frac;
  const r = w.radius + 12;
  g.circle(w.x, w.y, r).stroke({ width: 5, color: WORLD.dark, alpha: 0.5 });
  if (frac > 0.005) {
    const a1 = -Math.PI / 2 + TAU * frac;
    g.moveTo(w.x, w.y - r).arc(w.x, w.y, r, -Math.PI / 2, a1);
    g.stroke({ width: 3.2, color: WORLD.gold, alpha: 0.86, cap: 'round' });
  }
  const pulse = 0.7 + 0.3 * Math.sin(time * 4 + w.id);
  g.poly([w.x, w.y - r - 13, w.x + 5, w.y - r - 7, w.x, w.y - r - 1, w.x - 5, w.y - r - 7]).fill({ color: WORLD.goldBright, alpha: 0.85 * pulse });
  if (w.hovered) {
    g.circle(w.x, w.y, r + 6).stroke({ width: 2.2, color: WORLD.cream, alpha: 0.75 });
  }
}

export interface BlueprintFxView {
  x: number;
  y: number;
  kind: string;
  radius: number;
  progress: number;
  team: number;
}

/** Blueprint progress: ring at radius + 9 (dark base, team arc, head pip), bar 25px above the site, paused "||" ticks. */
export function drawBlueprintProgress(g: Graphics, bp: BlueprintFxView, active: boolean, _time: number): void {
  const teamColor = TEAM_FX[bp.team];
  const bright = TEAM_BRIGHT[bp.team];
  const ringR = bp.radius + 9;
  const progress = clamp(bp.progress, 0, 1);
  g.circle(bp.x, bp.y, ringR).stroke({ width: 4.2, color: WORLD.dark, alpha: 0.62 });
  if (progress > 0.002) {
    const a1 = -Math.PI / 2 + TAU * progress;
    g.moveTo(bp.x, bp.y - ringR).arc(bp.x, bp.y, ringR, -Math.PI / 2, a1);
    g.stroke({ width: 4.2, color: active ? bright : teamColor, alpha: active ? 0.96 : 0.62, cap: 'round' });
    const hx = bp.x + Math.cos(a1) * ringR;
    const hy = bp.y + Math.sin(a1) * ringR;
    g.circle(hx, hy, 3.2).fill({ color: WORLD.goldBright, alpha: active ? 0.95 : 0.5 });
  }
  const w = bp.kind === 'factory' ? 62 : 46;
  drawBar(g, bp.x, bp.y - bp.radius - 25, w, progress, active ? teamColor : WORLD.ash, 5);
  // Paused icon ticks
  if (!active) {
    const ty = bp.y - bp.radius - 31;
    g.moveTo(bp.x - 4, ty - 3).lineTo(bp.x - 4, ty + 3).moveTo(bp.x + 4, ty - 3).lineTo(bp.x + 4, ty + 3);
    g.stroke({ width: 2.6, color: WORLD.cream, alpha: 0.85, cap: 'round' });
  }
}

/* ============================================================================
   ORDER LINES, HOVER, SELECTION, ENEMY COMMANDER
   ============================================================================ */

/** Move / attack-move order: dashed line + destination diamond (gold for attack-move, team FX colour for move). */
export function drawMoveOrderLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, attackMove: boolean, team: number): void {
  const col = attackMove ? WORLD.gold : TEAM_FX[team];
  drawDashedLine(g, x1, y1, x2, y2, col, 1.8, 0.3, 9, 8);
  g.poly([x2, y2 - 5, x2 + 5, y2, x2, y2 + 5, x2 - 5, y2]).fill({ color: col, alpha: 0.8 });
}

/** Attack order: coral dashed line + dashed ring around the target. */
export function drawAttackOrderLine(g: Graphics, x1: number, y1: number, tx: number, ty: number, targetRadius: number, time: number): void {
  drawDashedLine(g, x1, y1, tx, ty, WORLD.coral, 1.8, 0.3, 9, 8);
  drawDashedCircle(g, tx, ty, targetRadius + 8, WORLD.coral, 1.8, 0.7, 12, time * 1.4);
}

/** Reclaim order: gold dashed line to the wreck. */
export function drawReclaimOrderLine(g: Graphics, x1: number, y1: number, x2: number, y2: number): void {
  drawDashedLine(g, x1, y1, x2, y2, WORLD.gold, 1.8, 0.32, 9, 8);
}

/** Hover ring: thin cream ring at radius + 16 (building) / + 11 (unit). */
export function drawHoverRing(g: Graphics, x: number, y: number, radius: number, isBuilding: boolean, time: number): void {
  const rr = radius + (isBuilding ? 16 : 11);
  g.circle(x, y, rr).stroke({ width: 1.8, color: WORLD.cream, alpha: 0.42 + 0.14 * Math.sin(time * 5) });
}

export interface SelectionView {
  x: number;
  y: number;
  radius: number;
  team: number;
  isBuilding: boolean;
  isCommander: boolean;
}

/** Selection rings: white outer + faction inner + halo (Tael spec); Commander adds 4 rotating ticks. */
export function drawSelectionRing(g: Graphics, e: SelectionView, time: number): void {
  const color = TEAM_MAIN[e.team];
  const bright = TEAM_BRIGHT[e.team];
  const rr = e.radius + (e.isBuilding ? 15 : 10);
  g.circle(e.x, e.y, rr + 8).stroke({ width: 5, color, alpha: 0.16 });
  g.circle(e.x, e.y, rr + 3).stroke({ width: 2.2, color: WORLD.white, alpha: 0.9 });
  g.circle(e.x, e.y, rr).stroke({ width: 2.6, color: bright, alpha: 0.95 });
  if (e.isCommander && !e.isBuilding) {
    for (let k = 0; k < 4; k++) {
      const a = time * 0.7 + k * (Math.PI / 2) + Math.PI / 4;
      const r0 = rr + 2;
      const r1 = rr + 10;
      g.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0).lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
    }
    g.stroke({ width: 2.6, color: WORLD.white, alpha: 0.85, cap: 'round' });
  }
}

/** Scouted enemy Commander marker: dashed red ring, halo, diamond + chevron above. */
export function drawEnemyCommanderMarker(g: Graphics, x: number, y: number, radius: number, time: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
  const rr = radius + 21 + pulse * 3;
  drawDashedCircle(g, x, y, rr, WORLD.danger, 2.6, 0.55 + pulse * 0.35, 8, time * 0.8);
  g.circle(x, y, rr + 7).stroke({ width: 5, color: WORLD.danger, alpha: 0.12 + pulse * 0.08 });
  const my = y - radius - 50 - pulse * 4;
  const d = 9;
  g.poly([x, my - d, x + d, my, x, my + d, x - d, my]).fill({ color: WORLD.danger, alpha: 0.95 });
  g.poly([x, my - d, x + d, my, x, my + d, x - d, my]).stroke({ width: 1.8, color: WORLD.commanderRim, alpha: 0.9 });
  g.circle(x, my, 3).fill({ color: WORLD.commanderRim, alpha: 0.95 });
  g.moveTo(x - 5, my + 17).lineTo(x, my + 23).lineTo(x + 5, my + 17);
  g.stroke({ width: 2.6, color: WORLD.danger, alpha: 0.9, cap: 'round', join: 'round' });
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
