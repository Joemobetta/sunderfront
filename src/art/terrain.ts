import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';
import type { MapData, Obstacle } from '../game/types';
import { VALE } from './palette';

// -----------------------------------------------------------------------------
// Terrain art — high-res 64-bit retro medieval Atlantis-tech steampunk.
// Ashen Vale: light moss-and-parchment Vale ground shading to light ash-rust
// Gloam ground, flush ember seams in the centre. The Riftmere: the same light
// ground split by deep teal lakes, a crystal ley line running through the
// water, and one plank-and-brass causeway through the central gap.
//
// WALKABILITY CONTRACT (Joseph-approved): what you see is where you can walk.
//  - Walkable = LIGHT, smooth and wide: open ground, paved lanes, base pads,
//    node beds and the causeway deck are all pale parchment / stone-light.
//  - Blocked = DARK with a clear rounded edge: deep water, cliffs, dense
//    forest, ruins and crystal clusters are dark discs whose rim sits exactly
//    on the obstacle's collision circle (radius from map data) — never
//    jagged, never shrinking inside the circle (invisible wall), never
//    spilling outside it (fake blocker).
//  - Nothing stands on walkable ground: no trees, ruin stones or crystals
//    outside obstacle discs. Ground detail is flush only (tile joints, ley
//    inlay, dither, grass tufts, paving) so it can never read as a blocker.
//  - Lanes are routed through the real gaps in the map data and obstacles are
//    drawn over them, so a lane visibly stops at a blocked edge instead of
//    promising a route through it. The causeway deck stays inside the true
//    gap between the Riftmere lake chains and gate cliffs.
// Deterministic: all variation comes from mulberry32 seeds (no Math.random).
// -----------------------------------------------------------------------------

const W = MAP_WIDTH;
const H = MAP_HEIGHT;

// Local tints derived from VALE tokens (light walkable ground / dark blocked).
const GROUND = {
  valeLight: '#b3c491', // pale moss + parchment, Vale half
  valeMid: '#a4ba84',
  centre: '#c4c096', // parchment-moss midfield
  gloamMid: '#c9b489', // light ash-rust, Gloam half (still clearly walkable)
  gloamLight: '#d3bd93',
  lane: '#e8dcc0', // VALE.parchment
  laneCentre: '#f2ead8', // VALE.textCream
  pad: '#d8cfae',
  bed: '#e2d6b4',
  deepWater: '#0d3f46',
  waterMid: '#14525a',
  forestDark: '#1c3325',
  forestMid: '#274a33',
  ruinDark: '#333b42', // VALE.iron
  ruinMid: '#46545a', // VALE.slate
  mesaDark: '#2c343a',
  crystalBase: '#0e3a3c',
  charDark: '#241a16',
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothOpen(ctx: CanvasRenderingContext2D, pts: number[][]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

function mirrorPts(pts: number[][]): number[][] {
  return pts.map(([x, y]) => [W - x, H - y]);
}

function halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function distToSeg(px: number, py: number, a: number[], b: number[]): number {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / len2));
  return Math.hypot(px - (a[0] + vx * t), py - (a[1] + vy * t));
}

/** True on the Gloam (top-right) side of the map diagonal. */
function gloamSide(x: number, y: number): boolean {
  return (x - W / 2) / (W / 2) + (H / 2 - y) / (H / 2) > 0.25;
}

// -----------------------------------------------------------------------------
// Lanes: wide, light, paved visual routes through the real gaps.
// Waypoints sit on bases / nodes / lane junctions from the map data; every
// segment was checked to clear obstacle circles by more than the lane
// half-width (narrowing only at the Riftmere west chokepoint, where the gap
// between lake and cliff really is that narrow).
// -----------------------------------------------------------------------------

interface Lane { pts: number[][]; width: number; main?: boolean }

