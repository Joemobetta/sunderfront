export type Team = 0 | 1;
export type Difficulty = 'easy' | 'normal' | 'hard';
export type MapId = 'ashfall-basin' | 'rift-narrows';
/** Gloam strain: one per match, enemy only. husk = Speed, thornback = Armor, embereye = Range. */
export type Strain = 'husk' | 'thornback' | 'embereye';
/** Gloam elite kinds carried by enemy waves. */
export type EliteKind = 'blight' | 'mend' | 'drain';
/** Hollow variant on enemy units (base stats = 1.00 for 'none'). */
export type HollowVariant = 'none' | 'husk' | 'skitter' | 'spitter' | 'cantor' | 'brute';
/** AI doctrine: Steward (Normal), Bulwark (Easy), Reaver (Hard). */
export type DoctrineId = 'steward' | 'bulwark' | 'reaver';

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

/** Telegraphed wind-up drawn on the ground by the renderer. */
export interface Telegraph {
  kind: 'charge' | 'slam' | 'swipe' | 'lane';
  /** Elapsed seconds. */
  t: number;
  /** Total seconds. */
  dur: number;
  /** Facing / direction of the attack. */
  angle: number;
  /** World anchor for slam / swipe / lane telegraphs. */
  x?: number;
  y?: number;
  radius?: number;
  length?: number;
  width?: number;
  targetId?: number | null;
}

/** Blight elite death patch: damages player units over time and halves healing. */
export interface BlightPatch {
  id: number;
  team: Team;
  x: number;
  y: number;
  radius: number;
  ttl: number;
  maxTtl: number;
}

/** Tide Leviathan state for HUD boss bar and renderer. */
export interface BossState {
  active: boolean;
  spawned: boolean;
  id: number | null;
  name: string;
  phase: 1 | 2 | 3;
  hp: number;
  maxHp: number;
  /** Seconds the chest core stays open for double damage (0 = closed). */
  coreOpen: number;
  abilityCount: number;
}

export interface Unit {
  id: number;
  team: Team;
  kind: UnitKind;
  def: UnitDef;
  /** Gloam Hollow variant (enemy only; 'none' for the player and builders). */
  variant: HollowVariant;
  /** Gloam strain active on this unit (enemy combat units only). */
  strain: Strain | null;
  /** Elite kind carried by this enemy unit, or null. */
  elite: EliteKind | null;
  /** Tide Leviathan boss flag. */
  isBoss: boolean;
  /** Active telegraph/charge wind-up, or null. */
  telegraph: Telegraph | null;
  /** Boss chest core: seconds it stays open for double damage. */
  coreOpen: number;
  /** Husk strike pause: -1 = not armed yet, >0 = seconds left before first strike. */
  strikePause: number;
  /** Drain elite flees at 30% health. */
  fleeing: boolean;
  /** Mend elite pulse timer (seconds to next pulse). */
  healTimer: number;
  /** Brute slam / boss ability timer. */
  slamTimer: number;
  /** Drain elite: Ley drained in the current 1s window and its timer. */
  drainBudget: number;
  drainTimer: number;
  /** Boss enrage (phase 3). */
  enraged: boolean;
  /** Set by the AI/sim when a unit is falling back to base to heal. */
  retreating: boolean;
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
  /** Attacker unit id when fired by a unit (for Drain elites). */
  attackerId?: number;
  /** Ley drained from the victim on hit (Drain elite). */
  drain?: number;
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
  | { type: 'notice'; team: Team; text: string; tone: 'info' | 'warn' | 'good' }
  // --- Gloam (enemy) events ---
  | { type: 'gloamStrain'; team: Team; strain: Strain; name: string; role: string; desc: string }
  | { type: 'doctrine'; team: Team; doctrine: DoctrineId; name: string; tag: string; desc: string }
  | { type: 'eliteSpawn'; team: Team; id: number; elite: EliteKind; x: number; y: number }
  | { type: 'healPulse'; team: Team; x: number; y: number; radius: number }
  | { type: 'blightPatch'; team: Team; x: number; y: number; radius: number; duration: number }
  | { type: 'drain'; team: Team; x: number; y: number; amount: number }
  | { type: 'bossSpawn'; team: Team; id: number; name: string; x: number; y: number }
  | { type: 'bossPhase'; team: Team; phase: 1 | 2 | 3; x: number; y: number; name: string }
  | { type: 'bossCore'; team: Team; open: boolean; x: number; y: number }
  | { type: 'bossDown'; team: Team; x: number; y: number; name: string };

export const TEAM_PLAYER: Team = 0;
export const TEAM_ENEMY: Team = 1;
