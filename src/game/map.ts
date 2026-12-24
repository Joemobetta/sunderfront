import type { MapData, MapId, Obstacle, ResourceNode } from './types';

export const MAP_WIDTH = 3200;
export const MAP_HEIGHT = 2200;
export const DEFAULT_MAP_ID: MapId = 'ashfall-basin';

export interface MapInfo {
  id: MapId;
  name: string;
  landscape: string;
  desc: string;
}

export const MAP_LIST: MapInfo[] = [
  {
    id: 'ashfall-basin',
    name: 'Ashen Vale',
    landscape: 'EMBERS + ASH',
    desc: 'Grey-green ash fields, dead white trees and ember cracks in the centre.',
  },
  {
    id: 'rift-narrows',
    name: 'The Riftmere',
    landscape: 'LEY RIFT + TIDE-GATES',
    desc: 'A lake split by a violet ley rift, with brass tide-gates as chokepoints.',
  },
];

export function isMapId(value: unknown): value is MapId {
  return value === 'ashfall-basin' || value === 'rift-narrows';
}

export function resolveMapId(value: unknown): MapId {
  return isMapId(value) ? value : DEFAULT_MAP_ID;
}

export function mapInfo(id: MapId): MapInfo {
  return MAP_LIST.find((m) => m.id === id) ?? MAP_LIST[0];
}

function mirror(x: number, y: number): [number, number] {
  return [MAP_WIDTH - x, MAP_HEIGHT - y];
}

/**
 * Ashen Vale (id ashfall-basin): a 180-degree symmetric 1v1 map.
 * Both bases have three nearby mass deposits and two energy vents.
 * The centre holds a rich deposit and several contested expansions.
 */
function createAshfallBasin(): MapData {
  const nodes: ResourceNode[] = [];
  let nextNodeId = 0;

  const addNode = (type: 'mass' | 'vent', x: number, y: number, richness: number) => {
    nodes.push({
      id: nextNodeId++,
      type,
      x,
      y,
      radius: type === 'mass' ? 42 : 34,
      richness,
      reservedBy: null,
    });
  };

  const addSymmetric = (type: 'mass' | 'vent', x: number, y: number, richness = 1) => {
    addNode(type, x, y, richness);
    const [mx, my] = mirror(x, y);
    addNode(type, mx, my, richness);
  };

  // Home mass deposits (bottom-left player, top-right enemy)
  addSymmetric('mass', 300, 1840, 1);
  addSymmetric('mass', 660, 1930, 1);
  addSymmetric('mass', 880, 1580, 1);

  // Centre and flank deposits
  addNode('mass', 1600, 1100, 1.5); // rich centre deposit
  addSymmetric('mass', 1280, 1280, 1);
  addSymmetric('mass', 1040, 1080, 1);
  addSymmetric('mass', 760, 760, 1.5); // rich flank deposit
  addSymmetric('mass', 1320, 420, 1);

  // Home energy vents
  addSymmetric('vent', 350, 1560);
  addSymmetric('vent', 800, 1770);

  // Contested energy vents
  addSymmetric('vent', 1450, 920);
  addSymmetric('vent', 1120, 1260);
  addSymmetric('vent', 1520, 600);
  addSymmetric('vent', 700, 1050);

  const obstacles: Obstacle[] = [];
  const addRock = (x: number, y: number, radius: number, seed: number) => {
    obstacles.push({ x, y, radius, sides: 7 + (seed % 4), seed });
    const [mx, my] = mirror(x, y);
    obstacles.push({ x: mx, y: my, radius, sides: 7 + ((seed + 2) % 4), seed: seed + 101 });
  };

  addRock(500, 1130, 72, 11);
  addRock(180, 1120, 92, 23);
  addRock(1180, 1880, 102, 37);
  addRock(1540, 1920, 84, 41);
  addRock(240, 560, 88, 53);
  addRock(2020, 1680, 68, 67);
  addRock(1960, 700, 58, 79);
  addRock(1540, 1600, 58, 83);
  addRock(105, 2035, 70, 97);

  return {
    id: 'ashfall-basin',
    name: 'Ashen Vale',
    tagline: 'ASHEN VALE · EMBER CRACKS',
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    nodes,
    obstacles,
    playerSpawn: { x: 520, y: 1735 },
    enemySpawn: { x: MAP_WIDTH - 520, y: MAP_HEIGHT - 1735 },
    playerBase: { x: 520, y: 1735 },
    enemyBase: { x: MAP_WIDTH - 520, y: MAP_HEIGHT - 1735 },
  };
}