function lanesFor(map: MapData): Lane[] {
  const p = map.playerBase;
  const e = map.enemyBase;
  if (map.id === 'rift-narrows') {
    const main: Lane = {
      pts: [[p.x, p.y], [900, 1580], [1260, 1320], [1600, 1100], [1940, 880], [2300, 620], [e.x, e.y]],
      width: 124, main: true,
    };
    const south: Lane = { pts: [[p.x, p.y], [760, 1720], [1020, 1440], [1260, 1320]], width: 100 };
    const west: Lane = { pts: [[p.x, p.y], [300, 1580], [460, 1120], [490, 727], [660, 440], [820, 260]], width: 84 };
    const north: Lane = { pts: [[820, 260], [1240, 195], [1600, 180], [1960, 195], [2380, 260]], width: 96 };
    return [south, mirrorLane(south), west, mirrorLane(west), north, main];
  }
  const main: Lane = {
    pts: [[p.x, p.y], [1040, 1418], [1600, 1100], [2160, 782], [e.x, e.y]],
    width: 132, main: true,
  };
  const flank: Lane = { pts: [[p.x, p.y], [760, 1400], [820, 1080], [760, 760]], width: 104 };
  const mid: Lane = { pts: [[p.x, p.y], [880, 1580], [1280, 1280], [1600, 1100]], width: 104 };
  return [flank, mirrorLane(flank), mid, mirrorLane(mid), main];
}

function mirrorLane(lane: Lane): Lane {
  return { pts: mirrorPts(lane.pts), width: lane.width, main: lane.main };
}

function drawLane(ctx: CanvasRenderingContext2D, lane: Lane, seed: number): void {
  const { pts, width } = lane;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Curb shadow: a soft dark edge so the light lane reads as a raised road,
  // kept thin so it never looks like blocked ground beside the lane.
  smoothOpen(ctx, pts);
  ctx.strokeStyle = 'rgba(70,84,90,0.5)';
  ctx.lineWidth = width + 14;
  ctx.stroke();
  // Paved body + lighter worn centre.
  smoothOpen(ctx, pts);
  ctx.strokeStyle = GROUND.lane;
  ctx.lineWidth = width;
  ctx.stroke();
  smoothOpen(ctx, pts);
  ctx.strokeStyle = GROUND.laneCentre;
  ctx.lineWidth = width * 0.62;
  ctx.stroke();
  // Brass curb rails: twin inlay lines just inside each edge.
  for (const off of [-width / 2 + 7, width / 2 - 7]) {
    const edge = pts.map(([x, y], i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      return [x + (-dy / l) * off, y + (dx / l) * off];
    });
    smoothOpen(ctx, edge);
    ctx.strokeStyle = 'rgba(176,138,62,0.75)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Paving joints: short flush ticks across the lane, seeded spacing.
  const rnd = mulberry32(seed);
  ctx.strokeStyle = 'rgba(70,84,90,0.28)';
  ctx.lineWidth = 3;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    for (let d = 46 + rnd() * 30; d < len - 30; d += 74 + rnd() * 36) {
      const cx = ax + ux * d;
      const cy = ay + uy * d;
      const half = width / 2 - 12;
      ctx.beginPath();
      ctx.moveTo(cx - uy * half, cy + ux * half);
      ctx.lineTo(cx + uy * half, cy - ux * half);
      ctx.stroke();
    }
  }
  // Ley inlay down the centre: crystal on Vale lanes, ember-gold on the main
  // road — flush dashes, clearly a marking, never a barrier.
  smoothOpen(ctx, pts);
  ctx.setLineDash([30, 26]);
  ctx.strokeStyle = lane.main ? 'rgba(176,138,62,0.8)' : 'rgba(20,125,120,0.55)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.setLineDash([]);
}

// -----------------------------------------------------------------------------
// Blocked discs. Every obstacle is drawn as a dark disc filling its exact
// collision circle, with a bold rounded rim on the circle itself.
// -----------------------------------------------------------------------------

