/* ============================================================================
   SUNDERFRONT — MINIMAP ART (Canvas 2D, 360 x 248 CSS px)

   The HUD collects what is visible for the local player into a plain
   MinimapFrame (no game logic here) and calls drawMinimap(). Everything drawn
   on the minimap — terrain thumbnail, nodes, radar circles, blueprints,
   buildings, units, enemy Commander warning, wrecks, under-attack ping and
   the camera viewport box — lives in this file.
   Map space is 3200 x 2200 (MAP_WIDTH x MAP_HEIGHT); the frame is scaled to
   the canvas size. Order: terrain -> dim veil -> nodes -> radar circles ->
   blueprints -> buildings -> units -> wrecks -> ping -> camera box.
   ============================================================================ */
import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';

export interface MinimapNode { x: number; y: number; type: 'mass' | 'vent'; reserved: boolean; }
export interface MinimapRadar { x: number; y: number; r: number; own: boolean; }
export interface MinimapRect { x: number; y: number; size: number; team: number; }
export interface MinimapUnit { x: number; y: number; kind: string; team: number; enemyCommander: boolean; airscout: boolean; }
export interface MinimapWreck { x: number; y: number; frac: number; }
export interface MinimapPing { x: number; y: number; phase: number; }
export interface MinimapCamera { left: number; top: number; width: number; height: number; }

export interface MinimapFrame {
  width: number;
  height: number;
  /** Baked minimap terrain thumbnail (terrain canvas); null = flat backdrop. */
  terrain: CanvasImageSource | null;
  nodes: MinimapNode[];
  radars: MinimapRadar[];
  blueprints: MinimapRect[];
  buildings: MinimapRect[];
  units: MinimapUnit[];
  wrecks: MinimapWreck[];
  ping: MinimapPing | null;
  /** Camera viewport already converted to minimap pixels. */
  camera: MinimapCamera;
}

/** Minimap colours (Tael HUD set; team 0 = Vale teal, team 1 = Gloam coral). */
export const MINIMAP_COLORS = {
  backdrop: '#0b2026',
  veil: 'rgba(4, 14, 18, 0.3)',
  nodeMass: '#ffc35c',
  nodeVent: '#64dcff',
  nodeReservedRing: 'rgba(4,14,18,0.85)',
  radarOwnFill: 'rgba(100, 220, 255, 0.09)',
  radarEnemyFill: 'rgba(255, 106, 88, 0.08)',
  radarOwnStroke: 'rgba(120, 232, 255, 0.72)',
  radarEnemyStroke: 'rgba(255, 140, 122, 0.6)',
  blueprintVale: 'rgba(147,255,226,0.65)',
  blueprintGloam: 'rgba(255,180,163,0.65)',
  buildingVale: '#2fe3c0',
  buildingGloam: '#ff6a58',
  buildingStroke: 'rgba(3,12,16,0.9)',
  unitVale: '#66f5d2',
  unitGloam: '#ff8a76',
  commanderRimVale: '#ffffff',
  commanderRimGloam: '#ffe0d8',
  enemyCommanderRing: '255, 120, 100',
  enemyCommanderPip: '#ffe1d9',
  wreckFill: '255, 195, 92',
  wreckStroke: 'rgba(255, 220, 150, 0.85)',
  pingFill: '#ff7a68',
  pingStroke: 'rgba(255, 240, 235, 0.9)',
  cameraStroke: 'rgba(244, 255, 252, 0.92)',
  cameraInnerStroke: 'rgba(4, 14, 18, 0.55)',
} as const;

const TAU = Math.PI * 2;

