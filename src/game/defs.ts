import type { BuildingDef, BuildingKind, Cost, Difficulty, Team, UnitDef, UnitKind } from './types';

export const TEAM_COLORS: Record<Team, { primary: string; bright: string; dark: string; glow: string; num: number }> = {
  0: { primary: '#23d8b4', bright: '#8cffdf', dark: '#0c6f66', glow: 'rgba(57, 240, 204, 0.55)', num: 0x2fe6c4 },
  1: { primary: '#ff604d', bright: '#ffb19f', dark: '#8f2c25', glow: 'rgba(255, 96, 77, 0.55)', num: 0xff6854 },
};

export const RESOURCE_COLORS = {
  mass: '#ffc35c',
  massBright: '#ffe3a6',
  energy: '#62dcff',
  energyBright: '#c1f3ff',
  good: '#72f0b4',
  warn: '#ffca6a',
  bad: '#ff766a',
};

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];
export const DIFFICULTY_META: Record<Difficulty, { name: string; tag: string; desc: string }> = {
  easy: {
    name: 'Easy',
    tag: 'FOR NEW COMMANDERS',
    desc: 'Small, slow attack waves. The Crimson AI expands late and builds few defenses.',
  },
  normal: {
    name: 'Normal',
    tag: 'FAIR FIGHT',
    desc: 'The Crimson AI grows its economy, defends its base, and sends steady waves.',
  },
  hard: {
    name: 'Hard',
    tag: 'BIG WAVES',
    desc: 'Fast expansion, extra factories, more defenses, and much bigger attack waves.',
  },
};

export const BUILDER_BUILDINGS: BuildingKind[] = [
  'extractor',
  'extractor2',
  'generator',
  'energyStorage',
  'massStorage',
  'radar',
  'repair',
  'turret',
  'pdd',
];

export interface BuildTabDef {
  id: string;
  label: string;
  cards: BuildingKind[];
}

export const BUILD_TABS: BuildTabDef[] = [
  { id: 'econ', label: 'Economy', cards: ['extractor', 'extractor2', 'generator', 'energyStorage', 'massStorage'] },
  { id: 'base', label: 'Base', cards: ['factory', 'radar', 'repair'] },
  { id: 'def', label: 'Defense', cards: ['turret', 'pdd'] },
];

export interface UnitTabDef {
  id: string;
  label: string;
  cards: Exclude<UnitKind, 'commander'>[];
}

export const UNIT_TABS: UnitTabDef[] = [
  { id: 'assault', label: 'Assault', cards: ['scout', 'raider', 'tank', 'rocket', 'swarm'] },
  { id: 'heavy', label: 'Heavy', cards: ['heavy', 'artillery', 'builder', 'airscout'] },
  { id: 'siege', label: 'Siege', cards: ['missile', 'siege'] },
];

export const BUILD_ORDER: BuildingKind[] = BUILD_TABS.flatMap((tab) => tab.cards);
export const UNIT_ORDER: Exclude<UnitKind, 'commander'>[] = UNIT_TABS.flatMap((tab) => tab.cards);
export const SPAWN_ORDER: Exclude<UnitKind, 'commander'>[] = UNIT_ORDER;

export function buildTabCards(tabId: string, builderOnly = false): BuildingKind[] {
  const tab = BUILD_TABS.find((t) => t.id === tabId) ?? BUILD_TABS[0];
  return builderOnly ? tab.cards.filter((k) => BUILDER_BUILDINGS.includes(k)) : tab.cards;
}

export function buildTabFor(kind: BuildingKind): string {
  return BUILD_TABS.find((t) => t.cards.includes(kind))?.id ?? BUILD_TABS[0].id;
}

export function unitTabFor(kind: Exclude<UnitKind, 'commander'>): string {
  return UNIT_TABS.find((t) => t.cards.includes(kind))?.id ?? UNIT_TABS[0].id;
}