function blockedBase(ctx: CanvasRenderingContext2D, ob: Obstacle, fill: string | CanvasGradient): void {
  // Tight contact shadow (reads as shadow, not ground).
  ctx.beginPath();
  ctx.ellipse(ob.x + 10, ob.y + 14, ob.radius, ob.radius * 0.96, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24,32,26,0.28)';
  ctx.fill();
  // The blocked disc itself: exactly the collision circle.
  ctx.beginPath();
  ctx.arc(ob.x, ob.y, ob.radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function blockedRim(ctx: CanvasRenderingContext2D, ob: Obstacle, rim: string): void {
  ctx.beginPath();
  ctx.arc(ob.x, ob.y, ob.radius - 3, 0, Math.PI * 2);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 7;
  ctx.stroke();
  // Pale top-left catch-light just inside the rim: rounded, raised edge.
  ctx.beginPath();
  ctx.arc(ob.x, ob.y, ob.radius - 9, Math.PI * 0.95, Math.PI * 1.65);
  ctx.strokeStyle = 'rgba(242,234,216,0.35)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function clipDisc(ctx: CanvasRenderingContext2D, ob: Obstacle, inset = 5): void {
  ctx.beginPath();
  ctx.arc(ob.x, ob.y, ob.radius - inset, 0, Math.PI * 2);
  ctx.clip();
}

function drawWater(ctx: CanvasRenderingContext2D, ob: Obstacle): void {
  const { x, y, radius: r } = ob;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, VALE.crystalDeep);
  g.addColorStop(0.55, GROUND.waterMid);
  g.addColorStop(1, GROUND.deepWater);
  blockedBase(ctx, ob, g);
  ctx.save();
  clipDisc(ctx, ob);
  const rnd = mulberry32(ob.seed * 577 + 19);
  // Deep centre pool.
  ctx.beginPath();
  ctx.ellipse(x + r * 0.14, y + r * 0.18, r * 0.46, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,34,40,0.5)';
  ctx.fill();
  // Ripple glints + crystal sparkles (surface detail, still deep/dark).
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = r * (0.15 + rnd() * 0.68);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    const w = 10 + rnd() * 22;
    ctx.beginPath();
    ctx.moveTo(px - w / 2, py);
    ctx.quadraticCurveTo(px, py - 3 - rnd() * 3, px + w / 2, py);
    ctx.strokeStyle = `rgba(111,216,210,${0.16 + rnd() * 0.2})`;
    ctx.lineWidth = 2 + rnd() * 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = r * (0.2 + rnd() * 0.6);
    ctx.fillStyle = `rgba(57,213,192,${0.25 + rnd() * 0.3})`;
    ctx.fillRect(x + Math.cos(a) * rr - 2, y + Math.sin(a) * rr - 2, 4, 4);
  }
  ctx.restore();
  // Foam line just INSIDE the rim: the shore is the collision edge itself,
  // with no shallow shelf outside it to argue about.
  ctx.beginPath();
  ctx.arc(x, y, r - 11, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(216,239,230,0.4)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 18]);
  ctx.stroke();
  ctx.setLineDash([]);
  blockedRim(ctx, ob, '#0a2e34');
}

function drawForest(ctx: CanvasRenderingContext2D, ob: Obstacle): void {
  const { x, y, radius: r } = ob;
  const gloam = gloamSide(x, y);
  blockedBase(ctx, ob, gloam ? '#2a241c' : GROUND.forestDark);
  ctx.save();
  clipDisc(ctx, ob);
  const rnd = mulberry32(ob.seed * 991 + 7);
  // Dense canopy: overlapping dark crowns filling the whole disc.
  const crowns = Math.max(10, Math.floor(r / 7));
  for (let i = 0; i < crowns; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * r * 0.92;
    const cx = x + Math.cos(a) * rr;
    const cy = y + Math.sin(a) * rr;
    const cr = r * (0.2 + rnd() * 0.17);
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fillStyle = gloam
      ? (rnd() > 0.5 ? '#33291d' : '#3d2f1e')
      : (rnd() > 0.5 ? GROUND.forestMid : '#2f5d46');
    ctx.fill();
    // Crown catch-light, top-left (64-bit chunky highlight).
    ctx.beginPath();
    ctx.arc(cx - cr * 0.28, cy - cr * 0.3, cr * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = gloam ? 'rgba(138,74,43,0.4)' : 'rgba(74,124,92,0.55)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - cr * 0.38, cy - cr * 0.42, cr * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = gloam ? 'rgba(224,106,44,0.35)' : 'rgba(184,196,176,0.5)';
    ctx.fill();
  }
  // A few Atlantis glints deep in the trees: crystal (Vale) / ember (Gloam).
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * r * 0.7;
    ctx.fillStyle = gloam ? 'rgba(255,179,92,0.8)' : 'rgba(57,213,192,0.8)';
    ctx.fillRect(x + Math.cos(a) * rr - 2.5, y + Math.sin(a) * rr - 2.5, 5, 5);
  }
  ctx.restore();
  blockedRim(ctx, ob, gloam ? '#1d150f' : '#12241c');
}

