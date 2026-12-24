import { DOCTRINES, DOCTRINE_BY_DIFFICULTY, WAVE_MIX_CAPS, type DoctrineDef } from './defs';
import { MAP_HEIGHT, MAP_WIDTH } from './map';
import type { Simulation } from './sim';
import type { BuildingKind, Difficulty, EliteKind, ResourceNode, Team, Unit, UnitKind } from './types';

interface BuildRequest {
  kind: BuildingKind;
  x: number;
  y: number;
}

export interface AIPlan {
  label: string;
  think: number;
  firstWaveDelay: number;
  waveSize: number;
  waveGrowth: number;
  waveCap: number;
  waveInterval: number;
  productionQueueTarget: number;
  /** Pause (seconds) the AI waits after each unit before queueing the next one (pace handicap). */
  productionPause: number;
  /** Bulwark only: stop queuing new units while this many uncommitted units stand at home (0 = no cap). */
  garrisonCap: number;
  productionCycle: UnitKind[];
  // Extractor targets at t < 55, t < 130, and later.
  extractorCounts: [number, number, number];
  extractorMaxDist: [number, number, number];
  // Times at which the desired generator count goes up (base is 1), and its hard cap.
  generatorTimes: number[];
  generatorHardCap: number;
  // Times at which the desired turret count reaches 1, 2 and 3.
  turretSchedule: [number, number, number];
  pddTime: number;
  pddCap: number;
  secondFactoryTime: number;
  thirdFactoryTime: number;
  tier2Time: number;
  tier2MaxDist: number;
  tier2Max: number;
  radarTime: number;
  repairTime: number;
  storage: boolean;
  emergencyDefense: boolean;
  waveTargetStructures: boolean;
}

