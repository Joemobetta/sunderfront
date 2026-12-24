import {
  BLIGHT_PATCH,
  BOSS_DEF,
  BUILDING_DEFS,
  COMMANDER_DEF,
  DOCTRINES,
  ECONOMY,
  ELITES,
  HOLLOW_BY_KIND,
  HOLLOW_VARIANTS,
  PDD_STATS,
  RECLAIM,
  REPAIR_STATS,
  STRAINS,
  STRAIN_ORDER,
  TURRET_STATS,
  unitDef,
  type DoctrineDef,
} from './defs';
import { createMapData, DEFAULT_MAP_ID, MAP_HEIGHT, MAP_WIDTH } from './map';
import type {
  BlightPatch,
  Blueprint,
  BossState,
  Building,
  BuildingKind,
  Difficulty,
  EliteKind,
  HollowVariant,
  MapData,
  MapId,
  Order,
  PlacementResult,
  PlayerState,
  Projectile,
  ResourceNode,
  SimEvent,
  Strain,
  Team,
  Unit,
  UnitDef,
  UnitKind,
  Wreck,
} from './types';

const CELL = 220;
const BP_ACTIVE_PADDING = 0;
const MIN_BUILD_EDGE = 64;

// Ground navigation grid (static obstacles only; dynamic units are handled by steering).
const NAV_CELL = 50;
const NAV_COLS = Math.ceil(MAP_WIDTH / NAV_CELL);
const NAV_ROWS = Math.ceil(MAP_HEIGHT / NAV_CELL);

interface NavPoint {
  x: number;
  y: number;
}

interface NavState {
  gx: number;
  gy: number;
  pts: NavPoint[];
  idx: number;
  retried: boolean;
}

export interface PlaceOutcome {
  blueprint: Blueprint | null;
  reason: string;
}

/** Extra options when spawning a unit (Gloam variants, elites, boss, summons). */
export interface SpawnOptions {
  variant?: HollowVariant;
  /** null = no strain; undefined = automatic (enemy combat units get the match strain). */
  strain?: Strain | null;
  elite?: EliteKind | null;
  isBoss?: boolean;
  /** Boss summon: counted as a Speed Gloam and removed when the boss dies. */
  bossSummon?: boolean;
  /** Skip the strain system entirely (used by the boss itself). */
  noStrain?: boolean;
}

export type TargetPreference = 'balanced' | 'preferBuildings' | 'preferSquishy';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function turnToward(current: number, target: number, maxStep: number): number {
  const d = angleDelta(current, target);
  if (Math.abs(d) <= maxStep) return target;
  return current + Math.sign(d) * maxStep;
}

function isBuildingEntity(entity: Unit | Building): entity is Building {
  return (entity as Building).queue !== undefined;
}

function makePlayer(team: Team, name: string): PlayerState {
  return {
    team,
    name,
    mass: ECONOMY.startMass,
    energy: ECONOMY.startEnergy,
    massCap: ECONOMY.baseMassCap,
    energyCap: ECONOMY.baseEnergyCap,
    incomeMass: 0,
    incomeEnergy: 0,
    drainMass: 0,
    drainEnergy: 0,
    stallRatio: 1,
    stalled: false,
    builtUnits: 0,
    lostUnits: 0,
    builtBuildings: 0,
    destroyedEnemyUnits: 0,
    destroyedEnemyBuildings: 0,
    reclaimedMass: 0,
  };
}

export class Simulation {
  readonly seed: number;
  readonly mapId: MapId;
  readonly map: MapData;
  readonly players: [PlayerState, PlayerState];
  units: Unit[] = [];
  buildings: Building[] = [];
  blueprints: Blueprint[] = [];
  wrecks: Wreck[] = [];
  projectiles: Projectile[] = [];
  events: SimEvent[] = [];
  time = 0;
  nextId = 1;
  result: { winner: Team; reason: string } | null = null;
  /** Gloam strain for this match (enemy only). Chosen deterministically from the seed + map. */
  readonly strain: Strain;
  /** AI doctrine shown at match start. Defaults to Steward; the AI controller sets it for the difficulty. */
  doctrine: DoctrineDef;
  /** True once a solo AI controller is driving team 1 (boss spawns only in solo). */
  aiControlled = false;
  /** Difficulty of the solo AI once known ('easy' | 'normal' | 'hard'). */
  soloDifficulty: Difficulty | null = null;
  /** Tide Leviathan state for the HUD boss bar and renderer. */
  boss: BossState;
  /** Active Blight elite death patches. */
  patches: BlightPatch[] = [];
  private bossMinionIds: number[] = [];
  private pendingResult: { winner: Team; timer: number } | null = null;
  private entities = new Map<number, Unit | Building>();
  private unitGrid = new Map<number, Unit[]>();
  private gridCols = Math.ceil(MAP_WIDTH / CELL);
  private lastAlertAt: [number, number] = [-99, -99];
  private navStates = new Map<number, NavState>();

  constructor(seed = 0, names?: [string, string], mapId: MapId = DEFAULT_MAP_ID) {
    // The map id and seed are shared by both online clients so they build the
    // exact same match state from tick 0.
    this.seed = seed >>> 0;
    this.mapId = mapId;
    this.map = createMapData(mapId);
    // One enemy strain per match, deterministic from the shared seed (+ map salt).
    // Seed 0 (default solo) gives Husk on Ashen Vale and Thornback on The Riftmere;
    // pass a varied seed in solo to rotate strains per match.
    const mapSalt = mapId === 'rift-narrows' ? 1 : 0;
    this.strain = STRAIN_ORDER[(this.seed + mapSalt) % STRAIN_ORDER.length];
    this.doctrine = DOCTRINES.steward;
    this.boss = {
      active: false,
      spawned: false,
      id: null,
      name: BOSS_DEF.name,
      phase: 1,
      hp: 0,
      maxHp: BOSS_DEF.hp,
      coreOpen: 0,
      abilityCount: 0,
    };
    this.players = [makePlayer(0, names?.[0] ?? 'Vanguard'), makePlayer(1, names?.[1] ?? 'Gloam AI')];
    this.spawnCommander(0);
    this.spawnCommander(1);
    this.recomputeIncome(0);
    this.recomputeIncome(1);
    this.rebuildGrid();
    const sd = STRAINS[this.strain];
    this.events.push({ type: 'gloamStrain', team: 1, strain: this.strain, name: sd.name, role: sd.role, desc: sd.desc });
  }

  // ---------------------------------------------------------------------------
  // Entity lookup and creation
  // ---------------------------------------------------------------------------

  getEntity(id: number | null | undefined): Unit | Building | null {
    if (id === null || id === undefined) return null;
    return this.entities.get(id) ?? null;
  }

  getUnit(id: number | null | undefined): Unit | null {
    const e = this.getEntity(id);
    return e && !isBuildingEntity(e) ? e : null;
  }

  getBuilding(id: number | null | undefined): Building | null {
    const e = this.getEntity(id);
    return e && isBuildingEntity(e) ? e : null;
  }

  getCommander(team: Team): Unit | null {
    for (const u of this.units) {
      if (u.team === team && u.kind === 'commander' && !u.dead) return u;
    }
    return null;
  }

  getFactory(team: Team): Building | null {
    for (const b of this.buildings) {
      if (b.team === team && b.kind === 'factory' && !b.dead) return b;
    }
    return null;
  }

  getWreck(id: number | null | undefined): Wreck | null {
    if (id === null || id === undefined) return null;
    return this.wrecks.find((w) => w.id === id) ?? null;
  }

  private removeWreck(wreck: Wreck): void {
    const idx = this.wrecks.indexOf(wreck);
    if (idx >= 0) this.wrecks.splice(idx, 1);
  }

  private addWreck(
    team: Team,
    source: 'unit' | 'building',
    kind: UnitKind | BuildingKind,
    x: number,
    y: number,
    radius: number,
    mass: number,
  ): void {
    const wreck: Wreck = {
      id: this.nextId++,
      team,
      source,
      kind,
      x,
      y,
      radius,
      rotation: ((Math.sin(x * 0.011 + y * 0.017) + 1) / 2) * Math.PI * 2,
      mass,
      maxMass: mass,
    };
    this.wrecks.push(wreck);
    if (this.wrecks.length > 110) this.wrecks.shift();
  }

  private spawnCommander(team: Team): Unit {
    const spawn = team === 0 ? this.map.playerSpawn : this.map.enemySpawn;
    const facing = Math.atan2(MAP_HEIGHT / 2 - spawn.y, MAP_WIDTH / 2 - spawn.x);
    const unit = this.createUnit(team, 'commander', spawn.x, spawn.y, facing);
    return unit;
  }

  private createUnit(team: Team, kind: UnitKind, x: number, y: number, facing = 0, opts?: SpawnOptions): Unit {
    const def = unitDef(kind);
    const id = this.nextId++;
    const isBoss = !!opts?.isBoss;
    const enemyCombat = team === 1 && kind !== 'commander' && kind !== 'builder' && !isBoss;
    let variant: HollowVariant = opts?.variant ?? 'none';
    if (!opts?.variant && enemyCombat) variant = HOLLOW_BY_KIND[kind] ?? 'none';
    let strain: Strain | null = null;
    if (isBoss || opts?.noStrain) strain = null;
    else if (opts?.strain !== undefined) strain = opts.strain;
    else if (enemyCombat) strain = this.strain;
    if (variant === 'none' && opts?.bossSummon) variant = 'skitter';
    const vd = HOLLOW_VARIANTS[variant];
    const sd = strain ? STRAINS[strain] : null;
    const elite = opts?.elite ?? null;
    const eliteMul = elite ? ELITES[elite].hpMul : 1;
    const maxHp = isBoss ? BOSS_DEF.hp : def.hp * vd.hpMul * (sd ? sd.hpMul : 1) * eliteMul;
    const radius = isBoss ? BOSS_DEF.radius : def.radius;
    const unit: Unit = {
      id,
      team,
      kind,
      def,
      variant,
      strain,
      elite,
      isBoss,
      telegraph: null,
      coreOpen: 0,
      strikePause: strain === 'husk' && !isBoss ? -1 : 0,
      fleeing: false,
      healTimer: elite === 'mend' ? ELITES.mend.pulseInterval : 0,
      slamTimer: isBoss ? 4 : 0,
      drainBudget: 0,
      drainTimer: 0,
      enraged: false,
      retreating: false,
      x: clamp(x, radius + 8, MAP_WIDTH - radius - 8),
      y: clamp(y, radius + 8, MAP_HEIGHT - radius - 8),
      radius,
      hp: maxHp,
      maxHp,
      facing,
      aimAngle: facing,
      order: { type: 'idle' },
      targetId: null,
      cooldown: 0.2 + ((id * 13) % 10) * 0.03,
      scanTimer: (id % 9) * 0.04,
      stuckTime: 0,
      lastX: x,
      lastY: y,
      spawnGrace: 0.35,
      dead: false,
    };
    this.units.push(unit);
    this.entities.set(id, unit);
    return unit;
  }

  // ---------------------------------------------------------------------------
  // Gloam stats (Hollow variants + strain + auras + boss)
  // ---------------------------------------------------------------------------

  /** +15% speed from the nearest living Hollow Cantor on the same team (never stacks). */
  private cantorAura(u: Unit): number {
    if (u.team !== 1 || u.isBoss || u.kind === 'builder' || u.kind === 'commander') return 1;
    let best = 1;
    for (const c of this.units) {
      if (c.dead || c.team !== u.team || c.variant !== 'cantor' || c.id === u.id) continue;
      const ar = HOLLOW_VARIANTS.cantor.auraRadius;
      if (Math.hypot(c.x - u.x, c.y - u.y) <= ar) best = Math.max(best, HOLLOW_VARIANTS.cantor.auraSpeed);
    }
    return best;
  }