function drawRuin(ctx: CanvasRenderingContext2D, ob: Obstacle): void {
  const { x, y, radius: r } = ob;
  const gloam = gloamSide(x, y);
  blockedBase(ctx, ob, GROUND.ruinDark);
  ctx.save();
  clipDisc(ctx, ob);
  const rnd = mulberry32(ob.seed * 733 + 3);
  // Fallen Atlantis stonework: dark slate blocks with brass trim, all inside
  // the disc. Block tops stay dark so the whole footprint reads blocked.
  const blocks = Math.max(7, Math.floor(r / 9));
  for (let i = 0; i < blocks; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * r * 0.78;
    const bx = x + Math.cos(a) * rr;
    const by = y + Math.sin(a) * rr;
    const bw = r * (0.34 + rnd() * 0.4);
    const bh = r * (0.2 + rnd() * 0.24);
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate((rnd() - 0.5) * 1.1);
    ctx.fillStyle = 'rgba(10,14,16,0.55)';
    ctx.fillRect(-bw / 2 + 4, -bh / 2 + 6, bw, bh);
    ctx.fillStyle = rnd() > 0.45 ? GROUND.ruinMid : '#3a464e';
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.strokeStyle = 'rgba(10,14,16,0.8)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
    // Brass / copper inlay band + rivets.
    ctx.fillStyle = gloam ? VALE.copper : VALE.brass;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-bw / 2 + 3, -2, bw - 6, 4);
    ctx.globalAlpha = 1;
    ctx.fillStyle = VALE.brassBright;
    for (const fx of [-0.36, 0, 0.36]) ctx.fillRect(bw * fx - 2, -2, 4, 4);
    // Moss / ash cap on the top edge.
    ctx.fillStyle = gloam ? 'rgba(122,117,110,0.5)' : 'rgba(47,93,70,0.65)';
    ctx.fillRect(-bw / 2, -bh / 2, bw * (0.4 + rnd() * 0.4), 5);
    ctx.restore();
  }
  // Broken column drums.
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * r * 0.72;
    const cx = x + Math.cos(a) * rr;
    const cy = y + Math.sin(a) * rr;
    const cr = r * (0.1 + rnd() * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fillStyle = '#525f66';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,16,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 0.55, 0, Math.PI * 2);
    ctx.strokeStyle = gloam ? 'rgba(154,90,52,0.9)' : 'rgba(176,138,62,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
  blockedRim(ctx, ob, '#1c2329');
}

function drawCrystal(ctx: CanvasRenderingContext2D, ob: Obstacle): void {
  const { x, y, radius: r } = ob;
  const gloam = gloamSide(x, y);
  blockedBase(ctx, ob, gloam ? GROUND.charDark : GROUND.crystalBase);
  ctx.save();
  clipDisc(ctx, ob);
  const rnd = mulberry32(ob.seed * 613 + 11);
  // Dark rock bed the shards grow from.
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * r * 0.8;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, r * (0.16 + rnd() * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = gloam ? '#33231b' : '#123f3d';
    ctx.fill();
  }
  // Shards: tall dark-based crystals with one bright facet. Kept well inside
  // the disc so the rim, not a shard tip, defines the blocked edge.
  const shards = Math.max(8, Math.floor(r / 8));
  for (let i = 0; i < shards; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * r * 0.66;
    const bx = x + Math.cos(a) * rr;
    const by = y + Math.sin(a) * rr;
    const hgt = r * (0.42 + rnd() * 0.5);
    const wid = hgt * (0.3 + rnd() * 0.14);
    const lean = (rnd() - 0.5) * 0.5;
    const tipX = bx + Math.sin(lean) * hgt;
    const tipY = by - Math.cos(lean) * hgt * 0.72;
    const dark = gloam ? '#7a2d18' : VALE.crystalDeep;
    const bright = gloam ? VALE.emberOrange : VALE.crystal;
    ctx.beginPath();
    ctx.moveTo(bx - wid / 2, by + wid * 0.3);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + wid / 2, by + wid * 0.3);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,20,20,0.85)';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Bright facet (left half).
    ctx.beginPath();
    ctx.moveTo(bx - wid / 2, by + wid * 0.3);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx, by + wid * 0.18);
    ctx.closePath();
    ctx.fillStyle = bright;
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(242,234,216,0.85)';
    ctx.fillRect(tipX - 2, tipY - 2, 4, 4);
  }
  ctx.restore();
  blockedRim(ctx, ob, gloam ? '#1d110b' : '#08282a');
}