export const AI_PLANS: Record<Difficulty, AIPlan> = {
  easy: {
    label: 'Easy',
    think: 0.95,
    firstWaveDelay: 55,
    waveSize: 2,
    waveGrowth: 0.3,
    waveCap: 3,
    waveInterval: 28,
    productionQueueTarget: 1,
    productionPause: 0,
    garrisonCap: 6,
    productionCycle: ['scout', 'swarm', 'raider', 'tank', 'scout', 'swarm', 'rocket', 'tank', 'raider', 'scout', 'swarm', 'raider'],
    extractorCounts: [2, 2, 3],
    extractorMaxDist: [520, 760, 860],
    generatorTimes: [130, 260],
    generatorHardCap: 3,
    turretSchedule: [110, 300, 99999],
    pddTime: 99999,
    pddCap: 0,
    secondFactoryTime: 99999,
    thirdFactoryTime: 99999,
    tier2Time: 99999,
    tier2MaxDist: 0,
    tier2Max: 0,
    radarTime: 99999,
    repairTime: 99999,
    storage: false,
    emergencyDefense: false,
    waveTargetStructures: false,
  },
  normal: {
    label: 'Normal',
    think: 0.9,
    firstWaveDelay: 58,
    waveSize: 3,
    waveGrowth: 0.4,
    waveCap: 5,
    waveInterval: 24,
    productionQueueTarget: 1,
    productionPause: 0,
    garrisonCap: 0,
    productionCycle: ['scout', 'swarm', 'raider', 'tank', 'scout', 'swarm', 'rocket', 'raider', 'tank', 'scout', 'swarm', 'rocket', 'tank', 'raider'],
    extractorCounts: [2, 3, 4],
    extractorMaxDist: [500, 780, 1000],
    generatorTimes: [115, 230, 340],
    generatorHardCap: 4,
    turretSchedule: [140, 380, 99999],
    pddTime: 420,
    pddCap: 1,
    secondFactoryTime: 99999,
    thirdFactoryTime: 99999,
    tier2Time: 420,
    tier2MaxDist: 1100,
    tier2Max: 1,
    radarTime: 340,
    repairTime: 480,
    storage: true,
    emergencyDefense: true,
    waveTargetStructures: true,
  },
  hard: {
    label: 'Hard',
    think: 0.42,
    firstWaveDelay: 18,
    waveSize: 5,
    waveGrowth: 1.25,
    waveCap: 16,
    waveInterval: 8,
    productionQueueTarget: 4,
    productionPause: 0,
    garrisonCap: 0,
    productionCycle: ['swarm', 'scout', 'raider', 'swarm', 'tank', 'raider', 'rocket', 'missile', 'tank', 'heavy', 'siege', 'tank', 'artillery', 'airscout'],
    extractorCounts: [3, 5, 8],
    extractorMaxDist: [540, 1000, 1380],
    generatorTimes: [30, 80, 130, 190, 250, 320],
    generatorHardCap: 9,
    turretSchedule: [45, 100, 190],
    pddTime: 130,
    pddCap: 2,
    secondFactoryTime: 150,
    thirdFactoryTime: 290,
    tier2Time: 170,
    tier2MaxDist: 1400,
    tier2Max: 2,
    radarTime: 200,
    repairTime: 260,
    storage: true,
    emergencyDefense: true,
    waveTargetStructures: true,
  },
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Gloam AI: uses the same economy, Commander and fog rules as the player (no hidden cheating).
 * Doctrine by difficulty: Easy = Bulwark (gentle turtle), Normal = Steward (balanced),
 * Hard = Reaver (rush). Easy, Normal and Hard also change expansion speed, production,
 * defenses and wave size through AI_PLANS.
 */
export class AIController {
  readonly team: Team = 1;
  readonly difficulty: Difficulty;
  readonly plan: AIPlan;
  readonly doctrine: DoctrineDef;
  private announced = false;
  private thinkTimer = 0.5;
  private pending: BuildRequest | null = null;
  private pendingSince = 0;
  private committed = new Set<number>();
  private nextWaveTime: number;
  private waveSize: number;
  private waveIndex = 0;
  /** Units that already used their one Steward retreat, so a hurt unit never loops between retreat and the next wave. */
  private readonly retreated = new Set<number>();
  /** Sizes, times and elites of the attack waves sent so far (for tests and tuning). */
  readonly waveLog: { wave: number; size: number; time: number; elites: EliteKind[]; units: UnitKind[] }[] = [];
  private cycleIndex = 0;
  private prodPause = 0;
  private readonly baseX: number;
  private readonly baseY: number;
  private readonly dirX: number;
  private readonly dirY: number;

  constructor(difficulty: Difficulty = 'normal') {
    this.difficulty = difficulty;
    this.plan = AI_PLANS[difficulty];
    this.doctrine = DOCTRINES[DOCTRINE_BY_DIFFICULTY[difficulty]];
    this.nextWaveTime = this.plan.firstWaveDelay;
    this.waveSize = this.plan.waveSize;
    this.baseX = MAP_WIDTH - 520;
    this.baseY = MAP_HEIGHT - 1735;
    const dx = MAP_WIDTH / 2 - this.baseX;
    const dy = MAP_HEIGHT / 2 - this.baseY;
    const len = Math.hypot(dx, dy) || 1;
    this.dirX = dx / len;
    this.dirY = dy / len;
  }

  update(sim: Simulation, dt: number): void {
    if (sim.result) return;
    // Register the solo AI with the simulation (boss spawns only in solo Normal/Hard)
    // and publish the doctrine shown at match start.
    if (!sim.aiControlled) {
      sim.aiControlled = true;
      sim.soloDifficulty = this.difficulty;
      sim.doctrine = this.doctrine;
    }
    if (!this.announced) {
      this.announced = true;
      sim.events.push({
        type: 'doctrine',
        team: 0,
        doctrine: this.doctrine.id,
        name: this.doctrine.name,
        tag: this.doctrine.tag,
        desc: this.doctrine.desc,
      });
    }
    if (sim.result) return;
    this.thinkTimer -= dt;
    if (this.thinkTimer > 0) return;
    this.thinkTimer = this.plan.think;

    const commander = sim.getCommander(this.team);
    if (!commander) return;

    this.updateBase(sim, commander);
    this.updateProduction(sim);
    this.updateArmy(sim);
  }

  // ---------------------------------------------------------------------------
  // Base building
  // ---------------------------------------------------------------------------

  private updateBase(sim: Simulation, commander: Unit): void {
    const ownBPs = sim.blueprints.filter((bp) => bp.team === this.team);
    const ownBuildings = sim.buildings.filter((b) => b.team === this.team && !b.dead);

    if (this.pending) {
      const req = this.pending;
      if (sim.time - this.pendingSince > 16) {
        this.pending = null;
        if (commander.order.type === 'move') sim.commandStop(this.team, [commander.id]);
        return;
      }
      const check = sim.canPlace(this.team, req.kind, req.x, req.y, true);
      if (!check.valid) {
        this.pending = null;
        return;
      }
      const d = Math.hypot(commander.x - req.x, commander.y - req.y);
      if (d <= 458) {
        const outcome = sim.placeBlueprint(this.team, req.kind, req.x, req.y, false);
        if (outcome.blueprint) {
          this.pending = null;
        } else if (outcome.reason === 'Too far from Commander' || outcome.reason === 'Commander is in the way') {
          this.moveCommanderNear(sim, commander, req.x, req.y, 340);
        } else {
          this.pending = null;
        }
      } else {
        this.moveCommanderNear(sim, commander, req.x, req.y, 310);
      }
      return;
    }

    if (ownBPs.length > 0) return;

    const request = this.chooseBuild(sim, ownBuildings);
    if (!request) return;
    this.pending = request;
    this.pendingSince = sim.time;
    const d = Math.hypot(commander.x - request.x, commander.y - request.y);
    if (d > 458) {
      this.moveCommanderNear(sim, commander, request.x, request.y, 310);
    }
  }

  private chooseBuild(sim: Simulation, ownBuildings: { kind: BuildingKind }[]): BuildRequest | null {
    const count = (kind: BuildingKind) => ownBuildings.filter((b) => b.kind === kind).length;
    const plan = this.plan;
    const t = sim.time;
    const player = sim.players[this.team];
    const frontAngle = Math.atan2(this.dirY, this.dirX);

    // 1. First building is always the factory.
    if (count('factory') === 0) {
      const spot = this.findSpot(
        sim,
        'factory',
        this.baseX + this.dirX * 150,
        this.baseY + this.dirY * 150,
        80,
        300,
        frontAngle + Math.PI,
      );
      return spot ? { kind: 'factory', ...spot } : null;
    }

    // 2. After two extractors, make sure the first generator is never delayed by expansion.
    const desiredGenerators = Math.min(
      plan.generatorHardCap,
      1 + plan.generatorTimes.filter((time) => t > time).length,
    );
    if (count('generator') === 0 && count('extractor') >= 2) {
      const vent = this.chooseVentGenerator(sim, t);
      if (vent) return vent;
      const spot = this.findSpot(
        sim,
        'generator',
        this.baseX + this.dirX * 35,
        this.baseY + this.dirY * 35,
        130,
        300,
        frontAngle,
      );
      if (spot) return { kind: 'generator', ...spot };
    }

    // 2b. Bulwark (Easy) puts a Sentry Turret down early, before expanding.
    if (this.doctrine.id === 'bulwark' && count('factory') >= 1 && count('generator') >= 1 && t >= 120 && count('turret') < 1) {
      const spot = this.findSpot(
        sim,
        'turret',
        this.baseX + this.dirX * 165,
        this.baseY + this.dirY * 165,
        50,
        250,
        frontAngle,
      );
      if (spot) return { kind: 'turret', ...spot };
    }

    // 3. Tier-2 Deep Extractor on a free rich deposit once the plan allows it.
    if (t >= plan.tier2Time && count('extractor2') < plan.tier2Max) {
      const rich = sim.map.nodes
        .filter((n) => {
          if (n.type !== 'mass' || n.richness <= 1 || n.reservedBy !== null) return false;
          if (Math.hypot(n.x - this.baseX, n.y - this.baseY) > plan.tier2MaxDist) return false;
          return sim.canPlace(this.team, 'extractor2', n.x, n.y, true).valid;
        })
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.baseX, a.y - this.baseY) - Math.hypot(b.x - this.baseX, b.y - this.baseY),
        );
      if (rich[0]) return { kind: 'extractor2', x: rich[0].x, y: rich[0].y };
    }

    // 3. Mass extractors on free deposits. Expand in rings as the game grows.
    const desiredExtractors =
      t < 55 ? plan.extractorCounts[0] : t < 130 ? plan.extractorCounts[1] : plan.extractorCounts[2];
    if (count('extractor') < desiredExtractors) {
      const maxDist = t < 55 ? plan.extractorMaxDist[0] : t < 130 ? plan.extractorMaxDist[1] : plan.extractorMaxDist[2];
      const candidates = sim.map.nodes
        .filter((n) => {
          if (n.type !== 'mass' || n.reservedBy !== null) return false;
          const dBase = Math.hypot(n.x - this.baseX, n.y - this.baseY);
          if (dBase > maxDist) return false;
          return sim.canPlace(this.team, 'extractor', n.x, n.y, true).valid;
        })
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.baseX, a.y - this.baseY) -
            Math.hypot(b.x - this.baseX, b.y - this.baseY),
        );
      const target = candidates[0] as ResourceNode | undefined;
      if (target) return { kind: 'extractor', x: target.x, y: target.y };
    }

    // 5. Generators, first on free vents near home, then on normal ground.
    if (count('generator') < desiredGenerators) {
      const vent = this.chooseVentGenerator(sim, t);
      if (vent) return vent;
      const spot = this.findSpot(
        sim,
        'generator',
        this.baseX + this.dirX * 35,
        this.baseY + this.dirY * 35,
        130,
        300,
        frontAngle,
      );
      if (spot) return { kind: 'generator', ...spot };
    }

    // 5. Long-range Sentry Turrets facing the map centre.
    const desiredTurrets = plan.turretSchedule.filter((time) => t >= time).length;
    if (count('turret') < desiredTurrets) {
      const spot = this.findSpot(
        sim,
        'turret',
        this.baseX + this.dirX * 165,
        this.baseY + this.dirY * 165,
        50,
        250,
        frontAngle,
      );
      if (spot) return { kind: 'turret', ...spot };
    }

    // 6. Pulse Point-Defence turret close to the base.
    if (t >= plan.pddTime && plan.pddCap > 0 && count('pdd') < plan.pddCap) {
      const spot = this.findSpot(
        sim,
        'pdd',
        this.baseX + this.dirX * 80 + this.dirY * 120,
        this.baseY + this.dirY * 80 - this.dirX * 120,
        40,
        220,
        frontAngle,
      );
      if (spot) return { kind: 'pdd', ...spot };
    }

    // 7. Radar Array and Repair Bay late in the game.
    if (t >= plan.radarTime && count('radar') < 1) {
      const spot = this.findSpot(
        sim,
        'radar',
        this.baseX - this.dirX * 70 - this.dirY * 130,
        this.baseY - this.dirY * 70 + this.dirX * 130,
        60,
        260,
        0,
      );
      if (spot) return { kind: 'radar', ...spot };
    }
    if (t >= plan.repairTime && count('repair') < 1) {
      const spot = this.findSpot(
        sim,
        'repair',
        this.baseX + this.dirX * 120 - this.dirY * 130,
        this.baseY + this.dirY * 120 + this.dirX * 130,
        60,
        260,
        0,
      );
      if (spot) return { kind: 'repair', ...spot };
    }

    // 8. Extra factories.
    if (t > plan.secondFactoryTime && count('factory') < 2 && count('extractor') >= 4) {
      const spot = this.findSpot(
        sim,
        'factory',
        this.baseX + this.dirX * 90 - this.dirY * 170,
        this.baseY + this.dirY * 90 + this.dirX * 170,
        80,
        300,
        0,
      );
      if (spot) return { kind: 'factory', ...spot };
    }
    if (t > plan.thirdFactoryTime && count('factory') < 3 && count('extractor') >= 5) {
      const spot = this.findSpot(
        sim,
        'factory',
        this.baseX + this.dirX * 40 + this.dirY * 190,
        this.baseY + this.dirY * 40 - this.dirX * 190,
        80,
        300,
        0,
      );
      if (spot) return { kind: 'factory', ...spot };
    }

    // 9. Storage when a resource is near its cap.
    if (plan.storage) {
      if (count('massStorage') < 1 && player.mass > player.massCap * 0.9) {
        const spot = this.findSpot(sim, 'massStorage', this.baseX - this.dirX * 60, this.baseY - this.dirY * 60, 90, 260, 0);
        if (spot) return { kind: 'massStorage', ...spot };
      }
      if (count('energyStorage') < 1 && player.energy > player.energyCap * 0.9) {
        const spot = this.findSpot(
          sim,
          'energyStorage',
          this.baseX - this.dirX * 40 + this.dirY * 110,
          this.baseY - this.dirY * 40 - this.dirX * 110,
          90,
          260,
          0,
        );
        if (spot) return { kind: 'energyStorage', ...spot };
      }
    }

    // 10. More generators if energy is behind late.
    if (t > 140 && player.incomeEnergy < 42 && count('generator') < Math.min(6, plan.generatorHardCap)) {
      const spot = this.findSpot(
        sim,
        'generator',
        this.baseX - this.dirX * 70,
        this.baseY - this.dirY * 70,
        140,
        310,
        0,
      );
      if (spot) return { kind: 'generator', ...spot };
    }

    return null;
  }

  private chooseVentGenerator(sim: Simulation, t: number): BuildRequest | null {
    const maxVentDist = t < 50 ? 540 : t < 140 ? 1000 : 1150;
    const vents = sim.map.nodes
      .filter((n) => {
        if (n.type !== 'vent' || n.reservedBy !== null) return false;
        const dBase = Math.hypot(n.x - this.baseX, n.y - this.baseY);
        if (dBase > maxVentDist) return false;
        return sim.canPlace(this.team, 'generator', n.x, n.y, true).valid;
      })
      .sort(
        (a, b) =>
          Math.hypot(a.x - this.baseX, a.y - this.baseY) - Math.hypot(b.x - this.baseX, b.y - this.baseY),
      );
    return vents[0] ? { kind: 'generator', x: vents[0].x, y: vents[0].y } : null;
  }

  private findSpot(
    sim: Simulation,
    kind: BuildingKind,
    cx: number,
    cy: number,
    minR: number,
    maxR: number,
    preferredAngle: number,
  ): { x: number; y: number } | null {
    for (let r = minR; r <= maxR; r += 38) {
      const steps = Math.max(8, Math.round((Math.PI * 2 * r) / 74));
      for (let i = 0; i < steps; i++) {
        const offset = (i / steps) * Math.PI * 2;
        const a = preferredAngle + offset;
        const x = clamp(cx + Math.cos(a) * r, 90, MAP_WIDTH - 90);
        const y = clamp(cy + Math.sin(a) * r, 90, MAP_HEIGHT - 90);
        const check = sim.canPlace(this.team, kind, x, y, true);
        if (check.valid) return { x: check.x, y: check.y };
      }
    }
    return null;
  }

  private moveCommanderNear(sim: Simulation, commander: Unit, tx: number, ty: number, dist: number): void {
    let vx = this.baseX - tx;
    let vy = this.baseY - ty;
    let len = Math.hypot(vx, vy);
    if (len < 1) {
      vx = commander.x - tx;
      vy = commander.y - ty;
      len = Math.hypot(vx, vy) || 1;
    }
    // Stand clear of the blueprint on the side toward our base, inside build range.
    const stageDist = Math.min(dist, 430);
    const sx = clamp(tx + (vx / len) * stageDist, 46, MAP_WIDTH - 46);
    const sy = clamp(ty + (vy / len) * stageDist, 46, MAP_HEIGHT - 46);
    const ord = commander.order;
    if (ord.type === 'move' && Math.hypot(ord.x - sx, ord.y - sy) < 22) return;
    sim.commandUnits(this.team, [commander.id], 'move', sx, sy);
  }

  // ---------------------------------------------------------------------------
  // Production
  // ---------------------------------------------------------------------------

  private updateProduction(sim: Simulation): void {
    if (this.prodPause > 0) {
      this.prodPause = Math.max(0, this.prodPause - this.plan.think);
      return;
    }
    if (this.plan.garrisonCap > 0) {
      let staged = 0;
      for (const u of sim.units) {
        if (u.team !== this.team || u.dead || u.kind === 'commander') continue;
        if (!this.committed.has(u.id) && !u.retreating && u.id !== this.bossUnitId(sim)) staged++;
      }
      if (staged >= this.plan.garrisonCap) return;
    }
    const factories = sim.buildings.filter((b) => b.team === this.team && b.kind === 'factory' && !b.dead);
    for (const factory of factories) {
      if (factory.queue.length >= this.plan.productionQueueTarget) continue;
      const kind = this.plan.productionCycle[this.cycleIndex % this.plan.productionCycle.length];
      if (sim.queueUnit(this.team, factory.id, kind)) {
        this.cycleIndex++;
        this.prodPause = this.plan.productionPause;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Army staging, waves and defense
  // ---------------------------------------------------------------------------

  private updateArmy(sim: Simulation): void {
    const army = sim.units.filter((u) => u.team === this.team && u.kind !== 'commander' && !u.dead);
    const plan = this.plan;
    const now = sim.time;
    const doc = this.doctrine;

    for (const id of Array.from(this.committed)) {
      const u = sim.getUnit(id);
      if (!u || u.dead || u.kind === 'commander') this.committed.delete(id);
    }

    // Doctrine retreat: hurt wave units fall back to base to heal (Steward 40%, Reaver 25%).
    const retreatX = this.baseX - this.dirX * 90;
    const retreatY = this.baseY - this.dirY * 90;
    for (const id of Array.from(this.retreated)) {
      const u = sim.getUnit(id);
      if (!u || u.dead || u.kind === 'commander') this.retreated.delete(id);
      else if (u.maxHp > 0 && u.hp / u.maxHp >= doc.retreatAt) this.retreated.delete(id);
    }
    for (const u of army) {
      if (u.id === this.bossUnitId(sim)) continue;
      const ratio = u.maxHp > 0 ? u.hp / u.maxHp : 1;
      if (u.retreating) {
        // Units do not heal in the field, so a retreat ends when the unit reaches the rally point
        // behind the base: it then joins the base defense or the next wave.
        if (ratio >= Math.min(0.85, doc.retreatAt + 0.3) || Math.hypot(u.x - retreatX, u.y - retreatY) < 170) {
          u.retreating = false;
        }
        continue;
      }
      if (u.elite === 'drain' || u.fleeing) continue; // Drain has its own flee rule in the sim
      if (this.committed.has(u.id) && ratio < doc.retreatAt && !this.retreated.has(u.id)) {
        this.retreated.add(u.id);
        u.retreating = true;
        this.committed.delete(u.id);
        sim.commandUnits(this.team, [u.id], 'move', retreatX, retreatY);
      }
    }

    const uncommitted = army.filter((u) => !this.committed.has(u.id) && !u.retreating);
    const player = sim.players[0];
    const threat = this.findBaseThreat(sim);

    // Emergency defense: if the player is at our base, send staged units now.
    if (uncommitted.length >= 2) {
      if (threat && (plan.emergencyDefense || doc.id === 'bulwark')) {
        this.launchWave(sim, uncommitted, { x: threat.x, y: threat.y }, true);
        this.nextWaveTime = Math.min(this.nextWaveTime, now + 6);
        return;
      }
    }

    // Launch a wave when enough fresh units are ready.
    const bulwark = doc.id === 'bulwark';
    // Bulwark counterattacks only: no probe waves before 120s, and none while the player is away
    // until a gentle probe is due. Steward and Reaver use the tuned plan timings.
    const probeDue = bulwark ? now >= Math.max(this.nextWaveTime, 120) && this.waveIndex < 3 : now >= this.nextWaveTime;
    if (uncommitted.length >= this.waveSize && probeDue) {
      const target = this.pickWaveTarget(sim);
      const launched = this.launchWave(sim, uncommitted, target, false);
      if (launched === 0) return;
      this.waveSize = Math.min(plan.waveCap, Math.round(plan.waveSize + plan.waveGrowth * this.waveIndex));
      this.nextWaveTime = now + plan.waveInterval;
      sim.events.push({
        type: 'notice',
        team: 0,
        text: `Gloam attack wave ${this.waveIndex} is moving out — ${launched} units!`,
        tone: 'warn',
      });
      return;
    }

    // Redirect committed units that have finished their current attack-move.
    const idleIds: number[] = [];
    for (const u of army) {
      if (!this.committed.has(u.id)) continue;
      if (u.order.type === 'idle') idleIds.push(u.id);
    }
    for (const id of idleIds) {
      const u = sim.getUnit(id);
      if (!u) continue;
      // Drain elites that fled stay back; other idle units keep pressing.
      const target = this.nearestPlayerEntity(sim, u.x, u.y);
      if (!target) continue;
      sim.commandUnits(this.team, [id], 'attackMove', target.x, target.y);
    }

    // Safety valve: if all player buildings are gone, push straight for the commander.
    if (player.builtBuildings === 0 && uncommitted.length === 0) return;
  }

  /** The Tide Leviathan boss is driven by the simulation, never by wave orders. */
  private bossUnitId(sim: Simulation): number | null {
    return sim.boss.active ? sim.boss.id : null;
  }

  /**
   * Pick wave units under the mix caps (Speed/Skitter <= 40%, Armor/Brute <= 25%, Range/Spitter <= 30%;
   * at most one Cantor), promote up to two elite kinds (max one unit per kind, never Mend with the boss),
   * and issue orders: Skitters flank in pairs, Cantors and Mend elites trail behind.
   */
  private launchWave(sim: Simulation, pool: Unit[], target: { x: number; y: number }, counterattack: boolean): number {
    const goal = Math.min(this.waveSize, pool.length);
    const chosen: Unit[] = [];
    const limits: Record<string, number> = {
      cantor: 1,
      brute: Math.floor(goal * WAVE_MIX_CAPS.armor),
      spitter: Math.floor(goal * WAVE_MIX_CAPS.range),
      skitter: Math.max(goal >= 3 ? 1 : 0, Math.floor(goal * WAVE_MIX_CAPS.speed)),
      husk: goal,
      none: goal,
    };
    for (const variant of ['cantor', 'brute', 'spitter', 'skitter', 'husk', 'none'] as const) {
      let taken = 0;
      for (const u of pool) {
        if (chosen.length >= goal) break;
        if (chosen.includes(u) || u.variant !== variant) continue;
        if (taken >= limits[variant]) break;
        chosen.push(u);
        taken++;
      }
    }
    // Small staged groups (opening waves) move out together: the caps only trim larger waves,
    // so the first wave never leaves half of its units at home as free defenders.
    if (pool.length <= this.waveSize) {
      for (const u of pool) if (!chosen.includes(u)) chosen.push(u);
    }
    if (chosen.length === 0) return 0;

    // Elites: at most 2 kinds per wave, one unit per kind; never Mend once the Leviathan exists.
    // On Normal the first elites arrive with wave 3, so a fair 6-unit push can still win early.
    const waveNo = this.waveIndex + 1;
    const types: EliteKind[] = [];
    // Emergency defense (counterattack = true) never promotes elites: it answers a push with the
    // units already at home, so a fair 6-unit push is not greeted by a stream of 2.5x HP elites.
    if (counterattack) {
      // no elites
    } else if (this.difficulty === 'easy') {
      if (waveNo >= 4 && waveNo % 2 === 0) types.push('blight');
    } else if (this.difficulty === 'normal') {
      if (waveNo >= 4) types.push('blight');
      if (waveNo >= 6 && waveNo % 2 === 0) types.push('drain');
      else if (waveNo >= 7 && waveNo % 2 === 1) types.push('mend');
    } else {
      if (waveNo >= 2) types.push('blight');
      if (waveNo >= 3 && waveNo % 2 === 0) types.push('mend');
      if (waveNo >= 3 && waveNo % 2 === 1) types.push('drain');
    }
    const promoted: EliteKind[] = [];
    const bossBlocksMend = sim.boss.active || sim.boss.spawned;
    for (const elite of types) {
      if (promoted.length >= 2) break;
      if (elite === 'mend' && bossBlocksMend) continue;
      // Elites promote light wave members only: 2.5x HP never lands on a 2.6x Brute (heavy/siege).
      // Blight takes a Skitter or Cantor, Mend takes a support Cantor or tank, Drain takes ranged units.
      const order: UnitKind[] =
        elite === 'drain' ? ['rocket', 'artillery', 'missile', 'raider', 'scout']
          : elite === 'mend' ? ['raider', 'tank', 'scout']
            : ['scout', 'raider', 'tank'];
      let pick: Unit | null = null;
      for (const kind of order) {
        pick = chosen.find((u) => !u.elite && u.kind === kind && !promoted.includes(elite)) ?? null;
        if (pick) break;
      }
      if (!pick) continue;
      if (sim.promoteElite(pick.id, elite)) promoted.push(elite);
    }

    const ids = chosen.map((u) => u.id);
    for (const id of ids) this.committed.add(id);
    this.waveIndex++;

    const support: number[] = [];
    const skitters: number[] = [];
    const main: number[] = [];
    for (const u of chosen) {
      if (u.elite === 'mend' || u.variant === 'cantor') support.push(u.id);
      else if (u.variant === 'skitter') skitters.push(u.id);
      else main.push(u.id);
    }
    if (main.length > 0) sim.commandUnits(this.team, main, 'attackMove', target.x, target.y);
    // Skitters flank in pairs.
    const perp = Math.atan2(target.y - this.baseY, target.x - this.baseX) + Math.PI / 2;
    for (let i = 0; i < skitters.length; i += 2) {
      const side = i % 4 === 0 ? 1 : -1;
      const ox = Math.cos(perp) * 110 * side;
      const oy = Math.sin(perp) * 110 * side;
      sim.commandUnits(
        this.team,
        skitters.slice(i, i + 2),
        'attackMove',
        Math.min(MAP_WIDTH - 30, Math.max(30, target.x + ox)),
        Math.min(MAP_HEIGHT - 30, Math.max(30, target.y + oy)),
      );
    }
    // Support units (Mend, Cantor) trail behind the wave, staying out of the front line.
    if (support.length > 0) {
      const bx = this.baseX - target.x;
      const by = this.baseY - target.y;
      const bl = Math.hypot(bx, by) || 1;
      const tx = Math.min(MAP_WIDTH - 40, Math.max(40, target.x + (bx / bl) * 230));
      const ty = Math.min(MAP_HEIGHT - 40, Math.max(40, target.y + (by / bl) * 230));
      sim.commandUnits(this.team, support, 'attackMove', tx, ty);
    }

    const kinds = chosen.map((u) => u.kind);
    this.waveLog.push({ wave: this.waveIndex, size: ids.length, time: +sim.time.toFixed(1), elites: promoted, units: kinds });
    void counterattack;
    return ids.length;
  }

  private findBaseThreat(sim: Simulation): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const u of sim.units) {
      if (u.team !== 0 || u.dead) continue;
      const dBase = Math.hypot(u.x - this.baseX, u.y - this.baseY);
      let nearBuilding = dBase < 430;
      if (!nearBuilding) {
        for (const b of sim.buildings) {
          if (b.team !== this.team || b.dead) continue;
          if (Math.hypot(u.x - b.x, u.y - b.y) < 195) {
            nearBuilding = true;
            break;
          }
        }
      }
      if (nearBuilding && dBase < bestD) {
        bestD = dBase;
        best = { x: u.x, y: u.y };
      }
    }
    return best;
  }

  private pickWaveTarget(sim: Simulation): { x: number; y: number } {
    // Reaver (Hard): raids workers and ranged units at the player's base first.
    if (this.doctrine.id === 'reaver') {
      const prey = sim.units
        .filter((u) => u.team === 0 && !u.dead && u.kind !== 'commander' && (u.kind === 'builder' || u.def.range >= 200))
        .sort(
          (a, b) => Math.hypot(a.x - this.baseX, a.y - this.baseY) - Math.hypot(b.x - this.baseX, b.y - this.baseY),
        );
      if (prey[0]) return { x: prey[0].x, y: prey[0].y };
    }
    // Every third wave goes for the player's nearest structure; others hunt the Commander.
    if (this.plan.waveTargetStructures && this.waveIndex % 3 === 2) {
      let best: { x: number; y: number } | null = null;
      let bestD = Infinity;
      for (const b of sim.buildings) {
        if (b.team !== 0 || b.dead) continue;
        const d = Math.hypot(b.x - this.baseX, b.y - this.baseY);
        if (d < bestD) {
          bestD = d;
          best = { x: b.x, y: b.y };
        }
      }
      if (best) return best;
    }
    const commander = sim.getCommander(0);
    if (commander) return { x: commander.x, y: commander.y };
    const building = sim.buildings.find((b) => b.team === 0 && !b.dead);
    if (building) return { x: building.x, y: building.y };
    return { x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2 };
  }

  private nearestPlayerEntity(sim: Simulation, x: number, y: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    const commander = sim.getCommander(0);
    if (commander) {
      best = { x: commander.x, y: commander.y };
      bestD = Math.hypot(commander.x - x, commander.y - y);
    }
    for (const b of sim.buildings) {
      if (b.team !== 0 || b.dead) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestD) {
        bestD = d;
        best = { x: b.x, y: b.y };
      }
    }
    for (const u of sim.units) {
      if (u.team !== 0 || u.dead || u.kind === 'commander') continue;
      const d = Math.hypot(u.x - x, u.y - y) * 1.25;
      if (d < bestD) {
        bestD = d;
        best = { x: u.x, y: u.y };
      }
    }
    return best;
  }
}