export const COMMANDER_DEF: UnitDef = {
  kind: 'commander',
  name: 'Commander',
  role: 'BUILDER · WAR MACHINE',
  desc: 'Builds every structure and reclaims wrecks. Fights on its own. If it falls, the battle is lost.',
  cost: { mass: 0, energy: 0 },
  buildTime: 0,
  hp: 2800,
  radius: 25,
  speed: 88,
  vision: 440,
  range: 195,
  damage: 54,
  cooldown: 0.62,
  projectile: 'tracer',
  acquireRange: 285,
  hasTurret: true,
  hotkey: 'F',
  passiveMass: 1.2,
  passiveEnergy: 4,
  buildRange: 470,
  canReclaim: true,
};

export const UNIT_DEFS: Record<Exclude<UnitKind, 'commander'>, UnitDef> = {
  scout: {
    kind: 'scout',
    name: 'Dart Scout',
    role: 'FAST RECON',
    desc: 'Very fast and cheap. Light gun. Screens your army and finds weak spots.',
    cost: { mass: 30, energy: 15 },
    buildTime: 4.5,
    hp: 125,
    radius: 10,
    speed: 158,
    vision: 430,
    range: 138,
    damage: 8,
    cooldown: 0.32,
    projectile: 'tracer',
    acquireRange: 250,
    hasTurret: false,
    hotkey: '1',
  },
  raider: {
    kind: 'raider',
    name: 'Wasp Raider',
    role: 'FAST RAIDER',
    desc: 'Quick attack buggy. Races in, hits hard at short range, and outruns heavier units.',
    cost: { mass: 55, energy: 35 },
    buildTime: 5.5,
    hp: 175,
    radius: 11,
    speed: 190,
    vision: 390,
    range: 132,
    damage: 14,
    cooldown: 0.36,
    projectile: 'tracer',
    acquireRange: 270,
    hasTurret: false,
    hotkey: '2',
  },
  tank: {
    kind: 'tank',
    name: 'Striker Tank',
    role: 'LINE ARMOR',
    desc: 'Sturdy all-round light tank. Good damage and speed for its cost.',
    cost: { mass: 65, energy: 40 },
    buildTime: 7,
    hp: 340,
    radius: 14,
    speed: 106,
    vision: 360,
    range: 176,
    damage: 25,
    cooldown: 0.85,
    projectile: 'tracer',
    acquireRange: 310,
    hasTurret: true,
    hotkey: '3',
  },
  rocket: {
    kind: 'rocket',
    name: 'Hail Rocket',
    role: 'SIEGE · LONG RANGE',
    desc: 'Homing rockets with long range. Deals 1.6x damage to buildings. Fragile up close.',
    cost: { mass: 90, energy: 75 },
    buildTime: 9.5,
    hp: 235,
    radius: 14,
    speed: 82,
    vision: 390,
    range: 286,
    damage: 48,
    cooldown: 2.1,
    projectile: 'rocket',
    projectileSpeed: 315,
    buildingBonus: 1.6,
    acquireRange: 380,
    hasTurret: false,
    hotkey: '4',
  },
  heavy: {
    kind: 'heavy',
    name: 'Bastion Heavy',
    role: 'ARMORED SIEGE',
    desc: 'Slow super-heavy tank. Fires explosive shells that damage clustered enemies.',
    cost: { mass: 165, energy: 140 },
    buildTime: 15,
    hp: 920,
    radius: 20,
    speed: 60,
    vision: 370,
    range: 208,
    damage: 80,
    cooldown: 1.75,
    projectile: 'shell',
    projectileSpeed: 540,
    splash: 54,
    acquireRange: 335,
    hasTurret: true,
    hotkey: '1',
  },
  artillery: {
    kind: 'artillery',
    name: 'Longbow Artillery',
    role: 'LONG-RANGE ARTILLERY',
    desc: 'Huge range and heavy splash shells, but slow and slow to reload. Keep it behind the front line.',
    cost: { mass: 125, energy: 115 },
    buildTime: 12,
    hp: 210,
    radius: 16,
    speed: 46,
    vision: 400,
    range: 500,
    damage: 155,
    cooldown: 4.6,
    projectile: 'shell',
    projectileSpeed: 360,
    splash: 82,
    acquireRange: 535,
    hasTurret: false,
    hotkey: '2',
  },
  builder: {
    kind: 'builder',
    name: 'Sapper Engineer',
    role: 'FIELD BUILDER · RECLAIM',
    desc: 'Builds every structure except a Land Factory, far from the Commander. Reclaims wrecks for Mass.',
    cost: { mass: 70, energy: 45 },
    buildTime: 8,
    hp: 240,
    radius: 13,
    speed: 96,
    vision: 360,
    range: 128,
    damage: 6,
    cooldown: 0.45,
    projectile: 'tracer',
    acquireRange: 200,
    hasTurret: false,
    hotkey: '3',
    buildRange: 300,
    canReclaim: true,
    canBuild: BUILDER_BUILDINGS,
  },
  airscout: {
    kind: 'airscout',
    name: 'Zephyr Air Scout',
    role: 'AIR SCOUT',
    desc: 'Flies over rocks, water and buildings. Very fast, very long sight, light gun. Spots targets for artillery.',
    cost: { mass: 45, energy: 40 },
    buildTime: 4.8,
    hp: 115,
    radius: 11,
    speed: 228,
    vision: 560,
    range: 150,
    damage: 8,
    cooldown: 0.32,
    projectile: 'tracer',
    acquireRange: 270,
    hasTurret: false,
    hotkey: '4',
    flying: true,
  },
  swarm: {
    kind: 'swarm',
    name: 'Gnat Swarm',
    role: 'CHEAP SWARM',
    desc: 'Very cheap, very fast swarm buggy. Weak alone, but a pack can surround and shred slow targets.',
    cost: { mass: 18, energy: 8 },
    buildTime: 2.4,
    hp: 58,
    radius: 8,
    speed: 206,
    vision: 350,
    range: 108,
    damage: 4,
    cooldown: 0.22,
    projectile: 'tracer',
    acquireRange: 200,
    hasTurret: false,
    hotkey: '5',
  },
  missile: {
    kind: 'missile',
    name: 'Lancer Missile Rig',
    role: 'LONG-RANGE MISSILE',
    desc: 'Long-range homing missile truck. Outranges Hail and breaks structures, but fragile with a slow reload.',
    cost: { mass: 115, energy: 95 },
    buildTime: 11.5,
    hp: 235,
    radius: 15,
    speed: 72,
    vision: 410,
    range: 410,
    damage: 88,
    cooldown: 3.0,
    projectile: 'rocket',
    projectileSpeed: 260,
    buildingBonus: 1.45,
    acquireRange: 470,
    hasTurret: true,
    hotkey: '1',
  },
  siege: {
    kind: 'siege',
    name: 'Titan Mortar',
    role: 'HEAVY SIEGE',
    desc: 'Slow armored siege mortar. Huge splash and strong against structures, but short range and very slow.',
    cost: { mass: 225, energy: 190 },
    buildTime: 21,
    hp: 1220,
    radius: 23,
    speed: 34,
    vision: 380,
    range: 305,
    damage: 175,
    cooldown: 5.5,
    projectile: 'shell',
    projectileSpeed: 330,
    splash: 100,
    buildingBonus: 1.35,
    acquireRange: 370,
    hasTurret: true,
    hotkey: '2',
  },
};