function drawMesa(ctx: CanvasRenderingContext2D, ob: Obstacle, tall: boolean): void {
  const { x, y, radius: r } = ob;
  const gloam = gloamSide(x, y);
  blockedBase(ctx, ob, GROUND.mesaDark);
  ctx.save();
  clipDisc(ctx, ob);
  const rnd = mulberry32(ob.seed * 419 + 5);
  // Stepped Atlantis terraces: concentric dark rings stepping up to a dark
  // cap. Every ring stays dark — a cliff top is not walkable ground.
  const rings: Array<[number, string]> = tall
    ? [[0.86, '#39434a'], [0.68, '#414d54'], [0.5, '#39434a'], [0.34, gloam ? '#3d2b1e' : '#274a33']]
    : [[0.82, '#39434a'], [0.58, '#414d54'], [0.36, gloam ? '#3d2b1e' : '#274a33']];
  for (const [k, col] of rings) {
    ctx.beginPath();
    ctx.arc(x - r * 0.04, y - r * 0.05, r * k, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,16,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Brass rivet ring on each terrace edge.
    const rivets = Math.max(8, Math.floor(r * k / 9));
    ctx.fillStyle = 'rgba(230,197,106,0.8)';
    for (let i = 0; i < rivets; i++) {
      const a = (i / rivets) * Math.PI * 2 + k * 3;
      ctx.fillRect(x - r * 0.04 + Math.cos(a) * r * k - 2, y - r * 0.05 + Math.sin(a) * r * k - 2, 4, 4);
    }
  }
  // Strata ticks + a crystal/ember inlay arc on the cap.
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
    ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.strokeStyle = 'rgba(10,14,16,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x - r * 0.04, y - r * 0.05, r * 0.2, 0, Math.PI * 2);
  ctx.strokeStyle = gloam ? 'rgba(224,106,44,0.85)' : 'rgba(57,213,192,0.85)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  blockedRim(ctx, ob, '#171e23');
}

function drawObstacle(ctx: CanvasRenderingContext2D, ob: Obstacle): void {
  if (ob.type === 'water') return drawWater(ctx, ob);
  if (ob.type === 'cliff') return drawMesa(ctx, ob, true);
  // Rocks become one of the four dark blocked families, by seed.
  switch (ob.seed % 4) {
    case 0: return drawForest(ctx, ob);
    case 1: return drawRuin(ctx, ob);
    case 2: return drawCrystal(ctx, ob);
    default: return drawMesa(ctx, ob, false);
  }
}

// -----------------------------------------------------------------------------
// Causeway (Riftmere central crossing): plank deck + brass rails, drawn over
// the lane only inside the true gap between the lake chains / gate cliffs.
// -----------------------------------------------------------------------------

function drawCauseway(ctx: CanvasRenderingContext2D): void {
  const a = [1445, 1255];
  const b = [1755, 945];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const half = 58;
  ctx.lineCap = 'round';
  // Deck shadow + pale plank body (light = walkable, same value as lanes).
  ctx.beginPath();
  ctx.moveTo(a[0] + 8, a[1] + 12);
  ctx.lineTo(b[0] + 8, b[1] + 12);
  ctx.strokeStyle = 'rgba(10,32,36,0.45)';
  ctx.lineWidth = half * 2 + 10;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.strokeStyle = '#d9c9a3';
  ctx.lineWidth = half * 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.strokeStyle = GROUND.laneCentre;
  ctx.lineWidth = half * 1.15;
  ctx.stroke();
  // Planks across the deck.
  ctx.strokeStyle = 'rgba(122,84,48,0.55)';
  ctx.lineWidth = 4;
  for (let d = 24; d < len - 12; d += 34) {
    const cx = a[0] + ux * d;
    const cy = a[1] + uy * d;
    ctx.beginPath();
    ctx.moveTo(cx + uy * (half - 8), cy - ux * (half - 8));
    ctx.lineTo(cx - uy * (half - 8), cy + ux * (half - 8));
    ctx.stroke();
  }
  // Brass rails both sides, with posts and crystal lamps. Rails sit at the
  // deck edge, inside the true gap — they mark the crossing's width honestly.
  for (const side of [-1, 1]) {
    const ox = -uy * side * (half - 4);
    const oy = ux * side * (half - 4);
    ctx.beginPath();
    ctx.moveTo(a[0] + ox, a[1] + oy);
    ctx.lineTo(b[0] + ox, b[1] + oy);
    ctx.strokeStyle = VALE.brass;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a[0] + ox, a[1] + oy);
    ctx.lineTo(b[0] + ox, b[1] + oy);
    ctx.strokeStyle = VALE.brassBright;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (let d = 30; d < len; d += 76) {
      const px = a[0] + ux * d + ox;
      const py = a[1] + uy * d + oy;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = VALE.copper;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,16,10,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = VALE.crystal;
      ctx.fill();
    }
  }
  // Centre ley inlay, continuing the main lane marking across the deck.
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.setLineDash([30, 26]);
  ctx.strokeStyle = 'rgba(176,138,62,0.85)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.setLineDash([]);
}

