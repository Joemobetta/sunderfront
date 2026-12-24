import type {
  BuildingDef,
  BuildingKind,
  Cost,
  Difficulty,
  DoctrineId,
  EliteKind,
  HollowVariant,
  Strain,
  Team,
  UnitDef,
  UnitKind,
} from './types';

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
    desc: 'Bulwark Gloam: a gentle turtle. Small, slow waves that mostly answer your pushes, late expansion and few defenses.',
  },
  normal: {
    name: 'Normal',
    tag: 'FAIR FIGHT',
    desc: 'Steward Gloam: balanced growth of economy, army and defense. Fair first waves and steady pressure.',
  },
  hard: {
    name: 'Hard',
    tag: 'REAVER RUSH',
    desc: 'Reaver Gloam: fast early raids on your workers, extra factories, more defenses and big waves.',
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
    desc: 'Builds every structure except a Land Factory, far from the Commander. Reclaims wrecks for Iron.',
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
    name: 'Iron Extractor',
    role: 'ECONOMY · IRON',
    desc: 'Must be placed on an amber iron deposit. Makes +4 Iron/s, or +6 on a rich deposit.',
    cost: { mass: 80, energy: 15 },
    buildTime: 8,
    hp: 520,
    radius: 31,
    hotkey: '1',
  },
  extractor2: {
    kind: 'extractor2',
    name: 'Deep Extractor',
    role: 'TIER 2 · RICH IRON',
    desc: 'Tier-2 extractor. Must be placed on a free rich deposit. Makes +15 Iron/s.',
    cost: { mass: 140, energy: 100 },
    buildTime: 14,
    hp: 800,
    radius: 33,
    hotkey: '2',
    requiresRich: true,
  },
  generator: {
    kind: 'generator',
    name: 'Ley Generator',
    role: 'ECONOMY · LEY',
    desc: 'Makes +9 Ley/s anywhere. Place it on a glowing violet ley vent for +18 Ley/s.',
    cost: { mass: 60, energy: 15 },
    buildTime: 7,
    hp: 430,
    radius: 30,
    hotkey: '3',
  },
  energyStorage: {
    kind: 'energyStorage',
    name: 'Ley Bank',
    role: 'STORAGE · LEY',
    desc: 'Adds +600 to your Ley storage cap so income is not wasted.',
    cost: { mass: 70, energy: 25 },
    buildTime: 7,
    hp: 460,
    radius: 26,
    hotkey: '4',
    energyCapBonus: 600,
  },
  massStorage: {
    kind: 'massStorage',
    name: 'Iron Vault',
    role: 'STORAGE · IRON',
    desc: 'Adds +400 to your Iron storage cap so income is not wasted.',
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
  return `${cost.mass} I · ${cost.energy} L`;
}

export function formatRate(value: number): string {
  return value >= 100 ? value.toFixed(0) : value.toFixed(1);
}


// ---------------------------------------------------------------------------
// GLOAM (enemy faction) DATA — Area 3: strains, Hollow variants, elites, boss, doctrines
// All values here are pure data; the simulation and AI read them deterministically.
// ---------------------------------------------------------------------------

export interface StrainDef {
  id: Strain;
  name: string;
  /** Art family used for the strain tell (Bogey v3). */
  art: string;
  role: string;
  desc: string;
  hpMul: number;
  speedMul: number;
  damageMul: number;
  rangeMul: number;
  /** Flat damage removed from each hit (Thornback). Halved while the shell is cracked (<= 50% HP). */
  flatArmor: number;
  /** Seconds of glowing charge telegraph before each shot (Ember-Eye = 1.2s; 0 = none). */
  chargeTime: number;
  /** Seconds of pause before the first strike once a target is in range (Husk = 0.6s). */
  strikePause: number;
}

// Intro order: Speed first, Range second, Armor last (the hardest to break with a straight push).
export const STRAIN_ORDER: Strain[] = ['husk', 'embereye', 'thornback'];