  private speedOf(u: Unit): number {
    const def = u.def;
    if (u.isBoss) return BOSS_DEF.speedRef * BOSS_DEF.speedMul * (u.enraged ? BOSS_DEF.enrageSpeedMul : 1);
    if (u.team !== 1 || u.kind === 'commander' || u.kind === 'builder') return def.speed;
    let sp = def.speed * HOLLOW_VARIANTS[u.variant].speedMul * (u.strain ? STRAINS[u.strain].speedMul : 1);
    sp *= this.cantorAura(u);
    if (u.fleeing) sp *= 1.35;
    return sp;
  }

  private rangeOf(u: Unit): number {
    if (u.isBoss) return BOSS_DEF.range;
    const def = u.def;
    if (u.team !== 1 || u.kind === 'commander' || u.kind === 'builder') return def.range;
    return def.range * HOLLOW_VARIANTS[u.variant].rangeMul * (u.strain ? STRAINS[u.strain].rangeMul : 1);
  }

  private acquireOf(u: Unit): number {
    const def = u.def;
    if (u.isBoss) return BOSS_DEF.range + 90;
    const ratio = def.range > 0 ? this.rangeOf(u) / def.range : 1;
    return def.acquireRange * ratio;
  }

  private damageOf(u: Unit): number {
    const def = u.def;
    if (u.isBoss) return BOSS_DEF.damage;
    if (u.team !== 1 || u.kind === 'commander' || u.kind === 'builder') return def.damage;
    return def.damage * HOLLOW_VARIANTS[u.variant].damageMul * (u.strain ? STRAINS[u.strain].damageMul : 1);
  }

  private cooldownOf(u: Unit): number {
    if (u.isBoss) return BOSS_DEF.cooldown * (u.enraged ? BOSS_DEF.enrageCooldownMul : 1);
    return u.def.cooldown;
  }

  private targetPreference(u: Unit): TargetPreference {
    if (u.team !== 1 || u.isBoss || !u.strain || u.kind === 'builder' || u.kind === 'commander') return 'balanced';
    if (u.strain === 'husk') return 'preferSquishy';
    if (u.strain === 'thornback') return 'preferBuildings';
    return 'balanced';
  }

  /** True when a player unit stands inside any Blight patch (damage and healing are affected once, never stacked). */
  inBlightPatch(x: number, y: number, radius = 0): boolean {
    for (const p of this.patches) {
      if (p.ttl > 0 && Math.hypot(p.x - x, p.y - y) <= p.radius + radius) return true;
    }
    return false;
  }

  /**
   * Promote an enemy unit to a Gloam elite (HP x2.5 + aura). Called by the AI when a wave forms.
   * Max 2 elite kinds per wave and one unit per kind are enforced by the AI; only team 1 is allowed.
   */
  promoteElite(unitId: number, elite: EliteKind): boolean {
    const u = this.getUnit(unitId);
    if (!u || u.dead || u.team !== 1 || u.isBoss || u.elite) return false;
    if (u.kind === 'commander' || u.kind === 'builder') return false;
    if (elite === 'mend' && (this.boss.active || this.boss.spawned)) return false;
    u.elite = elite;
    const mul = ELITES[elite].hpMul;
    u.maxHp *= mul;
    u.hp = Math.min(u.maxHp, u.hp * mul);
    if (elite === 'mend') u.healTimer = ELITES.mend.pulseInterval;
    if (elite === 'blight') u.variant = u.variant; // keep Hollow variant; tell comes from elite art
    this.events.push({ type: 'eliteSpawn', team: 1, id: u.id, elite, x: u.x, y: u.y });
    return true;
  }

  // ---------------------------------------------------------------------------
  // Income
  // ---------------------------------------------------------------------------

  recomputeIncome(team: Team): void {
    let mass = 0;
    let energy = 0;
    let massCap = ECONOMY.baseMassCap;
    let energyCap = ECONOMY.baseEnergyCap;
    const commander = this.getCommander(team);
    if (commander) {
      mass += commander.def.passiveMass ?? 0;
      energy += commander.def.passiveEnergy ?? 0;
    }
    for (const b of this.buildings) {
      if (b.dead || b.team !== team) continue;
      if (b.kind === 'extractor') {
        const node = b.nodeId !== null ? this.map.nodes[b.nodeId] : null;
        const richness = node?.richness ?? 1;
        mass += ECONOMY.extractorMassRate * richness;
      } else if (b.kind === 'extractor2') {
        mass += ECONOMY.extractor2MassRate;
      } else if (b.kind === 'generator') {
        energy += b.boosted ? ECONOMY.ventGeneratorEnergyRate : ECONOMY.generatorEnergyRate;
      } else if (b.kind === 'energyStorage') {
        energyCap += b.def.energyCapBonus ?? 0;
      } else if (b.kind === 'massStorage') {
        massCap += b.def.massCapBonus ?? 0;
      }
    }
    const p = this.players[team];
    p.incomeMass = mass;
    p.incomeEnergy = energy;
    p.massCap = massCap;
    p.energyCap = energyCap;
    p.mass = Math.min(p.mass, massCap);
    p.energy = Math.min(p.energy, energyCap);
  }

  /** True when `team` has vision of a world position: near its own units/buildings or inside a radar circle. */
  isPositionVisibleTo(team: Team, x: number, y: number, radius = 0): boolean {
    for (const b of this.buildings) {
      if (b.dead || b.team !== team) continue;
      const d = Math.hypot(x - b.x, y - b.y);
      if (b.def.sensorRadius && d <= b.def.sensorRadius + radius) return true;
      if (d <= b.radius + 260 + radius) return true;
    }
    for (const u of this.units) {
      if (u.dead || u.team !== team) continue;
      if (Math.hypot(x - u.x, y - u.y) <= u.def.vision + radius) return true;
    }
    return false;
  }

  /** True when `team` can see an enemy entity: near its own units/buildings or inside a radar circle. */
  isVisibleTo(team: Team, entity: Unit | Building): boolean {
    if (entity.team === team) return true;
    return this.isPositionVisibleTo(team, entity.x, entity.y, entity.radius);
  }

  // ---------------------------------------------------------------------------
  // Placement
  // ---------------------------------------------------------------------------