/** Draw a full minimap frame (clears and redraws the whole canvas). */
export function drawMinimap(c: CanvasRenderingContext2D, f: MinimapFrame): void {
  const W = f.width;
  const H = f.height;
  const sx = W / MAP_WIDTH;
  const sy = H / MAP_HEIGHT;
  const K = MINIMAP_COLORS;

  c.clearRect(0, 0, W, H);
  if (f.terrain) {
    c.imageSmoothingEnabled = true;
    c.drawImage(f.terrain, 0, 0, W, H);
  } else {
    c.fillStyle = K.backdrop;
    c.fillRect(0, 0, W, H);
  }
  c.fillStyle = K.veil;
  c.fillRect(0, 0, W, H);

  // Nodes
  for (const n of f.nodes) {
    c.beginPath();
    c.arc(n.x * sx, n.y * sy, n.type === 'mass' ? 3.4 : 2.8, 0, TAU);
    c.fillStyle = n.type === 'mass' ? K.nodeMass : K.nodeVent;
    c.globalAlpha = n.reserved ? 0.55 : 0.95;
    c.fill();
    c.globalAlpha = 1;
    if (n.reserved) {
      c.strokeStyle = K.nodeReservedRing;
      c.lineWidth = 1.2;
      c.stroke();
    }
  }

  // Radar coverage circles: wide sensor circles that reveal enemy blips.
  for (const r of f.radars) {
    c.save();
    c.beginPath();
    c.ellipse(r.x * sx, r.y * sy, r.r * sx, r.r * sy, 0, 0, TAU);
    c.fillStyle = r.own ? K.radarOwnFill : K.radarEnemyFill;
    c.fill();
    c.strokeStyle = r.own ? K.radarOwnStroke : K.radarEnemyStroke;
    c.lineWidth = 1.5;
    c.setLineDash([5, 4]);
    c.stroke();
    c.restore();
  }

  // Blueprints (hollow team-coloured squares)
  for (const bp of f.blueprints) {
    c.strokeStyle = bp.team === 0 ? K.blueprintVale : K.blueprintGloam;
    c.lineWidth = 1.4;
    c.strokeRect(bp.x * sx - bp.size / 2, bp.y * sy - bp.size / 2, bp.size, bp.size);
  }

  // Buildings (filled team-coloured squares)
  for (const b of f.buildings) {
    c.fillStyle = b.team === 0 ? K.buildingVale : K.buildingGloam;
    c.strokeStyle = K.buildingStroke;
    c.lineWidth = 1.5;
    c.fillRect(b.x * sx - b.size / 2, b.y * sy - b.size / 2, b.size, b.size);
    c.strokeRect(b.x * sx - b.size / 2, b.y * sy - b.size / 2, b.size, b.size);
  }

  // Units (dot radius scales with unit weight)
  for (const u of f.units) {
    const col = u.team === 0 ? K.unitVale : K.unitGloam;
    c.fillStyle = col;
    c.beginPath();
    const rad = minimapUnitRadius(u.kind);
    c.arc(u.x * sx, u.y * sy, rad, 0, TAU);
    c.fill();
    if (u.kind === 'commander') {
      c.strokeStyle = u.team === 0 ? K.commanderRimVale : K.commanderRimGloam;
      c.lineWidth = 2;
      c.stroke();
      if (u.enemyCommander) {
        // Scouted enemy Commander: pulsing red ring on the minimap.
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
        c.strokeStyle = `rgba(${K.enemyCommanderRing}, 0.92)`;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(u.x * sx, u.y * sy, 7.5 + pulse * 2.5, 0, TAU);
        c.stroke();
        c.fillStyle = K.enemyCommanderPip;
        c.beginPath();
        c.arc(u.x * sx, u.y * sy, 1.3, 0, TAU);
        c.fill();
      }
    } else if (u.airscout) {
      c.strokeStyle = col;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(u.x * sx, u.y * sy, 4.2, 0, TAU);
      c.stroke();
    }
  }

  // Wrecks: amber rings waiting to be reclaimed.
  for (const w of f.wrecks) {
    c.beginPath();
    c.arc(w.x * sx, w.y * sy, 2.6, 0, TAU);
    c.fillStyle = `rgba(${K.wreckFill}, ${0.28 + 0.42 * w.frac})`;
    c.fill();
    c.strokeStyle = K.wreckStroke;
    c.lineWidth = 1.2;
    c.stroke();
  }

  // Under-attack ping on the minimap.
  if (f.ping) {
    const px = f.ping.x * sx;
    const py = f.ping.y * sy;
    const phase = f.ping.phase;
    c.beginPath();
    c.arc(px, py, 3 + phase * 12, 0, TAU);
    c.strokeStyle = `rgba(${K.enemyCommanderRing}, ${0.95 - phase * 0.82})`;
    c.lineWidth = 2.2;
    c.stroke();
    c.fillStyle = K.pingFill;
    c.beginPath();
    c.arc(px, py, 2.4, 0, TAU);
    c.fill();
    c.strokeStyle = K.pingStroke;
    c.lineWidth = 1.1;
    c.stroke();
  }

  // Camera viewport
  const cam = f.camera;
  c.save();
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  c.strokeStyle = K.cameraStroke;
  c.lineWidth = 2.4;
  c.strokeRect(cam.left + 1, cam.top + 1, cam.width - 2, cam.height - 2);
  c.strokeStyle = K.cameraInnerStroke;
  c.lineWidth = 1;
  c.strokeRect(cam.left + 3.4, cam.top + 3.4, cam.width - 6.8, cam.height - 6.8);
  c.restore();
}

/** Blip radius in minimap px by unit kind (Commander biggest, Swarm smallest). */
export function minimapUnitRadius(kind: string): number {
  return kind === 'commander'
    ? 5.4
    : kind === 'siege'
      ? 3.8
      : kind === 'heavy' || kind === 'artillery'
        ? 3.2
        : kind === 'tank' || kind === 'missile'
          ? 2.8
          : kind === 'rocket' || kind === 'airscout'
            ? 2.4
            : kind === 'builder'
              ? 2.2
              : kind === 'swarm'
                ? 1.7
                : 2;
}

/** Blueprint square size on the minimap. */
export function minimapBlueprintSize(kind: string): number {
  return kind === 'factory' ? 8 : 5;
}

/** Building square size on the minimap. */
export function minimapBuildingSize(kind: string): number {
  return kind === 'factory' ? 10 : kind === 'turret' || kind === 'pdd' ? 6 : 7;
}
