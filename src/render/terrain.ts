import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';
import type { MapData, Obstacle } from '../game/types';

// -----------------------------------------------------------------------------
// Terrain art for the Sundered Age theme (Tael's palette, code-drawn only).
// Ashen Vale: grey-green ash fields, ember cracks in the centre, dead white
// trees, warm grey ruins. The Riftmere: teal lakes split by a violet ley rift
// with brass tide-gates at the chokepoints. Ground stays low-contrast so
// units, ley and danger warnings are the only saturated things.
// Deterministic: all variation comes from mulberry32 seeds (no Math.random).
// -----------------------------------------------------------------------------

const T = {
  moss: '#2E4A38',
  mossLight: '#3A5C44',
  mossDark: '#243C2E',
  water: '#1F6F78',
  shallow: '#3FA3A0',
  foam: '#D8EFE6',
  stone: '#8A8578',
  stoneShadow: '#5C574C',
  mossCap: '#4E7A4A',
  brass: '#C9973F',
  brassBright: '#EBC06A',
  verdigris: '#4FA08C',
  coral: '#E07856',
  ley: '#9B6DFF',
  leyHalo: '#D9C6FF',
  ash: '#7A756E',
  paleAsh: '#9AA08F',
  ember: '#E06A2C',
  emberHot: '#FFB35C',
  emberPale: '#FFE0A8',
  deadWood: '#D9D6C8',
  deadWoodShade: '#8E8C80',
  ink: '#16231D',
};

const W = MAP_WIDTH;
const H = MAP_HEIGHT;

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

function blobPoints(cx: number, cy: number, rx: number, ry: number, rnd: () => number, n = 10, jitter = 0.2): number[][] {
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + (rnd() - 0.5) * 2 * jitter;
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
  }
  return pts;
}

function smoothClosed(ctx: CanvasRenderingContext2D, pts: number[][]): void {
  const n = pts.length;
  ctx.beginPath();
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const first = mid(pts[n - 1], pts[0]);
  ctx.moveTo(first[0], first[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const next = pts[(i + 1) % n];
    const m = mid(p, next);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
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

function fillPoly(ctx: CanvasRenderingContext2D, pts: number[][], fill: string | CanvasGradient, stroke?: string, lw = 2): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function distToNodes(map: MapData, x: number, y: number): number {
  let d = Infinity;
  for (const n of map.nodes) {
    const dn = Math.hypot(n.x - x, n.y - y) - (n.richness > 1 ? 96 : 78);
    if (dn < d) d = dn;
  }
  return d;
}

// -----------------------------------------------------------------------------
// Water (The Riftmere lakes)
// -----------------------------------------------------------------------------

function drawWaterBank(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  // Shallow teal shelf + dark rim shadow
  ctx.beginPath();
  ctx.ellipse(x + radius * 0.05, y + radius * 0.09, radius * 1.2, radius * 1.12, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,24,20,0.45)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.14, radius * 1.07, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(63,163,160,0.42)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,239,230,0.22)';
  ctx.lineWidth = 5;
  ctx.stroke();
}

function drawWaterBody(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  const g = ctx.createRadialGradient(x - radius * 0.25, y - radius * 0.3, radius * 0.08, x, y, radius);
  g.addColorStop(0, '#2A7F86');
  g.addColorStop(0.5, T.water);
  g.addColorStop(1, '#14525A');
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,40,44,0.65)';
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawWaterDetails(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, seed: number): void {
  const rnd = mulberry32(seed * 577 + 19);
  // Shoreline foam arcs
  for (let i = 0; i < 6; i++) {
    const a = 0.2 + rnd() * 5.6;
    const arc = 0.25 + rnd() * 0.45;
    ctx.beginPath();
    ctx.arc(x, y, radius * (0.93 + rnd() * 0.04), a, a + arc);
    ctx.strokeStyle = `rgba(216,239,230,${0.2 + rnd() * 0.22})`;
    ctx.lineWidth = 2 + rnd() * 2.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // Ripple glints
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = radius * (0.15 + rnd() * 0.62);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr * 0.9;
    const w = 8 + rnd() * 18;
    ctx.beginPath();
    ctx.moveTo(px - w / 2, py);
    ctx.quadraticCurveTo(px, py - 3 - rnd() * 3, px + w / 2, py);
    ctx.strokeStyle = `rgba(216,239,230,${0.12 + rnd() * 0.16})`;
    ctx.lineWidth = 1.6 + rnd() * 1.4;
    ctx.stroke();
  }
  // Deep centre pool + top-left highlight
  ctx.beginPath();
  ctx.ellipse(x + radius * 0.12, y + radius * 0.16, radius * 0.44, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12,58,66,0.34)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.28, y - radius * 0.3, radius * 0.3, radius * 0.14, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(216,239,230,0.12)';
  ctx.fill();
}

// -----------------------------------------------------------------------------
// Stone obstacles: rocks, cliffs (warm grey ruin stone with moss caps)
// -----------------------------------------------------------------------------

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, sides: number, seed: number): void {
  const rnd = mulberry32(seed * 991 + 7);
  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(x + radius * 0.22, y + radius * 0.3, radius * 1.08, radius * 0.86, 0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,18,15,0.5)';
  ctx.fill();

  // Mossy dust skirt
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 0.1, radius * 1.26, radius * 1.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(78,122,74,0.12)';
  ctx.fill();

  const outer: number[][] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const r = radius * (0.86 + rnd() * 0.2);
    outer.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  fillPoly(ctx, outer, T.ink, T.ink, 5);

  // Cliff side (offset toward bottom-right)
  const side: number[][] = outer.map(([px, py]) => [px + (px - x) * 0.04 + radius * 0.07, py + (py - y) * 0.04 + radius * 0.1]);
  const cliff = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  cliff.addColorStop(0, T.stoneShadow);
  cliff.addColorStop(0.55, '#4A463D');
  cliff.addColorStop(1, '#332F29');
  fillPoly(ctx, side, cliff, T.ink, 4);
  fillPoly(ctx, outer, cliff, T.ink, 4);

  // Top terrace
  const top1: number[][] = outer.map(([px, py]) => [
    x + (px - x) * 0.8 - radius * 0.035,
    y + (py - y) * 0.8 - radius * 0.055,
  ]);
  const topGrad = ctx.createLinearGradient(x - radius, y - radius, x + radius * 0.6, y + radius * 0.7);
  topGrad.addColorStop(0, '#9C9787');
  topGrad.addColorStop(0.5, T.stone);
  topGrad.addColorStop(1, '#6E6A5E');
  fillPoly(ctx, top1, topGrad, 'rgba(24,28,22,0.9)', 2.4);

  // Top terrace 2 + moss cap
  const top2: number[][] = outer.map(([px, py]) => [
    x + (px - x) * 0.52 - radius * 0.08,
    y + (py - y) * 0.52 - radius * 0.11,
  ]);
  fillPoly(ctx, top2, 'rgba(78,122,74,0.5)', 'rgba(30,42,32,0.75)', 2);

  // Highlight edge (lit from top-left)
  ctx.beginPath();
  for (let i = 0; i < Math.ceil(sides / 2); i++) {
    const p = top1[i];
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.strokeStyle = 'rgba(235,232,214,0.3)';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Cracks
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = radius * (0.1 + rnd() * 0.2);
    const r1 = radius * (0.48 + rnd() * 0.25);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 - radius * 0.08);
    ctx.lineTo(x + Math.cos(a + 0.18) * ((r0 + r1) / 2), y + Math.sin(a + 0.18) * ((r0 + r1) / 2) - radius * 0.09);
    ctx.lineTo(x + Math.cos(a - 0.05) * r1, y + Math.sin(a - 0.05) * r1 - radius * 0.1);
    ctx.strokeStyle = 'rgba(30,28,24,0.66)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Moss specks + verdigris / brass flecks (ruin stone)
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = radius * (0.3 + rnd() * 0.45);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr - radius * 0.1, 2 + rnd() * 3.5, 0, Math.PI * 2);
    const pick = rnd();
    ctx.fillStyle = pick > 0.62 ? 'rgba(78,122,74,0.5)' : pick > 0.3 ? 'rgba(79,160,140,0.3)' : 'rgba(201,151,63,0.3)';
    ctx.fill();
  }
}