// -----------------------------------------------------------------------------
// Flush centrepieces: ember seams (Ashen) / ley line through the lakes
// (Riftmere). Thin glowing inlay only — no dark fissure that reads as a wall.
// -----------------------------------------------------------------------------

function drawEmberSeams(ctx: CanvasRenderingContext2D, rnd: () => number): void {
  const cx = W / 2;
  const cy = H / 2;
  halo(ctx, cx, cy, 520, 'rgba(224,106,44,0.12)');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const pts: number[][] = [[cx + Math.cos(a) * 70, cy + Math.sin(a) * 70]];
    let ang = a;
    let px = pts[0][0];
    let py = pts[0][1];
    const steps = 5 + Math.floor(rnd() * 3);
    for (let k = 0; k < steps; k++) {
      ang += (rnd() - 0.5) * 0.55;
      const step = 52 + rnd() * 46;
      px += Math.cos(ang) * step;
      py += Math.sin(ang) * step;
      pts.push([px, py]);
    }
    smoothOpen(ctx, pts);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(224,106,44,0.4)';
    ctx.lineWidth = 9;
    ctx.stroke();
    smoothOpen(ctx, pts);
    ctx.strokeStyle = 'rgba(255,179,92,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Brass ring where the seams meet the rich centre node bed.
  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(176,138,62,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 22]);
  ctx.stroke();
  ctx.setLineDash([]);
}

const RIFT_CHAIN: number[][] = [
  [740, 470], [840, 548], [966, 650], [1090, 738], [1240, 852], [1390, 962],
  [1600, 1100], [1810, 1238], [1960, 1348], [2110, 1462], [2234, 1550],
  [2360, 1640], [2460, 1730],
];

function drawLeyLine(ctx: CanvasRenderingContext2D): void {
  // Crystal ley glow running through the lake chain. Drawn before the water
  // discs' detail pass and before the causeway, so the deck covers it at the
  // crossing — the crossing itself stays clean, light and obviously walkable.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [col, w] of [['rgba(57,213,192,0.16)', 40], ['rgba(57,213,192,0.3)', 18], ['rgba(111,216,210,0.75)', 6]] as Array<[string, number]>) {
    smoothOpen(ctx, RIFT_CHAIN);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  smoothOpen(ctx, RIFT_CHAIN);
  ctx.strokeStyle = 'rgba(242,234,216,0.9)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

// -----------------------------------------------------------------------------
// Base pads + node beds: light paved discs (walkable/buildable), brass rings,
// radial spokes. A small dark disc under the node sprite / core footprint so
// the occupied centre reads occupied and the sprite pops off the pale bed.
// -----------------------------------------------------------------------------

function drawBasePad(ctx: CanvasRenderingContext2D, x: number, y: number, teamCol: string): void {
  ctx.beginPath();
  ctx.arc(x, y, 208, 0, Math.PI * 2);
  ctx.fillStyle = GROUND.pad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,84,90,0.55)';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (const [r, col, w] of [[188, 'rgba(176,138,62,0.8)', 5], [150, 'rgba(70,84,90,0.3)', 3]] as Array<[number, string, number]>) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  // Team ring + radial spokes (flush Atlantis paving).
  ctx.beginPath();
  ctx.arc(x, y, 168, 0, Math.PI * 2);
  ctx.strokeStyle = teamCol;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 9;
  ctx.setLineDash([52, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(176,138,62,0.45)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 92, y + Math.sin(a) * 92);
    ctx.lineTo(x + Math.cos(a) * 184, y + Math.sin(a) * 184);
    ctx.stroke();
  }
  // Dark plinth under the core building footprint.
  ctx.beginPath();
  ctx.arc(x, y, 86, 0, Math.PI * 2);
  ctx.fillStyle = '#3a464e';
  ctx.fill();
  ctx.strokeStyle = VALE.brass;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 68, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(230,197,106,0.6)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 12]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawNodeBed(ctx: CanvasRenderingContext2D, n: MapData['nodes'][number]): void {
  const bedR = n.radius + 42;
  const accent = n.type === 'mass' ? VALE.brass : VALE.crystalDeep;
  // Light bed disc: clear, walkable ground around the node.
  ctx.beginPath();
  ctx.arc(n.x, n.y, bedR, 0, Math.PI * 2);
  ctx.fillStyle = GROUND.bed;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,84,90,0.5)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(n.x, n.y, bedR - 12, 0, Math.PI * 2);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 16]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Radial spokes + rivets.
  ctx.strokeStyle = 'rgba(176,138,62,0.5)';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    ctx.beginPath();
    ctx.moveTo(n.x + Math.cos(a) * (n.radius + 8), n.y + Math.sin(a) * (n.radius + 8));
    ctx.lineTo(n.x + Math.cos(a) * (bedR - 16), n.y + Math.sin(a) * (bedR - 16));
    ctx.stroke();
  }
  // Dark socket under the node sprite itself.
  ctx.beginPath();
  ctx.arc(n.x, n.y, n.radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = n.type === 'mass' ? '#4a3a1e' : '#0e3a3c';
  ctx.fill();
  ctx.strokeStyle = n.type === 'mass' ? VALE.valeGold : VALE.crystal;
  ctx.lineWidth = 4;
  ctx.stroke();
}