export const BUILDING_DEFS: Record<BuildingKind, BuildingDef> = {
  extractor: {
    kind: 'extractor',
    name: 'Mass Extractor',
    role: 'ECONOMY · MASS',
    desc: 'Must be placed on an amber mass deposit. Makes +4 mass/s, or +6 on a rich deposit.',
    cost: { mass: 80, energy: 15 },
    buildTime: 8,
    hp: 520,
    radius: 31,
    hotkey: '1',
  },
  extractor2: {
    kind: 'extractor2',
    name: 'Deep Extractor',
    role: 'TIER 2 · RICH MASS',
    desc: 'Tier-2 extractor. Must be placed on a free rich deposit. Makes +15 mass/s.',
    cost: { mass: 140, energy: 100 },
    buildTime: 14,
    hp: 800,
    radius: 33,
    hotkey: '2',
    requiresRich: true,
  },
  generator: {
    kind: 'generator',
    name: 'Energy Generator',
    role: 'ECONOMY · ENERGY',
    desc: 'Makes +9 energy/s anywhere. Place it on a glowing blue vent for +18 energy/s.',
    cost: { mass: 60, energy: 15 },
    buildTime: 7,
    hp: 430,
    radius: 30,
    hotkey: '3',
  },
  energyStorage: {
    kind: 'energyStorage',
    name: 'Energy Bank',
    role: 'STORAGE · ENERGY',
    desc: 'Adds +600 to your Energy storage cap so income is not wasted.',
    cost: { mass: 70, energy: 25 },
    buildTime: 7,
    hp: 460,
    radius: 26,
    hotkey: '4',
    energyCapBonus: 600,
  },
  massStorage: {
    kind: 'massStorage',
    name: 'Mass Vault',
    role: 'STORAGE · MASS',
    desc: 'Adds +400 to your Mass storage cap so income is not wasted.',
    cost: { mass: 65, energy: 35 },
    buildTime: 8,
    hp: 520,
    radius: 27,
    hotkey: '5',
    massCapBonus: 400,
  },
  factory: {
    kind: 'factory',
    name: 'Land Factory',
    role: 'PRODUCTION',
    desc: 'Builds eleven unit types. Select it to queue up to 5 units and set a rally point.',
    cost: { mass: 150, energy: 120 },
    buildTime: 18,
    hp: 1650,
    radius: 52,
    hotkey: '1',
  },
  radar: {
    kind: 'radar',
    name: 'Radar Array',
    role: 'SENSOR',
    desc: 'Shows enemy units and structures inside a wide sensor circle on your minimap.',
    cost: { mass: 110, energy: 70 },
    buildTime: 12,
    hp: 560,
    radius: 28,
    hotkey: '2',
    sensorRadius: 900,
  },
  repair: {
    kind: 'repair',
    name: 'Repair Bay',
    role: 'SUPPORT · REPAIR',
    desc: 'Slowly repairs friendly units, the Commander, and nearby structures inside its repair circle.',
    cost: { mass: 130, energy: 85 },
    buildTime: 12,
    hp: 680,
    radius: 31,
    hotkey: '3',
    repairRadius: 320,
  },
  turret: {
    kind: 'turret',
    name: 'Sentry Turret',
    role: 'DEFENSE · LONG RANGE',
    desc: 'Automatic long-range gun. Fires at any enemy in range while it stands.',
    cost: { mass: 100, energy: 65 },
    buildTime: 10,
    hp: 820,
    radius: 24,
    hotkey: '1',
    turret: true,
    defense: 'gun',
  },
  pdd: {
    kind: 'pdd',
    name: 'Pulse Point-Defence',
    role: 'DEFENSE · FAST FIRE',
    desc: 'Close-range point-defence turret. Very fast fire shreds raiders and aircraft at short range.',
    cost: { mass: 85, energy: 80 },
    buildTime: 9,
    hp: 600,
    radius: 22,
    hotkey: '2',
    turret: true,
    defense: 'pdd',
  },
};