  canPlace(
    team: Team,
    kind: BuildingKind,
    rawX: number,
    rawY: number,
    ignoreRange = false,
    builderId: number | null = null,
  ): PlacementResult {
    const def = BUILDING_DEFS[kind];
    const r = def.radius;
    let x = rawX;
    let y = rawY;
    let nodeId: number | null = null;
    let boosted = false;
    let snapped = false;
    let reason = '';

    if (this.blueprints.filter((bp) => bp.team === team).length >= ECONOMY.queueLimit) {
      return {
        valid: false,
        x,
        y,
        nodeId: null,
        boosted: false,
        snapped: false,
        reason: `Build queue is full (${ECONOMY.queueLimit} max)`,
      };
    }

    if (kind === 'extractor2') {
      let bestFree: ResourceNode | null = null;
      let bestFreeDist = 110;
      let occupiedNear = false;
      for (const node of this.map.nodes) {
        if (node.type !== 'mass' || node.richness <= 1) continue;
        const d = Math.hypot(node.x - x, node.y - y);
        if (node.reservedBy !== null) {
          if (d < 80) occupiedNear = true;
          continue;
        }
        if (d < bestFreeDist) {
          bestFreeDist = d;
          bestFree = node;
        }
      }
      if (bestFree) {
        nodeId = bestFree.id;
        x = bestFree.x;
        y = bestFree.y;
        boosted = true;
        snapped = true;
      } else {
        return {
          valid: false,
          x,
          y,
          nodeId: null,
          boosted: false,
          snapped: false,
          reason: occupiedNear ? 'That rich deposit is already in use' : 'Place Deep Extractor on a free rich deposit',
        };
      }
    } else if (kind === 'extractor') {
      let bestFree: ResourceNode | null = null;
      let bestFreeDist = 96;
      let occupiedNear = false;
      for (const node of this.map.nodes) {
        if (node.type !== 'mass') continue;
        const d = Math.hypot(node.x - x, node.y - y);
        if (node.reservedBy !== null) {
          if (d < 70) occupiedNear = true;
          continue;
        }
        if (d < bestFreeDist) {
          bestFreeDist = d;
          bestFree = node;
        }
      }
      if (bestFree) {
        nodeId = bestFree.id;
        x = bestFree.x;
        y = bestFree.y;
        boosted = bestFree.richness > 1;
        snapped = true;
      } else {
        return {
          valid: false,
          x,
          y,
          nodeId: null,
          boosted: false,
          snapped: false,
          reason: occupiedNear ? 'That mass deposit is already taken' : 'Place on an amber mass deposit',
        };
      }
    } else if (kind === 'generator') {
      let bestFree: ResourceNode | null = null;
      let bestFreeDist = 76;
      let occupiedNear = false;
      for (const node of this.map.nodes) {
        if (node.type !== 'vent') continue;
        const d = Math.hypot(node.x - x, node.y - y);
        if (node.reservedBy !== null) {
          if (d < 58) occupiedNear = true;
          continue;
        }
        if (d < bestFreeDist) {
          bestFreeDist = d;
          bestFree = node;
        }
      }
      if (bestFree) {
        nodeId = bestFree.id;
        x = bestFree.x;
        y = bestFree.y;
        boosted = true;
        snapped = true;
      } else if (occupiedNear) {
        return {
          valid: false,
          x,
          y,
          nodeId: null,
          boosted: false,
          snapped: false,
          reason: 'That energy vent is already in use',
        };
      }
    }

    const margin = MIN_BUILD_EDGE + r * 0.35;
    if (x < margin || y < margin || x > MAP_WIDTH - margin || y > MAP_HEIGHT - margin) {
      return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Outside the map edge' };
    }

    for (const node of this.map.nodes) {
      if (node.id === nodeId) continue;
      if (Math.hypot(node.x - x, node.y - y) < node.radius + r * 0.55) {
        return {
          valid: false,
          x,
          y,
          nodeId,
          boosted,
          snapped,
          reason: node.type === 'mass' ? 'Blocked by a mass deposit' : 'Blocked by an energy vent',
        };
      }
    }

    for (const ob of this.map.obstacles) {
      if (Math.hypot(ob.x - x, ob.y - y) < ob.radius + r * 0.62) {
        const reason = ob.type === 'water' ? 'Blocked by water' : ob.type === 'cliff' ? 'Blocked by cliffs' : 'Blocked by rock';
        return { valid: false, x, y, nodeId, boosted, snapped, reason };
      }
    }

    for (const b of this.buildings) {
      if (b.dead) continue;
      if (Math.hypot(b.x - x, b.y - y) < b.radius + r + 6) {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Not enough clear ground' };
      }
    }
    for (const bp of this.blueprints) {
      const bpr = bp.def.radius;
      if (Math.hypot(bp.x - x, bp.y - y) < bpr + r + 6) {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Not enough clear ground' };
      }
    }

    if (builderId !== null) {
      const builder = this.getUnit(builderId);
      if (!builder || builder.dead || builder.team !== team || builder.kind !== 'builder') {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Builder is not available' };
      }
      if (!(builder.def.canBuild ?? []).includes(kind)) {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'A Sapper Engineer cannot build that' };
      }
      if (!ignoreRange) {
        if (Math.hypot(builder.x - x, builder.y - y) < r + 16) {
          return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Builder is in the way' };
        }
        const buildRange = builder.def.buildRange ?? 300;
        if (Math.hypot(builder.x - x, builder.y - y) > buildRange) {
          return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Too far from Builder' };
        }
      }
    } else if (!ignoreRange) {
      const commander = this.getCommander(team);
      if (!commander) {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'No Commander' };
      }
      if (Math.hypot(commander.x - x, commander.y - y) < r + 20) {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Commander is in the way' };
      }
      const buildRange = commander.def.buildRange ?? 0;
      if (Math.hypot(commander.x - x, commander.y - y) > buildRange) {
        return { valid: false, x, y, nodeId, boosted, snapped, reason: 'Too far from Commander' };
      }
    }

    return { valid: true, x, y, nodeId, boosted, snapped, reason };
  }

  placeBlueprint(
    team: Team,
    kind: BuildingKind,
    x: number,
    y: number,
    ignoreRange = false,
    builderId: number | null = null,
  ): PlaceOutcome {
    const check = this.canPlace(team, kind, x, y, ignoreRange, builderId);
    if (!check.valid) return { blueprint: null, reason: check.reason };
    const def = BUILDING_DEFS[kind];
    const id = this.nextId++;
    const bp: Blueprint = {
      id,
      team,
      kind,
      def,
      x: check.x,
      y: check.y,
      progress: 0,
      nodeId: check.nodeId,
      boosted: check.boosted,
      builderId,
    };
    this.blueprints.push(bp);
    if (check.nodeId !== null) this.map.nodes[check.nodeId].reservedBy = id;
    const worker = builderId !== null ? this.getUnit(builderId) : this.getCommander(team);
    if (worker && worker.team === team) {
      worker.order = { type: 'idle' };
      worker.targetId = null;
      worker.scanTimer = 0;
    }
    this.events.push({ type: 'buildPlaced', team, kind, x: check.x, y: check.y, id });
    return { blueprint: bp, reason: '' };
  }

  private refundCost(team: Team, cost: { mass: number; energy: number }): { mass: number; energy: number } {
    const p = this.players[team];
    const refund = {
      mass: Math.floor(cost.mass * RECLAIM.refundFraction),
      energy: Math.floor(cost.energy * RECLAIM.refundFraction),
    };
    p.mass = Math.min(p.massCap, p.mass + refund.mass);
    p.energy = Math.min(p.energyCap, p.energy + refund.energy);
    return refund;
  }

  /** Cancel a queued or in-progress structure and return half of its cost. */
  cancelBlueprint(team: Team, blueprintId: number): { refunded: { mass: number; energy: number }; kind: BuildingKind } | null {
    const idx = this.blueprints.findIndex((bp) => bp.id === blueprintId && bp.team === team);
    if (idx < 0) return null;
    const bp = this.blueprints[idx];
    this.blueprints.splice(idx, 1);
    if (bp.nodeId !== null) {
      const node = this.map.nodes[bp.nodeId];
      if (node && node.reservedBy === bp.id) node.reservedBy = null;
    }
    const refunded = this.refundCost(team, bp.def.cost);
    this.events.push({
      type: 'notice',
      team,
      text: `Cancelled ${bp.def.name}. Refunded ${refunded.mass}M · ${refunded.energy}E.`,
      tone: 'info',
    });
    return { refunded, kind: bp.kind };
  }

  /** Cancel a factory queue item and return half of its cost. */
  cancelFactoryItem(
    team: Team,
    buildingId: number,
    index: number,
  ): { refunded: { mass: number; energy: number }; kind: UnitKind } | null {
    const b = this.getBuilding(buildingId);
    if (!b || b.dead || b.team !== team || b.kind !== 'factory') return null;
    if (index < 0 || index >= b.queue.length) return null;
    const [kind] = b.queue.splice(index, 1);
    if (index === 0) b.progress = 0;
    const def = unitDef(kind);
    const refunded = this.refundCost(team, def.cost);
    this.events.push({
      type: 'notice',
      team,
      text: `Cancelled ${def.name}. Refunded ${refunded.mass}M · ${refunded.energy}E.`,
      tone: 'info',
    });
    return { refunded, kind };
  }

  // ---------------------------------------------------------------------------
  // Player / AI commands
  // ---------------------------------------------------------------------------

  /** Field units alive for a team. Commanders are not counted against the army cap. */
  getArmyCount(team: Team): number {
    let n = 0;
    for (const u of this.units) {
      if (!u.dead && u.team === team && u.kind !== 'commander') n++;
    }
    return n;
  }

  /** Units queued in this team's factories (including the one in production). */
  getQueuedCount(team: Team): number {
    let n = 0;
    for (const b of this.buildings) {
      if (!b.dead && b.team === team && b.kind === 'factory') n += b.queue.length;
    }
    return n;
  }

  queueUnit(team: Team, buildingId: number, kind: UnitKind): boolean {
    const b = this.getBuilding(buildingId);
    if (!b || b.dead || b.team !== team || b.kind !== 'factory') return false;
    if (b.queue.length >= ECONOMY.queueLimit) return false;
    if (this.getArmyCount(team) + this.getQueuedCount(team) >= ECONOMY.unitCap) return false;
    b.queue.push(kind);
    return true;
  }

  setRally(team: Team, buildingId: number, x: number, y: number): boolean {
    const b = this.getBuilding(buildingId);
    if (!b || b.dead || b.team !== team || b.kind !== 'factory') return false;
    b.rallyX = clamp(x, 40, MAP_WIDTH - 40);
    b.rallyY = clamp(y, 40, MAP_HEIGHT - 40);
    this.events.push({ type: 'moveMarker', x: b.rallyX, y: b.rallyY, team, mode: 'rally' });
    return true;
  }

  commandUnits(team: Team, ids: number[], type: 'move' | 'attackMove', x: number, y: number): number {
    const units: Unit[] = [];
    for (const id of ids) {
      const u = this.getUnit(id);
      if (u && !u.dead && u.team === team) units.push(u);
    }
    if (units.length === 0) return 0;

    let cx = 0;
    let cy = 0;
    for (const u of units) {
      cx += u.x;
      cy += u.y;
    }
    cx /= units.length;
    cy /= units.length;
    let maxOffset = 0;
    for (const u of units) maxOffset = Math.max(maxOffset, Math.hypot(u.x - cx, u.y - cy));
    const scale = maxOffset > 135 ? 135 / maxOffset : 1;

    const tx = clamp(x, 28, MAP_WIDTH - 28);
    const ty = clamp(y, 28, MAP_HEIGHT - 28);
    for (const u of units) {
      const destX = units.length === 1 ? tx : clamp(tx + (u.x - cx) * scale, 24, MAP_WIDTH - 24);
      const destY = units.length === 1 ? ty : clamp(ty + (u.y - cy) * scale, 24, MAP_HEIGHT - 24);
      u.order = { type, x: destX, y: destY };
      u.targetId = null;
      u.scanTimer = 0;
      u.stuckTime = 0;
    }
    this.events.push({ type: 'moveMarker', x: tx, y: ty, team, mode: type === 'attackMove' ? 'attack' : 'move' });
    return units.length;
  }

  commandAttack(team: Team, ids: number[], targetId: number): number {
    const target = this.getEntity(targetId);
    if (!target || target.dead || target.team === team) return 0;
    let count = 0;
    for (const id of ids) {
      const u = this.getUnit(id);
      if (!u || u.dead || u.team !== team) continue;
      u.order = { type: 'attack', targetId };
      u.targetId = targetId;
      u.scanTimer = 0;
      u.stuckTime = 0;
      count++;
    }
    if (count > 0) {
      this.events.push({ type: 'moveMarker', x: target.x, y: target.y, team, mode: 'attack' });
    }
    return count;
  }

  commandStop(team: Team, ids: number[]): number {
    let count = 0;
    for (const id of ids) {
      const u = this.getUnit(id);
      if (!u || u.dead || u.team !== team) continue;
      u.order = { type: 'idle' };
      u.targetId = null;
      u.scanTimer = 0;
      u.stuckTime = 0;
      count++;
    }
    return count;
  }

  /** Order Commanders and builders to reclaim a wreck for Mass. Other unit types ignore the order. */
  commandReclaim(team: Team, ids: number[], wreckId: number): number {
    const wreck = this.getWreck(wreckId);
    if (!wreck || wreck.mass <= 0.01) return 0;
    let count = 0;
    for (const id of ids) {
      const u = this.getUnit(id);
      if (!u || u.dead || u.team !== team || !u.def.canReclaim) continue;
      u.order = { type: 'reclaim', wreckId };
      u.targetId = null;
      u.scanTimer = 0;
      u.stuckTime = 0;
      count++;
    }
    if (count > 0) this.events.push({ type: 'moveMarker', x: wreck.x, y: wreck.y, team, mode: 'move' });
    return count;
  }

  /** The unit assigned to a blueprint, or the Commander for Commander-queued blueprints. */
  getBlueprintBuilder(bp: Blueprint): Unit | null {
    if (bp.builderId !== null) {
      const bu = this.getUnit(bp.builderId);
      if (bu && !bu.dead && bu.team === bp.team) return bu;
    }
    return this.getCommander(bp.team);
  }

  /** A blueprint advances only when its assigned worker is in range. Commander blueprints run one at a time. */
  isBlueprintActive(bp: Blueprint): boolean {
    if (bp.builderId !== null) {
      const bu = this.getUnit(bp.builderId);
      if (!bu || bu.dead || bu.team !== bp.team || bu.kind !== 'builder') return false;
      return Math.hypot(bu.x - bp.x, bu.y - bp.y) <= (bu.def.buildRange ?? 300);
    }
    const first = this.blueprints.find((b) => b.team === bp.team && b.builderId === null);
    if (!first || first.id !== bp.id) return false;
    const commander = this.getCommander(bp.team);
    if (!commander) return false;
    return Math.hypot(commander.x - bp.x, commander.y - bp.y) <= (COMMANDER_DEF.buildRange ?? 470);
  }

  // ---------------------------------------------------------------------------
  // Main update
  // ---------------------------------------------------------------------------

  update(dt: number): void {
    if (this.result) return;
    this.time += dt;

    this.updateConstruction(dt);
    this.rebuildGrid();
    this.updateProjectiles(dt);
    this.updateBuildingsCombat(dt);
    this.updateGloam(dt);
    this.updateUnits(dt);
    this.cleanupDead();

    if (this.pendingResult && !this.result) {
      this.pendingResult.timer -= dt;
      if (this.pendingResult.timer <= 0) {
        this.result = {
          winner: this.pendingResult.winner,
          reason:
            this.pendingResult.winner === 0
              ? 'Enemy Commander destroyed'
              : 'Your Commander was destroyed',
        };
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Economy flow, construction and factory production
  // ---------------------------------------------------------------------------

  private updateConstruction(dt: number): void {
    interface ActiveBP {
      bp: Blueprint;
      worker: Unit;
    }
    interface ActiveFactory {
      b: Building;
      def: UnitDef;
    }

    for (const team of [0, 1] as Team[]) {
      const player = this.players[team];
      const commander = this.getCommander(team);

      const activeBps: ActiveBP[] = [];
      let commanderTurnTaken = false;
      for (const bp of this.blueprints) {
        if (bp.team !== team) continue;
        if (bp.builderId !== null) {
          const bu = this.getUnit(bp.builderId);
          if (bu && !bu.dead && bu.team === team && bu.kind === 'builder') {
            const range = bu.def.buildRange ?? 300;
            if (Math.hypot(bu.x - bp.x, bu.y - bp.y) <= range + BP_ACTIVE_PADDING) {
              activeBps.push({ bp, worker: bu });
            }
            continue;
          }
          // The builder is gone. The Commander takes over this blueprint in queue order.
          bp.builderId = null;
        }
        if (commanderTurnTaken) continue;
        commanderTurnTaken = true;
        if (!commander) continue;
        const buildRange = commander.def.buildRange ?? 0;
        if (Math.hypot(commander.x - bp.x, commander.y - bp.y) <= buildRange + BP_ACTIVE_PADDING) {
          activeBps.push({ bp, worker: commander });
        }
      }

      const activeFactories: ActiveFactory[] = [];
      for (const b of this.buildings) {
        if (b.dead || b.team !== team || b.kind !== 'factory' || b.queue.length === 0) continue;
        const kind = b.queue[0];
        const def = unitDef(kind);
        activeFactories.push({ b, def });
      }

      let demandMass = 0;
      let demandEnergy = 0;
      for (const a of activeBps) {
        demandMass += a.bp.def.cost.mass / a.bp.def.buildTime;
        demandEnergy += a.bp.def.cost.energy / a.bp.def.buildTime;
      }
      for (const a of activeFactories) {
        demandMass += a.def.cost.mass / a.def.buildTime;
        demandEnergy += a.def.cost.energy / a.def.buildTime;
      }

      let ratioM = 1;
      let ratioE = 1;
      if (demandMass > 0.0001) {
        ratioM = clamp((player.incomeMass + player.mass / ECONOMY.reserveSeconds) / demandMass, 0, 1);
      }
      if (demandEnergy > 0.0001) {
        ratioE = clamp((player.incomeEnergy + player.energy / ECONOMY.reserveSeconds) / demandEnergy, 0, 1);
      }
      const ratio = Math.min(ratioM, ratioE);

      player.mass = clamp(
        player.mass + (player.incomeMass - demandMass * ratio) * dt,
        0,
        player.massCap,
      );
      player.energy = clamp(
        player.energy + (player.incomeEnergy - demandEnergy * ratio) * dt,
        0,
        player.energyCap,
      );
      player.drainMass = demandMass;
      player.drainEnergy = demandEnergy;
      player.stallRatio = ratio;
      player.stalled = (demandMass > 0.001 || demandEnergy > 0.001) && ratio < 0.992;

      for (const a of activeBps) {
        a.bp.progress += (dt / a.bp.def.buildTime) * ratio;
      }
      for (const a of activeFactories) {
        a.b.progress += (dt / a.def.buildTime) * ratio;
      }
    }

    // Complete blueprints (may be completed by either team)
    const completed: Blueprint[] = [];
    for (const bp of this.blueprints) {
      if (bp.progress >= 1) completed.push(bp);
    }
    for (const bp of completed) this.finishBlueprint(bp);

    // Complete factory items
    for (const b of this.buildings) {
      if (b.dead || b.kind !== 'factory' || b.queue.length === 0) continue;
      if (b.progress >= 1) {
        const kind = b.queue.shift() as UnitKind;
        b.progress = 0;
        this.spawnFromFactory(b, kind);
      }
    }
  }

  private finishBlueprint(bp: Blueprint): void {
    const idx = this.blueprints.indexOf(bp);
    if (idx >= 0) this.blueprints.splice(idx, 1);
    const def = bp.def;
    const cx = MAP_WIDTH / 2;
    const cy = MAP_HEIGHT / 2;
    let rdx = cx - bp.x;
    let rdy = cy - bp.y;
    const rl = Math.hypot(rdx, rdy) || 1;
    rdx /= rl;
    rdy /= rl;
    const building: Building = {
      id: bp.id,
      team: bp.team,
      kind: bp.kind,
      def,
      x: bp.x,
      y: bp.y,
      radius: def.radius,
      hp: def.hp,
      maxHp: def.hp,
      aimAngle: Math.atan2(rdy, rdx),
      cooldown: 0,
      targetId: null,
      scanTimer: (bp.id % 5) * 0.05,
      nodeId: bp.nodeId,
      boosted: bp.boosted,
      queue: [],
      progress: 0,
      rallyX: clamp(bp.x + rdx * 185, 40, MAP_WIDTH - 40),
      rallyY: clamp(bp.y + rdy * 185, 40, MAP_HEIGHT - 40),
      dead: false,
      hitTimer: 0,
    };
    this.buildings.push(building);
    this.entities.set(building.id, building);
    this.players[bp.team].builtBuildings++;
    this.recomputeIncome(bp.team);
    this.events.push({
      type: 'buildComplete',
      team: bp.team,
      kind: bp.kind,
      x: bp.x,
      y: bp.y,
      id: bp.id,
    });
  }

  private spawnFromFactory(factory: Building, kind: UnitKind): void {
    const def = unitDef(kind);
    const dx = factory.rallyX - factory.x;
    const dy = factory.rallyY - factory.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const side = ((factory.id + this.nextId) % 5) - 2;
    const spawnDist = factory.radius + def.radius + 13;
    const sx = factory.x + ux * spawnDist + -uy * side * 5;
    const sy = factory.y + uy * spawnDist + ux * side * 5;
    const unit = this.createUnit(factory.team, kind, sx, sy, Math.atan2(uy, ux));
    unit.order = {
      type: 'move',
      x: clamp(factory.rallyX + -uy * side * 14, 26, MAP_WIDTH - 26),
      y: clamp(factory.rallyY + ux * side * 14, 26, MAP_HEIGHT - 26),
    };
    this.players[factory.team].builtUnits++;
    this.events.push({
      type: 'unitSpawned',
      team: factory.team,
      kind,
      x: unit.x,
      y: unit.y,
      id: unit.id,
    });
  }

  // ---------------------------------------------------------------------------
  // Spatial grid
  // ---------------------------------------------------------------------------

  private cellKey(x: number, y: number): number {
    const cx = clamp(Math.floor(x / CELL), 0, this.gridCols - 1);
    const cy = Math.max(0, Math.floor(y / CELL));
    return cy * this.gridCols + cx;
  }

  private rebuildGrid(): void {
    this.unitGrid.clear();
    for (const u of this.units) {
      if (u.dead) continue;
      const key = this.cellKey(u.x, u.y);
      const bucket = this.unitGrid.get(key);
      if (bucket) bucket.push(u);
      else this.unitGrid.set(key, [u]);
    }
  }

  private forEachNearbyUnit(x: number, y: number, radius: number, fn: (u: Unit) => void): void {
    const minCx = Math.max(0, Math.floor((x - radius) / CELL));
    const maxCx = Math.min(this.gridCols - 1, Math.floor((x + radius) / CELL));
    const maxCy = Math.floor((MAP_HEIGHT - 1) / CELL);
    const minCy = Math.max(0, Math.floor((y - radius) / CELL));
    const hiCy = Math.min(maxCy, Math.floor((y + radius) / CELL));
    for (let cy = minCy; cy <= hiCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.unitGrid.get(cy * this.gridCols + cx);
        if (!bucket) continue;
        for (const u of bucket) {
          if (!u.dead) fn(u);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Targeting and combat
  // ---------------------------------------------------------------------------

  private inWeaponRange(unit: Unit, target: Unit | Building): boolean {
    const d = Math.hypot(target.x - unit.x, target.y - unit.y);
    return d - target.radius * 0.55 <= this.rangeOf(unit);
  }

  private findNearestEnemy(
    team: Team,
    x: number,
    y: number,
    maxRange: number,
    prefer: TargetPreference = 'balanced',
  ): Unit | Building | null {
    let best: Unit | Building | null = null;
    let bestScore = maxRange;
    this.forEachNearbyUnit(x, y, maxRange + 24, (u) => {
      if (u.team === team || u.dead) return;
      if (u.elite === 'drain' && u.fleeing) return;
      const d = Math.hypot(u.x - x, u.y - y) - u.radius * 0.5;
      if (d > maxRange) return;
      // Speed strain (Husk): runs at workers and ranged units first.
      const squishy = u.kind === 'builder' || u.def.range >= 200;
      const score = prefer === 'preferSquishy' && squishy ? d * 0.45 : d;
      if (score < bestScore) {
        bestScore = score;
        best = u;
      }
    });
    for (const b of this.buildings) {
      if (b.dead || b.team === team) continue;
      const d = Math.hypot(b.x - x, b.y - y) - b.radius * 0.55;
      if (d > maxRange) continue;
      // Armor strain (Thornback): marches at buildings first.
      const score = prefer === 'preferBuildings' ? d * 0.5 : d;
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  private applyDamage(target: Unit | Building, amount: number, attackerTeam: Team): void {
    if (target.dead || amount <= 0) return;
    let dmg = amount;
    if (!isBuildingEntity(target)) {
      if (target.isBoss) {
        // Chest core weak point: double damage while it is open.
        if (target.coreOpen > 0) dmg *= 2;
      } else if (target.team === 1 && target.strain === 'thornback' && target.kind !== 'builder' && target.kind !== 'commander') {
        // Thornback flat armor; halves at <= 50% HP when the shell cracks.
        const armor = target.hp <= target.maxHp * 0.5 ? STRAINS.thornback.flatArmor * 0.5 : STRAINS.thornback.flatArmor;
        dmg = Math.max(1, dmg - armor);
      }
    }
    if (attackerTeam !== target.team && this.time - this.lastAlertAt[target.team] >= 2.2) {
      this.lastAlertAt[target.team] = this.time;
      this.events.push({ type: 'underAttack', team: target.team, x: target.x, y: target.y });
    }
    target.hp -= dmg;
    if (isBuildingEntity(target)) target.hitTimer = 0.12;
    if (target.hp <= 0) {
      target.hp = 0;
      target.dead = true;
      this.killEntity(target, attackerTeam);
    }
  }

  private killEntity(target: Unit | Building, attackerTeam: Team): void {
    const victimPlayer = this.players[target.team];
    const attackerPlayer = this.players[attackerTeam];
    this.entities.delete(target.id);

    if (isBuildingEntity(target)) {
      if (target.nodeId !== null) {
        const node = this.map.nodes[target.nodeId];
        if (node && node.reservedBy === target.id) node.reservedBy = null;
      }
      this.addWreck(
        target.team,
        'building',
        target.kind,
        target.x,
        target.y,
        target.radius * 0.95,
        Math.max(RECLAIM.minWreckMass, Math.round(target.def.cost.mass * RECLAIM.buildingWreckFraction)),
      );
      const big = target.kind === 'factory';
      attackerPlayer.destroyedEnemyBuildings++;
      this.events.push({
        type: 'explosion',
        x: target.x,
        y: target.y,
        radius: target.radius * (big ? 2.3 : 1.8),
        team: target.team,
        big,
      });
      this.recomputeIncome(target.team);
      return;
    }

    victimPlayer.lostUnits++;
    attackerPlayer.destroyedEnemyUnits++;
    const isCommander = target.kind === 'commander';
    const isBoss = !!target.isBoss;
    // Blight elite: leaves a 6s patch that burns player units and halves their healing.
    if (target.elite === 'blight') {
      this.patches.push({
        id: this.nextId++,
        team: target.team,
        x: target.x,
        y: target.y,
        radius: BLIGHT_PATCH.radius,
        ttl: BLIGHT_PATCH.duration,
        maxTtl: BLIGHT_PATCH.duration,
      });
      if (this.patches.length > BLIGHT_PATCH.maxPatches) this.patches.shift();
      this.events.push({ type: 'blightPatch', team: target.team, x: target.x, y: target.y, radius: BLIGHT_PATCH.radius, duration: BLIGHT_PATCH.duration });
    }
    if (isBoss) this.onBossDeath(target);
    const radius = isBoss
      ? 190
      : isCommander
        ? 135
        : target.kind === 'siege'
          ? 62
          : target.kind === 'heavy'
            ? 46
            : target.kind === 'tank'
              ? 30
              : target.kind === 'artillery' || target.kind === 'missile'
                ? 28
                : target.kind === 'raider' || target.kind === 'builder'
                  ? 24
                  : target.kind === 'swarm'
                    ? 16
                    : 21;
    if (!isCommander && !isBoss) {
      this.addWreck(
        target.team,
        'unit',
        target.kind,
        target.x,
        target.y,
        target.radius * 1.15,
        Math.max(RECLAIM.minWreckMass, Math.round((target.def.cost.mass * RECLAIM.unitWreckFraction))),
      );
    }
    this.events.push({
      type: 'explosion',
      x: target.x,
      y: target.y,
      radius,
      team: target.team,
      big: isCommander || isBoss || target.kind === 'heavy' || target.kind === 'siege',
    });
    if (isCommander) {
      this.events.push({ type: 'commanderDown', team: target.team, x: target.x, y: target.y });
      if (!this.pendingResult && !this.result) {
        this.pendingResult = { winner: target.team === 0 ? 1 : 0, timer: 1.6 };
      }
      this.recomputeIncome(target.team);
    }
  }

  private fireUnitWeapon(unit: Unit, target: Unit | Building): void {
    const def = unit.def;
    const angleTo = Math.atan2(target.y - unit.y, target.x - unit.x);
    unit.cooldown = this.cooldownOf(unit);
    // Hollow Brute: telegraphed building slam instead of a normal shot.
    const vd = HOLLOW_VARIANTS[unit.variant];
    if (unit.team === 1 && !unit.isBoss && vd.slamTelegraph > 0 && isBuildingEntity(target) && unit.slamTimer <= 0) {
      unit.slamTimer = vd.slamCooldown;
      unit.telegraph = {
        kind: 'slam',
        t: 0,
        dur: vd.slamTelegraph,
        angle: angleTo,
        x: target.x,
        y: target.y,
        radius: vd.slamSplash,
        targetId: target.id,
      };
      return;
    }
    const dmg = this.damageOf(unit);
    const muzzleAngle = def.hasTurret ? unit.aimAngle : unit.facing;
    const muzzleDist =
      unit.radius +
      (unit.kind === 'heavy'
        ? 15
        : unit.kind === 'siege'
          ? 22
          : unit.kind === 'missile'
            ? 16
            : unit.kind === 'commander'
              ? 18
              : unit.kind === 'swarm'
                ? 6
                : 9);
    const mx = unit.x + Math.cos(muzzleAngle) * muzzleDist;
    const my = unit.y + Math.sin(muzzleAngle) * muzzleDist;
    this.events.push({
      type: 'fire',
      x: mx,
      y: my,
      team: unit.team,
      source: 'unit',
      kind: unit.kind,
      heavy: def.damage >= 50 || unit.kind === 'heavy' || unit.kind === 'siege' || unit.kind === 'artillery' || unit.kind === 'missile',
    });

    if (def.projectile === 'tracer') {
      this.events.push({
        type: 'tracer',
        x1: mx,
        y1: my,
        x2: target.x,
        y2: target.y,
        team: unit.team,
        heavy: def.damage >= 50,
      });
      this.applyDamage(target, dmg, unit.team);
      this.tryDrain(unit, target);
      if (unit.strain === 'husk') unit.strikePause = 0;
      return;
    }

    const speed = def.projectileSpeed ?? 320;
    const d = Math.hypot(target.x - mx, target.y - my);
    const id = this.nextId++;
    const drain = unit.elite === 'drain' ? ELITES.drain.drainPerHit : 0;
    this.projectiles.push({
      id,
      kind: def.projectile,
      team: unit.team,
      x: mx,
      y: my,
      sx: mx,
      sy: my,
      tx: target.x,
      ty: target.y,
      targetId: def.projectile === 'rocket' ? target.id : null,
      speed,
      damage: dmg,
      buildingBonus: def.buildingBonus ?? 1,
      splash: def.splash ?? 0,
      age: 0,
      duration: Math.max(0.05, d / speed),
      dead: false,
      attackerId: unit.id,
      drain,
    });
  }

  private fireBossWeapon(u: Unit, target: Unit | Building): void {
    u.cooldown = this.cooldownOf(u);
    const mx = u.x + Math.cos(u.aimAngle) * (u.radius + 8);
    const my = u.y + Math.sin(u.aimAngle) * (u.radius + 8);
    this.events.push({ type: 'fire', x: mx, y: my, team: 1, source: 'unit', kind: u.kind, heavy: true });
    const speed = 300;
    const d = Math.hypot(target.x - mx, target.y - my);
    const id = this.nextId++;
    this.projectiles.push({
      id,
      kind: 'shell',
      team: 1,
      x: mx,
      y: my,
      sx: mx,
      sy: my,
      tx: target.x,
      ty: target.y,
      targetId: null,
      speed,
      damage: BOSS_DEF.damage,
      buildingBonus: 1.2,
      splash: BOSS_DEF.splash,
      age: 0,
      duration: Math.max(0.05, d / speed),
      dead: false,
      attackerId: u.id,
    });
  }

  /** Drain elite: each hit takes a small capped amount of Ley (never Iron) from team 0. */
  private tryDrain(source: Unit | null, target: Unit | Building): void {
    if (!source || source.dead || source.elite !== 'drain' || source.team !== 1) return;
    if (target.team !== 0) return;
    const def = ELITES.drain;
    if (source.drainTimer <= 0) {
      source.drainTimer = 1;
      source.drainBudget = 0;
    }
    const victim = this.players[0];
    const amt = Math.min(def.drainPerHit, Math.max(0, def.drainPerSecCap - source.drainBudget), victim.energy);
    if (amt <= 0.01) return;
    source.drainBudget += amt;
    victim.energy = Math.max(0, victim.energy - amt);
    const me = this.players[1];
    me.energy = Math.min(me.energyCap, me.energy + amt);
    this.events.push({ type: 'drain', team: 0, x: target.x, y: target.y, amount: Math.round(amt * 10) / 10 });
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.age += dt;

      if (p.kind === 'rocket') {
        const target = this.getEntity(p.targetId);
        if (!target || target.dead) {
          p.dead = true;
          this.events.push({ type: 'explosion', x: p.x, y: p.y, radius: 10, team: p.team, big: false });
          continue;
        }
        p.tx = target.x;
        p.ty = target.y;
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const step = p.speed * dt;
        if (d <= step + 6 + target.radius * 0.35) {
          p.dead = true;
          const mult = isBuildingEntity(target) ? p.buildingBonus : 1;
          this.events.push({ type: 'explosion', x: target.x, y: target.y, radius: 25, team: p.team, big: false });
          this.applyDamage(target, p.damage * mult, p.team);
          if (p.drain) this.tryDrain(p.attackerId ? this.getUnit(p.attackerId) : null, target);
        } else {
          p.x += (dx / d) * step;
          p.y += (dy / d) * step;
        }
      } else {
        const t = Math.min(1, p.age / p.duration);
        p.x = p.sx + (p.tx - p.sx) * t;
        p.y = p.sy + (p.ty - p.sy) * t;
        if (t >= 1) {
          p.dead = true;
          this.explodeShell(p);
        }
      }
    }
    if (this.projectiles.length > 0) {
      this.projectiles = this.projectiles.filter((p) => !p.dead);
    }
  }

  private explodeShell(p: Projectile): void {
    this.events.push({ type: 'explosion', x: p.tx, y: p.ty, radius: p.splash, team: p.team, big: p.splash >= 100 });
    const hitIds = new Set<number>();
    const tryHit = (e: Unit | Building) => {
      if (e.dead || e.team === p.team || hitIds.has(e.id)) return;
      const d = Math.hypot(e.x - p.tx, e.y - p.ty);
      if (d > p.splash + e.radius * 0.5) return;
      hitIds.add(e.id);
      const falloff = d <= p.splash * 0.6 ? 1 : 0.62;
      const mult = isBuildingEntity(e) ? p.buildingBonus : 1;
      this.applyDamage(e, p.damage * falloff * mult, p.team);
      if (p.drain) this.tryDrain(p.attackerId ? this.getUnit(p.attackerId) : null, e);
    };
    this.forEachNearbyUnit(p.tx, p.ty, p.splash + 32, tryHit);
    for (const b of this.buildings) tryHit(b);
  }

  private updateBuildingsCombat(dt: number): void {
    for (const b of this.buildings) {
      if (b.dead) continue;
      if (b.hitTimer > 0) b.hitTimer = Math.max(0, b.hitTimer - dt);

      // Repair Bay: heals friendly units, the Commander and nearby structures over time.
      if (b.kind === 'repair') {
        const radius = b.def.repairRadius ?? 320;
        for (const u of this.units) {
          if (u.dead || u.team !== b.team || u.hp >= u.maxHp) continue;
          if (Math.hypot(u.x - b.x, u.y - b.y) <= radius + u.radius * 0.4) {
            const patchMul = this.inBlightPatch(u.x, u.y, u.radius * 0.4) ? BLIGHT_PATCH.healMul : 1;
            u.hp = Math.min(u.maxHp, u.hp + REPAIR_STATS.unitHpPerSecond * dt * patchMul);
          }
        }
        for (const other of this.buildings) {
          if (other.dead || other.id === b.id || other.team !== b.team || other.hp >= other.maxHp) continue;
          if (Math.hypot(other.x - b.x, other.y - b.y) <= radius + other.radius * 0.4) {
            other.hp = Math.min(other.maxHp, other.hp + REPAIR_STATS.buildingHpPerSecond * dt);
          }
        }
        continue;
      }

      const stats = b.def.defense === 'pdd' ? PDD_STATS : b.def.defense === 'gun' ? TURRET_STATS : null;
      if (!stats) continue;
      if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);
      b.scanTimer -= dt;

      let target = this.getEntity(b.targetId);
      if (target && (target.dead || target.team === b.team)) target = null;

      const maxCenter = stats.range + 34;
      if (target) {
        const d = Math.hypot(target.x - b.x, target.y - b.y) - target.radius * 0.55;
        if (d > stats.range) target = null;
      }
      if (!target && b.scanTimer <= 0) {
        b.scanTimer = 0.22 + (b.id % 5) * 0.04;
        target = this.findNearestEnemy(b.team, b.x, b.y, maxCenter);
      }
      b.targetId = target ? target.id : null;
      if (!target) continue;

      const angle = Math.atan2(target.y - b.y, target.x - b.x);
      b.aimAngle = turnToward(b.aimAngle, angle, (b.kind === 'pdd' ? 7.2 : 4.8) * dt);
      if (b.cooldown <= 0 && Math.abs(angleDelta(b.aimAngle, angle)) < 0.24) {
        const d = Math.hypot(target.x - b.x, target.y - b.y) - target.radius * 0.55;
        if (d > stats.range) continue;
        b.cooldown = stats.cooldown;
        const muzzle = b.radius + (b.kind === 'pdd' ? 14 : 18);
        const mx = b.x + Math.cos(b.aimAngle) * muzzle;
        const my = b.y + Math.sin(b.aimAngle) * muzzle;
        this.events.push({
          type: 'fire',
          x: mx,
          y: my,
          team: b.team,
          source: 'building',
          kind: b.kind,
          heavy: b.kind === 'turret',
        });
        this.events.push({
          type: 'tracer',
          x1: mx,
          y1: my,
          x2: target.x,
          y2: target.y,
          team: b.team,
          heavy: b.kind === 'turret',
        });
        this.applyDamage(target, stats.damage, b.team);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Gloam systems: boss, Blight patches, Mend pulses, telegraphs
  // ---------------------------------------------------------------------------

  private updateGloam(dt: number): void {
    // Tide Leviathan: solo Normal/Hard only, at 7:00, never while a Mend elite is alive.
    if (
      this.aiControlled &&
      !this.boss.spawned &&
      (this.soloDifficulty === 'normal' || this.soloDifficulty === 'hard') &&
      this.time >= BOSS_DEF.spawnTime
    ) {
      // The Leviathan never spawns with the Mend elite: any living Mend elite slips away
      // as the tide rises (the AI also stops promoting Mend once the boss exists).
      for (const m of this.units) {
        if (m.dead || m.team !== 1 || m.elite !== 'mend') continue;
        m.dead = true;
        m.hp = 0;
        this.entities.delete(m.id);
        this.events.push({ type: 'explosion', x: m.x, y: m.y, radius: 18, team: 1, big: false });
      }
      this.spawnBoss();
    }

    // Blight patches: live 6s; burn player units inside; overlapping patches never stack.
    if (this.patches.length > 0) {
      for (const p of this.patches) p.ttl -= dt;
      for (const u of this.units) {
        if (u.dead || u.team !== 0) continue;
        if (this.inBlightPatch(u.x, u.y, u.radius * 0.4)) this.applyDamage(u, BLIGHT_PATCH.dps * dt, 1);
      }
      this.patches = this.patches.filter((p) => p.ttl > 0);
    }

    // Mend elite pulse: heals nearby Gloam / Hollow 4% every 3s; never itself or the boss.
    for (const m of this.units) {
      if (m.dead || m.team !== 1 || m.elite !== 'mend') continue;
      m.healTimer -= dt;
      if (m.healTimer > 0) continue;
      m.healTimer = ELITES.mend.pulseInterval;
      const ar = ELITES.mend.auraRadius;
      for (const a of this.units) {
        if (a.dead || a.team !== 1 || a.id === m.id || a.isBoss || a.hp >= a.maxHp) continue;
        if (Math.hypot(a.x - m.x, a.y - m.y) > ar) continue;
        a.hp = Math.min(a.maxHp, a.hp + a.maxHp * ELITES.mend.pulseFrac);
      }
      this.events.push({ type: 'healPulse', team: 1, x: m.x, y: m.y, radius: ar });
    }
  }

  private spawnBoss(): void {
    const base = this.map.enemyBase;
    const cx = MAP_WIDTH / 2;
    const cy = MAP_HEIGHT / 2;
    const dx = cx - base.x;
    const dy = cy - base.y;
    const len = Math.hypot(dx, dy) || 1;
    const bx = clamp(base.x + (dx / len) * 160, 90, MAP_WIDTH - 90);
    const by = clamp(base.y + (dy / len) * 160, 90, MAP_HEIGHT - 90);
    const u = this.createUnit(1, BOSS_DEF.kind, bx, by, Math.atan2(dy, dx), {
      isBoss: true,
      variant: 'none',
      noStrain: true,
    });
    u.order = { type: 'idle' };
    this.boss = {
      active: true,
      spawned: true,
      id: u.id,
      name: BOSS_DEF.name,
      phase: 1,
      hp: u.hp,
      maxHp: u.maxHp,
      coreOpen: 0,
      abilityCount: 0,
    };
    this.bossMinionIds = [];
    this.events.push({ type: 'bossSpawn', team: 1, id: u.id, name: BOSS_DEF.name, x: u.x, y: u.y });
    this.events.push({
      type: 'notice',
      team: 0,
      text: `The ${BOSS_DEF.name} rises from the deep! Dodge its tide attacks, then strike the open chest core.`,
      tone: 'warn',
    });
  }

  private bossGoal(u: Unit): Unit | Building | null {
    const commander = this.getCommander(0);
    if (commander) return commander;
    let best: Building | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.dead || b.team !== 0) continue;
      const d = Math.hypot(b.x - u.x, b.y - u.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private openBossCore(u: Unit, secs: number): void {
    this.boss.coreOpen = secs;
    u.coreOpen = secs;
    this.events.push({ type: 'bossCore', team: 1, open: true, x: u.x, y: u.y });
  }

  private onBossDeath(u: Unit): void {
    this.boss.active = false;
    this.boss.hp = 0;
    this.boss.coreOpen = 0;
    u.coreOpen = 0;
    // Summons vanish when the boss dies.
    for (const id of this.bossMinionIds) {
      const m = this.getUnit(id);
      if (m && !m.dead) {
        m.dead = true;
        m.hp = 0;
        this.entities.delete(m.id);
        this.events.push({ type: 'explosion', x: m.x, y: m.y, radius: 16, team: 1, big: false });
      }
    }
    this.bossMinionIds = [];
    this.events.push({ type: 'bossDown', team: 1, x: u.x, y: u.y, name: BOSS_DEF.name });
    this.events.push({ type: 'notice', team: 0, text: `The ${BOSS_DEF.name} is slain! Its summons fade away.`, tone: 'good' });
  }

  private enterBossPhase(u: Unit, phase: 2 | 3): void {
    this.boss.phase = phase;
    if (phase === 2) {
      // Summon 4 Speed Gloam (Husk-strained Skitters) and open the core for 8s.
      const kinds = BOSS_DEF.summon.kinds;
      const target = this.getCommander(0);
      for (let i = 0; i < BOSS_DEF.summon.count; i++) {
        const a = (i / BOSS_DEF.summon.count) * Math.PI * 2 + 0.6;
        const sx = clamp(u.x + Math.cos(a) * (u.radius + 46), 30, MAP_WIDTH - 30);
        const sy = clamp(u.y + Math.sin(a) * (u.radius + 46), 30, MAP_HEIGHT - 30);
        const m = this.createUnit(1, kinds[i % kinds.length], sx, sy, a, {
          variant: 'skitter',
          strain: 'husk',
          bossSummon: true,
        });
        m.variant = 'skitter';
        m.strain = 'husk';
        m.order = target ? { type: 'attackMove', x: target.x, y: target.y } : { type: 'attackMove', x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };
        this.bossMinionIds.push(m.id);
        this.players[1].builtUnits++;
      }
      this.openBossCore(u, BOSS_DEF.core.open);
      this.events.push({
        type: 'notice',
        team: 0,
        text: `The ${BOSS_DEF.name} calls 4 Speed Gloam! Its core is open — hit it now!`,
        tone: 'warn',
      });
    } else {
      u.enraged = true;
      this.events.push({
        type: 'notice',
        team: 0,
        text: `The ${BOSS_DEF.name} is enraged! Dodge the tide lane — its core opens after the surge.`,
        tone: 'warn',
      });
    }
    this.events.push({ type: 'bossPhase', team: 1, phase, x: u.x, y: u.y, name: BOSS_DEF.name });
  }

  private updateBoss(u: Unit, dt: number): void {
    const b = this.boss;
    if (!b.active || b.id !== u.id) return;
    b.hp = u.hp;
    if (b.coreOpen > 0) {
      b.coreOpen = Math.max(0, b.coreOpen - dt);
      u.coreOpen = b.coreOpen;
      if (b.coreOpen <= 0) {
        u.coreOpen = 0;
        this.events.push({ type: 'bossCore', team: 1, open: false, x: u.x, y: u.y });
      }
    }
    const ratio = u.maxHp > 0 ? u.hp / u.maxHp : 0;
    const wantPhase: 1 | 2 | 3 = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (wantPhase > b.phase) this.enterBossPhase(u, wantPhase as 2 | 3);
    // Boss telegraphs advance on the boss path (the generic unit loop skips bosses).
    if (u.telegraph) {
      u.telegraph.t += dt;
      if (u.telegraph.t < u.telegraph.dur) return;
      this.resolveTelegraph(u);
      return;
    }

    const goal = this.bossGoal(u);
    if (!goal) return;
    const angle = Math.atan2(goal.y - u.y, goal.x - u.x);
    const dist = Math.hypot(goal.x - u.x, goal.y - u.y);
    u.aimAngle = turnToward(u.aimAngle, angle, 2.6 * dt);
    // Slow advance toward the player's Commander.
    if (dist > BOSS_DEF.range - 30) {
      const wp = this.navWaypoint(u, goal.x, goal.y);
      this.steerUnit(u, wp.x, wp.y, dt);
    } else {
      u.facing = turnToward(u.facing, angle, 2.2 * dt);
    }
    // Signature abilities on a timer.
    if (u.slamTimer <= 0 && dist < 560) {
      if (b.phase === 3 && b.abilityCount % 2 === 0) {
        u.telegraph = {
          kind: 'lane',
          t: 0,
          dur: BOSS_DEF.lane.telegraph,
          angle,
          x: u.x,
          y: u.y,
          length: BOSS_DEF.lane.length,
          width: BOSS_DEF.lane.width,
        };
        u.slamTimer = BOSS_DEF.lane.interval;
      } else {
        u.telegraph = {
          kind: 'swipe',
          t: 0,
          dur: BOSS_DEF.swipe.telegraph,
          angle,
          x: u.x,
          y: u.y,
          radius: BOSS_DEF.swipe.radius,
        };
        u.slamTimer = BOSS_DEF.swipe.interval;
      }
      b.abilityCount++;
      return;
    }
    // Main shell attack at the nearest player unit/building in range.
    if (u.cooldown <= 0) {
      const target = this.findNearestEnemy(1, u.x, u.y, BOSS_DEF.range) ?? goal;
      const d = Math.hypot(target.x - u.x, target.y - u.y) - target.radius * 0.55;
      if (d <= BOSS_DEF.range && Math.abs(angleDelta(u.aimAngle, Math.atan2(target.y - u.y, target.x - u.x))) < 0.5) {
        this.fireBossWeapon(u, target);
      }
    }
  }

  /** Finish a telegraph: fire the charged shot, slam the building, swipe, or tide lane. */
  private resolveTelegraph(u: Unit): void {
    const tg = u.telegraph;
    if (!tg) return;
    u.telegraph = null;
    if (tg.kind === 'charge') {
      const target = this.getEntity(tg.targetId ?? null);
      if (target && !target.dead && target.team !== u.team && this.inWeaponRange(u, target)) {
        this.fireUnitWeapon(u, target);
      }
      if (u.strain === 'husk') u.strikePause = 0;
      return;
    }
    if (tg.kind === 'slam') {
      const vd = HOLLOW_VARIANTS[u.variant];
      const tx = tg.x ?? u.x;
      const ty = tg.y ?? u.y;
      const reach = vd.slamSplash || 60;
      const dmg = this.damageOf(u) * (vd.slamMul || 1);
      this.events.push({ type: 'explosion', x: tx, y: ty, radius: Math.max(44, reach), team: 1, big: true });
      for (const b of this.buildings) {
        if (b.dead || b.team === u.team) continue;
        if (Math.hypot(b.x - tx, b.y - ty) <= reach + b.radius) this.applyDamage(b, dmg, u.team);
      }
      for (const t of this.units) {
        if (t.dead || t.team === u.team) continue;
        if (Math.hypot(t.x - tx, t.y - ty) <= reach + t.radius) this.applyDamage(t, dmg * 0.6, u.team);
      }
      return;
    }
    if (tg.kind === 'swipe') {
      const sw = BOSS_DEF.swipe;
      const ox = tg.x ?? u.x;
      const oy = tg.y ?? u.y;
      this.events.push({
        type: 'explosion',
        x: ox + Math.cos(tg.angle) * 72,
        y: oy + Math.sin(tg.angle) * 72,
        radius: sw.radius,
        team: 1,
        big: true,
      });
      const inArc = (x: number, y: number, radius: number): boolean => {
        const d = Math.hypot(x - ox, y - oy);
        if (d > sw.radius + radius) return false;
        const a = Math.atan2(y - oy, x - ox);
        return Math.abs(angleDelta(tg.angle, a)) <= sw.arc / 2 || d < 48;
      };
      for (const t of this.units) {
        if (t.dead || t.team === u.team) continue;
        if (inArc(t.x, t.y, t.radius)) this.applyDamage(t, sw.damage, u.team);
      }
      for (const b of this.buildings) {
        if (b.dead || b.team === u.team) continue;
        if (inArc(b.x, b.y, b.radius)) this.applyDamage(b, sw.damage, u.team);
      }
      // Phase 2: every third tail swipe (about every 18s) leaves the core open for 8s.
      if (this.boss.phase === 2 && this.boss.abilityCount % 3 === 0) this.openBossCore(u, BOSS_DEF.core.open);
      return;
    }
    if (tg.kind === 'lane') {
      const ln = BOSS_DEF.lane;
      const ox = tg.x ?? u.x;
      const oy = tg.y ?? u.y;
      const ux = Math.cos(tg.angle);
      const uy = Math.sin(tg.angle);
      const len = tg.length ?? ln.length;
      const halfW = (tg.width ?? ln.width) / 2;
      for (let i = 1; i <= 3; i++) {
        this.events.push({
          type: 'explosion',
          x: ox + ux * ((len * i) / 3),
          y: oy + uy * ((len * i) / 3),
          radius: 62,
          team: 1,
          big: i === 3,
        });
      }
      const inLane = (t: Unit | Building): boolean => {
        const rx = t.x - ox;
        const ry = t.y - oy;
        const along = rx * ux + ry * uy;
        const perp = Math.abs(-rx * uy + ry * ux);
        return along >= 0 && along <= len && perp <= halfW + t.radius;
      };
      for (const t of this.units) {
        if (t.dead || t.team === u.team) continue;
        if (!inLane(t)) continue;
        // Pushback away from the boss along the lane.
        t.x = clamp(t.x + ux * ln.push, t.radius + 12, MAP_WIDTH - t.radius - 12);
        t.y = clamp(t.y + uy * ln.push, t.radius + 12, MAP_HEIGHT - t.radius - 12);
        this.applyDamage(t, ln.damage, u.team);
      }
      for (const b of this.buildings) {
        if (b.dead || b.team === u.team) continue;
        if (inLane(b)) this.applyDamage(b, ln.damage, u.team);
      }
      // The core opens after the tide lane.
      this.openBossCore(u, BOSS_DEF.core.open);
      return;
    }
  }

  private updateUnits(dt: number): void {
    for (const u of this.units) {
      if (u.dead) continue;
      const def = u.def;
      if (u.spawnGrace > 0) u.spawnGrace = Math.max(0, u.spawnGrace - dt);
      if (u.cooldown > 0) u.cooldown = Math.max(0, u.cooldown - dt);
      if (u.slamTimer > 0) u.slamTimer = Math.max(0, u.slamTimer - dt);
      if (u.drainTimer > 0) {
        u.drainTimer -= dt;
        if (u.drainTimer <= 0) {
          u.drainTimer = 0;
          u.drainBudget = 0;
        }
      }
      u.scanTimer -= dt;

      // Tide Leviathan: own update path (phases, abilities, slow advance).
      if (u.isBoss) {
        this.updateBoss(u, dt);
        continue;
      }

      // Active telegraph / charge: hold still while the wind-up runs.
      if (u.telegraph) {
        u.telegraph.t += dt;
        if (u.telegraph.kind === 'charge') {
          const t = this.getEntity(u.telegraph.targetId ?? null);
          if (t && !t.dead) {
            const a = Math.atan2(t.y - u.y, t.x - u.x);
            u.telegraph.angle = a;
            if (def.hasTurret) u.aimAngle = turnToward(u.aimAngle, a, 9 * dt);
            else u.facing = turnToward(u.facing, a, 10 * dt);
          }
        }
        if (u.telegraph.t >= u.telegraph.dur) this.resolveTelegraph(u);
        continue;
      }

      // Drain elite flees at 30% health: run back to the Gloam base and stop attacking.
      if (u.elite === 'drain' && !u.fleeing && u.hp <= u.maxHp * ELITES.drain.fleeAt) {
        u.fleeing = true;
        u.targetId = null;
        u.order = { type: 'idle' };
      }
      if (u.fleeing) {
        u.targetId = null;
        const hx = clamp(this.map.enemyBase.x + 80, 40, MAP_WIDTH - 40);
        const hy = clamp(this.map.enemyBase.y + 80, 40, MAP_HEIGHT - 40);
        if (Math.hypot(hx - u.x, hy - u.y) > 70) {
          const wp = this.navWaypoint(u, hx, hy);
          this.steerUnit(u, wp.x, wp.y, dt);
        }
        continue;
      }

      const uRange = this.rangeOf(u);
      const uAcquire = this.acquireOf(u);
      const pref = this.targetPreference(u);

      let target = this.getEntity(u.targetId);
      if (target && (target.dead || target.team === u.team)) {
        target = null;
        u.targetId = null;
        if (u.order.type === 'attack') u.order = { type: 'idle' };
      }

      if (u.order.type === 'attack') {
        const t = this.getEntity(u.order.targetId);
        if (!t || t.dead || t.team === u.team) {
          u.order = { type: 'idle' };
          target = null;
          u.targetId = null;
          u.scanTimer = 0;
        } else {
          target = t;
          u.targetId = t.id;
        }
      } else {
        if (target) {
          const d = Math.hypot(target.x - u.x, target.y - u.y);
          const dropRange =
            u.order.type === 'move'
              ? uRange + target.radius + 26
              : u.order.type === 'attackMove'
                ? uAcquire + 155
                : uAcquire + 75;
          if (d > dropRange) {
            target = null;
            u.targetId = null;
          }
        }
        if (!target && u.scanTimer <= 0) {
          u.scanTimer = 0.24 + (u.id % 7) * 0.035;
          target = this.findNearestEnemy(u.team, u.x, u.y, uAcquire, pref);
          u.targetId = target ? target.id : null;
        }
      }

      let moveGoal: { x: number; y: number; stopDist: number } | null = null;
      let buildMode = false;

      if (u.kind === 'commander' && u.order.type === 'idle') {
        // Commander-built structures are built one at a time, in queue order.
        const bp = this.blueprints.find((b) => b.team === u.team && b.builderId === null);
        if (bp) {
          buildMode = true;
          const d = Math.hypot(bp.x - u.x, bp.y - u.y);
          const stop = (def.buildRange ?? 470) - 55;
          if (d > stop) moveGoal = { x: bp.x, y: bp.y, stopDist: stop };
        }
      } else if (u.kind === 'builder' && u.order.type === 'idle') {
        // Builders walk to the structure assigned to them and build it without the Commander.
        const bp = this.blueprints.find((b) => b.team === u.team && b.builderId === u.id);
        if (bp) {
          buildMode = true;
          const d = Math.hypot(bp.x - u.x, bp.y - u.y);
          const stop = (def.buildRange ?? 300) - 48;
          if (d > stop) moveGoal = { x: bp.x, y: bp.y, stopDist: stop };
        }
      }

      if (u.order.type === 'attack' && target) {
        if (!this.inWeaponRange(u, target)) moveGoal = { x: target.x, y: target.y, stopDist: 0 };
      } else if (u.order.type === 'attackMove') {
        let handlingTarget = false;
        if (target) {
          const centerD = Math.hypot(target.x - u.x, target.y - u.y);
          if (this.inWeaponRange(u, target)) {
            handlingTarget = true;
          } else if (centerD <= uAcquire + 110) {
            handlingTarget = true;
            moveGoal = { x: target.x, y: target.y, stopDist: 0 };
          } else {
            target = null;
            u.targetId = null;
          }
        }
        if (!handlingTarget && u.order.type === 'attackMove') {
          const dDest = Math.hypot(u.order.x - u.x, u.order.y - u.y);
          if (dDest > 9) {
            moveGoal = { x: u.order.x, y: u.order.y, stopDist: 8 };
          } else {
            u.order = { type: 'idle' };
            u.scanTimer = 0;
          }
        }
      } else if (u.order.type === 'move') {
        const dDest = Math.hypot(u.order.x - u.x, u.order.y - u.y);
        if (dDest > 9) {
          moveGoal = { x: u.order.x, y: u.order.y, stopDist: 8 };
        } else {
          u.order = { type: 'idle' };
          u.scanTimer = 0;
        }
      } else if (u.order.type === 'reclaim') {
        const wreck = this.getWreck(u.order.wreckId);
        if (!wreck || wreck.mass <= 0.01) {
          u.order = { type: 'idle' };
          u.targetId = null;
          u.scanTimer = 0;
        } else {
          const d = Math.hypot(wreck.x - u.x, wreck.y - u.y);
          const reach = wreck.radius + u.radius + 34;
          if (d > reach) {
            moveGoal = { x: wreck.x, y: wreck.y, stopDist: reach - 6 };
          } else {
            const p = this.players[u.team];
            if (p.mass < p.massCap - 0.01) {
              const rate = u.kind === 'commander' ? RECLAIM.commanderRate : RECLAIM.builderRate;
              const take = Math.min(wreck.mass, rate * dt);
              wreck.mass -= take;
              const before = p.mass;
              p.mass = Math.min(p.massCap, p.mass + take);
              p.reclaimedMass += p.mass - before;
              if (wreck.mass <= 0.01) {
                this.events.push({ type: 'reclaimed', team: u.team, x: wreck.x, y: wreck.y, mass: wreck.maxMass });
                this.removeWreck(wreck);
                u.order = { type: 'idle' };
                u.scanTimer = 0;
              }
            }
            if (!target) {
              u.facing = turnToward(u.facing, Math.atan2(wreck.y - u.y, wreck.x - u.x), 8 * dt);
            }
          }
        }
      } else if (u.order.type === 'idle' && !buildMode && target) {
        if (!this.inWeaponRange(u, target)) {
          const centerD = Math.hypot(target.x - u.x, target.y - u.y);
          if (centerD <= uAcquire + 15) {
            moveGoal = { x: target.x, y: target.y, stopDist: 0 };
          } else {
            target = null;
            u.targetId = null;
          }
        }
      }

      // Hollow Spitter kites: back away while its weapon is reloading.
      if (
        target &&
        !target.dead &&
        u.variant === 'spitter' &&
        u.team === 1 &&
        u.cooldown > 0.25 &&
        (u.order.type === 'idle' || u.order.type === 'attackMove')
      ) {
        const kd = Math.hypot(target.x - u.x, target.y - u.y);
        if (kd < uRange * 0.55) {
          const away = Math.atan2(u.y - target.y, u.x - target.x);
          moveGoal = {
            x: clamp(u.x + Math.cos(away) * 130, 40, MAP_WIDTH - 40),
            y: clamp(u.y + Math.sin(away) * 130, 40, MAP_HEIGHT - 40),
            stopDist: 0,
          };
        }
      }

      if (target && !target.dead) {
        const dx = target.x - u.x;
        const dy = target.y - u.y;
        const angle = Math.atan2(dy, dx);
        if (def.hasTurret) {
          u.aimAngle = turnToward(u.aimAngle, angle, 9 * dt);
        } else if (!moveGoal) {
          u.facing = turnToward(u.facing, angle, 10 * dt);
        }
        if (u.cooldown <= 0 && this.inWeaponRange(u, target)) {
          const aim = def.hasTurret ? u.aimAngle : u.facing;
          const tolerance = def.hasTurret ? 0.28 : 0.55;
          if (Math.abs(angleDelta(aim, angle)) <= tolerance) {
            // Speed strain: 0.6s pause before the first strike once a target is in range.
            let paused = false;
            if (u.strain === 'husk' && !u.isBoss && u.strikePause !== 0) {
              if (u.strikePause < 0) u.strikePause = STRAINS.husk.strikePause;
              u.strikePause = Math.max(0, u.strikePause - dt);
              paused = u.strikePause > 0;
            }
            if (!paused) {
              // Range strain: glow for 1.2s before each shot.
              if (u.strain === 'embereye' && !u.isBoss && STRAINS.embereye.chargeTime > 0) {
                u.telegraph = { kind: 'charge', t: 0, dur: STRAINS.embereye.chargeTime, angle, targetId: target.id };
              } else {
                this.fireUnitWeapon(u, target);
              }
            }
          }
        }
      }

      if (moveGoal) {
        const d = Math.hypot(moveGoal.x - u.x, moveGoal.y - u.y);
        if (d > moveGoal.stopDist + 1) {
          const wp = this.navWaypoint(u, moveGoal.x, moveGoal.y);
          this.steerUnit(u, wp.x, wp.y, dt);
        }
      }

      if (def.hasTurret && (!target || target.dead)) {
        u.aimAngle = turnToward(u.aimAngle, u.facing, 5 * dt);
      }
    }

    this.rebuildGrid();
    this.separateUnits();
    this.resolveStaticCollisions();
  }

  // ---------------------------------------------------------------------------
  // Ground navigation: grid A* around static obstacles with line-of-sight smoothing
  // ---------------------------------------------------------------------------

  private segmentClear(x1: number, y1: number, x2: number, y2: number, r: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 14));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + dx * t;
      const y = y1 + dy * t;
      for (const ob of this.map.obstacles) {
        const rr = ob.radius + r;
        const ox = ob.x - x;
        const oy = ob.y - y;
        if (ox * ox + oy * oy < rr * rr) return false;
      }
    }
    return true;
  }

  private navCellBlocked(cx: number, cy: number, gridR: number): boolean {
    if (cx < 0 || cy < 0 || cx >= NAV_COLS || cy >= NAV_ROWS) return true;
    const x = cx * NAV_CELL + NAV_CELL / 2;
    const y = cy * NAV_CELL + NAV_CELL / 2;
    if (x < 30 || y < 30 || x > MAP_WIDTH - 30 || y > MAP_HEIGHT - 30) return true;
    for (const ob of this.map.obstacles) {
      const rr = ob.radius + gridR;
      const ox = ob.x - x;
      const oy = ob.y - y;
      if (ox * ox + oy * oy < rr * rr) return true;
    }
    return false;
  }

  private findNavCells(sx: number, sy: number, gx: number, gy: number, gridR: number): number[] | null {
    const freeNear = (cx: number, cy: number): [number, number] | null => {
      if (!this.navCellBlocked(cx, cy, gridR)) return [cx, cy];
      const ox = cx * NAV_CELL + NAV_CELL / 2;
      const oy = cy * NAV_CELL + NAV_CELL / 2;
      for (let r = 1; r <= 6; r++) {
        let best: [number, number] | null = null;
        let bestD = Infinity;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (this.navCellBlocked(nx, ny, gridR)) continue;
            const wx = nx * NAV_CELL + NAV_CELL / 2;
            const wy = ny * NAV_CELL + NAV_CELL / 2;
            const d = (wx - ox) * (wx - ox) + (wy - oy) * (wy - oy);
            if (d < bestD) {
              bestD = d;
              best = [nx, ny];
            }
          }
        }
        if (best) return best;
      }
      return null;
    };
    const scx = clamp(Math.floor(sx / NAV_CELL), 0, NAV_COLS - 1);
    const scy = clamp(Math.floor(sy / NAV_CELL), 0, NAV_ROWS - 1);
    const gcx = clamp(Math.floor(gx / NAV_CELL), 0, NAV_COLS - 1);
    const gcy = clamp(Math.floor(gy / NAV_CELL), 0, NAV_ROWS - 1);
    const s = freeNear(scx, scy);
    const g = freeNear(gcx, gcy);
    if (!s || !g) return null;
    const start = s[1] * NAV_COLS + s[0];
    const goal = g[1] * NAV_COLS + g[0];
    if (start === goal) return [start];

    const total = NAV_COLS * NAV_ROWS;
    const gScore = new Float32Array(total).fill(Infinity);
    const fScore = new Float32Array(total);
    const parent = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const heap: number[] = [];
    const push = (idx: number): void => {
      heap.push(idx);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (fScore[heap[p]] <= fScore[heap[i]]) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    };
    const pop = (): number => {
      const top = heap[0];
      const last = heap.pop() as number;
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && fScore[heap[l]] < fScore[heap[m]]) m = l;
          if (r < heap.length && fScore[heap[r]] < fScore[heap[m]]) m = r;
          if (m === i) break;
          const tmp = heap[m];
          heap[m] = heap[i];
          heap[i] = tmp;
          i = m;
        }
      }
      return top;
    };
    const heuristic = (idx: number): number => {
      const cx = idx % NAV_COLS;
      const cy = (idx / NAV_COLS) | 0;
      const dx = Math.abs(cx - g[0]);
      const dy = Math.abs(cy - g[1]);
      return Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy);
    };

    gScore[start] = 0;
    fScore[start] = heuristic(start);
    push(start);
    const DIRS: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    while (heap.length > 0) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goal) break;
      const cx = cur % NAV_COLS;
      const cy = (cur / NAV_COLS) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= NAV_COLS || ny >= NAV_ROWS) continue;
        const ni = ny * NAV_COLS + nx;
        if (closed[ni] || this.navCellBlocked(nx, ny, gridR)) continue;
        if (dx !== 0 && dy !== 0) {
          if (this.navCellBlocked(cx + dx, cy, gridR) || this.navCellBlocked(cx, cy + dy, gridR)) continue;
        }
        const step = dx !== 0 && dy !== 0 ? 1.41421356 : 1;
        const ng = gScore[cur] + step;
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          parent[ni] = cur;
          fScore[ni] = ng + heuristic(ni);
          push(ni);
        }
      }
    }
    if (parent[goal] === -1) return null;
    const path: number[] = [];
    for (let c = goal; c !== -1; c = parent[c]) {
      path.push(c);
      if (c === start) break;
    }
    path.reverse();
    if (path[0] !== start) return null;
    return path;
  }

  private computeNavPath(u: Unit, tx: number, ty: number): NavPoint[] {
    const clearR = u.radius + 7;
    if (this.segmentClear(u.x, u.y, tx, ty, clearR)) return [];
    const cells = this.findNavCells(u.x, u.y, tx, ty, u.radius + 11);
    if (!cells || cells.length === 0) return [];
    const raw: NavPoint[] = cells.map((idx) => ({
      x: (idx % NAV_COLS) * NAV_CELL + NAV_CELL / 2,
      y: ((idx / NAV_COLS) | 0) * NAV_CELL + NAV_CELL / 2,
    }));
    raw.push({ x: tx, y: ty });
    const out: NavPoint[] = [];
    let ax = u.x;
    let ay = u.y;
    let i = 0;
    while (i < raw.length) {
      let far = i;
      for (let j = raw.length - 1; j >= i; j--) {
        if (this.segmentClear(ax, ay, raw[j].x, raw[j].y, clearR)) {
          far = j;
          break;
        }
      }
      out.push(raw[far]);
      ax = raw[far].x;
      ay = raw[far].y;
      i = far + 1;
    }
    return out;
  }

  private navWaypoint(u: Unit, tx: number, ty: number): NavPoint {
    if (u.def.flying) return { x: tx, y: ty };
    const existing = this.navStates.get(u.id);
    const sameGoal = !!existing && Math.hypot(existing.gx - tx, existing.gy - ty) <= 16;
    let st = sameGoal ? existing : null;
    let force = false;
    if (st && !st.retried && st.pts.length > 0 && u.stuckTime > 1.0) {
      st = null;
      force = true;
    }
    if (!st) {
      const pts = this.computeNavPath(u, tx, ty);
      st = {
        gx: tx,
        gy: ty,
        pts,
        idx: 0,
        retried: force || (sameGoal && !!existing?.retried),
      };
      this.navStates.set(u.id, st);
    }
    while (st.idx < st.pts.length - 1 && Math.hypot(st.pts[st.idx].x - u.x, st.pts[st.idx].y - u.y) < 26) {
      st.idx++;
    }
    if (st.pts.length === 0 || st.idx >= st.pts.length - 1) return { x: tx, y: ty };
    return st.pts[st.idx];
  }

  private steerUnit(u: Unit, gx: number, gy: number, dt: number): void {
    const dx = gx - u.x;
    const dy = gy - u.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const dirX = dx / len;
    const dirY = dy / len;
    let ax = 0;
    let ay = 0;

    const avoid = (ox: number, oy: number, orad: number) => {
      const rx = ox - u.x;
      const ry = oy - u.y;
      const od = Math.hypot(rx, ry) || 0.001;
      const clear = orad + u.radius;
      const ahead = (rx * dirX + ry * dirY) / od;
      if (ahead > 0.12 && od < clear + 58) {
        const urgency = clamp(1 - (od - clear) / 58, 0, 1);
        const cross = dirX * ry - dirY * rx;
        const side = cross >= 0 ? 1 : -1;
        ax += side * dirY * urgency * 2.15;
        ay += side * -dirX * urgency * 2.15;
        if (od < clear + 16) {
          ax += (-rx / od) * 1.6;
          ay += (-ry / od) * 1.6;
        }
      }
    };

    if (!u.def.flying) {
      for (const ob of this.map.obstacles) avoid(ob.x, ob.y, ob.radius);
      for (const b of this.buildings) {
        if (!b.dead) avoid(b.x, b.y, b.radius);
      }
    }

    let sx = 0;
    let sy = 0;
    const self = u;
    this.forEachNearbyUnit(u.x, u.y, 62, (v) => {
      if (v.id === self.id) return;
      if (!!v.def.flying !== !!u.def.flying) return;
      const rx = u.x - v.x;
      const ry = u.y - v.y;
      const od = Math.hypot(rx, ry);
      const minD = u.radius + v.radius;
      if (od < 0.001) {
        sx += Math.cos(v.id * 2.13);
        sy += Math.sin(v.id * 2.13);
        return;
      }
      if (od < minD + 18) {
        const w = 1 - (od - minD) / 18;
        const push = od < minD ? 1.9 : 1.15;
        sx += (rx / od) * w * push;
        sy += (ry / od) * w * push;
      }
    });

    let vx = dirX + ax + sx;
    let vy = dirY + ay + sy;
    const vl = Math.hypot(vx, vy);
    if (vl < 0.001) {
      vx = dirX;
      vy = dirY;
    } else {
      vx /= vl;
      vy /= vl;
    }

    const px = u.x;
    const py = u.y;
    const spd = this.speedOf(u);
    u.x += vx * spd * dt;
    u.y += vy * spd * dt;

    const moved = Math.hypot(u.x - px, u.y - py);
    if (moved < spd * dt * 0.3) u.stuckTime += dt;
    else u.stuckTime = Math.max(0, u.stuckTime - dt * 2);

    if (u.stuckTime > 0.5) {
      const side = u.id % 2 === 0 ? 1 : -1;
      u.x += -dirY * side * spd * dt * 0.95;
      u.y += dirX * side * spd * dt * 0.95;
      if (u.stuckTime > 1.4) u.stuckTime = 0.25;
    }

    u.facing = turnToward(u.facing, Math.atan2(vy, vx), 11 * dt);
    u.lastX = px;
    u.lastY = py;
  }

  private separateUnits(): void {
    for (const u of this.units) {
      if (u.dead) continue;
      const self = u;
      this.forEachNearbyUnit(u.x, u.y, 58, (v) => {
        if (v.id === self.id) return;
        if (!!v.def.flying !== !!u.def.flying) return;
        const rx = u.x - v.x;
        const ry = u.y - v.y;
        let od = Math.hypot(rx, ry);
        const minD = u.radius + v.radius;
        if (od >= minD) return;
        let nx: number;
        let ny: number;
        if (od < 0.001) {
          od = 1;
          nx = Math.cos(u.id * 1.7 + v.id);
          ny = Math.sin(u.id * 1.7 + v.id);
        } else {
          nx = rx / od;
          ny = ry / od;
        }
        const overlap = minD - od;
        const share = this.speedOf(v) < this.speedOf(u) ? 0.9 : 0.34;
        u.x += nx * overlap * share;
        u.y += ny * overlap * share;
      });
    }
  }

  private resolveStaticCollisions(): void {
    for (const u of this.units) {
      if (u.dead) continue;
      if (!u.def.flying) {
        for (const b of this.buildings) {
          if (b.dead) continue;
          const rx = u.x - b.x;
          const ry = u.y - b.y;
          const od = Math.hypot(rx, ry);
          const minD = u.radius + b.radius + 3;
          if (od < minD) {
            const nx = od < 0.001 ? Math.cos(u.id) : rx / od;
            const ny = od < 0.001 ? Math.sin(u.id) : ry / od;
            u.x = b.x + nx * minD;
            u.y = b.y + ny * minD;
          }
        }
        for (const ob of this.map.obstacles) {
          const rx = u.x - ob.x;
          const ry = u.y - ob.y;
          const od = Math.hypot(rx, ry);
          const minD = u.radius + ob.radius + 4;
          if (od < minD) {
            const nx = od < 0.001 ? Math.cos(u.id) : rx / od;
            const ny = od < 0.001 ? Math.sin(u.id) : ry / od;
            u.x = ob.x + nx * minD;
            u.y = ob.y + ny * minD;
          }
        }
      }
      u.x = clamp(u.x, u.radius + 12, MAP_WIDTH - u.radius - 12);
      u.y = clamp(u.y, u.radius + 12, MAP_HEIGHT - u.radius - 12);
    }
  }

  private cleanupDead(): void {
    if (this.units.some((u) => u.dead)) {
      for (const u of this.units) if (u.dead) this.navStates.delete(u.id);
      this.units = this.units.filter((u) => !u.dead);
    }
    if (this.buildings.some((b) => b.dead)) {
      this.buildings = this.buildings.filter((b) => !b.dead);
      this.recomputeIncome(0);
      this.recomputeIncome(1);
    }
  }

  /** Format an order for debugging / UI readouts. */
  describeOrder(order: Order): string {
    switch (order.type) {
      case 'idle':
        return 'Holding';
      case 'move':
        return 'Moving';
      case 'attackMove':
        return 'Attack-moving';
      case 'attack':
        return 'Attacking';
      case 'reclaim':
        return 'Reclaiming';
    }
  }
}
