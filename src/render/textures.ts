import { Texture } from 'pixi.js';
import type { BuildingKind, MapData, Team, UnitKind } from '../game/types';
import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';

export interface SpriteTexture {
  texture: Texture;
  width: number;
  height: number;
}

export interface TextureBank {
  mapId: string;
  terrain: Texture;
  terrainCanvas: HTMLCanvasElement;
  shadow: Texture;
  nodes: { mass: SpriteTexture; massRich: SpriteTexture; vent: SpriteTexture };
  units: Record<string, SpriteTexture>;
  buildings: Record<string, SpriteTexture>;
}

export const NODE_SIZES = { mass: 112, massRich: 124, vent: 100 };
export const UNIT_VISUAL_SIZE: Record<UnitKind, number> = {
  scout: 56,
  raider: 60,
  tank: 64,
  rocket: 64,
  heavy: 96,
  artillery: 86,
  builder: 60,
  airscout: 66,
  swarm: 44,
  missile: 74,
  siege: 108,
  commander: 104,
};
export const BUILDING_VISUAL_SIZE: Record<BuildingKind, number> = {
  extractor: 96,
  extractor2: 110,
  generator: 92,
  energyStorage: 86,
  massStorage: 88,
  factory: 156,
  radar: 100,
  repair: 92,
  turret: 88,
  pdd: 82,
};
export const COMMANDER_TURRET_PIVOT = { x: 4, y: 14 };

const P = {
  ink: '#050f14',
  ink2: '#0a1a20',
  metalDeep: '#0c2028',
  metalDark: '#14313a',
  metal: '#1c404a',
  metalMid: '#28525d',
  metalLight: '#3a6873',
  metalHi: '#6d969d',
  pale: '#d9efeb',
  white: '#f2fbf9',
  yellow: '#ffd166',
  amber: '#ffc35c',
  amberLight: '#ffe6ad',
  amberDeep: '#a85d1e',
  cyan: '#64dcff',
  cyanLight: '#d2f7ff',
  cyanDeep: '#17617d',
  redGlow: '#ff8a70',
  greenGlow: '#7af0b5',
};

const TEAM_ART: Record<Team, { main: string; bright: string; dark: string; deep: string }> = {
  0: { main: '#24d6b3', bright: '#93ffe2', dark: '#0e7168', deep: '#0a4c48' },
  1: { main: '#ff604c', bright: '#ffb4a3', dark: '#8f2d26', deep: '#5d1d19' },
};

// -----------------------------------------------------------------------------
// Low level canvas helpers
// -----------------------------------------------------------------------------

function makeTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): SpriteTexture {
  const px = Math.max(64, Math.round(size * 2));
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const scale = px / size;
  ctx.scale(scale, scale);
  ctx.translate(size / 2, size / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx, size);
  return { texture: Texture.from(canvas), width: size, height: size };
}

function poly(ctx: CanvasRenderingContext2D, pts: number[][]): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function fillPoly(
  ctx: CanvasRenderingContext2D,
  pts: number[][],
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 2,
): void {
  poly(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function rrectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function fillRR(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1.8,
): void {
  rrectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient, stroke?: string, lineWidth = 1.8): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 2): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function glow(ctx: CanvasRenderingContext2D, color: string, blur: number, fn: () => void): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  fn();
  ctx.restore();
}

function linGrad(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  return g;
}

function radGrad(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  return g;
}

function regularPoly(cx: number, cy: number, radius: number, sides: number, rotation = 0): number[][] {
  const pts: number[][] = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  return pts;
}

// -----------------------------------------------------------------------------
// Units
// -----------------------------------------------------------------------------

function drawScout(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Thruster glow
  glow(ctx, t.bright, 8, () => {
    circle(ctx, -21, -5, 2.3, P.white);
    circle(ctx, -21, 5, 2.3, P.white);
  });
  // Outrigger skids
  fillRR(ctx, -16, -16, 19, 4.2, 2, P.metalDark, P.ink, 1.6);
  fillRR(ctx, -16, 11.8, 19, 4.2, 2, P.metalDark, P.ink, 1.6);
  // Hull
  const hull = linGrad(ctx, -20, -10, 16, 10, [
    [0, P.metalMid],
    [0.55, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[25, 0], [7, -9], [-11, -11.5], [-21, -6], [-21, 6], [-11, 11.5], [7, 9]],
    hull,
    P.ink,
    2.3,
  );
  // Wing armour
  fillPoly(ctx, [[13, -6], [0, -8], [-13, -7.5], [-16, -4.5], [0, -4], [13, -2]], t.dark, P.ink, 1.3);
  fillPoly(ctx, [[13, 6], [0, 8], [-13, 7.5], [-16, 4.5], [0, 4], [13, 2]], t.dark, P.ink, 1.3);
  // Main fairing
  fillPoly(ctx, [[17, 0], [2, -4.6], [-12, -4.8], [-17, 0], [-12, 4.8], [2, 4.6]], t.main, P.ink, 1.6);
  line(ctx, 11, -2.8, -9, -2.8, t.bright, 1.2);
  line(ctx, 11, 2.8, -9, 2.8, t.deep, 1.5);
  // Canopy
  ctx.beginPath();
  ctx.ellipse(5.5, 0, 6.2, 3.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Nose gun
  fillRR(ctx, 12, -1.8, 15, 3.6, 1.4, P.metalDark, P.ink, 1.4);
  fillRR(ctx, 24, -2.6, 3.2, 5.2, 1, P.metalLight, P.ink, 1.2);
  line(ctx, 14, -0.6, 23, -0.6, P.metalHi, 0.9);
  // Rear engine block
  fillRR(ctx, -23.5, -5, 5.5, 10, 2, P.metalDark, P.ink, 1.5);
  line(ctx, -21, -3, -21, 3, P.amber, 1.6);
  // Temple dots
  circle(ctx, 2, -6.8, 1, P.pale);
  circle(ctx, 2, 6.8, 1, P.pale);
}

function drawTankHull(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Tracks
  for (const side of [-1, 1]) {
    const y = side === -1 ? -19.5 : 11;
    fillRR(ctx, -25, y, 48, 8.5, 3.2, P.ink2, P.ink, 2);
    for (let x = -21; x <= 20; x += 5.5) {
      line(ctx, x, y + 1.3, x, y + 7.2, 'rgba(160,200,205,0.2)', 1.1);
    }
    line(ctx, -22, y + 2.2, 21, y + 2.2, 'rgba(255,255,255,0.07)', 1);
  }
  // Hull
  const hull = linGrad(ctx, -25, -12, 26, 12, [
    [0, P.metalMid],
    [0.45, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-25, -9.5], [-2, -13], [10, -12], [22, -7.5], [27, 0], [22, 7.5], [10, 12], [-2, 13], [-25, 9.5], [-27, 0]],
    hull,
    P.ink,
    2.5,
  );
  // Front glacis
  fillPoly(ctx, [[11, -10.5], [22, -6.8], [26, 0], [22, 6.8], [11, 10.5], [5, 0]], P.metalDark, P.ink, 1.7);
  fillPoly(ctx, [[15, -7], [21, -4.8], [24, 0], [21, 4.8], [15, 7], [11, 0]], t.dark, P.ink, 1.3);
  line(ctx, 16, -4.6, 21, -3.6, t.main, 1.3);
  line(ctx, 16, 4.6, 21, 3.6, t.main, 1.3);
  // Side armour strips
  fillRR(ctx, -20, -11.8, 22, 4.2, 1.4, t.dark, P.ink, 1.3);
  fillRR(ctx, -20, 7.6, 22, 4.2, 1.4, t.dark, P.ink, 1.3);
  line(ctx, -17, -10.1, -1, -10.1, t.main, 1.2);
  line(ctx, -17, 10.1, -1, 10.1, t.main, 1.2);
  // Engine deck
  fillRR(ctx, -25.5, -7.5, 7, 15, 2, P.metalDeep, P.ink, 1.6);
  line(ctx, -23.4, -5, -23.4, 5, P.amber, 1.5);
  line(ctx, -21.2, -4, -21.2, 4, 'rgba(255,195,92,0.45)', 1.1);
  // Panel lines + lights
  line(ctx, -4, -10, -4, 10, 'rgba(5,15,20,0.45)', 1.5);
  line(ctx, 4, -11.5, 4, 11.5, 'rgba(5,15,20,0.3)', 1.3);
  glow(ctx, P.amberLight, 4, () => {
    circle(ctx, 23, -5.7, 1.4, P.amberLight);
    circle(ctx, 23, 5.7, 1.4, P.amberLight);
  });
  circle(ctx, -10, -7, 1.1, P.metalHi);
  circle(ctx, -10, 7, 1.1, P.metalHi);
}

function drawTankTurret(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Barrel
  fillRR(ctx, 2, -3.3, 30, 6.6, 2, P.metalDark, P.ink, 2);
  line(ctx, 5, -1.5, 28, -1.5, P.metalHi, 1.1);
  fillRR(ctx, 24, -4.2, 6, 8.4, 1.6, t.dark, P.ink, 1.6);
  fillRR(ctx, 29, -5.2, 4.5, 10.4, 1.6, P.metalLight, P.ink, 1.8);
  // Body
  fillPoly(
    ctx,
    [[-12, -5], [-5, -11], [6, -10], [12, -4.5], [13, 0], [12, 4.5], [6, 10], [-5, 11], [-12, 5], [-14, 0]],
    t.dark,
    P.ink,
    2.3,
  );
  fillPoly(ctx, [[-7, -6.5], [-2, -8.5], [5, -7.5], [7, -3.5], [-5, -2.5]], t.main, undefined);
  fillPoly(ctx, [[-5, 3], [7, 2.5], [6, 6.5], [1, 8.5], [-6, 6.5]], t.deep, undefined);
  line(ctx, -8, -6.5, 3, -8.2, t.bright, 1.1);
  // Mantlet
  fillRR(ctx, 5, -6.2, 9, 12.4, 2.4, P.metal, P.ink, 1.8);
  line(ctx, 8, -5, 8, 5, P.metalHi, 1);
  // Hatch + optic
  circle(ctx, -3.5, 0, 4.6, P.metalMid, P.ink, 1.7);
  circle(ctx, -3.5, 0, 2.2, P.metalDark, undefined);
  glow(ctx, t.bright, 4, () => circle(ctx, 5.2, 0, 1.6, t.bright));
  circle(ctx, -10.5, -3.5, 1.1, P.metalHi);
  circle(ctx, -10.5, 3.5, 1.1, P.metalHi);
}

function drawRocketUnit(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Wheels
  for (const x of [-19, -1, 17]) {
    for (const y of [-14.5, 14.5]) {
      circle(ctx, x, y, 4.7, P.ink2, P.ink, 1.6);
      circle(ctx, x, y, 2.1, P.metalMid, undefined);
    }
  }
  // Chassis
  const hull = linGrad(ctx, -26, -11, 26, 11, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-25, -9.5], [6, -11.5], [21, -8.5], [28, 0], [21, 8.5], [6, 11.5], [-25, 9.5], [-28, 0]],
    hull,
    P.ink,
    2.3,
  );
  // Front cab
  fillPoly(ctx, [[15, -7], [21, -5.8], [26, 0], [21, 5.8], [15, 7], [11, 0]], t.dark, P.ink, 1.6);
  ctx.beginPath();
  ctx.ellipse(19.5, 0, 2.4, 4.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // Rear engine
  fillRR(ctx, -27, -5.5, 5, 11, 2, P.metalDeep, P.ink, 1.5);
  glow(ctx, P.amber, 5, () => {
    line(ctx, -25.4, -2.6, -25.4, 2.6, P.amberLight, 1.8);
  });
  // Rocket pod frame
  fillRR(ctx, -14, -10.5, 30, 21, 4, P.metalDeep, P.ink, 2.1);
  // Two rows of tubes
  for (const side of [-1, 1]) {
    const y = side === -1 ? -8.4 : 1.2;
    fillRR(ctx, -11.5, y, 25.5, 7.2, 2.6, P.metalDark, P.ink, 1.5);
    line(ctx, -8, y + 2.1, 9, y + 2.1, P.metalHi, 1);
    // Warhead tips peeking out
    fillPoly(ctx, [[13, y + 0.5], [20, y + 3.6], [13, y + 6.7]], t.bright, P.ink, 1.3);
    fillPoly(ctx, [[15, y + 2], [19, y + 3.6], [15, y + 5.2]], t.main, undefined);
    fillRR(ctx, 9.5, y - 0.7, 3.2, 8.6, 1.2, t.dark, P.ink, 1.2);
  }
  // Top support bands
  fillRR(ctx, -5, -12, 4.2, 24, 1.4, P.metalLight, P.ink, 1.5);
  fillRR(ctx, 6, -11.5, 3.2, 23, 1.2, P.metalLight, P.ink, 1.4);
  line(ctx, -4, -9, -4, 9, P.metalHi, 0.9);
  // Side identifiers
  fillRR(ctx, -24.5, -12.5, 12, 3.2, 1.2, t.main, P.ink, 1.2);
  fillRR(ctx, -24.5, 9.3, 12, 3.2, 1.2, t.main, P.ink, 1.2);
  // Small antenna
  line(ctx, -16, -10, -20, -16, P.metalHi, 1.2);
  circle(ctx, -20, -16, 1.2, P.amber);
}

function drawHeavyHull(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Massive tracks
  for (const side of [-1, 1]) {
    const y = side === -1 ? -29.5 : 17.5;
    fillRR(ctx, -37, y, 74, 12, 4.5, P.ink2, P.ink, 2.5);
    for (let x = -32; x <= 32; x += 6.8) {
      line(ctx, x, y + 1.6, x, y + 10.2, 'rgba(160,200,205,0.19)', 1.25);
    }
    line(ctx, -34, y + 2.8, 34, y + 2.8, 'rgba(255,255,255,0.07)', 1.2);
    // Side skirt armour
    fillRR(ctx, -26, side === -1 ? -23.5 : 15.5, 44, 7.2, 2, t.dark, P.ink, 1.8);
    line(ctx, -29, side === -1 ? -19.9 : 19.1, 16, side === -1 ? -19.9 : 19.1, t.main, 1.3);
  }
  // Hull
  const hull = linGrad(ctx, -40, -22, 40, 22, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-37, -17], [-12, -21], [16, -19], [33, -12], [42, 0], [33, 12], [16, 19], [-12, 21], [-37, 17], [-42, 0]],
    hull,
    P.ink,
    3,
  );
  // Front armour plow
  fillPoly(ctx, [[17, -18], [32, -11.5], [41, 0], [32, 11.5], [17, 18], [9, 0]], P.metalDark, P.ink, 2.2);
  fillPoly(ctx, [[21, -12.5], [31, -8], [37, 0], [31, 8], [21, 12.5], [15.5, 0]], t.dark, P.ink, 1.5);
  fillPoly(ctx, [[25, -7.5], [31, -4.5], [29, 0], [25, 0]], t.main, undefined);
  fillPoly(ctx, [[25, 7.5], [31, 4.5], [29, 0], [25, 0]], t.main, undefined);
  line(ctx, 19, -9, 28, -6.5, t.bright, 1.2);
  line(ctx, 19, 9, 28, 6.5, t.bright, 1.2);
  // Hazard ticks
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(-1 - i * 7.5, 0);
    ctx.rotate(-0.5);
    fillRR(ctx, -2, -12.5, 3.6, 6.5, 1, P.yellow, undefined);
    ctx.restore();
  }
  // Rear engine block
  fillRR(ctx, -42, -11, 9, 22, 2.5, P.metalDeep, P.ink, 2);
  glow(ctx, P.amber, 6, () => {
    line(ctx, -39, -7, -39, 7, P.amber, 2.2);
    line(ctx, -36.5, -5, -36.5, 5, 'rgba(255,225,170,0.7)', 1.3);
  });
  // Panel lines
  line(ctx, -12, -19, -12, 19, 'rgba(5,15,20,0.5)', 2);
  line(ctx, -24, -13, -24, 13, 'rgba(5,15,20,0.32)', 1.6);
  line(ctx, 3, -18, 3, 18, 'rgba(5,15,20,0.3)', 1.4);
  // Bolts & marker lights
  for (const [bx, by] of [[-31, -9], [-31, 9], [-16, -13], [-16, 13], [8, -14], [8, 14]]) {
    circle(ctx, bx, by, 1.4, P.metalHi, P.ink, 0.9);
  }
  glow(ctx, P.amberLight, 4, () => {
    circle(ctx, 34, -7.6, 1.6, P.amberLight);
    circle(ctx, 34, 7.6, 1.6, P.amberLight);
  });
}