export const TURRET_STATS = {
  range: 288,
  damage: 29,
  cooldown: 0.75,
};

export const PDD_STATS = {
  range: 228,
  damage: 12,
  cooldown: 0.2,
};

export const REPAIR_STATS = {
  unitHpPerSecond: 18,
  buildingHpPerSecond: 10,
};

export const RECLAIM = {
  refundFraction: 0.5,
  commanderRate: 30,
  builderRate: 22,
  unitWreckFraction: 0.35,
  buildingWreckFraction: 0.35,
  minWreckMass: 5,
};

export const ECONOMY = {
  startMass: 260,
  startEnergy: 340,
  baseMassCap: 600,
  baseEnergyCap: 1000,
  extractorMassRate: 4,
  richExtractorMassRate: 6,
  extractor2MassRate: 15,
  generatorEnergyRate: 9,
  ventGeneratorEnergyRate: 18,
  reserveSeconds: 1.1,
  queueLimit: 5,
  /** Maximum field units per player (Commanders do not count). */
  unitCap: 60,
};

export const MATCH = {
  startDelay: 0.6,
};

export function unitDef(kind: UnitKind): UnitDef {
  return kind === 'commander' ? COMMANDER_DEF : UNIT_DEFS[kind];
}

export function formatCost(cost: Cost): string {
  return `${cost.mass}M · ${cost.energy}E`;
}

export function formatRate(value: number): string {
  return value >= 100 ? value.toFixed(0) : value.toFixed(1);
}