export const STRAINS: Record<Strain, StrainDef> = {
  husk: {
    id: 'husk',
    name: 'Husk',
    art: 'hollow-husk',
    role: 'SPEED STRAIN',
    desc: 'Pale, lean and fast. Fragile, but runs at workers and ranged units. Pauses 0.6s before its first strike.',
    hpMul: 0.7,
    speedMul: 1.65,
    damageMul: 0.85,
    rangeMul: 1,
    flatArmor: 0,
    chargeTime: 0,
    strikePause: 0.6,
  },
  thornback: {
    id: 'thornback',
    name: 'Thornback',
    art: 'thornback',
    role: 'ARMOR STRAIN',
    desc: 'Bulky and plated. Slow, with flat armor that halves at 50% health when the shell cracks. Marches at buildings first.',
    hpMul: 1.9,
    speedMul: 0.62,
    damageMul: 1.15,
    rangeMul: 1,
    flatArmor: 4,
    chargeTime: 0,
    strikePause: 0,
  },
  embereye: {
    id: 'embereye',
    name: 'Ember-Eye',
    art: 'ember-eye',
    role: 'RANGE STRAIN',
    desc: 'Long optics, long range (x1.5). Every shot glows for a 1.2s charge before it fires.',
    hpMul: 0.85,
    speedMul: 0.9,
    damageMul: 1,
    rangeMul: 1.5,
    flatArmor: 0,
    chargeTime: 1.2,
    strikePause: 0,
  },
};

export interface HollowVariantDef {
  id: HollowVariant;
  name: string;
  desc: string;
  hpMul: number;
  speedMul: number;
  damageMul: number;
  rangeMul: number;
  /** Cantor: radius and speed bonus of the pack aura (does not stack). */
  auraRadius: number;
  auraSpeed: number;
  /** Brute: seconds of telegraph before a building slam (0 = no slam). */
  slamTelegraph: number;
  slamCooldown: number;
  slamMul: number;
  slamSplash: number;
  /** Spitter: keeps its distance (kites) while its weapon is reloading. */
  kites: boolean;
}

/** Hollow variants: enemy units only. Base stats are 1.00 ('none'). */
export const HOLLOW_VARIANTS: Record<HollowVariant, HollowVariantDef> = {
  none: { id: 'none', name: 'Gloam', desc: '', hpMul: 1, speedMul: 1, damageMul: 1, rangeMul: 1, auraRadius: 0, auraSpeed: 1, slamTelegraph: 0, slamCooldown: 0, slamMul: 1, slamSplash: 0, kites: false },
  husk: { id: 'husk', name: 'Hollow Husk', desc: 'Slow soak. 1.4x health, slower.', hpMul: 1.4, speedMul: 0.85, damageMul: 1, rangeMul: 1, auraRadius: 0, auraSpeed: 1, slamTelegraph: 0, slamCooldown: 0, slamMul: 1, slamSplash: 0, kites: false },
  skitter: { id: 'skitter', name: 'Hollow Skitter', desc: 'Fragile flanker. 0.6x health, 1.5x speed. Comes in flank pairs.', hpMul: 0.6, speedMul: 1.5, damageMul: 1, rangeMul: 1, auraRadius: 0, auraSpeed: 1, slamTelegraph: 0, slamCooldown: 0, slamMul: 1, slamSplash: 0, kites: false },
  spitter: { id: 'spitter', name: 'Hollow Spitter', desc: 'Medium range (+15%). Kites back while reloading.', hpMul: 0.9, speedMul: 0.95, damageMul: 1, rangeMul: 1.15, auraRadius: 0, auraSpeed: 1, slamTelegraph: 0, slamCooldown: 0, slamMul: 1, slamSplash: 0, kites: true },
  cantor: { id: 'cantor', name: 'Hollow Cantor', desc: 'Pack caller. +15% speed to Gloam inside its 240px ring. Does not stack. Kill it first.', hpMul: 1, speedMul: 1, damageMul: 1, rangeMul: 1, auraRadius: 240, auraSpeed: 1.15, slamTelegraph: 0, slamCooldown: 0, slamMul: 1, slamSplash: 0, kites: false },
  brute: { id: 'brute', name: 'Hollow Brute', desc: '2.6x health. Slams buildings with a telegraphed blow.', hpMul: 2.6, speedMul: 0.72, damageMul: 1.15, rangeMul: 1, auraRadius: 0, auraSpeed: 1, slamTelegraph: 1.0, slamCooldown: 3.2, slamMul: 1.6, slamSplash: 64, kites: false },
};

/** Which Hollow variant each enemy production kind becomes (builder stays builder). */
export const HOLLOW_BY_KIND: Partial<Record<UnitKind, HollowVariant>> = {
  scout: 'skitter',
  raider: 'cantor',
  tank: 'husk',
  rocket: 'spitter',
  swarm: 'skitter',
  heavy: 'brute',
  artillery: 'spitter',
  airscout: 'spitter',
  missile: 'spitter',
  siege: 'brute',
};

export interface EliteDef {
  id: EliteKind;
  name: string;
  desc: string;
  hpMul: number;
  /** Aura radius (Mend pulse). */
  auraRadius: number;
  /** Mend: seconds between pulses and fraction of max HP healed per pulse. */
  pulseInterval: number;
  pulseFrac: number;
  /** Drain: Ley removed per hit and the per-second cap per Drain unit. */
  drainPerHit: number;
  drainPerSecCap: number;
  /** Drain: flees when health drops to this fraction. */
  fleeAt: number;
}