function drawHeavyTurret(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Twin heavy barrels
  for (const y of [-10, 2]) {
    fillRR(ctx, 2, y, 39, 8, 2.6, P.metalDark, P.ink, 2.2);
    line(ctx, 6, y + 2.3, 35, y + 2.3, P.metalHi, 1.2);
    fillRR(ctx, 20, y - 1, 5, 10, 1.2, t.dark, P.ink, 1.5);
    line(ctx, 22, y + 2.2, 22, y + 6.6, t.main, 1.3);
    fillRR(ctx, 37, y - 2, 7, 12, 2, P.metalLight, P.ink, 2.2);
    line(ctx, 40.2, y + 0.5, 40.2, y + 9.5, P.metalDeep, 1.2);
  }
  // Turret body
  const body = linGrad(ctx, -22, -17, 22, 17, [
    [0, P.metalMid],
    [0.55, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-21, -8], [-11, -17], [7, -18], [19, -11], [24, -3], [24, 3], [19, 11], [7, 18], [-11, 17], [-21, 8], [-25, 0]],
    body,
    P.ink,
    2.8,
  );
  // Team armour panels
  fillPoly(ctx, [[-15, -11], [-6, -14.5], [4, -13.5], [9, -8], [-9, -6], [-17, -4]], t.main, undefined);
  fillPoly(ctx, [[-16, 9], [-5, 5.5], [9, 7], [4, 13.5], [-6, 14.5], [-15, 11]], t.dark, P.ink, 1.4);
  line(ctx, -14, -11, 3, -14, t.bright, 1.3);
  line(ctx, -12, 11.5, 3, 13.4, t.main, 1.2);
  // Front mantlet block
  fillRR(ctx, 8, -12, 11, 24, 3, P.metalDark, P.ink, 2.2);
  line(ctx, 12, -10, 12, -2, P.metalHi, 1.2);
  line(ctx, 12, 2, 12, 10, P.metalHi, 1.2);
  // Hatch and optics
  circle(ctx, -5, 0, 7.2, P.metalMid, P.ink, 2);
  circle(ctx, -5, 0, 3.6, P.metalDark, P.ink, 1.2);
  line(ctx, -10.5, -1.5, -6.5, -3, P.metalHi, 1);
  glow(ctx, t.bright, 5, () => circle(ctx, 4, 0, 2, t.bright));
  // Smoke launchers
  for (let i = -1; i <= 1; i++) {
    fillRR(ctx, -26, i * 6 - 2.2, 5.5, 4.4, 1.4, P.metalDark, P.ink, 1.2);
  }
  for (const [bx, by] of [[-12, -8], [-12, 8], [15, -9], [15, 9]]) {
    circle(ctx, bx, by, 1.2, P.metalHi, P.ink, 0.8);
  }
}

function drawCommanderHull(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Legs / feet (biped, top-down)
  for (const side of [-1, 1]) {
    const sy = side;
    // Rear leg strut
    fillPoly(
      ctx,
      [[-16, sy * 15], [-26, sy * 28], [-12, sy * 35], [-1, sy * 23]],
      P.metalDark,
      P.ink,
      2.2,
    );
    // Foot armour
    const foot = linGrad(ctx, -18, sy * 28, 20, sy * 38, [
      [0, P.metalMid],
      [0.6, P.metal],
      [1, P.metalDeep],
    ]);
    fillPoly(
      ctx,
      [[-14, sy * 27], [8, sy * 23], [22, sy * 26], [25, sy * 32], [16, sy * 38], [-8, sy * 38], [-19, sy * 34]],
      foot,
      P.ink,
      2.6,
    );
    fillPoly(
      ctx,
      [[2, sy * 26.5], [19, sy * 27.5], [22, sy * 31], [14, sy * 34.5], [2, sy * 33]],
      t.dark,
      P.ink,
      1.6,
    );
    line(ctx, 4, sy * 28.5, 18, sy * 29, t.bright, 1.3);
    // Toe claws
    line(ctx, 23, sy * 29, 30, sy * 30.5, P.metalHi, 2.4);
    line(ctx, 20, sy * 35, 26, sy * 37.5, P.metalLight, 2.2);
    // Knee joint
    circle(ctx, -4, sy * 24, 5.6, P.metalMid, P.ink, 2);
    circle(ctx, -4, sy * 24, 2.4, t.main, P.ink, 1);
  }

  // Rear reactor vents
  glow(ctx, t.main, 9, () => {
    fillRR(ctx, -35, -8, 6, 6, 2, t.bright, P.ink, 1.4);
    fillRR(ctx, -35, 2, 6, 6, 2, t.bright, P.ink, 1.4);
  });

  // Torso
  const torso = linGrad(ctx, -30, -20, 26, 20, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-24, -13], [-6, -20], [15, -20], [27, -10], [31, 0], [27, 10], [15, 20], [-6, 20], [-24, 13], [-31, 0]],
    torso,
    P.ink,
    3,
  );

  // Shoulder/back armour (top)
  fillPoly(ctx, [[-21, -11], [-8, -16], [5, -16], [10, -10], [-6, -7], [-22, -5]], t.dark, P.ink, 1.8);
  line(ctx, -18, -11.5, 2, -15.5, t.main, 1.5);
  line(ctx, -19, -8.5, -3, -11, 'rgba(5,15,20,0.4)', 1.2);

  // Front chest chevron
  fillPoly(ctx, [[15, -10], [25, -6], [28, 0], [25, 6], [15, 10], [21, 0]], t.dark, P.ink, 1.8);
  fillPoly(ctx, [[19, -5], [24, -2.5], [24, 2.5], [19, 5], [22, 0]], t.main, undefined);
  line(ctx, 18, -7.3, 24, -4.5, t.bright, 1.1);
  line(ctx, 18, 7.3, 24, 4.5, t.bright, 1.1);

  // Reactor housing
  const coreHousing = regularPoly(-5, 0, 15.5, 6, Math.PI / 6);
  fillPoly(ctx, coreHousing, P.ink2, t.dark, 3.2);
  const coreInner = regularPoly(-5, 0, 11.5, 6, Math.PI / 6);
  fillPoly(ctx, coreInner, '#041017', P.ink, 1.5);
  // Spokes
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
    line(ctx, -5 + Math.cos(a) * 6, Math.sin(a) * 6, -5 + Math.cos(a) * 11.5, Math.sin(a) * 11.5, P.metalLight, 1.6);
  }
  // Glowing reactor core
  glow(ctx, t.main, 14, () => {
    circle(ctx, -5, 0, 7.2, t.main, P.ink, 1.6);
  });
  glow(ctx, t.bright, 10, () => {
    circle(ctx, -5, 0, 4.2, t.bright, undefined);
  });
  circle(ctx, -6.2, -1.4, 1.9, P.white, undefined);
  line(ctx, -5, -7.2, -5, -5, t.bright, 1.2);
  line(ctx, -5, 5, -5, 7.2, t.bright, 1.2);

  // Right shoulder socket (weapon arm pivots at local (4, 14))
  circle(ctx, 4, 14, 14, P.metalDeep, P.ink, 2.4);
  circle(ctx, 4, 14, 10.5, P.metal, t.dark, 2.6);
  circle(ctx, 4, 14, 5.4, P.ink2, P.ink, 1.6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    circle(ctx, 4 + Math.cos(a) * 8, 14 + Math.sin(a) * 8, 1.1, P.metalHi, undefined);
  }

  // Left construction arm (emitter at front-left)
  fillPoly(ctx, [[-6, -17], [16, -21], [23, -27], [28, -22], [16, -14], [-4, -10]], P.metalDark, P.ink, 2.1);
  line(ctx, 0, -16, 19, -20, P.metalHi, 1.4);
  fillPoly(ctx, [[23, -28], [34, -26], [43, -20], [43, -14], [36, -12], [27, -19]], P.metalDark, P.ink, 2.1);
  line(ctx, 29, -25, 40, -19, P.metalHi, 1.5);
  fillPoly(ctx, [[35, -23], [40, -22], [42, -14], [37, -13], [32, -18]], t.dark, P.ink, 1.8);
  circle(ctx, 25.5, -23.5, 5.8, P.metalMid, P.ink, 2);
  circle(ctx, 25.5, -23.5, 2.3, t.main, P.ink, 1.1);
  // Builder emitter glow
  glow(ctx, P.amber, 12, () => {
    fillPoly(ctx, [[41, -21], [48, -19], [48, -14], [42, -13], [39, -17]], P.amberLight, P.ink, 1.6);
  });
  line(ctx, 42, -18.5, 46.5, -17.5, P.white, 1.2);

  // Rivets & lights
  for (const [bx, by] of [[-18, 6], [-18, 10], [11, -9], [11, 9], [-12, 16], [-12, -16]]) {
    circle(ctx, bx, by, 1.2, P.metalHi, P.ink, 0.8);
  }
  // Sensor mast
  line(ctx, -26, -6, -33, -15, P.metalHi, 2);
  glow(ctx, t.bright, 6, () => circle(ctx, -33, -15, 2.3, t.bright, P.ink, 1.1));
}

function drawCommanderTurret(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Ammo feed / rear housing
  fillRR(ctx, -14, -8, 13, 16, 3, P.metalDark, P.ink, 2.2);
  line(ctx, -10, -5, -10, 5, P.metalHi, 1.2);
  glow(ctx, P.amber, 4, () => circle(ctx, -11, 0, 2.1, P.amber, P.ink, 1.1));
  // Main cannon barrel
  fillRR(ctx, 18, -4.5, 29, 9, 3, P.metalDark, P.ink, 2.4);
  line(ctx, 22, -2.2, 42, -2.2, P.metalHi, 1.4);
  fillRR(ctx, 22, -5.4, 6, 10.8, 1.5, t.dark, P.ink, 1.6);
  line(ctx, 24, -3, 24, 3, t.main, 1.4);
  fillRR(ctx, 42, -6.5, 7, 13, 2.2, P.metalLight, P.ink, 2.2);
  line(ctx, 45.5, -5, 45.5, 5, P.metalDeep, 1.5);
  // Weapon housing
  const housing = linGrad(ctx, -10, -10, 24, 10, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-9, -7], [0, -10.5], [14, -9.5], [22, -5], [24, 0], [22, 5], [14, 9.5], [0, 10.5], [-9, 7], [-12, 0]],
    housing,
    P.ink,
    2.5,
  );
  fillPoly(ctx, [[-6, -6.5], [3, -8.5], [12, -7.5], [16, -3.5], [-4, -2.5]], t.main, undefined);
  fillPoly(ctx, [[-4, 3], [16, 2.5], [12, 7.5], [3, 8.5], [-6, 6.5]], t.dark, P.ink, 1.2);
  line(ctx, -3, -6.5, 10, -8, t.bright, 1.2);
  // Pivot mount
  circle(ctx, 0, 0, 9.6, P.metalDark, P.ink, 2.4);
  circle(ctx, 0, 0, 6.2, t.dark, P.ink, 1.8);
  circle(ctx, 0, 0, 2.6, P.metalHi, P.ink, 1.1);
  // Optic
  glow(ctx, t.bright, 6, () => circle(ctx, 12, 0, 2.2, t.bright, P.ink, 1.1));
  // Secondary targeter
  fillRR(ctx, 4, -11, 9, 3.4, 1.2, P.metalLight, P.ink, 1.3);
}

