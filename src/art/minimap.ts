/* ============================================================================
   SUNDERFRONT — MINIMAP ART (Canvas 2D, 360 x 248 CSS px)

   The HUD collects what is visible for the local player into a plain
   MinimapFrame (no game logic here) and calls drawMinimap(). Everything drawn
   on the minimap — terrain thumbnail, nodes, radar circles, blueprints,
   buildings, units, enemy Commander warning, wrecks, under-attack ping and
   the camera viewport box — lives in this file.
   Map space is 3200 x 2200 (MAP_WIDTH x MAP_HEIGHT); the frame is scaled to
   the canvas size. Order: terrain -> nodes -> radar circles -> blueprints ->
   buildings -> units -> wrecks -> ping -> camera box -> brass frame.

   WALKABILITY CONTRACT (same as terrain.ts): the thumbnail itself carries
   the reading — walkable ground, lanes, pads, beds and the causeway are
   LIGHT; water, cliffs, forest, ruins and crystals are DARK discs. So the
   minimap must not dim it: no dark veil, a contrast/saturation lift instead,
   and every blip gets a dark outline so team and node colours stay readable
   on the pale walkable ground. Lanes and the causeway stay visible as light
   routes between the dark blocked discs.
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

/**
 * Minimap colours (Atlantis-tech steampunk set; team 0 = Vale crystal-green,
 * team 1 = Gloam ember). Backdrop is pale parchment — the walkable value —
 * so even the no-terrain fallback reads light, and blips carry dark outlines
 * (`blipStroke`) to pop off pale ground and dark blocked discs alike.
 */