function drawCliff(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, sides: number, seed: number): void {
  drawObstacle(ctx, x, y, radius, sides, seed);
  const rnd = mulberry32(seed * 733 + 3);
  // Strata rings to read as a tall mesa; mossy caps on top.
  for (const k of [0.66, 0.42, 0.24]) {
    const pts: number[][] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const r = radius * k * (0.9 + rnd() * 0.16);
      pts.push([x + Math.cos(a) * r - radius * 0.06, y + Math.sin(a) * r - radius * 0.08]);
    }
    fillPoly(
      ctx,
      pts,
      k > 0.6 ? 'rgba(154,150,134,0.34)' : k > 0.4 ? 'rgba(78,122,74,0.36)' : 'rgba(92,142,88,0.42)',
      'rgba(26,32,24,0.55)',
      1.8,
    );
  }
  // Moss drape on the north edge
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.9, Math.PI * 1.05, Math.PI * 1.85);
  ctx.strokeStyle = 'rgba(78,122,74,0.5)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.stroke();
}

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

function drawDeadTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rnd: () => number): void {
  // Soft ground shadow
  ctx.beginPath();
  ctx.ellipse(x + 4 * s, y + 4 * s, 15 * s, 6 * s, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,18,15,0.35)';
  ctx.fill();
  // Pale trunk
  const lean = (rnd() - 0.5) * 10 * s;
  ctx.lineCap = 'round';
  ctx.strokeStyle = T.deadWoodShade;
  ctx.lineWidth = 5.2 * s;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 0.4, y - 20 * s, x + lean, y - 44 * s);
  ctx.stroke();
  ctx.strokeStyle = T.deadWood;
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 0.6 * s, y - 2 * s);
  ctx.quadraticCurveTo(x + lean * 0.4 - 0.6 * s, y - 20 * s, x + lean - 0.6 * s, y - 44 * s);
  ctx.stroke();
  // Bare branches
  ctx.lineWidth = 2.2 * s;
  ctx.strokeStyle = T.deadWood;
  const branches = 4 + Math.floor(rnd() * 2);
  for (let i = 0; i < branches; i++) {
    const t = 0.42 + (i / branches) * 0.52;
    const bx = x + lean * t;
    const by = y - 44 * s * t;
    const dir = i % 2 === 0 ? 1 : -1;
    const len = (13 + rnd() * 12) * s * (1.1 - t * 0.35);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + dir * len * 0.5, by - len * 0.55, bx + dir * len, by - len * 0.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx + dir * len * 0.52, by - len * 0.6);
    ctx.lineTo(bx + dir * len * 0.88, by - len * 0.4);
    ctx.stroke();
  }
  // Ash dust at roots
  ctx.beginPath();
  ctx.ellipse(x, y + 2 * s, 12 * s, 4.5 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(154,160,143,0.22)';
  ctx.fill();
}