function drawRaider(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Four heavy wheels
  for (const [wx, wy] of [[-16, -14], [-16, 14], [13, -15], [13, 15]]) {
    fillRR(ctx, wx - 6.5, wy - 4.8, 13, 9.6, 3, P.ink2, P.ink, 1.9);
    circle(ctx, wx, wy, 2.3, P.metalMid, P.ink, 1);
  }
  // Rear wing
  fillRR(ctx, -26, -12, 5.2, 24, 2, P.metalDark, P.ink, 1.9);
  line(ctx, -23.6, -8, -23.6, 8, t.main, 1.7);
  // Wedge hull
  const hull = linGrad(ctx, -24, -13, 27, 13, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-22, -9], [2, -13], [17, -9], [27, 0], [17, 9], [2, 13], [-22, 9], [-27, 0]], hull, P.ink, 2.4);
  // Team nose wedge
  fillPoly(ctx, [[8, -10], [18, -7], [25, 0], [18, 7], [8, 10], [1, 0]], t.dark, P.ink, 1.6);
  line(ctx, 10, -7, 19, -4.8, t.main, 1.3);
  line(ctx, 10, 7, 19, 4.8, t.main, 1.3);
  // Side armour pods
  fillRR(ctx, -12, -15, 17, 4.2, 1.5, t.main, P.ink, 1.3);
  fillRR(ctx, -12, 10.8, 17, 4.2, 1.5, t.main, P.ink, 1.3);
  // Twin nose guns
  fillRR(ctx, 17, -7.6, 13, 3.4, 1.4, P.metalDark, P.ink, 1.5);
  fillRR(ctx, 17, 4.2, 13, 3.4, 1.4, P.metalDark, P.ink, 1.5);
  line(ctx, 20, -5.9, 28, -5.9, P.metalHi, 1);
  line(ctx, 20, 5.9, 28, 5.9, P.metalHi, 1);
  fillRR(ctx, 27, -8.6, 2.6, 5.4, 1, P.metalLight, P.ink, 1.1);
  fillRR(ctx, 27, 3.2, 2.6, 5.4, 1, P.metalLight, P.ink, 1.1);
  // Canopy
  ctx.beginPath();
  ctx.ellipse(5, 0, 6, 3.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Engine glow
  glow(ctx, P.amber, 6, () => {
    line(ctx, -24.5, -5, -24.5, 5, P.amber, 2.2);
    line(ctx, -22.8, -3.6, -22.8, 3.6, P.amberLight, 1.2);
  });
  // Antenna
  line(ctx, -18, -9, -24, -14, P.metalHi, 1.2);
  circle(ctx, -24, -14, 1.2, P.amber);
}

function drawArtillery(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Six wheels
  for (const wx of [-23, -7, 9]) {
    for (const wy of [-21, 21]) {
      fillRR(ctx, wx - 7, wy - 4.4, 14, 8.8, 2.8, P.ink2, P.ink, 1.9);
      circle(ctx, wx, wy, 2.1, P.metalMid, P.ink, 1);
    }
  }
  // Rear recoil spades
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [[-34, sy * 13], [-43, sy * 17], [-42, sy * 8], [-34, sy * 7]], P.metalDark, P.ink, 2);
    line(ctx, -38, sy * 13, -41, sy * 13, t.main, 1.4);
  }
  // Long chassis
  const hull = linGrad(ctx, -36, -16, 30, 16, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-34, -13], [-12, -16], [14, -14], [25, -9], [31, 0], [25, 9], [14, 14], [-12, 16], [-34, 13], [-38, 0]], hull, P.ink, 2.5);
  // Team armour strips
  fillRR(ctx, -27, -14.6, 22, 4, 1.4, t.dark, P.ink, 1.3);
  fillRR(ctx, -27, 10.6, 22, 4, 1.4, t.dark, P.ink, 1.3);
  line(ctx, -24, -12.6, -7, -12.6, t.main, 1.2);
  line(ctx, -24, 12.6, -7, 12.6, t.main, 1.2);
  // Front cab
  fillPoly(ctx, [[14, -10], [24, -7], [29, 0], [24, 7], [14, 10], [8, 0]], t.dark, P.ink, 1.6);
  ctx.beginPath();
  ctx.ellipse(20, 0, 3, 4.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // Turntable cradle
  circle(ctx, -5, 0, 16, P.metalDark, P.ink, 2.3);
  circle(ctx, -5, 0, 11.5, t.dark, P.ink, 1.8);
  // Heavy howitzer barrel
  fillRR(ctx, 0, -5.6, 42, 11.2, 3.2, P.metalDark, P.ink, 2.4);
  line(ctx, 5, -2.8, 36, -2.8, P.metalHi, 1.3);
  fillRR(ctx, 13, -7.2, 8, 14.4, 1.6, P.metal, P.ink, 1.7);
  line(ctx, 17, -5.4, 17, 5.4, t.main, 1.5);
  fillRR(ctx, 32, -8.2, 8.6, 16.4, 2, P.metalLight, P.ink, 2);
  line(ctx, 36.2, -6.4, 36.2, 6.4, P.ink2, 1.6);
  // Breech block
  fillRR(ctx, -14, -7.2, 11, 14.4, 2.4, P.metalMid, P.ink, 1.9);
  line(ctx, -10, -4.6, -10, 4.6, P.metalHi, 1.1);
  // Sight + hatch
  circle(ctx, -5, 0, 6.2, P.metalMid, P.ink, 1.8);
  glow(ctx, t.bright, 5, () => circle(ctx, -5, -6.4, 1.6, t.bright, P.ink, 0.9));
  // Hazard ticks
  for (let i = 0; i < 3; i++) {
    fillRR(ctx, 22 - i * 7, 11.4, 4, 2.6, 0.8, P.yellow, undefined);
  }
}

function drawBuilder(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Tracks
  for (const side of [-1, 1]) {
    const y = side === -1 ? -19 : 12;
    fillRR(ctx, -24, y, 46, 7.5, 3, P.ink2, P.ink, 2);
    for (let x = -20; x <= 19; x += 6) line(ctx, x, y + 1.3, x, y + 6.2, 'rgba(160,200,205,0.22)', 1.1);
  }
  // Chassis
  const hull = linGrad(ctx, -25, -14, 25, 14, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-23, -12], [6, -14], [19, -10], [26, 0], [19, 10], [6, 14], [-23, 12], [-27, 0]], hull, P.ink, 2.4);
  // Front cab
  fillPoly(ctx, [[11, -9], [19, -7], [24, 0], [19, 7], [11, 9], [7, 0]], t.dark, P.ink, 1.6);
  ctx.beginPath();
  ctx.ellipse(16.5, 0, 3, 4.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // Rear engine
  fillRR(ctx, -27, -6, 5, 12, 2, P.metalDeep, P.ink, 1.5);
  glow(ctx, P.amber, 5, () => line(ctx, -25.3, -3, -25.3, 3, P.amberLight, 1.8));
  // Hazard stripe on the deck
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(-12 + i * 6, 0);
    ctx.rotate(0.55);
    fillRR(ctx, -2, -7, 3.6, 6, 1, i % 2 === 0 ? P.yellow : P.ink2, P.ink, 1);
    ctx.restore();
  }
  // Crane turntable
  circle(ctx, -6, -7, 7.2, P.metalDark, P.ink, 1.9);
  circle(ctx, -6, -7, 3.4, t.main, P.ink, 1.2);
  // Folded crane arm (top side)
  fillRR(ctx, -10, -21, 27, 6, 2, P.metalLight, P.ink, 1.7);
  line(ctx, -6, -18, 12, -18, P.metalHi, 1.1);
  fillPoly(ctx, [[15, -22], [24, -19], [27, -15], [22, -13], [15, -16]], t.dark, P.ink, 1.6);
  // Claw / emitter
  glow(ctx, P.amber, 7, () => {
    fillRR(ctx, 24, -19.5, 3.4, 7, 1.2, P.amberLight, P.ink, 1.2);
  });
  fillPoly(ctx, [[21, -24], [25, -23], [23, -19], [19, -20]], P.metalMid, P.ink, 1.3);
  // Side pods
  fillRR(ctx, -20, -15.6, 14, 3.6, 1.3, t.main, P.ink, 1.3);
  fillRR(ctx, -20, 12, 14, 3.6, 1.3, t.main, P.ink, 1.3);
  // Beacon
  glow(ctx, P.amber, 6, () => circle(ctx, -14, 0, 2.2, P.amber, P.ink, 1));
}

function drawAirscout(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Rotor disc
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(100, 220, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 240, 255, 0.4)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Tail booms
  fillPoly(ctx, [[-14, -3], [-29, -10], [-27, -5], [-16, 0]], P.metalDark, P.ink, 1.7);
  fillPoly(ctx, [[-14, 3], [-29, 10], [-27, 5], [-16, 0]], P.metalDark, P.ink, 1.7);
  // Swept wings
  fillPoly(ctx, [[5, -4], [-4, -23], [-13, -23], [-8, -4]], t.dark, P.ink, 1.9);
  fillPoly(ctx, [[5, 4], [-4, 23], [-13, 23], [-8, 4]], t.dark, P.ink, 1.9);
  line(ctx, 1, -7, -6, -20, t.main, 1.3);
  line(ctx, 1, 7, -6, 20, t.main, 1.3);
  // Wing tip lights
  circle(ctx, -9, -22, 1.7, P.amber, P.ink, 0.9);
  circle(ctx, -9, 22, 1.7, P.amber, P.ink, 0.9);
  // Fuselage
  const body = linGrad(ctx, -26, -7, 28, 7, [
    [0, P.metalDeep],
    [0.6, P.metal],
    [1, P.metalMid],
  ]);
  fillPoly(ctx, [[28, 0], [14, -5.5], [-12, -6.5], [-27, -3.4], [-27, 3.4], [-12, 6.5], [14, 5.5]], body, P.ink, 2.1);
  // Team fairing
  fillPoly(ctx, [[19, 0], [10, -3.2], [-4, -3.4], [-10, 0], [-4, 3.4], [10, 3.2]], t.main, P.ink, 1.4);
  // Canopy
  ctx.beginPath();
  ctx.ellipse(9, 0, 6.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // Nose sensor
  fillRR(ctx, 22, -2, 8, 4, 1.4, P.metalDark, P.ink, 1.5);
  glow(ctx, t.bright, 6, () => circle(ctx, 28.5, 0, 1.8, t.bright, P.ink, 0.8));
  // Rear thruster
  glow(ctx, P.amber, 7, () => line(ctx, -25.5, -2.2, -25.5, 2.2, P.amberLight, 2.2));
  // Rotor blades
  ctx.save();
  ctx.rotate(0.45);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI / 2);
    fillPoly(ctx, [[-2.4, -2], [2.4, -2], [3.2, -26], [-3.2, -26]], 'rgba(225, 248, 252, 0.3)', 'rgba(5, 15, 20, 0.55)', 1.1);
  }
  ctx.restore();
  circle(ctx, 0, 0, 4.4, P.metalDark, P.ink, 1.8);
  circle(ctx, 0, 0, 1.9, t.bright, P.ink, 1);
}

// -----------------------------------------------------------------------------
// Buildings
// -----------------------------------------------------------------------------

function drawTurretBase(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -36, -36, 36, 36, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 35, 8, Math.PI / 8), base, P.ink, 3.2);
  // Outer accent segments
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 28.5, i * (Math.PI / 2) + 0.2, i * (Math.PI / 2) + Math.PI / 2 - 0.2);
    ctx.strokeStyle = i % 2 === 0 ? t.main : t.dark;
    ctx.lineWidth = 4.2;
    ctx.stroke();
  }
  // Hazard bars
  for (const [x, y] of [[-31, 0], [30, 0]]) {
    fillRR(ctx, x, y - 6, 4.2, 12, 1.4, P.yellow, P.ink, 1.3);
    line(ctx, x + 2.1, y - 4, x + 2.1, y - 2, P.ink, 1.8);
    line(ctx, x + 2.1, y + 2, x + 2.1, y + 4, P.ink, 1.8);
  }
  // Deck plating
  line(ctx, -24, -18, -10, -29, 'rgba(5,15,20,0.45)', 1.8);
  line(ctx, 24, 18, 10, 29, 'rgba(5,15,20,0.45)', 1.8);
  // Mount ring
  circle(ctx, 0, 0, 19, P.ink2, P.ink, 2.2);
  circle(ctx, 0, 0, 14.5, P.metalDark, t.dark, 2.6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    circle(ctx, Math.cos(a) * 31, Math.sin(a) * 31, 1.5, P.metalHi, P.ink, 0.9);
  }
}

function drawTurretGun(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Twin barrels
  for (const y of [-7, 1.5]) {
    fillRR(ctx, 9, y, 27, 5.2, 2, P.metalDark, P.ink, 1.9);
    line(ctx, 12, y + 1.6, 33, y + 1.6, P.metalHi, 1);
    fillRR(ctx, 33, y - 0.9, 5.5, 7, 1.6, P.metalLight, P.ink, 1.9);
    fillRR(ctx, 22, y - 0.6, 4, 6.4, 1, t.dark, P.ink, 1.2);
  }
  // Rear ammo box
  fillRR(ctx, -16, -6.5, 8, 13, 2.2, P.metalDark, P.ink, 1.9);
  line(ctx, -13.5, -4, -13.5, 4, P.metalHi, 1.1);
  // Gun housing
  const body = linGrad(ctx, -11, -10, 14, 10, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-10, -7], [-2, -10.5], [9, -9.5], [15, -4.5], [16, 0], [15, 4.5], [9, 9.5], [-2, 10.5], [-10, 7], [-12, 0]],
    body,
    P.ink,
    2.3,
  );
  fillPoly(ctx, [[-6, -6.2], [2, -8], [8, -6.8], [10, -3], [-5, -2.4]], t.main, undefined);
  fillPoly(ctx, [[-4, 3], [9, 2.5], [7, 6.8], [-2, 8], [-6, 6]], t.dark, P.ink, 1.2);
  // Pivot
  circle(ctx, 0, 0, 8.4, P.metalDark, P.ink, 2.1);
  circle(ctx, 0, 0, 4, t.dark, P.ink, 1.5);
  glow(ctx, t.bright, 5, () => circle(ctx, 7, 0, 1.8, t.bright, P.ink, 1));
  line(ctx, -3, -6, 6, -7.5, t.bright, 1.1);
}