/**
 * The Riftmere (id rift-narrows): a 180-degree symmetric 1v1 map with a diagonal water rift
 * through the middle, cliff ridges and two narrow chokepoint lanes. Air units
 * cross the water and cliffs; ground forces must use the lanes.
 */
function createRiftNarrows(): MapData {
  const nodes: ResourceNode[] = [];
  let nextNodeId = 0;
  const addNode = (type: 'mass' | 'vent', x: number, y: number, richness: number) => {
    nodes.push({
      id: nextNodeId++,
      type,
      x,
      y,
      radius: type === 'mass' ? 42 : 34,
      richness,
      reservedBy: null,
    });
  };
  const addSymmetric = (type: 'mass' | 'vent', x: number, y: number, richness = 1) => {
    addNode(type, x, y, richness);
    const [mx, my] = mirror(x, y);
    addNode(type, mx, my, richness);
  };

  // Home deposits and vents (bottom-left player, top-right enemy).
  addSymmetric('mass', 300, 1910, 1);
  addSymmetric('mass', 700, 1980, 1);
  addSymmetric('mass', 900, 1580, 1);
  addSymmetric('vent', 300, 1580);
  addSymmetric('vent', 760, 1720);

  // Contested expansions: rich deposits sit behind each side of the rift.
  addSymmetric('mass', 1260, 1320, 1.5);
  addSymmetric('mass', 460, 1120, 1);
  addSymmetric('mass', 1400, 1400, 1);
  addSymmetric('mass', 820, 260, 1);
  addSymmetric('mass', 1540, 1580, 1);
  addSymmetric('mass', 2240, 1240, 1);
  addSymmetric('vent', 1030, 420);
  addSymmetric('vent', 1020, 1440);
  addSymmetric('vent', 1560, 1480);
  addSymmetric('vent', 260, 900);

  const obstacles: Obstacle[] = [];
  const addOb = (type: 'rock' | 'cliff' | 'water', x: number, y: number, radius: number, seed: number) => {
    obstacles.push({ x, y, radius, sides: 7 + (seed % 4), seed, type });
    const [mx, my] = mirror(x, y);
    obstacles.push({ x: mx, y: my, radius, sides: 7 + ((seed + 2) % 4), seed: seed + 101, type });
  };

  // The Rift: two linked lake chains (top-left and bottom-right) leave one
  // gated land bridge through the middle of the map.
  addOb('water', 900, 600, 130, 611);
  addOb('water', 1070, 720, 140, 623);
  addOb('water', 1250, 860, 135, 631);
  addOb('water', 1400, 980, 120, 637);

  // Gate cliffs: rocky headlands narrow the central crossing, and ridges
  // squeeze the outer lanes into chokepoints.
  addOb('cliff', 1534, 988, 60, 641);
  addOb('cliff', 640, 690, 105, 653);
  addOb('cliff', 900, 1120, 85, 661);
  addOb('cliff', 1240, 390, 125, 673);
  addOb('cliff', 1480, 400, 135, 683);
  addOb('cliff', 1720, 410, 125, 691);

  // Cover rocks and small ponds near the flanks.
  addOb('rock', 470, 1400, 60, 691);
  addOb('rock', 1080, 1260, 65, 701);
  addOb('water', 360, 760, 85, 709);

  return {
    id: 'rift-narrows',
    name: 'The Riftmere',
    tagline: 'RIFT MERE · LEY RIFT',
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    nodes,
    obstacles,
    playerSpawn: { x: 520, y: 1735 },
    enemySpawn: { x: MAP_WIDTH - 520, y: MAP_HEIGHT - 1735 },
    playerBase: { x: 520, y: 1735 },
    enemyBase: { x: MAP_WIDTH - 520, y: MAP_HEIGHT - 1735 },
  };
}

export function createMapData(mapId: MapId = DEFAULT_MAP_ID): MapData {
  return mapId === 'rift-narrows' ? createRiftNarrows() : createAshfallBasin();
}