function drawRuinStone(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rnd: () => number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rnd() - 0.5) * 0.9);
  ctx.fillStyle = 'rgba(8,18,15,0.32)';
  ctx.beginPath();
  ctx.ellipse(4 * s, 5 * s, 16 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const blocks = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < blocks; i++) {
    const bw = (14 + rnd() * 16) * s;
    const bh = (7 + rnd() * 7) * s;
    const bx = -bw / 2 + (i - (blocks - 1) / 2) * 12 * s;
    const by = -bh - (i === 0 ? 0 : 5 * s) + 4 * s;
    ctx.fillStyle = T.stoneShadow;
    ctx.fillRect(bx, by + 2 * s, bw, bh);
    ctx.fillStyle = T.stone;
    ctx.fillRect(bx, by, bw, bh - 2 * s);
    // moss cap
    ctx.fillStyle = T.mossCap;
    ctx.fillRect(bx + 1, by, bw * (0.45 + rnd() * 0.3), 2.4 * s);
  }
  // tiny brass edge glint on some ruins
  if (rnd() > 0.55) {
    ctx.fillStyle = T.brass;
    ctx.fillRect(-2 * s, -12 * s, 4 * s, 2.4 * s);
  }
  ctx.restore();
}

// Brass tide-gate: two pylons with an arch lintel, verdigris bands, coral lamps.
function drawTideGate(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const span = 92;
  // Ground shadow
  ctx.fillStyle = 'rgba(8,18,15,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 14, span + 26, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  // Lintel beam
  const beam = ctx.createLinearGradient(0, -34, 0, -12);
  beam.addColorStop(0, T.brassBright);
  beam.addColorStop(0.5, T.brass);
  beam.addColorStop(1, '#8E682A');
  ctx.fillStyle = beam;
  ctx.strokeStyle = T.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-span, -30, span * 2, 16, 6);
  ctx.fill();
  ctx.stroke();
  // Verdigris trim on the lintel
  ctx.fillStyle = T.verdigris;
  ctx.fillRect(-span + 10, -18, span * 2 - 20, 4);
  // Pylons
  for (const side of [-1, 1]) {
    const px = side * span;
    const g = ctx.createLinearGradient(px - 16, 0, px + 16, 0);
    g.addColorStop(0, '#8E682A');
    g.addColorStop(0.45, T.brassBright);
    g.addColorStop(1, T.brass);
    ctx.fillStyle = g;
    ctx.strokeStyle = T.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(px - 15, -34, 30, 62, 6);
    ctx.fill();
    ctx.stroke();
    // verdigris band
    ctx.fillStyle = T.verdigris;
    ctx.fillRect(px - 12, 2, 24, 7);
    // brass cap
    ctx.fillStyle = T.brassBright;
    ctx.beginPath();
    ctx.moveTo(px - 19, -34);
    ctx.lineTo(px, -50);
    ctx.lineTo(px + 19, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // coral lamp
    ctx.save();
    ctx.shadowColor = T.coral;
    ctx.shadowBlur = 14;
    ctx.fillStyle = T.coral;
    ctx.beginPath();
    ctx.arc(px, -44, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(px, -44, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD2B8';
    ctx.fill();
  }
  // Hanging coral centre charm
  ctx.strokeStyle = T.brass;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(0, -2);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = T.coral;
  ctx.shadowBlur = 10;
  ctx.fillStyle = T.coral;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(8, -2);
  ctx.lineTo(0, -8);
  ctx.lineTo(-8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// -----------------------------------------------------------------------------
// Ashen Vale: ember cracks + ash
// -----------------------------------------------------------------------------

function drawEmberCracks(ctx: CanvasRenderingContext2D, cx: number, cy: number, rnd: () => number): void {
  // Warm ground halo in the centre
  halo(ctx, cx, cy, 560, 'rgba(224,106,44,0.13)');
  halo(ctx, cx, cy, 300, 'rgba(255,179,92,0.10)');
  const draws: Array<{ pts: number[][]; w: number }> = [];
  const makeCrack = (x: number, y: number, ang: number, len: number, width: number, depth: number): void => {
    const pts: number[][] = [[x, y]];
    const steps = 5 + Math.floor(rnd() * 4);
    let a = ang;
    let px = x;
    let py = y;
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 0.75;
      const step = (len / steps) * (0.7 + rnd() * 0.6);
      px += Math.cos(a) * step;
      py += Math.sin(a) * step;
      pts.push([px, py]);
      if (depth > 0 && rnd() > 0.55) {
        makeCrack(px, py, a + (rnd() > 0.5 ? 1 : -1) * (0.6 + rnd() * 0.5), len * 0.42, width * 0.62, depth - 1);
      }
    }
    draws.push({ pts, w: width });
  };
  const arms = 9;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const startR = 58 + rnd() * 26;
    makeCrack(cx + Math.cos(a) * startR, cy + Math.sin(a) * startR, a, 190 + rnd() * 230, 1, 2);
  }
  // Draw order: dark fissure, warm glow, hot core, pale hot dashes
  for (const d of draws) {
    smoothOpen(ctx, d.pts);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20,26,22,0.85)';
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  ctx.save();
  for (const d of draws) {
    smoothOpen(ctx, d.pts);
    ctx.strokeStyle = 'rgba(224,106,44,0.4)';
    ctx.lineWidth = 11;
    ctx.stroke();
  }
  ctx.restore();
  for (const d of draws) {
    smoothOpen(ctx, d.pts);
    ctx.strokeStyle = 'rgba(255,150,70,0.85)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.setLineDash([16, 22]);
    ctx.strokeStyle = T.emberPale;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // A few embers drifting out of the cracks
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = 70 + rnd() * 360;
    const ex = cx + Math.cos(a) * rr;
    const ey = cy + Math.sin(a) * rr * 0.9;
    ctx.save();
    ctx.shadowColor = 'rgba(255,150,70,0.8)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,179,92,0.75)' : 'rgba(255,224,168,0.7)';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.4 + rnd() * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// -----------------------------------------------------------------------------
// The Riftmere: ley rift through the lakes
// -----------------------------------------------------------------------------

const RIFT_CHAIN: number[][] = [
  [740, 470],
  [840, 548],
  [966, 650],
  [1090, 738],
  [1240, 852],
  [1390, 962],
  [1600, 1100],
  [1810, 1238],
  [1960, 1348],
  [2110, 1462],
  [2234, 1550],
  [2360, 1640],
  [2460, 1730],
];

function riftStroke(ctx: CanvasRenderingContext2D, pts: number[][], col: string, w: number, blur = 0): void {
  ctx.save();
  if (blur > 0) {
    ctx.shadowColor = col;
    ctx.shadowBlur = blur;
  }
  smoothOpen(ctx, pts);
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

// Second pass drawn AFTER the lakes so the violet glow reads across the water.
function drawLeyRiftCore(ctx: CanvasRenderingContext2D): void {
  riftStroke(ctx, RIFT_CHAIN, 'rgba(155,109,255,0.20)', 34);
  riftStroke(ctx, RIFT_CHAIN, 'rgba(155,109,255,0.34)', 15);
  riftStroke(ctx, RIFT_CHAIN, 'rgba(217,198,255,0.78)', 6, 14);
  ctx.save();
  ctx.globalAlpha = 0.9;
  riftStroke(ctx, RIFT_CHAIN, '#F1EAFF', 2.2);
  ctx.restore();
}

function drawLeyRift(ctx: CanvasRenderingContext2D, rnd: () => number): void {
  // The rift follows the lake chains: top-left chain, crossing gap, bottom-right chain.
  const chain = RIFT_CHAIN;
  const stroke = (pts: number[][], col: string, w: number, blur = 0): void => {
    ctx.save();
    if (blur > 0) {
      ctx.shadowColor = col;
      ctx.shadowBlur = blur;
    }
    smoothOpen(ctx, pts);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  };
  // Soft violet bloom
  halo(ctx, 1600, 1100, 460, 'rgba(155,109,255,0.10)');
  stroke(chain, 'rgba(155,109,255,0.10)', 66);
  stroke(chain, 'rgba(155,109,255,0.22)', 34);
  stroke(chain, 'rgba(155,109,255,0.45)', 16);
  stroke(chain, 'rgba(217,198,255,0.85)', 6, 14);
  stroke(chain, '#F1EAFF', 2);
  // Jagged side crackles branching off the rift
  const branches: number[][][] = [];
  for (let i = 1; i < chain.length - 1; i++) {
    const [bx, by] = chain[i];
    for (const side of [-1, 1]) {
      if (rnd() > 0.72) continue;
      const pts: number[][] = [[bx, by]];
      let a = Math.atan2(chain[i + 1][1] - chain[i - 1][1], chain[i + 1][0] - chain[i - 1][0]) + side * (Math.PI / 2);
      let px = bx;
      let py = by;
      const steps = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < steps; k++) {
        a += (rnd() - 0.5) * 0.9;
        const step = 18 + rnd() * 34;
        px += Math.cos(a) * step;
        py += Math.sin(a) * step;
        pts.push([px, py]);
      }
      branches.push(pts);
    }
  }
  for (const b of branches) {
    stroke(b, 'rgba(155,109,255,0.35)', 7, 8);
    stroke(b, 'rgba(217,198,255,0.8)', 2.2, 6);
    const tip = b[b.length - 1];
    ctx.save();
    ctx.shadowColor = T.leyHalo;
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(241,234,255,0.9)';
    ctx.beginPath();
    ctx.arc(tip[0], tip[1], 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Ley motes rising along the rift
  for (let i = 0; i < 40; i++) {
    const idx = Math.floor(rnd() * (chain.length - 1));
    const f = rnd();
    const mx = chain[idx][0] + (chain[idx + 1][0] - chain[idx][0]) * f + (rnd() - 0.5) * 54;
    const my = chain[idx][1] + (chain[idx + 1][1] - chain[idx][1]) * f + (rnd() - 0.5) * 54;
    ctx.save();
    ctx.shadowColor = T.ley;
    ctx.shadowBlur = 9;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(217,198,255,0.85)' : 'rgba(155,109,255,0.75)';
    ctx.beginPath();
    ctx.arc(mx, my, 1.4 + rnd() * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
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

  // 1. Base ground: deep moss green with a diagonal tone shift.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (isRift) {
    bg.addColorStop(0, '#2C4B40');
    bg.addColorStop(0.35, T.moss);
    bg.addColorStop(0.7, '#2A4636');
    bg.addColorStop(1, '#223A2C');
  } else {
    bg.addColorStop(0, '#33513F');
    bg.addColorStop(0.35, T.moss);
    bg.addColorStop(0.7, '#294434');
    bg.addColorStop(1, '#1F3529');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. Large soft colour zones (moss light / dark, ash grey)
  const zoneColors = isRift
    ? [
        'rgba(58,92,68,0.30)',
        'rgba(36,60,46,0.32)',
        'rgba(31,111,120,0.12)',
        'rgba(122,117,110,0.10)',
        'rgba(58,92,68,0.22)',
        'rgba(36,60,46,0.24)',
      ]
    : [
        'rgba(122,117,110,0.20)',
        'rgba(58,92,68,0.30)',
        'rgba(36,60,46,0.30)',
        'rgba(154,160,143,0.13)',
        'rgba(58,92,68,0.20)',
        'rgba(38,58,44,0.26)',
      ];
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 230 + rnd() * 430;
    const col = zoneColors[Math.floor(rnd() * zoneColors.length)];
    halo(ctx, x, y, r, col);
  }

  // Darker low basin near the edges (storybook map vignette)
  const edgeShade = ctx.createRadialGradient(W * 0.5, H * 0.52, H * 0.3, W * 0.5, H * 0.52, W * 0.72);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(0.72, 'rgba(8,18,14,0.24)');
  edgeShade.addColorStop(1, 'rgba(6,14,11,0.58)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, W, H);

  // 3. Topographic hills (contour line sets, low contrast)
  const hills: [number, number, number, number][] = isRift
    ? [
        [360, 300, 240, 170],
        [2840, 1900, 250, 180],
        [2300, 760, 200, 150],
        [880, 1500, 210, 160],
        [1780, 1620, 230, 160],
        [1460, 250, 210, 150],
        [1640, 1960, 200, 140],
        [760, 480, 180, 140],
      ]
    : [
        [430, 280, 230, 170],
        [2700, 1840, 260, 190],
        [2230, 640, 190, 150],
        [900, 1250, 200, 160],
        [1700, 1480, 220, 160],
        [1050, 450, 170, 140],
        [2450, 1500, 180, 130],
        [1620, 330, 210, 150],
      ];
  for (const [hx, hy, rx, ry] of hills) {
    for (let ring = 4; ring >= 1; ring--) {
      const s = ring / 4;
      const pts = blobPoints(hx, hy, rx * s, ry * s, mulberry32(hx * 13 + hy + ring * 31), 11, 0.16);
      smoothClosed(ctx, pts);
      ctx.fillStyle = ring === 4 ? 'rgba(36,60,46,0.22)' : ring === 2 ? 'rgba(58,92,68,0.14)' : 'rgba(0,0,0,0)';
      ctx.fill();
      ctx.strokeStyle = ring === 4 ? 'rgba(216,239,230,0.07)' : 'rgba(216,239,230,0.045)';
      ctx.lineWidth = ring === 4 ? 2.6 : 1.8;
      ctx.stroke();
    }
  }

  // 4. Ground wash: ash drift (Ashen Vale) / wide shallow (Riftmere).
  const washPts: number[][] = [
    [-80, 120],
    [360, 420],
    [760, 690],
    [1210, 960],
    [1650, 1165],
    [2110, 1290],
    [2620, 1570],
    [3280, 1900],
  ];
  const strokeWash = (offset: number, width: number, color: string, dash: number[] = []): void => {
    const pts = washPts.map(([x, y], i) => {
      const a = washPts[Math.max(0, i - 1)];
      const b = washPts[Math.min(washPts.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      return [x + (-dy / l) * offset, y + (dx / l) * offset];
    });
    smoothOpen(ctx, pts);
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
  };
  if (isRift) {
    strokeWash(0, 170, 'rgba(63,163,160,0.12)');
    strokeWash(0, 104, 'rgba(63,163,160,0.08)');
    strokeWash(0, 52, 'rgba(216,239,230,0.05)');
    strokeWash(0, 4, 'rgba(216,239,230,0.09)', [34, 28]);
  } else {
    strokeWash(0, 190, 'rgba(122,117,110,0.34)');
    strokeWash(0, 130, 'rgba(154,160,143,0.26)');
    strokeWash(0, 70, 'rgba(180,178,160,0.16)');
    strokeWash(-47, 3, 'rgba(216,213,200,0.12)');
    strokeWash(46, 2.5, 'rgba(216,213,200,0.09)');
    strokeWash(0, 4, 'rgba(235,232,214,0.11)', [34, 28]);
    strokeWash(-21, 2, 'rgba(20,34,26,0.22)');
    strokeWash(22, 2.5, 'rgba(20,34,26,0.2)');
  }

  // Wash pebbles
  for (let i = 0; i < 240; i++) {
    const idx = Math.floor(rnd() * (washPts.length - 1));
    const f = rnd();
    const x = washPts[idx][0] + (washPts[idx + 1][0] - washPts[idx][0]) * f + (rnd() - 0.5) * 115;
    const y = washPts[idx][1] + (washPts[idx + 1][1] - washPts[idx][1]) * f + (rnd() - 0.5) * 115;
    const r = 1.5 + rnd() * 4;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r, rnd() * 3, 0, Math.PI * 2);
    ctx.fillStyle = rnd() > 0.45 ? 'rgba(180,178,160,0.15)' : 'rgba(14,26,20,0.25)';
    ctx.fill();
  }

  // 5. Worn trails (stone/sand, low contrast)
  const drawTrail = (pts: number[][], width: number, alpha: number): void => {
    smoothOpen(ctx, pts);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isRift ? `rgba(170,170,140,${alpha})` : `rgba(196,178,140,${alpha})`;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([28, 22]);
    ctx.strokeStyle = `rgba(226,214,180,${alpha * 0.8})`;
    ctx.lineWidth = Math.max(2, width * 0.16);
    ctx.stroke();
    ctx.setLineDash([5, 15]);
    ctx.strokeStyle = 'rgba(14,26,20,0.26)';
    ctx.lineWidth = Math.max(3, width * 0.2);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  const mainTrail: number[][] = [
    [505, 1750],
    [760, 1510],
    [1040, 1300],
    [1320, 1170],
    [1600, 1110],
    [1880, 950],
    [2140, 760],
    [2440, 610],
    [2695, 450],
  ];
  if (!isRift) {
    drawTrail(mainTrail, 36, 0.075);
    drawTrail(mirrorPts(mainTrail), 36, 0.075);
  }

  const flankA: number[][] = [
    [650, 1600],
    [850, 1360],
    [1020, 1150],
    [1160, 920],
    [1250, 720],
    [1180, 520],
    [1320, 440],
  ];
  if (!isRift) {
    drawTrail(flankA, 24, 0.06);
    drawTrail(mirrorPts(flankA), 24, 0.06);
  }

  const flankB: number[][] = [
    [760, 1780],
    [980, 1700],
    [1210, 1580],
    [1420, 1360],
    [1600, 1230],
  ];
  if (!isRift) {
    drawTrail(flankB, 22, 0.055);
    drawTrail(mirrorPts(flankB), 22, 0.055);
  }

  const flankC: number[][] = [
    [420, 1560],
    [370, 1350],
    [520, 1210],
    [760, 1080],
    [900, 1220],
  ];
  if (!isRift) {
    drawTrail(flankC, 20, 0.05);
    drawTrail(mirrorPts(flankC), 20, 0.05);
  } else {
    // Riftmere: worn lanes through the cliff chokepoints beside the water.
    const northLane: number[][] = [
      [520, 1735],
      [370, 1380],
      [560, 1030],
      [640, 760],
      [880, 560],
      [1240, 200],
      [1680, 170],
      [2100, 240],
      [2460, 430],
      [2690, 450],
    ];
    drawTrail(northLane, 30, 0.08);
    drawTrail(mirrorPts(northLane), 30, 0.08);
    const westLane: number[][] = [
      [700, 1980],
      [940, 1600],
      [1140, 1340],
      [1320, 1290],
      [1440, 1430],
      [1600, 1660],
      [1900, 1830],
      [2250, 1630],
      [2480, 1520],
    ];
    drawTrail(westLane, 24, 0.07);
    drawTrail(mirrorPts(westLane), 24, 0.07);
    const rimLane: number[][] = [
      [900, 1580],
      [980, 1220],
      [1060, 900],
      [940, 620],
      [800, 360],
    ];
    drawTrail(rimLane, 18, 0.06);
    drawTrail(mirrorPts(rimLane), 18, 0.06);
    // The central crossing over the ley rift: stone causeway.
    drawTrail([[1440, 950], [1600, 1100], [1760, 1250]], 44, 0.09);
  }

  // 6. Craters / shallow pits
  const craters: [number, number, number][] = isRift
    ? [
        [250, 1250, 52],
        [1010, 270, 42],
        [2250, 1940, 48],
        [2900, 1050, 50],
        [1220, 1760, 44],
        [1980, 480, 40],
        [2860, 1800, 38],
        [700, 1240, 36],
      ]
    : [
        [350, 880, 58],
        [1500, 760, 44],
        [1840, 1500, 62],
        [2860, 1200, 50],
        [620, 300, 46],
        [2460, 1960, 54],
        [1120, 2020, 40],
        [2130, 980, 36],
      ];
  for (const [cx, cy, cr] of craters) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.72);
    ctx.beginPath();
    ctx.arc(2, 4, cr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,20,16,0.26)';
    ctx.fill();
    const g = ctx.createRadialGradient(-cr * 0.3, -cr * 0.3, 2, 0, 0, cr);
    g.addColorStop(0, 'rgba(122,117,110,0.2)');
    g.addColorStop(0.7, 'rgba(24,42,32,0.34)');
    g.addColorStop(1, 'rgba(14,26,20,0.5)');
    ctx.beginPath();
    ctx.arc(-4, -3, cr * 0.86, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, cr, 0.3, Math.PI * 1.45);
    ctx.strokeStyle = 'rgba(216,239,230,0.09)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // 7. Spawn pads + faint zone halos around bases and nodes
  halo(ctx, map.playerBase.x, map.playerBase.y, 360, 'rgba(46,163,107,0.12)');
  halo(ctx, map.enemyBase.x, map.enemyBase.y, 360, 'rgba(201,59,42,0.10)');
  for (const base of [map.playerBase, map.enemyBase]) {
    // Ruined stone pad ring marks the start point
    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.beginPath();
    ctx.arc(0, 0, 132, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(201,151,63,0.22)';
    ctx.lineWidth = 6;
    ctx.setLineDash([26, 20]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(0, 0, 146, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(138,133,120,0.2)';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();
  }
  for (const n of map.nodes) {
    if (n.type === 'mass') halo(ctx, n.x, n.y, n.richness > 1 ? 150 : 112, 'rgba(232,184,75,0.08)');
    else halo(ctx, n.x, n.y, 108, 'rgba(111,216,210,0.08)');
  }

  // 8. Ground speckle, grit and micro-cracks
  ctx.save();
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const size = 0.8 + rnd() * 2.4;
    const light = rnd() > 0.52;
    ctx.globalAlpha = 0.03 + rnd() * 0.07;
    ctx.fillStyle = light ? '#D8EFE6' : '#0C1813';
    if (rnd() > 0.7) {
      ctx.beginPath();
      ctx.ellipse(x, y, size * 2.2, size * 0.75, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, size, size);
    }
  }
  ctx.restore();

  // Larger pebble clusters + scrub tufts (moss green, never amber here)
  for (let i = 0; i < 84; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const isTuft = rnd() > 0.45;
    if (isTuft) {
      const col = rnd() > 0.5 ? 'rgba(78,122,74,0.34)' : 'rgba(122,117,110,0.26)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k - 2) * 0.38 + (rnd() - 0.5) * 0.2;
        const len = 8 + rnd() * 10;
        ctx.beginPath();
        ctx.moveTo(x + (k - 2) * 2, y);
        ctx.quadraticCurveTo(x + (k - 2) * 2 + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5, x + (k - 2) * 2 + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    } else {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(x + (rnd() - 0.5) * 18, y + (rnd() - 0.5) * 12, 2 + rnd() * 4, 1.5 + rnd() * 2.5, rnd() * 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(138,133,120,0.26)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(14,26,20,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // 9. Map-specific centrepiece
  if (isRift) {
    drawLeyRift(ctx, rnd);
  } else {
    drawEmberCracks(ctx, 1600, 1100, rnd);
  }

  // 10. Tactical grid + map coordinates (brass/cream, very low alpha)
  ctx.save();
  ctx.strokeStyle = 'rgba(201,151,63,0.06)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= W; x += 400) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 400) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(242,234,216,0.2)';
  ctx.font = '700 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 6; gy++) {
      const label = `${String.fromCharCode(65 + gx)}-${gy + 1}`;
      ctx.fillText(label, gx * 400 + 16, gy * 400 + 12);
      ctx.strokeStyle = 'rgba(201,151,63,0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx * 400 - 7, gy * 400);
      ctx.lineTo(gx * 400 + 7, gy * 400);
      ctx.moveTo(gx * 400, gy * 400 - 7);
      ctx.lineTo(gx * 400, gy * 400 + 7);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 11. Obstacles: water bodies (Riftmere lakes), cliffs, rocks.
  const waters = map.obstacles.filter((ob) => ob.type === 'water');
  for (const ob of waters) drawWaterBank(ctx, ob.x, ob.y, ob.radius);
  for (const ob of waters) drawWaterBody(ctx, ob.x, ob.y, ob.radius);
  for (const ob of waters) drawWaterDetails(ctx, ob.x, ob.y, ob.radius, ob.seed);
  for (const ob of map.obstacles) {
    if (ob.type === 'water') continue;
    if (ob.type === 'cliff') drawCliff(ctx, ob.x, ob.y, ob.radius, ob.sides, ob.seed);
    else drawObstacle(ctx, ob.x, ob.y, ob.radius, ob.sides, ob.seed);
  }

  if (isRift) drawLeyRiftCore(ctx);

  // 12. Props: dead white trees + ruin stones. Skip spots near nodes or spawn pads.
  const clearSpot = (x: number, y: number, pad: number): boolean => {
    if (x < 70 || y < 70 || x > W - 70 || y > H - 70) return false;
    if (distToNodes(map, x, y) < pad) return false;
    if (Math.hypot(x - map.playerBase.x, y - map.playerBase.y) < 210) return false;
    if (Math.hypot(x - map.enemyBase.x, y - map.enemyBase.y) < 210) return false;
    for (const ob of map.obstacles) {
      if (Math.hypot(x - ob.x, y - ob.y) < ob.radius * 1.35 + 16) return false;
    }
    return true;
  };
  if (!isRift) {
    // Dead white trees, denser toward flanks, kept off the central ember field.
    let placed = 0;
    for (let i = 0; i < 220 && placed < 54; i++) {
      const x = 90 + rnd() * (W - 180);
      const y = 90 + rnd() * (H - 180);
      if (!clearSpot(x, y, 26)) continue;
      if (Math.hypot(x - 1600, y - 1100) < 300) continue;
      drawDeadTree(ctx, x, y, 0.85 + rnd() * 0.55, rnd);
      placed++;
    }
    // Ruin stones
    let ruins = 0;
    for (let i = 0; i < 120 && ruins < 26; i++) {
      const x = 100 + rnd() * (W - 200);
      const y = 100 + rnd() * (H - 200);
      if (!clearSpot(x, y, 34)) continue;
      drawRuinStone(ctx, x, y, 0.9 + rnd() * 0.5, rnd);
      ruins++;
    }
  } else {
    // Riftmere: fewer pale reeds/trees, more ruin stones near the lanes.
    let placed = 0;
    for (let i = 0; i < 140 && placed < 20; i++) {
      const x = 90 + rnd() * (W - 180);
      const y = 90 + rnd() * (H - 180);
      if (!clearSpot(x, y, 30)) continue;
      if (Math.hypot(x - 1600, y - 1100) < 280) continue;
      drawDeadTree(ctx, x, y, 0.75 + rnd() * 0.35, rnd);
      placed++;
    }
    let ruins = 0;
    for (let i = 0; i < 120 && ruins < 22; i++) {
      const x = 100 + rnd() * (W - 200);
      const y = 100 + rnd() * (H - 200);
      if (!clearSpot(x, y, 36)) continue;
      drawRuinStone(ctx, x, y, 0.9 + rnd() * 0.5, rnd);
      ruins++;
    }
    // Brass tide-gates at the two central chokepoint cliffs.
    const gateCliffs: Obstacle[] = map.obstacles
      .filter((ob) => ob.type === 'cliff' && ob.radius <= 70)
      .sort((a, b) => Math.hypot(a.x - 1600, a.y - 1100) - Math.hypot(b.x - 1600, b.y - 1100));
    const seen: number[][] = [];
    for (const c of gateCliffs) {
      if (seen.some(([gx, gy]) => Math.hypot(gx - c.x, gy - c.y) < 260)) continue;
      seen.push([c.x, c.y]);
      if (seen.length > 2) break;
      drawTideGate(ctx, c.x, c.y, -0.86);
    }
  }

  // Glowing accents: ash-lichen (Vale) / tiny ley glints (Riftmere). Violet only in Riftmere.
  for (let i = 0; i < 18; i++) {
    const x = 140 + rnd() * (W - 280);
    const y = 140 + rnd() * (H - 280);
    if (distToNodes(map, x, y) < 40) continue;
    const n = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const px = x + (rnd() - 0.5) * 30;
      const py = y + (rnd() - 0.5) * 24;
      ctx.save();
      if (isRift) {
        ctx.shadowColor = 'rgba(155,109,255,0.6)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = 'rgba(217,198,255,0.5)';
      } else {
        ctx.shadowColor = 'rgba(255,179,92,0.5)';
        ctx.shadowBlur = 7;
        ctx.fillStyle = 'rgba(255,196,120,0.32)';
      }
      ctx.beginPath();
      ctx.arc(px, py, 1.3 + rnd() * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 13. Map border rim and brass corner brackets
  const rim = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, c0: string, c1: string): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  rim(0, 0, 0, 96, 0, 0, W, 96, 'rgba(6,14,11,0.72)', 'rgba(6,14,11,0)');
  rim(0, H, 0, H - 96, 0, H - 96, W, 96, 'rgba(6,14,11,0.72)', 'rgba(6,14,11,0)');
  rim(0, 0, 96, 0, 0, 0, 96, H, 'rgba(6,14,11,0.72)', 'rgba(6,14,11,0)');
  rim(W, 0, W - 96, 0, W - 96, 0, 96, H, 'rgba(6,14,11,0.72)', 'rgba(6,14,11,0)');
  ctx.strokeStyle = 'rgba(201,151,63,0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = 'rgba(235,192,106,0.7)';
  ctx.lineWidth = 6;
  const b = 44;
  const corner = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.beginPath();
    ctx.moveTo(cx + sx * b, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * b);
    ctx.stroke();
  };
  corner(34, 34, 1, 1);
  corner(W - 34, 34, -1, 1);
  corner(34, H - 34, 1, -1);
  corner(W - 34, H - 34, -1, -1);

  return canvas;
}