function drawExtractor(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -38, -38, 38, 38, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 41, 8, Math.PI / 8), base, P.ink, 3.6);
  fillPoly(ctx, regularPoly(0, 0, 35, 8, Math.PI / 8), P.metalDeep, 'rgba(160,210,215,0.14)', 1.6);
  // Team edge plates
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    const x = Math.cos(a) * 30;
    const y = Math.sin(a) * 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    fillRR(ctx, -12, -5, 24, 10, 3, i % 2 === 0 ? t.dark : t.deep, P.ink, 1.7);
    line(ctx, -8, 0, 8, 0, i % 2 === 0 ? t.main : t.dark, 1.6);
    ctx.restore();
  }
  // Bolts
  for (let i = 0; i < 8; i++) {
    const a = i * (Math.PI / 4) + Math.PI / 8 + Math.PI / 4;
    circle(ctx, Math.cos(a) * 38, Math.sin(a) * 38, 1.5, P.metalHi, P.ink, 0.9);
  }
  // Pipes
  fillRR(ctx, 16, -4.5, 25, 9, 2.4, P.metalDark, P.ink, 2);
  line(ctx, 20, 0, 38, 0, P.amber, 1.9);
  glow(ctx, P.amber, 6, () => circle(ctx, 39, 0, 2.4, P.amberLight, P.ink, 1.1));
  fillRR(ctx, -40, 12, 13, 7, 2.2, P.metalDark, P.ink, 1.8);
  line(ctx, -37, 15.5, -31, 15.5, P.amber, 1.5);
  // Derrick housing
  circle(ctx, 0, 0, 26, P.ink2, P.ink, 2.5);
  circle(ctx, 0, 0, 23, P.metalDark, t.dark, 4.2);
  // Truss ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    line(ctx, Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a) * 22, Math.sin(a) * 22, P.metalLight, 2.4);
    line(ctx, Math.cos(a) * 22, Math.sin(a) * 22, Math.cos(a + Math.PI / 8) * 22, Math.sin(a + Math.PI / 8) * 22, P.metal, 2);
  }
  // Rotor blades
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * (Math.PI / 2) + 0.35);
    fillPoly(ctx, [[18, -5], [12, -8], [9, 0], [12, 8], [18, 5], [15, 0]], P.metalLight, P.ink, 1.8);
    line(ctx, 16, -4, 11.5, 0, P.metalHi, 1.1);
    ctx.restore();
  }
  // Drill core
  circle(ctx, 0, 0, 13.5, P.metalMid, P.ink, 2.3);
  circle(ctx, 0, 0, 10, P.ink2, P.ink, 1.6);
  glow(ctx, P.amber, 16, () => circle(ctx, 0, 0, 6.5, P.amber, P.ink, 1.5));
  glow(ctx, P.amberLight, 8, () => circle(ctx, -1, -1, 3.2, P.amberLight, undefined));
  circle(ctx, -2, -2, 1.5, P.white, undefined);
  // Amber crystals peeking from deck
  for (const [cx, cy, s] of [[-19, -15, 4], [17, -17, 3.2], [-20, 17, 3.2], [21, 16, 4]]) {
    fillPoly(ctx, [[cx, cy - s], [cx + s * 0.8, cy], [cx, cy + s], [cx - s * 0.8, cy]], P.amber, P.ink, 1.2);
    line(ctx, cx, cy - s * 0.6, cx, cy + s * 0.6, P.amberLight, 1);
  }
}

function drawGenerator(ctx: CanvasRenderingContext2D, team: Team, boosted: boolean): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -36, -36, 36, 36, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 39, 8, Math.PI / 8), base, P.ink, 3.5);
  // Cooling fins at corners
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    ctx.save();
    ctx.rotate(a);
    fillRR(ctx, 21, -9.5, 15, 19, 3.4, P.metalDeep, P.ink, 2);
    for (let k = 0; k < 3; k++) {
      const fx = 25 + k * 3.8;
      line(ctx, fx, -6.5, fx, 6.5, P.metalHi, 1.5);
    }
    fillRR(ctx, 31, -6.5, 3.6, 13, 1.2, i % 2 === 0 ? t.main : t.dark, P.ink, 1.1);
    ctx.restore();
  }
  // Outer team ring segments
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 35.5, i * (Math.PI / 2) + 0.16, i * (Math.PI / 2) + Math.PI / 2 - 0.16);
    ctx.strokeStyle = i % 2 === 0 ? t.main : t.dark;
    ctx.lineWidth = 3.6;
    ctx.stroke();
  }
  // Reactor well
  circle(ctx, 0, 0, 28, '#051a24', P.ink, 2.8);
  circle(ctx, 0, 0, 24, P.metalDeep, boosted ? '#8aeaff' : P.cyanDeep, boosted ? 3.2 : 2.4);
  // Stator fins
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    line(ctx, Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * 21.5, Math.sin(a) * 21.5, i % 2 === 0 ? P.metalLight : P.metal, 2.4);
  }
  // Energy arcs
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, boosted ? 16.5 : 15, i * ((Math.PI * 2) / 3) + 0.3, i * ((Math.PI * 2) / 3) + 1.2);
    ctx.strokeStyle = boosted ? P.cyanLight : P.cyan;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  // Glowing core
  glow(ctx, P.cyan, boosted ? 24 : 16, () => {
    circle(ctx, 0, 0, boosted ? 11 : 9, boosted ? P.cyanLight : P.cyan, P.ink, 1.8);
  });
  glow(ctx, P.white, boosted ? 13 : 8, () => {
    circle(ctx, 0, 0, boosted ? 6.2 : 4.8, P.white, undefined);
  });
  // Energy droplets
  for (const [dx, dy, r] of [[-15, -9, 1.6], [14, 10, 1.4], [10, -15, 1.2]]) {
    glow(ctx, P.cyan, 5, () => circle(ctx, dx, dy, r, P.cyanLight, undefined));
  }
  if (boosted) {
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2);
      fillPoly(ctx, [[Math.cos(a) * 31, Math.sin(a) * 31], [Math.cos(a) * 35.5 - Math.sin(a) * 3, Math.sin(a) * 35.5 + Math.cos(a) * 3], [Math.cos(a) * 35.5 + Math.sin(a) * 3, Math.sin(a) * 35.5 - Math.cos(a) * 3]], P.cyanLight, P.ink, 1.1);
    }
  }
  // Team side plates
  fillRR(ctx, -13, 31.5, 26, 5, 1.8, t.dark, P.ink, 1.4);
  fillRR(ctx, -13, -36.5, 26, 5, 1.8, t.dark, P.ink, 1.4);
}

function drawFactory(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Foundation platform
  const deck = linGrad(ctx, -70, -60, 70, 60, [
    [0, P.metalMid],
    [0.45, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(
    ctx,
    [[-52, -62], [52, -62], [72, -42], [72, 42], [52, 62], [-52, 62], [-72, 42], [-72, -42]],
    deck,
    P.ink,
    4.2,
  );
  fillPoly(
    ctx,
    [[-48, -55], [48, -55], [64, -37], [64, 37], [48, 55], [-48, 55], [-64, 37], [-64, -37]],
    P.metalDeep,
    'rgba(170,220,225,0.14)',
    1.6,
  );

  // Deck seams
  for (const y of [-35, -18, 18, 35]) {
    line(ctx, -62, y, 62, y, 'rgba(5,15,20,0.38)', 1.7);
  }
  for (const x of [-50, -24, 24, 50]) {
    line(ctx, x, -54, x, 54, 'rgba(5,15,20,0.3)', 1.5);
  }

  // Hazard stripes at left/right exits
  for (const dir of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const x = dir * 62;
      const y = -34 + k * 15;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(dir * 0.55);
      fillRR(ctx, -5, -4.2, 10, 8.4, 1.6, k % 2 === 0 ? P.yellow : P.ink2, P.ink, 1.2);
      ctx.restore();
    }
  }

  // Corner bumper blocks
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    fillRR(ctx, sx * 56 - 6, sy * 46 - 6, 12, 12, 3, t.dark, P.ink, 1.8);
    circle(ctx, sx * 56, sy * 46, 2, t.main, P.ink, 0.8);
  }

  // Left and right unit bays
  for (const dir of [-1, 1]) {
    const bx = dir === 1 ? 47 : -61;
    fillRR(ctx, bx, -22, 14, 44, 4, '#041218', P.ink, 2.6);
    fillRR(ctx, bx + 2.5, -18, 9, 36, 2.5, t.deep, undefined);
    // Bay light bars
    glow(ctx, t.main, 7, () => {
      line(ctx, dir === 1 ? bx + 11 : bx + 3, -16, dir === 1 ? bx + 11 : bx + 3, 16, t.bright, 2.4);
    });
    for (let k = -2; k <= 2; k++) {
      line(ctx, bx + 2, k * 7.5, bx + 12, k * 7.5, 'rgba(5,15,20,0.6)', 1.5);
    }
    // Door frame
    fillRR(ctx, bx + (dir === 1 ? -2 : 12), -25, 4, 50, 1.6, P.metalLight, P.ink, 1.5);
  }

  // Main assembly hall
  const hall = linGrad(ctx, -34, -40, 34, 40, [
    [0, P.metalLight],
    [0.25, P.metal],
    [1, P.metalDark],
  ]);
  fillRR(ctx, -34, -40, 68, 80, 9, hall, P.ink, 3.2);
  fillRR(ctx, -29, -35, 58, 70, 6, P.metalDark, 'rgba(170,220,225,0.15)', 1.5);

  // Roof skylights (glowing assembly wells)
  for (const x of [-18, 8]) {
    for (const y of [-23, 13]) {
      fillRR(ctx, x, y, 20, 10, 2.4, P.ink2, P.ink, 1.7);
      glow(ctx, t.main, 8, () => {
        fillRR(ctx, x + 2.5, y + 2.5, 15, 5, 1.4, t.main, undefined);
      });
      line(ctx, x + 4, y + 3.6, x + 16, y + 3.6, t.bright, 1.2);
    }
  }

  // Central roof ridge
  fillRR(ctx, -27, -5.5, 54, 11, 3, P.metalMid, P.ink, 2);
  for (let k = -3; k <= 3; k++) {
    line(ctx, k * 7.2, -4.5, k * 7.2, 4.5, P.ink2, 2);
  }
  line(ctx, -25, -3, -8, -3, t.main, 1.8);
  line(ctx, 8, 3, 25, 3, t.main, 1.8);

  // Crane gantry
  fillRR(ctx, -36, -21, 72, 5.2, 2, P.metalLight, P.ink, 1.8);
  fillRR(ctx, -36, 15.8, 72, 5.2, 2, P.metalLight, P.ink, 1.8);
  fillRR(ctx, 12, -15, 17, 30, 3.6, P.metal, P.ink, 2.2);
  fillRR(ctx, 16, -10, 9, 20, 2.4, t.dark, P.ink, 1.6);
  line(ctx, 19, -8, 19, 8, t.bright, 1.5);
  line(ctx, 22, -7, 22, 7, t.main, 1.2);
  // Crane hook/arm
  fillRR(ctx, -9, -20, 5, 40, 2, P.yellow, P.ink, 1.8);
  fillRR(ctx, -15, -5, 17, 10, 2.4, P.metalMid, P.ink, 1.9);
  line(ctx, -12, 0, 0, 0, P.yellow, 1.6);

  // Top and bottom service bays
  for (const dir of [-1, 1]) {
    const y = dir === -1 ? -55 : 43;
    fillRR(ctx, -22, y, 44, 12, 3.2, P.metalDark, P.ink, 2.1);
    for (let k = 0; k < 4; k++) {
      const vx = -15 + k * 10;
      line(ctx, vx, y + 2.6, vx, y + 9.4, k % 2 === 0 ? t.main : P.metalHi, 2);
    }
  }

  // Roof chevron (team marking)
  fillPoly(ctx, [[-23, 28], [-13, 20], [-3, 28], [-3, 33], [-13, 25.5], [-23, 33]], t.main, P.ink, 1.2);
  // Tanks at corners
  for (const [tx, ty] of [[-47, -45], [47, 45]]) {
    circle(ctx, tx, ty, 9, P.metalDark, P.ink, 2.1);
    circle(ctx, tx, ty, 5.4, P.metalMid, P.ink, 1.4);
    line(ctx, tx - 3.5, ty, tx + 3.5, ty, t.main, 1.8);
    circle(ctx, tx, ty, 1.7, P.metalHi, undefined);
  }
  // Antenna mast
  line(ctx, 41, -46, 49, -56, P.metalHi, 2.2);
  glow(ctx, t.bright, 6, () => circle(ctx, 49, -56, 2.6, t.bright, P.ink, 1.1));
  // Bolts on deck
  for (const [bx, by] of [[-60, -30], [-60, 30], [60, -30], [60, 30], [-42, -58], [42, -58], [-42, 58], [42, 58]]) {
    circle(ctx, bx, by, 1.6, P.metalHi, P.ink, 0.9);
  }
}

function drawExtractor2(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -48, -48, 48, 48, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 50, 8, Math.PI / 8), base, P.ink, 4);
  fillPoly(ctx, regularPoly(0, 0, 43, 8, Math.PI / 8), P.metalDeep, 'rgba(160,210,215,0.16)', 1.8);
  // Reinforced team plates at four sides
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    ctx.save();
    ctx.translate(Math.cos(a) * 37, Math.sin(a) * 37);
    ctx.rotate(a);
    fillRR(ctx, -15, -6, 30, 12, 3.4, i % 2 === 0 ? t.dark : t.deep, P.ink, 1.8);
    line(ctx, -10, 0, 10, 0, i % 2 === 0 ? t.main : t.dark, 1.8);
    ctx.restore();
  }
  for (let i = 0; i < 8; i++) {
    const a = i * (Math.PI / 4) + Math.PI / 8 + Math.PI / 4;
    circle(ctx, Math.cos(a) * 46.5, Math.sin(a) * 46.5, 1.6, P.metalHi, P.ink, 0.9);
  }
  // Heavy amber outflow pipes
  for (const sy of [-1, 1]) {
    fillRR(ctx, 12, sy * 17 - 4.5, 35, 9, 2.4, P.metalDark, P.ink, 2);
    line(ctx, 17, sy * 17, 44, sy * 17, P.amber, 2);
    glow(ctx, P.amber, 7, () => circle(ctx, 46, sy * 17, 2.4, P.amberLight, P.ink, 1.1));
  }
  // Main derrick deck
  circle(ctx, 0, 0, 34, P.ink2, P.ink, 3);
  circle(ctx, 0, 0, 30.5, P.metalDark, t.dark, 5);
  // Truss ring
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    line(ctx, Math.cos(a) * 23, Math.sin(a) * 23, Math.cos(a) * 29, Math.sin(a) * 29, i % 2 === 0 ? P.metalLight : P.metal, 1.8);
  }
  // Twin deep drill cores
  for (const [dx, dy] of [[-11, 0], [11, 0]]) {
    circle(ctx, dx, dy, 13.5, P.metalMid, P.ink, 2.3);
    circle(ctx, dx, dy, 10, P.ink2, P.ink, 1.6);
    glow(ctx, P.amber, 18, () => circle(ctx, dx, dy, 6.8, P.amber, P.ink, 1.5));
    glow(ctx, P.amberLight, 8, () => circle(ctx, dx - 1, dy - 1, 3.3, P.amberLight, undefined));
    circle(ctx, dx - 2, dy - 2, 1.4, P.white, undefined);
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + 0.5;
      fillPoly(ctx, [[dx + Math.cos(a) * 7, dy + Math.sin(a) * 7], [dx + Math.cos(a + 0.36) * 13, dy + Math.sin(a + 0.36) * 13], [dx + Math.cos(a - 0.36) * 13, dy + Math.sin(a - 0.36) * 13]], P.metalLight, P.ink, 1.2);
    }
  }
  // Amber crystal clusters
  for (const [cx, cy, s] of [[-23, -21, 4.6], [23, -21, 4.2], [-22, 22, 4], [22, 22, 4.6], [0, -25, 3.6]]) {
    fillPoly(ctx, [[cx, cy - s], [cx + s * 0.82, cy], [cx, cy + s], [cx - s * 0.82, cy]], P.amber, P.ink, 1.2);
    line(ctx, cx, cy - s * 0.6, cx, cy + s * 0.6, P.amberLight, 1);
  }
  // Tier-2 chevrons at rear
  for (let k = 0; k < 2; k++) {
    fillRR(ctx, -45 + k * 6, -7, 4, 14, 1.2, P.amber, P.ink, 1.1);
  }
}