// -----------------------------------------------------------------------------
// Main terrain
// -----------------------------------------------------------------------------

export function drawTerrain(map: MapData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const isRift = map.id === 'rift-narrows';
  const rnd = mulberry32(isRift ? 20261224 : 20261223);
  const lanes = lanesFor(map);

  // 1. Open ground: LIGHT everywhere it is walkable. Vale moss-parchment in
  //    the south-west shading through parchment centre to light ash-rust
  //    Gloam ground in the north-east — zone colour changes, value does not.
  const bg = ctx.createLinearGradient(0, H, W, 0);
  bg.addColorStop(0, GROUND.valeLight);
  bg.addColorStop(0.38, GROUND.valeMid);
  bg.addColorStop(0.55, GROUND.centre);
  bg.addColorStop(0.75, GROUND.gloamMid);
  bg.addColorStop(1, GROUND.gloamLight);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Large soft zone washes — light tints only, never dark patches that could
  // be mistaken for blocked ground.
  const washes = [
    'rgba(74,124,92,0.16)', 'rgba(232,220,192,0.2)', 'rgba(57,213,192,0.07)',
    'rgba(194,178,128,0.18)', 'rgba(224,106,44,0.07)', 'rgba(201,194,168,0.2)',
  ];
  for (let i = 0; i < 30; i++) {
    halo(ctx, rnd() * W, rnd() * H, 260 + rnd() * 460, washes[Math.floor(rnd() * washes.length)]);
  }

  // 2. Flush stone-tile joints + brass rivets: Atlantis paving under the
  //    moss, faint enough to stay ground texture, never a barrier.
  ctx.strokeStyle = 'rgba(70,84,90,0.1)';
  ctx.lineWidth = 2;
  for (let x = 200; x < W; x += 200) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 200; y < H; y += 200) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(176,138,62,0.35)';
  for (let x = 200; x < W; x += 200) {
    for (let y = 200; y < H; y += 200) ctx.fillRect(x - 3, y - 3, 6, 6);
  }

  // 3. 64-bit dither speckle: chunky square pixels, low alpha, flush.
  for (let i = 0; i < 6500; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const s = 3 + Math.floor(rnd() * 3) * 2;
    ctx.globalAlpha = 0.05 + rnd() * 0.08;
    ctx.fillStyle = rnd() > 0.5 ? '#f2ead8' : (gloamSide(x, y) ? '#8a4a2b' : '#2f5d46');
    ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;

  // 4. Lanes (under obstacles, so blocked discs visibly interrupt them).
  lanes.forEach((lane, i) => drawLane(ctx, lane, 7100 + i * 131));

  // 5. Centrepiece inlay (flush). Ashen ember seams go under the node beds;
  //    the Riftmere ley line is drawn over the lakes in step 9 instead.
  if (!isRift) drawEmberSeams(ctx, rnd);

  // 6. Base pads + node beds: light, clear, ringed.
  halo(ctx, map.playerBase.x, map.playerBase.y, 330, 'rgba(46,163,107,0.14)');
  halo(ctx, map.enemyBase.x, map.enemyBase.y, 330, 'rgba(201,59,42,0.12)');
  drawBasePad(ctx, map.playerBase.x, map.playerBase.y, VALE.player);
  drawBasePad(ctx, map.enemyBase.x, map.enemyBase.y, VALE.enemy);
  for (const n of map.nodes) {
    halo(ctx, n.x, n.y, n.radius + 96, n.type === 'mass' ? 'rgba(232,184,75,0.13)' : 'rgba(57,213,192,0.12)');
    drawNodeBed(ctx, n);
  }

  // 7. Flush ground detail on open ground only: grass tufts + flat pebbles,
  //    kept off lanes, pads, beds and obstacle discs. Small and pale — these
  //    are ground cover, and nothing here stands up.
  const clearGround = (x: number, y: number): boolean => {
    if (x < 60 || y < 60 || x > W - 60 || y > H - 60) return false;
    for (const ob of map.obstacles) if (Math.hypot(x - ob.x, y - ob.y) < ob.radius + 26) return false;
    for (const n of map.nodes) if (Math.hypot(x - n.x, y - n.y) < n.radius + 62) return false;
    if (Math.hypot(x - map.playerBase.x, y - map.playerBase.y) < 240) return false;
    if (Math.hypot(x - map.enemyBase.x, y - map.enemyBase.y) < 240) return false;
    for (const lane of lanes) {
      for (let i = 0; i < lane.pts.length - 1; i++) {
        if (distToSeg(x, y, lane.pts[i], lane.pts[i + 1]) < lane.width / 2 + 22) return false;
      }
    }
    return true;
  };
  let tufts = 0;
  for (let i = 0; i < 900 && tufts < 340; i++) {
    const x = 60 + rnd() * (W - 120);
    const y = 60 + rnd() * (H - 120);
    if (!clearGround(x, y)) continue;
    tufts++;
    const gloam = gloamSide(x, y);
    if (rnd() > 0.32) {
      ctx.strokeStyle = gloam ? 'rgba(160,110,60,0.5)' : 'rgba(74,124,92,0.55)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k - 2) * 0.36 + (rnd() - 0.5) * 0.2;
        const len = 9 + rnd() * 11;
        ctx.beginPath();
        ctx.moveTo(x + (k - 2) * 2.5, y);
        ctx.lineTo(x + (k - 2) * 2.5 + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + rnd() * 7, 3 + rnd() * 4, rnd() * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(201,194,168,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,84,90,0.3)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // 8. Blocked discs, exactly on their collision circles. Water first so
  //    overlapping lake chains merge into one dark body, then land blockers.
  for (const ob of map.obstacles) if (ob.type === 'water') drawObstacle(ctx, ob);
  for (const ob of map.obstacles) if (ob.type !== 'water') drawObstacle(ctx, ob);

  // 9. Ley line glowing through the lake chain, then the one true crossing:
  //    plank-and-brass causeway over it, through the gap.
  if (isRift) {
    drawLeyLine(ctx);
    drawCauseway(ctx);
  }

  // 10. Map edge: dark slate frame + brass line. The frame is the blocked
  //     boundary — light ground runs right up to it and stops.
  ctx.fillStyle = VALE.iron;
  ctx.fillRect(0, 0, W, 26);
  ctx.fillRect(0, H - 26, W, 26);
  ctx.fillRect(0, 0, 26, H);
  ctx.fillRect(W - 26, 0, 26, H);
  ctx.strokeStyle = VALE.brass;
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.fillStyle = VALE.brassBright;
  for (let x = 90; x < W - 60; x += 160) {
    ctx.fillRect(x, 10, 7, 7);
    ctx.fillRect(x, H - 17, 7, 7);
  }
  for (let y = 90; y < H - 60; y += 160) {
    ctx.fillRect(10, y, 7, 7);
    ctx.fillRect(W - 17, y, 7, 7);
  }
  // Brass corner brackets.
  ctx.strokeStyle = VALE.brassBright;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const corner = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 54, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 54);
    ctx.stroke();
  };
  corner(40, 40, 1, 1);
  corner(W - 40, 40, -1, 1);
  corner(40, H - 40, 1, -1);
  corner(W - 40, H - 40, -1, -1);

  return canvas;
}