export const MINIMAP_COLORS = {
  backdrop: '#c4c096',
  veil: 'rgba(232, 220, 192, 0.06)',
  nodeMass: '#e8b84b',
  nodeVent: '#39d5c0',
  nodeCore: '#fff6dd',
  nodeReservedRing: 'rgba(18,36,28,0.9)',
  blipStroke: 'rgba(10,20,16,0.9)',
  radarOwnFill: 'rgba(57, 213, 192, 0.12)',
  radarEnemyFill: 'rgba(224, 106, 44, 0.12)',
  radarOwnStroke: 'rgba(20, 125, 120, 0.9)',
  radarEnemyStroke: 'rgba(179, 58, 38, 0.85)',
  blueprintVale: 'rgba(20,160,110,0.95)',
  blueprintGloam: 'rgba(217,83,47,0.95)',
  buildingVale: '#1f9d63',
  buildingGloam: '#d63c22',
  buildingStroke: 'rgba(10,20,16,0.95)',
  unitVale: '#17b978',
  unitGloam: '#e84a2a',
  commanderRimVale: '#ffffff',
  commanderRimGloam: '#ffe0d8',
  enemyCommanderRing: '217, 60, 34',
  enemyCommanderPip: '#ffe1d9',
  wreckFill: '232, 184, 75',
  wreckStroke: 'rgba(90,62,20,0.95)',
  pingFill: '#e84a2a',
  pingStroke: 'rgba(255, 246, 221, 0.95)',
  cameraStroke: 'rgba(255, 246, 221, 0.95)',
  cameraInnerStroke: 'rgba(18,36,28,0.75)',
  frameStroke: 'rgba(176,138,62,0.9)',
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
    // Contrast lift, not a veil: light walkable lanes/ground vs dark blocked
    // discs must survive the shrink to 360 x 248.
    c.save();
    c.imageSmoothingEnabled = true;
    c.filter = 'contrast(1.18) saturate(1.25)';
    c.drawImage(f.terrain, 0, 0, W, H);
    c.restore();
  } else {
    c.fillStyle = K.backdrop;
    c.fillRect(0, 0, W, H);
  }
  c.fillStyle = K.veil;
  c.fillRect(0, 0, W, H);

  // Nodes: gold Mass / crystal Vent, dark outline + pale core so they read
  // on the light node beds and against dark blocked discs.
  for (const n of f.nodes) {
    const nx = n.x * sx;
    const ny = n.y * sy;
    const r = n.type === 'mass' ? 3.4 : 2.8;
    c.beginPath();
    c.arc(nx, ny, r, 0, TAU);
    c.fillStyle = n.type === 'mass' ? K.nodeMass : K.nodeVent;
    c.globalAlpha = n.reserved ? 0.55 : 0.98;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = K.blipStroke;
    c.lineWidth = 1.1;
    c.stroke();
    c.beginPath();
    c.arc(nx, ny, 1.1, 0, TAU);
    c.fillStyle = K.nodeCore;
    c.fill();
    if (n.reserved) {
      c.beginPath();
      c.arc(nx, ny, r + 1.6, 0, TAU);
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

  // Blueprints (hollow team-coloured squares, pale under-stroke for pale ground)
  for (const bp of f.blueprints) {
    const bx = bp.x * sx - bp.size / 2;
    const by = bp.y * sy - bp.size / 2;
    c.strokeStyle = 'rgba(255,246,221,0.85)';
    c.lineWidth = 2.6;
    c.strokeRect(bx, by, bp.size, bp.size);
    c.strokeStyle = bp.team === 0 ? K.blueprintVale : K.blueprintGloam;
    c.lineWidth = 1.4;
    c.strokeRect(bx, by, bp.size, bp.size);
  }

  // Buildings (filled team-coloured squares)
  for (const b of f.buildings) {
    c.fillStyle = b.team === 0 ? K.buildingVale : K.buildingGloam;
    c.strokeStyle = K.buildingStroke;
    c.lineWidth = 1.5;
    c.fillRect(b.x * sx - b.size / 2, b.y * sy - b.size / 2, b.size, b.size);
    c.strokeRect(b.x * sx - b.size / 2, b.y * sy - b.size / 2, b.size, b.size);
  }

  // Units (dot radius scales with unit weight; dark outline on every blip)
  for (const u of f.units) {
    const col = u.team === 0 ? K.unitVale : K.unitGloam;
    const ux = u.x * sx;
    const uy = u.y * sy;
    const rad = minimapUnitRadius(u.kind);
    c.fillStyle = col;
    c.beginPath();
    c.arc(ux, uy, rad, 0, TAU);
    c.fill();
    c.strokeStyle = K.blipStroke;
    c.lineWidth = 1;
    c.stroke();
    if (u.kind === 'commander') {
      c.beginPath();
      c.arc(ux, uy, rad + 1.4, 0, TAU);
      c.strokeStyle = u.team === 0 ? K.commanderRimVale : K.commanderRimGloam;
      c.lineWidth = 1.8;
      c.stroke();
      if (u.enemyCommander) {
        // Scouted enemy Commander: pulsing red ring on the minimap.
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
        c.strokeStyle = `rgba(${K.enemyCommanderRing}, 0.95)`;
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(ux, uy, 7.5 + pulse * 2.5, 0, TAU);
        c.stroke();
        c.fillStyle = K.enemyCommanderPip;
        c.beginPath();
        c.arc(ux, uy, 1.3, 0, TAU);
        c.fill();
      }
    } else if (u.airscout) {
      c.strokeStyle = col;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(ux, uy, 4.2, 0, TAU);
      c.stroke();
    }
  }

  // Wrecks: amber rings waiting to be reclaimed.
  for (const w of f.wrecks) {
    c.beginPath();
    c.arc(w.x * sx, w.y * sy, 2.6, 0, TAU);
    c.fillStyle = `rgba(${K.wreckFill}, ${0.35 + 0.5 * w.frac})`;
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

  // Camera viewport: pale box with a dark inner line, readable on both the
  // light walkable ground and the dark blocked discs.
  const cam = f.camera;
  c.save();
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  c.strokeStyle = K.cameraInnerStroke;
  c.lineWidth = 4.2;
  c.strokeRect(cam.left + 1, cam.top + 1, cam.width - 2, cam.height - 2);
  c.strokeStyle = K.cameraStroke;
  c.lineWidth = 2.2;
  c.strokeRect(cam.left + 1, cam.top + 1, cam.width - 2, cam.height - 2);
  c.restore();

  // Brass frame, echoing the terrain map border.
  c.strokeStyle = K.frameStroke;
  c.lineWidth = 2;
  c.strokeRect(1, 1, W - 2, H - 2);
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