function drawEnergyStorage(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -38, -38, 38, 38, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 40, 8, Math.PI / 8), base, P.ink, 3.6);
  // Team ring segments
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 35, i * (Math.PI / 2) + 0.2, i * (Math.PI / 2) + Math.PI / 2 - 0.2);
    ctx.strokeStyle = i % 2 === 0 ? t.main : t.dark;
    ctx.lineWidth = 3.6;
    ctx.stroke();
  }
  // Recessed capacitor bay
  fillRR(ctx, -27, -25, 54, 50, 7, P.ink2, P.ink, 2.6);
  // Bus bars top and bottom
  fillRR(ctx, -23, -22, 46, 5, 2, P.metalLight, P.ink, 1.4);
  fillRR(ctx, -23, 17, 46, 5, 2, P.metalLight, P.ink, 1.4);
  line(ctx, -20, -19.5, 20, -19.5, P.cyan, 1.4);
  line(ctx, -20, 19.5, 20, 19.5, P.cyan, 1.4);
  // Six capacitor cells
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const x = -21 + col * 14.6;
      const y = -13.5 + row * 14.5;
      fillRR(ctx, x, y, 11.6, 11.2, 2.6, P.metalDark, P.ink, 1.6);
      fillRR(ctx, x + 2, y + 2, 7.6, 7.2, 1.8, '#07222f', P.cyanDeep, 1.2);
      const lvl = 0.35 + ((row * 3 + col) % 3) * 0.22;
      fillRR(ctx, x + 3, y + 7.4 * (1 - lvl), 5.6, 5.6 * lvl, 1.2, P.cyan, undefined);
      glow(ctx, P.cyan, 5, () => circle(ctx, x + 5.8, y + 5.6, 1.9, P.cyanLight, undefined));
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    circle(ctx, Math.cos(a) * 35.5, Math.sin(a) * 35.5, 1.6, P.metalHi, P.ink, 0.9);
  }
}

function drawMassStorage(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -40, -40, 40, 40, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 42, 8, Math.PI / 8), base, P.ink, 3.7);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 36.5, i * (Math.PI / 2) + 0.22, i * (Math.PI / 2) + Math.PI / 2 - 0.22);
    ctx.strokeStyle = i % 2 === 0 ? t.main : t.dark;
    ctx.lineWidth = 3.8;
    ctx.stroke();
  }
  // Four amber canisters in the corners
  for (const [cx, cy] of [[-22, -20], [22, -20], [-22, 20], [22, 20]]) {
    circle(ctx, cx, cy, 10.5, P.metalDark, P.ink, 2.1);
    circle(ctx, cx, cy, 7.6, '#3b2a12', P.amberDeep, 1.8);
    glow(ctx, P.amber, 8, () => circle(ctx, cx, cy, 5.2, P.amber, P.ink, 1.2));
    circle(ctx, cx - 1.4, cy - 1.4, 2, P.amberLight, undefined);
    line(ctx, cx - 8, cy, cx - 5, cy, P.metalLight, 1.8);
    line(ctx, cx + 5, cy, cx + 8, cy, P.metalLight, 1.8);
  }
  // Central vault drum
  const drum = linGrad(ctx, -20, -20, 20, 20, [
    [0, P.metalLight],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  circle(ctx, 0, 0, 19.5, drum, P.ink, 2.6);
  circle(ctx, 0, 0, 14.5, P.ink2, P.ink, 1.8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    circle(ctx, Math.cos(a) * 16.8, Math.sin(a) * 16.8, 1.4, P.metalHi, P.ink, 0.8);
  }
  // Vault spokes + amber core
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    line(ctx, Math.cos(a) * 9, Math.sin(a) * 9, Math.cos(a) * 14, Math.sin(a) * 14, P.metalLight, 2.4);
  }
  glow(ctx, P.amber, 14, () => fillPoly(ctx, regularPoly(0, 0, 9.6, 6, Math.PI / 6), P.amber, P.ink, 1.7));
  glow(ctx, P.amberLight, 6, () => fillPoly(ctx, regularPoly(-1.2, -1.2, 4.6, 6, Math.PI / 6), P.amberLight, undefined));
  // Lock bar
  fillRR(ctx, -9, -2.4, 18, 4.8, 1.6, P.ink2, P.ink, 1.2);
  circle(ctx, 0, 0, 1.9, P.amberLight, P.ink, 0.8);
}

function drawRadar(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -44, -44, 44, 44, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 45, 8, Math.PI / 8), base, P.ink, 3.8);
  fillPoly(ctx, regularPoly(0, 0, 39, 8, Math.PI / 8), P.metalDeep, 'rgba(170,220,225,0.15)', 1.6);
  // Team arcs
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 41, i * (Math.PI / 2) + 0.2, i * (Math.PI / 2) + Math.PI / 2 - 0.2);
    ctx.strokeStyle = i % 2 === 0 ? t.main : t.dark;
    ctx.lineWidth = 3.8;
    ctx.stroke();
  }
  // Control bunker tucked toward the rear
  fillRR(ctx, -33, -12, 16, 24, 4, P.metalDark, P.ink, 2);
  fillRR(ctx, -30, -7, 10, 5, 1.4, P.ink2, t.main, 1.2);
  fillRR(ctx, -30, 2, 10, 5, 1.4, P.ink2, t.main, 1.2);
  // Dish mount
  circle(ctx, 5, 0, 31, P.ink2, P.ink, 2.8);
  circle(ctx, 5, 0, 27.5, P.metalDark, t.dark, 3.6);
  // Dish panels
  const dish = radGrad(ctx, 5, 0, 3, 27, [
    [0, '#1d4b57'],
    [0.62, '#153a44'],
    [1, '#0c2730'],
  ]);
  circle(ctx, 5, 0, 24, dish, P.ink, 2.2);
  // Radial grid + rings
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    line(ctx, 5 + Math.cos(a) * 6, Math.sin(a) * 6, 5 + Math.cos(a) * 23.2, Math.sin(a) * 23.2, i % 3 === 0 ? P.metalLight : P.metal, i % 3 === 0 ? 1.7 : 1.2);
  }
  for (const rr of [10, 17, 23]) {
    ctx.beginPath();
    ctx.arc(5, 0, rr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(150, 225, 232, 0.32)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  // Sweep wedge highlight
  fillPoly(ctx, [[5, 0], [5 + Math.cos(-0.85) * 23, Math.sin(-0.85) * 23], [5 + Math.cos(-0.35) * 23, Math.sin(-0.35) * 23]], 'rgba(120, 240, 230, 0.24)', undefined);
  // Feed horn arm
  line(ctx, 5, 0, 21, -15, P.metalLight, 3);
  line(ctx, 5, 0, 21, -15, P.metalHi, 1.2);
  glow(ctx, t.bright, 8, () => circle(ctx, 22, -16, 4.2, t.bright, P.ink, 1.4));
  circle(ctx, 5, 0, 6.2, P.metalMid, P.ink, 1.9);
  circle(ctx, 5, 0, 2.6, P.cyanLight, P.ink, 1);
  // Edge indicator lights
  for (const a of [0.5, 2.1, 3.7, 5.3]) {
    glow(ctx, P.cyan, 5, () => circle(ctx, Math.cos(a) * 41, Math.sin(a) * 41, 1.9, P.cyanLight, undefined));
  }
}

function drawRepair(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -42, -42, 42, 42, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 44, 8, Math.PI / 8), base, P.ink, 3.8);
  // Hazard rim segments
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    ctx.beginPath();
    ctx.arc(0, 0, 38.5, a - 0.16, a + 0.16);
    ctx.strokeStyle = i % 2 === 0 ? P.yellow : t.dark;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Repair deck
  circle(ctx, 0, 0, 33, P.ink2, P.ink, 2.6);
  circle(ctx, 0, 0, 29, '#0e2a2c', '#72f0b4', 2);
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(0, 0, 25, a - 0.32, a + 0.32);
    ctx.strokeStyle = 'rgba(114, 240, 180, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // Robotic repair arms reaching inward from four clamps
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2);
    ctx.save();
    ctx.rotate(a);
    fillRR(ctx, 21, -5.5, 17, 11, 3, P.metalDark, P.ink, 1.9);
    fillRR(ctx, 30, -4, 9, 8, 2.2, P.metalLight, P.ink, 1.5);
    circle(ctx, 20, 0, 4.4, P.metalMid, P.ink, 1.6);
    line(ctx, 24, 0, 33, 0, t.main, 1.6);
    ctx.restore();
  }
  // Green cross pad
  glow(ctx, '#72f0b4', 16, () => {
    fillRR(ctx, -4.6, -16.5, 9.2, 33, 2.8, '#72f0b4', P.ink, 1.8);
    fillRR(ctx, -16.5, -4.6, 33, 9.2, 2.8, '#72f0b4', P.ink, 1.8);
  });
  fillRR(ctx, -2.2, -14, 4.4, 28, 1.8, '#d7ffe9', undefined);
  fillRR(ctx, -14, -2.2, 28, 4.4, 1.8, '#d7ffe9', undefined);
  // Centre hub
  circle(ctx, 0, 0, 7.2, P.metalDark, P.ink, 2);
  glow(ctx, '#72f0b4', 6, () => circle(ctx, 0, 0, 3.4, '#d7ffe9', P.ink, 1));
  for (let i = 0; i < 8; i++) {
    const a = i * (Math.PI / 4) + Math.PI / 8;
    circle(ctx, Math.cos(a) * 35.5, Math.sin(a) * 35.5, 1.4, P.metalHi, P.ink, 0.8);
  }
}

function drawPddBase(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  const base = linGrad(ctx, -33, -33, 33, 33, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, regularPoly(0, 0, 34, 8, Math.PI / 8), base, P.ink, 3.2);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 27.5, i * (Math.PI / 2) + 0.2, i * (Math.PI / 2) + Math.PI / 2 - 0.2);
    ctx.strokeStyle = i % 2 === 0 ? t.main : t.dark;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Pulse capacitor pods
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    ctx.save();
    ctx.translate(Math.cos(a) * 24.5, Math.sin(a) * 24.5);
    ctx.rotate(a);
    fillRR(ctx, -8, -6, 16, 12, 3, P.metalDeep, P.ink, 1.8);
    fillRR(ctx, -4, -3.4, 8, 6.8, 2, '#07222f', P.cyan, 1.3);
    glow(ctx, P.cyan, 6, () => circle(ctx, 0, 0, 2.6, P.cyanLight, undefined));
    ctx.restore();
  }
  // Conduit lines from capacitors to mount
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    line(ctx, Math.cos(a) * 15, Math.sin(a) * 15, Math.cos(a) * 23, Math.sin(a) * 23, P.cyanDeep, 2.2);
  }
  circle(ctx, 0, 0, 17.5, P.ink2, P.ink, 2.2);
  circle(ctx, 0, 0, 13.5, P.metalDark, P.cyanDeep, 2.8);
  circle(ctx, 0, 0, 8, P.metalMid, t.dark, 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    circle(ctx, Math.cos(a) * 30.5, Math.sin(a) * 30.5, 1.4, P.metalHi, P.ink, 0.8);
  }
}