export const ELITE_KINDS: EliteKind[] = ['blight', 'mend', 'drain'];

export const ELITES: Record<EliteKind, EliteDef> = {
  blight: { id: 'blight', name: 'Blight', desc: 'Thorn crown. On death leaves a patch for 6s that burns your units and halves their healing. Patches do not stack.', hpMul: 2.5, auraRadius: 0, pulseInterval: 0, pulseFrac: 0, drainPerHit: 0, drainPerSecCap: 0, fleeAt: 0 },
  mend: { id: 'mend', name: 'Mend', desc: 'Pulses +4% health to nearby Gloam every 3s. Never heals itself or the Tide Leviathan.', hpMul: 2.5, auraRadius: 260, pulseInterval: 3, pulseFrac: 0.04, drainPerHit: 0, drainPerSecCap: 0, fleeAt: 0 },
  drain: { id: 'drain', name: 'Drain', desc: 'Violet tendrils. Each hit drains a little Ley only (never Iron). Flees at 30% health.', hpMul: 2.5, auraRadius: 0, pulseInterval: 0, pulseFrac: 0, drainPerHit: 3, drainPerSecCap: 12, fleeAt: 0.3 },
};

/** Blight death patch: 6s, damage over time, healing halved, never stacks. */
export const BLIGHT_PATCH = {
  radius: 96,
  duration: 6,
  dps: 7,
  healMul: 0.5,
  maxPatches: 12,
};

/** Per-wave mix caps (fraction of a wave) for the three specialist Hollow roles. */
export const WAVE_MIX_CAPS = {
  speed: 0.4,
  armor: 0.25,
  range: 0.3,
} as const;

/** Tide Leviathan boss. HP = Heavy 920 x Armor Gloam 1.90 x 18 = 31,464. */
export const BOSS_DEF = {
  name: 'Tide Leviathan',
  kind: 'siege' as UnitKind,
  /** 18x an Armor Gloam (Armor Gloam reference = Bastion Heavy 920 HP x 1.90 = 1748). */
  hp: Math.round(UNIT_DEFS.heavy.hp * STRAINS.thornback.hpMul * 18),
  speedRef: UNIT_DEFS.heavy.speed,
  speedMul: 0.45,
  radius: 48,
  range: 255,
  damage: 96,
  splash: 72,
  cooldown: 2.6,
  /** Solo matches on Normal and Hard spawn it at 7:00 on the battle clock. */
  spawnTime: 420,
  enrageSpeedMul: 1.25,
  enrageCooldownMul: 0.75,
  swipe: { interval: 6, telegraph: 1.2, radius: 155, arc: 2.1, damage: 85 },
  core: { open: 8, reopenEvery: 18 },
  summon: { count: 4, kinds: ['scout', 'scout', 'raider', 'swarm'] as UnitKind[] },
  lane: { interval: 8, telegraph: 1.5, length: 440, width: 112, damage: 55, push: 150 },
} as const;

export interface DoctrineDef {
  id: DoctrineId;
  name: string;
  tag: string;
  desc: string;
  weights: { economy: number; army: number; defense: number };
  /** Units in a wave fall back to base to heal below this health fraction. */
  retreatAt: number;
}

/** AI doctrines (Area 3). Normal = Steward, Easy = Bulwark (gentle), Hard = Reaver. */
export const DOCTRINES: Record<DoctrineId, DoctrineDef> = {
  steward: {
    id: 'steward',
    name: 'Steward',
    tag: 'BALANCED',
    desc: 'Steward: balanced economy, army and defense. Expands, defends its base and retreats at 40% health.',
    weights: { economy: 0.45, army: 0.35, defense: 0.2 },
    retreatAt: 0.4,
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    tag: 'TURTLE',
    desc: 'Bulwark: builds towers first and holds its ground. Counterattacks only.',
    weights: { economy: 0.25, army: 0.3, defense: 0.45 },
    retreatAt: 0.5,
  },
  reaver: {
    id: 'reaver',
    name: 'Reaver',
    tag: 'RUSH',
    desc: 'Reaver: fast early raids with Skitters and Husk runners at your workers. Retreats at 25% health.',
    weights: { economy: 0.15, army: 0.7, defense: 0.15 },
    retreatAt: 0.25,
  },
};

export const DOCTRINE_BY_DIFFICULTY: Record<Difficulty, DoctrineId> = {
  easy: 'bulwark',
  normal: 'steward',
  hard: 'reaver',
};
