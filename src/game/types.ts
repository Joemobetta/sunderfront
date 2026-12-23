export type Team = 0 | 1;
export type Difficulty = 'easy' | 'normal' | 'hard';
export type MapId = 'ashfall-basin' | 'rift-narrows';

export type BuildingKind =
  | 'extractor'
  | 'extractor2'
  | 'generator'
  | 'energyStorage'
  | 'massStorage'
  | 'factory'
  | 'radar'
  | 'repair'
  | 'turret'
  | 'pdd';
export type UnitKind =
  | 'scout'
  | 'raider'
  | 'tank'
  | 'rocket'
  | 'heavy'
  | 'artillery'
  | 'builder'
  | 'airscout'
  | 'swarm'
  | 'missile'
  | 'siege'
  | 'commander';
export type IconKind =
  | BuildingKind
  | UnitKind
  | 'mass'
  | 'energy'
  | 'move'
  | 'attackMove'
  | 'stop'
  | 'select'
  | 'command'
  | 'rally'
  | 'reclaim';

export interface Cost {
  mass: number;
  energy: number;
}

export interface BuildingDef {
  kind: BuildingKind;
  name: string;
  role: string;
  desc: string;
  cost: Cost;
  buildTime: number;
  hp: number;
  radius: number;
  hotkey: string;
  turret?: boolean;
  defense?: 'gun' | 'pdd';
  // Tier-2 extractor: can only snap to a rich deposit.
  requiresRich?: boolean;
  sensorRadius?: number;
  repairRadius?: number;
  energyCapBonus?: number;
  massCapBonus?: number;
}

export interface UnitDef {
  kind: UnitKind;
  name: string;
  role: string;
  desc: string;
  cost: Cost;
  buildTime: number;
  hp: number;
  radius: number;
  speed: number;
  vision: number;
  range: number;
  damage: number;
  cooldown: number;
  projectile: 'tracer' | 'rocket' | 'shell';
  projectileSpeed?: number;
  splash?: number;
  buildingBonus?: number;
  acquireRange: number;
  hasTurret: boolean;
  hotkey: string;
  passiveMass?: number;
  passiveEnergy?: number;
  buildRange?: number;
  canReclaim?: boolean;
  flying?: boolean;
  canBuild?: BuildingKind[];
}

export type Order =
  | { type: 'idle' }
  | { type: 'move'; x: number; y: number }
  | { type: 'attackMove'; x: number; y: number }
  | { type: 'attack'; targetId: number }
  | { type: 'reclaim'; wreckId: number };

export interface Unit {
  id: number;
  team: Team;
  kind: UnitKind;
  def: UnitDef;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  facing: number;
  aimAngle: number;
  order: Order;
  targetId: number | null;
  cooldown: number;
  scanTimer: number;
  stuckTime: number;
  lastX: number;
  lastY: number;
  spawnGrace: number;
  dead: boolean;
}

export interface Building {
  id: number;
  team: Team;
  kind: BuildingKind;
  def: BuildingDef;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  aimAngle: number;
  cooldown: number;
  targetId: number | null;
  scanTimer: number;
  nodeId: number | null;
  boosted: boolean;
  queue: UnitKind[];
  progress: number;
  rallyX: number;
  rallyY: number;
  dead: boolean;
  hitTimer: number;
}

export interface Blueprint {
  id: number;
  team: Team;
  kind: BuildingKind;
  def: BuildingDef;
  x: number;
  y: number;
  progress: number;
  nodeId: number | null;
  boosted: boolean;
  /** null = built by the Commander; otherwise the builder unit assigned to it. */
  builderId: number | null;
}

export interface Wreck {
  id: number;
  team: Team;
  source: 'unit' | 'building';
  kind: UnitKind | BuildingKind;
  x: number;
  y: number;
  radius: number;
  rotation: number;
  mass: number;
  maxMass: number;
}

export interface Projectile {
  id: number;
  kind: 'rocket' | 'shell';
  team: Team;
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  targetId: number | null;
  speed: number;
  damage: number;
  buildingBonus: number;
  splash: number;
  age: number;
  duration: number;
  dead: boolean;
}

export interface ResourceNode {
  id: number;
  type: 'mass' | 'vent';
  x: number;
  y: number;
  radius: number;
  richness: number;
  reservedBy: number | null;
}

export interface Obstacle {
  x: number;
  y: number;
  radius: number;
  sides: number;
  seed: number;
  /** Ground blocker look and name: rock (default), cliff ridge or water. */
  type?: 'rock' | 'cliff' | 'water';
}

export interface MapData {
  id: MapId;
  name: string;
  tagline: string;
  width: number;
  height: number;
  nodes: ResourceNode[];
  obstacles: Obstacle[];
  playerSpawn: { x: number; y: number };
  enemySpawn: { x: number; y: number };
  playerBase: { x: number; y: number };
  enemyBase: { x: number; y: number };
}

export interface PlayerState {
  team: Team;
  name: string;
  mass: number;
  energy: number;
  massCap: number;
  energyCap: number;
  incomeMass: number;
  incomeEnergy: number;
  drainMass: number;
  drainEnergy: number;
  stallRatio: number;
  stalled: boolean;
  builtUnits: number;
  lostUnits: number;
  builtBuildings: number;
  destroyedEnemyUnits: number;
  destroyedEnemyBuildings: number;
  reclaimedMass: number;
}

export interface PlacementResult {
  valid: boolean;
  x: number;
  y: number;
  nodeId: number | null;
  boosted: boolean;
  reason: string;
  snapped: boolean;
}

export type SimEvent =
  | { type: 'fire'; x: number; y: number; team: Team; source: 'unit' | 'building'; kind: UnitKind | BuildingKind; heavy: boolean }
  | { type: 'tracer'; x1: number; y1: number; x2: number; y2: number; team: Team; heavy: boolean }
  | { type: 'explosion'; x: number; y: number; radius: number; team: Team; big: boolean }
  | { type: 'moveMarker'; x: number; y: number; team: Team; mode: 'move' | 'attack' | 'rally' }
  | { type: 'buildPlaced'; team: Team; kind: BuildingKind; x: number; y: number; id: number }
  | { type: 'buildComplete'; team: Team; kind: BuildingKind; x: number; y: number; id: number }
  | { type: 'unitSpawned'; team: Team; kind: UnitKind; x: number; y: number; id: number }
  | { type: 'reclaimed'; team: Team; x: number; y: number; mass: number }
  | { type: 'underAttack'; team: Team; x: number; y: number }
  | { type: 'commanderDown'; team: Team; x: number; y: number }
  | { type: 'notice'; team: Team; text: string; tone: 'info' | 'warn' | 'good' };

export const TEAM_PLAYER: Team = 0;
export const TEAM_ENEMY: Team = 1;