function drawPddGun(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Rear capacitor drum
  fillRR(ctx, -18, -8.5, 12, 17, 3, P.metalDark, P.ink, 2);
  glow(ctx, P.cyan, 6, () => line(ctx, -13.5, -5, -13.5, 5, P.cyanLight, 2.2));
  // Rotary barrel cluster
  for (const y of [-6.6, -2.2, 2.2, 6.6]) {
    fillRR(ctx, 8, y - 2.2, 23, 4.4, 1.8, P.metalDark, P.ink, 1.6);
    line(ctx, 12, y - 0.4, 28, y - 0.4, P.metalHi, 1);
  }
  fillRR(ctx, 28, -10.4, 5.6, 20.8, 2, P.metalLight, P.ink, 1.9);
  for (let k = 0; k < 4; k++) line(ctx, 31, -8.4 + k * 5.6, 31, -5.4 + k * 5.6, P.ink2, 1.8);
  fillRR(ctx, 15, -9.5, 5.5, 19, 1.8, t.dark, P.ink, 1.6);
  line(ctx, 17.7, -8, 17.7, 8, t.main, 1.4);
  // Housing
  const body = linGrad(ctx, -12, -13, 16, 13, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-12, -9], [-2, -14], [9, -13], [17, -6.5], [19, 0], [17, 6.5], [9, 13], [-2, 14], [-12, 9], [-16, 0]], body, P.ink, 2.4);
  fillPoly(ctx, [[-7, -8], [2, -11], [9, -9.6], [12, -4.6], [-6, -3.4]], t.main, undefined);
  fillPoly(ctx, [[-6, 4], [12, 3.4], [9, 9.6], [2, 11], [-7, 8]], t.dark, P.ink, 1.2);
  line(ctx, -5, -8, 7, -10.4, t.bright, 1.2);
  // Pivot + optic
  circle(ctx, 0, 0, 9.6, P.metalDark, P.ink, 2.3);
  circle(ctx, 0, 0, 5.4, t.dark, P.ink, 1.7);
  glow(ctx, P.cyan, 7, () => circle(ctx, 0, 0, 2.8, P.cyanLight, P.ink, 1.1));
  glow(ctx, t.bright, 5, () => circle(ctx, 10, 0, 1.9, t.bright, P.ink, 0.9));
  // Pulse coils on top
  for (const cx of [2, 7]) {
    circle(ctx, cx, -10.2, 2.2, P.ink2, P.cyanDeep, 1.2);
    circle(ctx, cx, -10.2, 1, P.cyanLight, undefined);
  }
}

// -----------------------------------------------------------------------------
// Resource nodes
// -----------------------------------------------------------------------------

function drawMassNode(ctx: CanvasRenderingContext2D, rich: boolean): void {
  const seed = rich ? 4.7 : 2.3;
  // Scorched crater
  ctx.beginPath();
  ctx.ellipse(0, 1, 46, 42, 0, 0, Math.PI * 2);
  ctx.fillStyle = radGrad(ctx, 0, 0, 8, 46, [
    [0, 'rgba(3,8,10,0.82)'],
    [0.62, 'rgba(8,16,16,0.62)'],
    [1, 'rgba(8,16,16,0)'],
  ]);
  ctx.fill();

  // Cracks
  for (let i = 0; i < 9; i++) {
    const a = i * 0.71 + seed;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
    ctx.lineTo(Math.cos(a + 0.08) * 32, Math.sin(a + 0.08) * 32);
    ctx.lineTo(Math.cos(a - 0.03) * 43, Math.sin(a - 0.03) * 43);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,190,95,0.35)' : 'rgba(3,8,10,0.7)';
    ctx.lineWidth = i % 2 === 0 ? 1.8 : 2.6;
    ctx.stroke();
  }

  // Warm ground glow
  glow(ctx, P.amber, rich ? 28 : 20, () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 24, 0, 0, Math.PI * 2);
    ctx.fillStyle = radGrad(ctx, 0, 0, 2, 28, [
      [0, 'rgba(255,198,96,0.5)'],
      [0.6, 'rgba(255,164,64,0.2)'],
      [1, 'rgba(255,164,64,0)'],
    ]);
    ctx.fill();
  });

  const count = rich ? 8 : 6;
  const crystals: { x: number; y: number; len: number; wid: number; ang: number; bright: number }[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed * 0.3;
    const dist = 5 + ((i * 7 + (rich ? 3 : 1)) % 4) * 1.7;
    crystals.push({
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist,
      len: (rich ? 29 : 24) + ((i * 5) % 4) * 1.8,
      wid: (rich ? 9.5 : 8.2) - (i % 3) * 1.1,
      ang: a + (((i % 3) - 1) * 0.08),
      bright: 0.78 + (i % 3) * 0.1,
    });
  }
  crystals.sort((a, b) => a.len - b.len);
  for (const c of crystals) {
    drawCrystal(ctx, c.x, c.y, c.ang, c.len, c.wid, c.bright, rich);
  }
  // Dominant centre crystal
  drawCrystal(ctx, 0, 1, -Math.PI / 2 + 0.22, rich ? 32 : 27, rich ? 12.5 : 10.8, 1.05, rich);

  // Sparkle motes
  for (let i = 0; i < (rich ? 7 : 4); i++) {
    const a = i * 1.7 + seed;
    const r = 20 + ((i * 11) % 17);
    glow(ctx, P.amberLight, 5, () => circle(ctx, Math.cos(a) * r, Math.sin(a) * r, 1.5, P.amberLight, undefined));
  }
  if (rich) {
    ctx.beginPath();
    ctx.arc(0, 1, 43, 0.4, 1.4);
    ctx.strokeStyle = 'rgba(255,214,140,0.5)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 1, 43, 3.5, 4.5);
    ctx.strokeStyle = 'rgba(255,214,140,0.35)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  len: number,
  wid: number,
  bright: number,
  rich: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  // Shards are built pointing along +x, then rotated to face outward.
  ctx.rotate(ang);
  const tip = len;
  const base = len * 0.12;
  const left = -wid * 0.5;
  const right = wid * 0.5;
  const shard = (color: string | CanvasGradient, pts: number[][]) => fillPoly(ctx, pts, color, P.ink, 1.7);
  // Outer shard
  const mainGrad = linGrad(ctx, base, left, tip, right, [
    [0, rich ? '#a85f1b' : '#96541b'],
    [0.45, rich ? '#ffc45a' : '#f1a53d'],
    [1, bright > 0.95 ? '#fff1c6' : '#ffd88c'],
  ]);
  glow(ctx, P.amber, rich ? 10 : 7, () => {
    shard(mainGrad, [
      [base, left * 0.55],
      [len * 0.42, left],
      [len * 0.86, left * 0.45],
      [tip, 0],
      [len * 0.58, right * 0.72],
      [base, right * 0.55],
    ]);
  });
  // Lower facet
  fillPoly(
    ctx,
    [
      [base, 0],
      [len * 0.58, right * 0.72],
      [tip, 0],
      [len * 0.86, left * 0.45],
      [len * 0.42, left],
    ],
    'rgba(120,54,12,0.42)',
    'rgba(65,30,8,0.6)',
    1.1,
  );
  // Edge highlight
  line(ctx, base + 1, -wid * 0.12, tip - 2.5, -0.6, 'rgba(255,248,220,0.72)', 1.5);
  line(ctx, base, 0, tip, 0, 'rgba(255,255,255,0.22)', 1);
  ctx.restore();
}

function drawVentNode(ctx: CanvasRenderingContext2D): void {
  // Scorched base
  ctx.beginPath();
  ctx.ellipse(0, 1, 46, 43, 0, 0, Math.PI * 2);
  ctx.fillStyle = radGrad(ctx, 0, 0, 12, 46, [
    [0, 'rgba(10,35,48,0.85)'],
    [0.65, 'rgba(6,18,24,0.62)'],
    [1, 'rgba(6,18,24,0)'],
  ]);
  ctx.fill();
  // Outer rock/metal containment ring
  fillPoly(ctx, regularPoly(0, 0, 40, 10, 0.2), P.metalDeep, P.ink, 3.2);
  fillPoly(ctx, regularPoly(0, 0, 34, 10, 0.2), P.metalDark, 'rgba(160,215,225,0.18)', 1.5);
  // Segments
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 37, a, a + 0.62);
    ctx.strokeStyle = i % 2 === 0 ? '#2c5864' : '#17343e';
    ctx.lineWidth = 4.2;
    ctx.stroke();
  }
  // Intake slots
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.15;
    ctx.save();
    ctx.rotate(a);
    fillRR(ctx, 17, -3.1, 12, 6.2, 2, '#041017', P.ink, 1.3);
    line(ctx, 20, 0, 26, 0, 'rgba(100,220,255,0.42)', 1.3);
    ctx.restore();
  }
  // Glow around centre
  glow(ctx, P.cyan, 24, () => {
    circle(ctx, 0, 0, 18.5, P.cyanDeep, P.ink, 2.2);
  });
  circle(ctx, 0, 0, 15.5, radGrad(ctx, 0, 0, 1, 16, [
    [0, P.white],
    [0.35, P.cyanLight],
    [0.7, P.cyan],
    [1, '#0c4f73'],
  ]));
  // Swirl arcs
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 8 + i * 2.5, i * 2.09, i * 2.09 + 1.35);
    ctx.strokeStyle = 'rgba(7,40,58,0.45)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  glow(ctx, P.white, 9, () => circle(ctx, 0, 0, 4.2, P.white, undefined));
  // Bolts + light nodes
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2 + Math.PI / 10;
    circle(ctx, Math.cos(a) * 31.5, Math.sin(a) * 31.5, 1.3, P.metalHi, P.ink, 0.8);
  }
  for (const [dx, dy] of [[-28, -24], [29, -22], [-27, 25], [27, 26]]) {
    glow(ctx, P.cyan, 4, () => circle(ctx, dx, dy, 1.7, P.cyanLight, undefined));
  }
}

// -----------------------------------------------------------------------------
// Terrain generation
// -----------------------------------------------------------------------------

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
  return pts.map(([x, y]) => [MAP_WIDTH - x, MAP_HEIGHT - y]);
}

// -----------------------------------------------------------------------------
// New unit sprites: Gnat swarm buggy, Lancer missile rig, Titan siege mortar
// -----------------------------------------------------------------------------

function drawSwarm(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Tiny wheels
  for (const [wx, wy] of [[-10, -11], [-10, 11], [9, -11], [9, 11]]) {
    fillRR(ctx, wx - 5, wy - 3, 10, 6, 2.2, P.ink2, P.ink, 1.5);
    circle(ctx, wx, wy, 1.6, P.metalMid, P.ink, 0.9);
  }
  glow(ctx, t.bright, 6, () => {
    fillRR(ctx, -21, -5, 4, 10, 2, t.main, P.ink, 1.3);
    circle(ctx, -21, 0, 2.2, P.white);
  });
  const hull = linGrad(ctx, -20, -8, 20, 8, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-18, -7], [0, -10], [12, -7], [21, 0], [12, 7], [0, 10], [-18, 7], [-22, 0]], hull, P.ink, 2.1);
  fillPoly(ctx, [[4, -7], [13, -5], [19, 0], [13, 5], [4, 7], [0, 0]], t.dark, P.ink, 1.4);
  line(ctx, 5, -4.4, 14, -3.2, t.main, 1.1);
  line(ctx, 5, 4.4, 14, 3.2, t.main, 1.1);
  ctx.beginPath();
  ctx.ellipse(1, 0, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // Micro twin guns
  fillRR(ctx, 12, -7.6, 13, 2.4, 1, P.metalDark, P.ink, 1.2);
  fillRR(ctx, 12, 5.2, 13, 2.4, 1, P.metalDark, P.ink, 1.2);
  line(ctx, 15, -6.4, 23, -6.4, P.metalHi, 0.8);
  line(ctx, 15, 6.4, 23, 6.4, P.metalHi, 0.8);
  line(ctx, -12, -7, -18, -12, P.metalHi, 1.1);
  circle(ctx, -18, -12, 1.1, P.amber);
}

function drawMissileHull(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  for (const x of [-22, -4, 15]) {
    for (const y of [-16.5, 16.5]) {
      circle(ctx, x, y, 5.2, P.ink2, P.ink, 1.7);
      circle(ctx, x, y, 2.3, P.metalMid, undefined);
    }
  }
  const hull = linGrad(ctx, -30, -12, 30, 12, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-29, -10.5], [8, -13], [23, -9.5], [31, 0], [23, 9.5], [8, 13], [-29, 10.5], [-32, 0]], hull, P.ink, 2.4);
  // Front cab
  fillPoly(ctx, [[17, -8], [23, -6.4], [29, 0], [23, 6.4], [17, 8], [12, 0]], t.dark, P.ink, 1.6);
  ctx.beginPath();
  ctx.ellipse(21.5, 0, 2.6, 4.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = P.cyanLight;
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // Generator block and team stripes
  fillRR(ctx, -30, -6, 6, 12, 2, P.metalDeep, P.ink, 1.5);
  glow(ctx, P.amber, 5, () => line(ctx, -27.6, -3, -27.6, 3, P.amberLight, 1.8));
  fillRR(ctx, -24, -13, 15, 3.4, 1.2, t.main, P.ink, 1.2);
  fillRR(ctx, -24, 9.6, 15, 3.4, 1.2, t.main, P.ink, 1.2);
  // Turntable ring for the launcher
  circle(ctx, 0, 0, 15.5, P.metalDeep, P.ink, 2.2);
  circle(ctx, 0, 0, 11.5, P.metalDark, t.dark, 1.8);
  for (const [bx, by] of [[-20, -8], [-20, 8], [-12, -10], [-12, 10]]) circle(ctx, bx, by, 1.1, P.metalHi);
}

function drawMissileTurret(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Twin box launchers
  for (const side of [-1, 1]) {
    const y = side === -1 ? -15 : 2.5;
    fillRR(ctx, -8, y, 35, 12.5, 2.8, P.metalDark, P.ink, 2.1);
    line(ctx, -3, y + 2.6, 22, y + 2.6, P.metalHi, 1.1);
    // Tube mouths with missile tips
    for (const tx of [11, 21]) {
      fillRR(ctx, tx, y + 1.4, 8.5, 9.7, 2, P.metalDeep, P.ink, 1.5);
      circle(ctx, tx + 4.2, y + 6.2, 3, P.ink, undefined);
      fillPoly(ctx, [[tx + 2.2, y + 6.2], [tx + 5, y + 3.6], [tx + 7.8, y + 6.2], [tx + 5, y + 8.8]], t.bright, P.ink, 1);
    }
    fillRR(ctx, -1, y - 0.8, 4.4, 14.1, 1.4, P.metalLight, P.ink, 1.4);
  }
  // Center targeting spine
  fillRR(ctx, -15, -7, 19, 14, 3.4, P.metalMid, P.ink, 2.1);
  line(ctx, -11, -4.4, 1, -4.4, P.metalHi, 1);
  glow(ctx, t.bright, 6, () => circle(ctx, 2.5, 0, 2.6, t.bright, P.ink, 1.1));
  fillRR(ctx, -21, -4, 6, 8, 2, P.metalDeep, P.ink, 1.4);
  circle(ctx, 0, 0, 12.6, P.metalDark, P.ink, 2.2);
  circle(ctx, 0, 0, 7.6, t.dark, P.ink, 1.6);
  circle(ctx, 0, 0, 3, P.metalHi, P.ink, 1);
  line(ctx, -15, -9, -20, -14, P.metalHi, 1.2);
  circle(ctx, -20, -14, 1.2, P.amber);
}

function drawSiegeHull(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Heavy tracks
  for (const side of [-1, 1]) {
    const y = side === -1 ? -38 : 22;
    fillRR(ctx, -38, y, 76, 16, 5.5, P.ink2, P.ink, 2.8);
    for (let x = -33; x <= 33; x += 6.8) line(ctx, x, y + 1.8, x, y + 14.2, 'rgba(160,200,205,0.2)', 1.3);
    fillRR(ctx, -30, side === -1 ? -31 : 22, 56, 8, 2.4, t.dark, P.ink, 1.8);
    line(ctx, -26, side === -1 ? -27 : 26, 8, side === -1 ? -27 : 26, t.main, 1.3);
  }
  // Hull
  const hull = linGrad(ctx, -42, -28, 42, 28, [
    [0, P.metalMid],
    [0.5, P.metal],
    [1, P.metalDeep],
  ]);
  fillPoly(ctx, [[-40, -24], [-12, -28], [18, -26], [36, -17], [45, 0], [36, 17], [18, 26], [-12, 28], [-40, 24], [-45, 0]], hull, P.ink, 3);
  // Front armour plow
  fillPoly(ctx, [[22, -23], [35, -15], [44, 0], [35, 15], [22, 23], [15, 0]], P.metalDark, P.ink, 2.2);
  fillPoly(ctx, [[26, -16], [34, -10], [40, 0], [34, 10], [26, 16], [20.5, 0]], t.dark, P.ink, 1.5);
  line(ctx, 24, -12, 33, -8, t.bright, 1.2);
  line(ctx, 24, 12, 33, 8, t.bright, 1.2);
  // Hazard ticks
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(-10 - i * 7.5, 0);
    ctx.rotate(-0.5);
    fillRR(ctx, -2, -14, 3.6, 7.2, 1, P.yellow, undefined);
    ctx.restore();
  }
  // Rear engine and side stabilizer legs
  fillRR(ctx, -46, -12, 9, 24, 2.6, P.metalDeep, P.ink, 2);
  glow(ctx, P.amber, 6, () => {
    line(ctx, -42.6, -7.5, -42.6, 7.5, P.amber, 2.2);
    line(ctx, -40.2, -5, -40.2, 5, 'rgba(255,225,170,0.7)', 1.3);
  });
  for (const side of [-1, 1]) {
    fillPoly(ctx, [[-24, side * 23], [-10, side * 23], [-16, side * 36], [-28, side * 36]], P.metalDark, P.ink, 1.8);
    circle(ctx, -22, side * 35, 3.4, P.metalMid, P.ink, 1.2);
  }
  // Mortar turntable ring
  circle(ctx, 0, 0, 23, P.metalDeep, P.ink, 2.6);
  circle(ctx, 0, 0, 18.5, P.metalDark, t.dark, 2.2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    circle(ctx, Math.cos(a) * 20.5, Math.sin(a) * 20.5, 1.4, P.metalHi, P.ink, 0.8);
  }
  for (const [bx, by] of [[-31, -17], [-31, 17], [-14, -24], [-14, 24], [9, -23], [9, 23]]) circle(ctx, bx, by, 1.5, P.metalHi, P.ink, 0.8);
  glow(ctx, P.amberLight, 4, () => {
    circle(ctx, 37, -11, 1.7, P.amberLight);
    circle(ctx, 37, 11, 1.7, P.amberLight);
  });
}

function drawSiegeTurret(ctx: CanvasRenderingContext2D, team: Team): void {
  const t = TEAM_ART[team];
  // Recoil cylinders
  for (const y of [-16, 7]) {
    fillRR(ctx, -4, y, 25, 9, 2.8, P.metalDark, P.ink, 2);
    line(ctx, 1, y + 2.8, 17, y + 2.8, P.metalHi, 1.1);
    fillRR(ctx, 17, y - 1.2, 5.4, 11.4, 1.6, P.metalLight, P.ink, 1.6);
  }
  // Giant mortar tube
  fillRR(ctx, -8, -11, 40, 22, 7, P.metalDark, P.ink, 2.8);
  line(ctx, 0, -6.5, 26, -6.5, P.metalHi, 1.4);
  line(ctx, 0, 6.5, 26, 6.5, 'rgba(5,15,20,0.55)', 1.6);
  fillRR(ctx, 24, -13.5, 11, 27, 4.6, P.metalLight, P.ink, 2.4);
  // Bore
  ctx.beginPath();
  ctx.ellipse(33, 0, 4.2, 9.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#03090c';
  ctx.fill();
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(33.4, 0, 2.2, 6.4, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,195,92,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Bands and team armour
  fillRR(ctx, 6, -13.5, 6, 27, 2, t.dark, P.ink, 1.8);
  fillRR(ctx, 13.5, -12.5, 3.6, 25, 1.4, P.metalLight, P.ink, 1.4);
  line(ctx, 7.5, -10, 7.5, 10, t.main, 1.4);
  // Breech and mount
  fillRR(ctx, -19, -10, 13, 20, 3.4, P.metalMid, P.ink, 2.2);
  circle(ctx, 0, 0, 15.5, P.metalDeep, P.ink, 2.4);
  circle(ctx, 0, 0, 10.5, t.dark, P.ink, 1.8);
  circle(ctx, 0, 0, 4.6, P.metalHi, P.ink, 1.3);
  // Rangefinder and optics
  fillRR(ctx, -16, -19, 13, 5, 1.8, P.metalDark, P.ink, 1.5);
  glow(ctx, t.bright, 6, () => {
    circle(ctx, -12, 0, 2.3, t.bright, P.ink, 1);
    circle(ctx, 10, -16, 1.8, P.amber, P.ink, 0.9);
  });
  for (const [bx, by] of [[-11, -7], [-11, 7], [11, -11], [11, 11]]) circle(ctx, bx, by, 1.2, P.metalHi, P.ink, 0.8);
}

// -----------------------------------------------------------------------------
// Rift water and cliff art (code drawn onto the terrain canvas)
// -----------------------------------------------------------------------------

function drawWaterBank(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.beginPath();
  ctx.ellipse(x + radius * 0.05, y + radius * 0.09, radius * 1.18, radius * 1.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(2,8,12,0.5)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.1, radius * 1.04, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(116,126,98,0.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(196,190,140,0.22)';
  ctx.lineWidth = 5;
  ctx.stroke();
}

function drawWaterBody(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  const g = ctx.createRadialGradient(x - radius * 0.25, y - radius * 0.3, radius * 0.08, x, y, radius);
  g.addColorStop(0, '#1d6a80');
  g.addColorStop(0.55, '#0d455c');
  g.addColorStop(1, '#082e43');
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,18,28,0.7)';
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawWaterDetails(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, seed: number): void {
  const rnd = mulberry32(seed * 577 + 19);
  // Shoreline foam arcs
  for (let i = 0; i < 5; i++) {
    const a = 0.2 + rnd() * 5.6;
    const arc = 0.25 + rnd() * 0.4;
    ctx.beginPath();
    ctx.arc(x, y, radius * (0.9 + rnd() * 0.04), a, a + arc);
    ctx.strokeStyle = `rgba(172,236,242,${0.16 + rnd() * 0.16})`;
    ctx.lineWidth = 2 + rnd() * 2;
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
    ctx.strokeStyle = `rgba(158,234,244,${0.12 + rnd() * 0.16})`;
    ctx.lineWidth = 1.6 + rnd() * 1.4;
    ctx.stroke();
  }
  // Deep centre pool and top-left highlight
  ctx.beginPath();
  ctx.ellipse(x + radius * 0.12, y + radius * 0.16, radius * 0.42, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(3,20,34,0.28)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.28, y - radius * 0.3, radius * 0.3, radius * 0.14, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(150,232,240,0.1)';
  ctx.fill();
}

function drawCliff(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, sides: number, seed: number): void {
  drawObstacle(ctx, x, y, radius, sides, seed);
  const rnd = mulberry32(seed * 733 + 3);
  // Extra strata rings to read as a tall cliff mesa.
  for (const k of [0.66, 0.42, 0.24]) {
    const pts: number[][] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const r = radius * k * (0.9 + rnd() * 0.16);
      pts.push([x + Math.cos(a) * r - radius * 0.06, y + Math.sin(a) * r - radius * 0.08]);
    }
    fillPoly(ctx, pts, k > 0.6 ? 'rgba(88,128,124,0.34)' : k > 0.4 ? 'rgba(102,144,138,0.3)' : 'rgba(122,164,154,0.24)', 'rgba(5,15,19,0.55)', 1.8);
  }
  // Warm hazard lip on the edge facing each base lane.
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.92, 0.35, 1.55);
  ctx.strokeStyle = 'rgba(255,195,92,0.2)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawTerrain(map: MapData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_WIDTH;
  canvas.height = MAP_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const isRift = map.id === 'rift-narrows';
  const rnd = mulberry32(isRift ? 20261224 : 20261223);
  const W = MAP_WIDTH;
  const H = MAP_HEIGHT;

  // 1. Base ground
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (isRift) {
    bg.addColorStop(0, '#11303a');
    bg.addColorStop(0.35, '#0e2832');
    bg.addColorStop(0.68, '#0b222c');
    bg.addColorStop(1, '#081922');
  } else {
    bg.addColorStop(0, '#12282c');
    bg.addColorStop(0.35, '#102528');
    bg.addColorStop(0.68, '#0d2024');
    bg.addColorStop(1, '#0a1a1f');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. Large soft colour zones
  const zoneColors = isRift
    ? [
        'rgba(52,124,134,0.2)',
        'rgba(20,74,92,0.22)',
        'rgba(104,132,120,0.13)',
        'rgba(70,96,110,0.18)',
        'rgba(30,86,104,0.2)',
        'rgba(116,108,84,0.1)',
      ]
    : [
        'rgba(156,122,74,0.20)',
        'rgba(34,96,92,0.20)',
        'rgba(84,92,98,0.16)',
        'rgba(132,92,60,0.16)',
        'rgba(44,76,82,0.20)',
        'rgba(102,108,84,0.12)',
      ];
  for (let i = 0; i < 22; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 230 + rnd() * 430;
    const col = zoneColors[Math.floor(rnd() * zoneColors.length)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Darker low basin near the edges
  const edgeShade = ctx.createRadialGradient(W * 0.5, H * 0.52, H * 0.3, W * 0.5, H * 0.52, W * 0.72);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeShade.addColorStop(0.72, 'rgba(2,8,11,0.22)');
  edgeShade.addColorStop(1, 'rgba(2,8,11,0.56)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, W, H);

  // 3. Topographic hills (contour line sets)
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
      ctx.fillStyle = ring === 4 ? 'rgba(42,72,72,0.10)' : ring === 2 ? 'rgba(70,100,92,0.06)' : 'rgba(0,0,0,0)';
      ctx.fill();
      ctx.strokeStyle = ring === 4 ? 'rgba(154,206,192,0.075)' : 'rgba(154,206,192,0.05)';
      ctx.lineWidth = ring === 4 ? 2.6 : 1.8;
      ctx.stroke();
    }
  }

  // 4. Dry ash wash ("The Scar")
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
  const strokeWash = (offset: number, width: number, color: string, dash: number[] = []) => {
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
    strokeWash(0, 190, 'rgba(40,112,132,0.2)');
    strokeWash(0, 128, 'rgba(68,148,164,0.13)');
    strokeWash(0, 72, 'rgba(96,176,186,0.1)');
    strokeWash(-47, 3, 'rgba(170,228,232,0.1)');
    strokeWash(46, 2.5, 'rgba(170,228,232,0.08)');
    strokeWash(0, 4, 'rgba(192,238,240,0.11)', [34, 28]);
    strokeWash(-21, 2, 'rgba(4,18,24,0.25)');
    strokeWash(22, 2.5, 'rgba(4,18,24,0.22)');
  } else {
    strokeWash(0, 152, 'rgba(126,108,82,0.20)');
    strokeWash(0, 118, 'rgba(172,148,108,0.14)');
    strokeWash(0, 78, 'rgba(198,174,132,0.10)');
    strokeWash(-47, 3, 'rgba(226,208,170,0.10)');
    strokeWash(46, 2.5, 'rgba(226,208,170,0.08)');
    strokeWash(0, 4, 'rgba(240,222,184,0.12)', [34, 28]);
    strokeWash(-21, 2, 'rgba(12,24,26,0.22)');
    strokeWash(22, 2.5, 'rgba(12,24,26,0.2)');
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
    ctx.fillStyle = rnd() > 0.45 ? 'rgba(176,158,124,0.16)' : 'rgba(8,16,18,0.25)';
    ctx.fill();
  }

  // 5. Worn dirt trails from base to base and to the side deposits
  const drawTrail = (pts: number[][], width: number, alpha: number) => {
    smoothOpen(ctx, pts);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(206,178,128,${alpha})`;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([28, 22]);
    ctx.strokeStyle = `rgba(236,214,172,${alpha * 0.8})`;
    ctx.lineWidth = Math.max(2, width * 0.16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.setLineDash([5, 15]);
    ctx.strokeStyle = 'rgba(7,16,18,0.28)';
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
    drawTrail(mainTrail, 38, 0.085);
    drawTrail(mirrorPts(mainTrail), 38, 0.085);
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
    drawTrail(flankA, 26, 0.075);
    drawTrail(mirrorPts(flankA), 26, 0.075);
  }

  const flankB: number[][] = [
    [760, 1780],
    [980, 1700],
    [1210, 1580],
    [1420, 1360],
    [1600, 1230],
  ];
  if (!isRift) {
    drawTrail(flankB, 24, 0.07);
    drawTrail(mirrorPts(flankB), 24, 0.07);
  }

  const flankC: number[][] = [
    [420, 1560],
    [370, 1350],
    [520, 1210],
    [760, 1080],
    [900, 1220],
  ];
  if (!isRift) {
    drawTrail(flankC, 22, 0.065);
    drawTrail(mirrorPts(flankC), 22, 0.065);
  } else {
    // Rift Narrows: worn trails run through the cliff lanes beside the water.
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
    drawTrail(northLane, 32, 0.085);
    drawTrail(mirrorPts(northLane), 32, 0.085);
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
    drawTrail(westLane, 26, 0.075);
    drawTrail(mirrorPts(westLane), 26, 0.075);
    const rimLane: number[][] = [
      [900, 1580],
      [980, 1220],
      [1060, 900],
      [940, 620],
      [800, 360],
    ];
    drawTrail(rimLane, 20, 0.065);
    drawTrail(mirrorPts(rimLane), 20, 0.065);
  }

  // 6. Craters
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
    circle(ctx, 2, 4, cr, 'rgba(3,10,12,0.28)');
    circle(ctx, -4, -3, cr * 0.86, radGrad(ctx, -cr * 0.3, -cr * 0.3, 2, cr, [
      [0, 'rgba(72,98,94,0.16)'],
      [0.7, 'rgba(12,24,26,0.36)'],
      [1, 'rgba(5,12,14,0.5)'],
    ]));
    ctx.beginPath();
    ctx.arc(0, 0, cr, 0.3, Math.PI * 1.45);
    ctx.strokeStyle = 'rgba(158,198,186,0.1)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // 7. Faint zone halos around bases and resource nodes
  const halo = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  halo(map.playerBase.x, map.playerBase.y, 350, 'rgba(36,214,179,0.065)');
  halo(map.enemyBase.x, map.enemyBase.y, 350, 'rgba(255,96,76,0.06)');
  for (const n of map.nodes) {
    if (n.type === 'mass') halo(n.x, n.y, n.richness > 1 ? 150 : 112, 'rgba(255,190,88,0.07)');
    else halo(n.x, n.y, 108, 'rgba(86,212,255,0.075)');
  }

  // 8. Ground speckle, grit and micro-cracks
  ctx.save();
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const size = 0.8 + rnd() * 2.4;
    const light = rnd() > 0.52;
    ctx.globalAlpha = 0.03 + rnd() * 0.075;
    ctx.fillStyle = light ? '#d4e6da' : '#010608';
    if (rnd() > 0.7) {
      ctx.beginPath();
      ctx.ellipse(x, y, size * 2.2, size * 0.75, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, size, size);
    }
  }
  ctx.restore();

  // Larger pebble clusters + dead scrub tufts
  for (let i = 0; i < 80; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const isTuft = rnd() > 0.52;
    if (isTuft) {
      const col = rnd() > 0.5 ? 'rgba(170,150,98,0.26)' : 'rgba(92,130,106,0.26)';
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
        ctx.fillStyle = 'rgba(70,94,94,0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(3,10,12,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // Glowing lichen / ash crystal clusters
  for (let i = 0; i < 26; i++) {
    const x = 120 + rnd() * (W - 240);
    const y = 120 + rnd() * (H - 240);
    const count = 3 + Math.floor(rnd() * 4);
    const cyan = rnd() > 0.55;
    for (let k = 0; k < count; k++) {
      const px = x + (rnd() - 0.5) * 36;
      const py = y + (rnd() - 0.5) * 26;
      const r = 1.4 + rnd() * 2.2;
      ctx.save();
      ctx.shadowColor = cyan ? 'rgba(86,214,255,0.55)' : 'rgba(255,185,88,0.5)';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = cyan ? 'rgba(120,225,255,0.42)' : 'rgba(255,196,104,0.4)';
      ctx.fill();
      ctx.restore();
    }
  }

  // 9. Tactical grid + map coordinates
  ctx.save();
  ctx.strokeStyle = 'rgba(170,222,212,0.05)';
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
  ctx.fillStyle = 'rgba(170,222,212,0.16)';
  ctx.font = '700 22px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 6; gy++) {
      const label = `${String.fromCharCode(65 + gx)}-${gy + 1}`;
      ctx.fillText(label, gx * 400 + 16, gy * 400 + 12);
      // intersection cross
      ctx.strokeStyle = 'rgba(170,222,212,0.18)';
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

  // 10. Obstacles: water bodies first (banks, then water, then ripples), then cliffs, then rocks.
  const waters = map.obstacles.filter((ob) => ob.type === 'water');
  for (const ob of waters) drawWaterBank(ctx, ob.x, ob.y, ob.radius);
  for (const ob of waters) drawWaterBody(ctx, ob.x, ob.y, ob.radius);
  for (const ob of waters) drawWaterDetails(ctx, ob.x, ob.y, ob.radius, ob.seed);
  for (const ob of map.obstacles) {
    if (ob.type === 'water') continue;
    if (ob.type === 'cliff') drawCliff(ctx, ob.x, ob.y, ob.radius, ob.sides, ob.seed);
    else drawObstacle(ctx, ob.x, ob.y, ob.radius, ob.sides, ob.seed);
  }

  // 11. Map border rim and corner brackets
  const rim = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, c0: string, c1: string) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  rim(0, 0, 0, 96, 0, 0, W, 96, 'rgba(1,6,9,0.72)', 'rgba(1,6,9,0)');
  rim(0, H, 0, H - 96, 0, H - 96, W, 96, 'rgba(1,6,9,0.72)', 'rgba(1,6,9,0)');
  rim(0, 0, 96, 0, 0, 0, 96, H, 'rgba(1,6,9,0.72)', 'rgba(1,6,9,0)');
  rim(W, 0, W - 96, 0, W - 96, 0, 96, H, 'rgba(1,6,9,0.72)', 'rgba(1,6,9,0)');
  ctx.strokeStyle = 'rgba(124,214,198,0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = 'rgba(124,214,198,0.65)';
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

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  sides: number,
  seed: number,
): void {
  const rnd = mulberry32(seed * 991 + 7);
  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(x + radius * 0.24, y + radius * 0.3, radius * 1.08, radius * 0.86, 0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(1,5,8,0.55)';
  ctx.fill();

  // Dust skirt
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 0.1, radius * 1.28, radius * 1.12, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(178,146,96,0.08)';
  ctx.fill();

  const outer: number[][] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const r = radius * (0.86 + rnd() * 0.2);
    outer.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  fillPoly(ctx, outer, P.ink, P.ink, 5);

  // Cliff side (offset toward bottom-right)
  const side: number[][] = outer.map(([px, py]) => [px + (px - x) * 0.04 + radius * 0.07, py + (py - y) * 0.04 + radius * 0.1]);
  const cliff = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  cliff.addColorStop(0, '#233f44');
  cliff.addColorStop(0.5, '#152c32');
  cliff.addColorStop(1, '#0a1a1f');
  fillPoly(ctx, side, cliff, P.ink, 4);
  // Draw outer rim on top of side
  fillPoly(ctx, outer, cliff, P.ink, 4);

  // Top terrace
  const top1: number[][] = outer.map(([px, py]) => [
    x + (px - x) * 0.8 - radius * 0.035,
    y + (py - y) * 0.8 - radius * 0.055,
  ]);
  const topGrad = ctx.createLinearGradient(x - radius, y - radius, x + radius * 0.6, y + radius * 0.7);
  topGrad.addColorStop(0, '#3a5b5d');
  topGrad.addColorStop(0.5, '#29474c');
  topGrad.addColorStop(1, '#1b343a');
  fillPoly(ctx, top1, topGrad, 'rgba(6,16,20,0.9)', 2.4);

  // Top terrace 2
  const top2: number[][] = outer.map(([px, py]) => [
    x + (px - x) * 0.52 - radius * 0.08,
    y + (py - y) * 0.52 - radius * 0.11,
  ]);
  fillPoly(ctx, top2, 'rgba(70,108,108,0.55)', 'rgba(8,20,24,0.75)', 2);

  // Highlight edge (lit from top-left)
  ctx.beginPath();
  for (let i = 0; i < Math.ceil(sides / 2); i++) {
    const p = top1[i];
    if (i === 0) ctx.moveTo(p[0], p[1]);
    else ctx.lineTo(p[0], p[1]);
  }
  ctx.strokeStyle = 'rgba(166,216,206,0.34)';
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
    ctx.strokeStyle = 'rgba(5,14,18,0.66)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Lichen specks
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = radius * (0.3 + rnd() * 0.45);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr - radius * 0.1, 2 + rnd() * 3.5, 0, Math.PI * 2);
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(114,156,128,0.35)' : 'rgba(196,160,102,0.28)';
    ctx.fill();
  }
}

// -----------------------------------------------------------------------------
// Public factory
// -----------------------------------------------------------------------------

function makeShadowTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const g = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  return Texture.from(canvas);
}

export function createTextureBank(map: MapData): TextureBank {
  const terrainCanvas = drawTerrain(map);
  const terrain = Texture.from(terrainCanvas);

  const nodes = {
    mass: makeTexture(NODE_SIZES.mass, (ctx) => drawMassNode(ctx, false)),
    massRich: makeTexture(NODE_SIZES.massRich, (ctx) => drawMassNode(ctx, true)),
    vent: makeTexture(NODE_SIZES.vent, (ctx) => drawVentNode(ctx)),
  };

  const units: Record<string, SpriteTexture> = {};
  const buildings: Record<string, SpriteTexture> = {};

  for (const team of [0, 1] as Team[]) {
    units[`${team}_scout`] = makeTexture(UNIT_VISUAL_SIZE.scout, (ctx) => drawScout(ctx, team));
    units[`${team}_raider`] = makeTexture(UNIT_VISUAL_SIZE.raider, (ctx) => drawRaider(ctx, team));
    units[`${team}_artillery`] = makeTexture(UNIT_VISUAL_SIZE.artillery, (ctx) => drawArtillery(ctx, team));
    units[`${team}_builder`] = makeTexture(UNIT_VISUAL_SIZE.builder, (ctx) => drawBuilder(ctx, team));
    units[`${team}_airscout`] = makeTexture(UNIT_VISUAL_SIZE.airscout, (ctx) => drawAirscout(ctx, team));
    units[`${team}_swarm`] = makeTexture(UNIT_VISUAL_SIZE.swarm, (ctx) => drawSwarm(ctx, team));
    units[`${team}_missile`] = makeTexture(UNIT_VISUAL_SIZE.missile, (ctx) => drawMissileHull(ctx, team));
    units[`${team}_missile_turret`] = makeTexture(UNIT_VISUAL_SIZE.missile, (ctx) => drawMissileTurret(ctx, team));
    units[`${team}_siege`] = makeTexture(UNIT_VISUAL_SIZE.siege, (ctx) => drawSiegeHull(ctx, team));
    units[`${team}_siege_turret`] = makeTexture(UNIT_VISUAL_SIZE.siege, (ctx) => drawSiegeTurret(ctx, team));
    units[`${team}_tank`] = makeTexture(UNIT_VISUAL_SIZE.tank, (ctx) => drawTankHull(ctx, team));
    units[`${team}_tank_turret`] = makeTexture(UNIT_VISUAL_SIZE.tank, (ctx) => drawTankTurret(ctx, team));
    units[`${team}_rocket`] = makeTexture(UNIT_VISUAL_SIZE.rocket, (ctx) => drawRocketUnit(ctx, team));
    units[`${team}_heavy`] = makeTexture(UNIT_VISUAL_SIZE.heavy, (ctx) => drawHeavyHull(ctx, team));
    units[`${team}_heavy_turret`] = makeTexture(UNIT_VISUAL_SIZE.heavy, (ctx) => drawHeavyTurret(ctx, team));
    units[`${team}_commander`] = makeTexture(UNIT_VISUAL_SIZE.commander, (ctx) => drawCommanderHull(ctx, team));
    units[`${team}_commander_turret`] = makeTexture(UNIT_VISUAL_SIZE.commander, (ctx) => drawCommanderTurret(ctx, team));

    buildings[`${team}_extractor`] = makeTexture(BUILDING_VISUAL_SIZE.extractor, (ctx) => drawExtractor(ctx, team));
    buildings[`${team}_extractor2`] = makeTexture(BUILDING_VISUAL_SIZE.extractor2, (ctx) => drawExtractor2(ctx, team));
    buildings[`${team}_generator`] = makeTexture(BUILDING_VISUAL_SIZE.generator, (ctx) => drawGenerator(ctx, team, false));
    buildings[`${team}_generator_boosted`] = makeTexture(BUILDING_VISUAL_SIZE.generator, (ctx) => drawGenerator(ctx, team, true));
    buildings[`${team}_energyStorage`] = makeTexture(BUILDING_VISUAL_SIZE.energyStorage, (ctx) => drawEnergyStorage(ctx, team));
    buildings[`${team}_massStorage`] = makeTexture(BUILDING_VISUAL_SIZE.massStorage, (ctx) => drawMassStorage(ctx, team));
    buildings[`${team}_factory`] = makeTexture(BUILDING_VISUAL_SIZE.factory, (ctx) => drawFactory(ctx, team));
    buildings[`${team}_radar`] = makeTexture(BUILDING_VISUAL_SIZE.radar, (ctx) => drawRadar(ctx, team));
    buildings[`${team}_repair`] = makeTexture(BUILDING_VISUAL_SIZE.repair, (ctx) => drawRepair(ctx, team));
    buildings[`${team}_turret`] = makeTexture(BUILDING_VISUAL_SIZE.turret, (ctx) => drawTurretBase(ctx, team));
    buildings[`${team}_turret_turret`] = makeTexture(BUILDING_VISUAL_SIZE.turret, (ctx) => drawTurretGun(ctx, team));
    buildings[`${team}_pdd`] = makeTexture(BUILDING_VISUAL_SIZE.pdd, (ctx) => drawPddBase(ctx, team));
    buildings[`${team}_pdd_turret`] = makeTexture(BUILDING_VISUAL_SIZE.pdd, (ctx) => drawPddGun(ctx, team));
  }

  return {
    mapId: map.id,
    terrain,
    terrainCanvas,
    shadow: makeShadowTexture(),
    nodes,
    units,
    buildings,
  };
}
