import { MAP_HEIGHT, MAP_WIDTH } from './map';
import type { Simulation } from './sim';
import type { BuildingKind, Difficulty, ResourceNode, Team, Unit, UnitKind } from './types';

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
    waveGrowth: 0.6,
    waveCap: 5,
    waveInterval: 20,
    productionQueueTarget: 1,
    productionCycle: ['tank', 'scout', 'tank', 'swarm', 'rocket', 'scout', 'tank'],
    extractorCounts: [2, 3, 4],
    extractorMaxDist: [520, 760, 860],
    generatorTimes: [120, 240],
    generatorHardCap: 3,
    turretSchedule: [150, 400, 99999],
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
    think: 0.6,
    firstWaveDelay: 34,
    waveSize: 3,
    waveGrowth: 0.6,
    waveCap: 8,
    waveInterval: 16,
    productionQueueTarget: 2,
    productionCycle: ['tank', 'swarm', 'scout', 'tank', 'rocket', 'raider', 'tank', 'heavy', 'missile', 'airscout', 'tank', 'artillery'],
    extractorCounts: [2, 4, 5],
    extractorMaxDist: [500, 820, 1120],
    generatorTimes: [95, 190, 280],
    generatorHardCap: 5,
    turretSchedule: [75, 180, 340],
    pddTime: 260,
    pddCap: 1,
    secondFactoryTime: 99999,
    thirdFactoryTime: 99999,
    tier2Time: 210,
    tier2MaxDist: 1300,
    tier2Max: 1,
    radarTime: 230,
    repairTime: 300,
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
    productionCycle: ['swarm', 'tank', 'raider', 'missile', 'tank', 'rocket', 'raider', 'heavy', 'siege', 'tank', 'artillery', 'swarm', 'airscout', 'tank'],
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
 * Crimson AI: uses the same economy and Commander as the player.
 * Easy, Normal and Hard change expansion speed, production, defenses and wave size.
 */
export class AIController {
  readonly team: Team = 1;
  readonly difficulty: Difficulty;
  readonly plan: AIPlan;
  private thinkTimer = 0.5;
  private pending: BuildRequest | null = null;
  private pendingSince = 0;
  private committed = new Set<number>();
  private nextWaveTime: number;
  private waveSize: number;
  private waveIndex = 0;
  /** Sizes and times of the attack waves sent so far (for tests and tuning). */
  readonly waveLog: { wave: number; size: number; time: number }[] = [];
  private cycleIndex = 0;
  private readonly baseX: number;
  private readonly baseY: number;
  private readonly dirX: number;
  private readonly dirY: number;

  constructor(difficulty: Difficulty = 'normal') {
    this.difficulty = difficulty;
    this.plan = AI_PLANS[difficulty];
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
    const factories = sim.buildings.filter((b) => b.team === this.team && b.kind === 'factory' && !b.dead);
    for (const factory of factories) {
      if (factory.queue.length >= this.plan.productionQueueTarget) continue;
      const kind = this.plan.productionCycle[this.cycleIndex % this.plan.productionCycle.length];
      if (sim.queueUnit(this.team, factory.id, kind)) this.cycleIndex++;
    }
  }

  // ---------------------------------------------------------------------------
  // Army staging, waves and defense
  // ---------------------------------------------------------------------------

  private updateArmy(sim: Simulation): void {
    const army = sim.units.filter((u) => u.team === this.team && u.kind !== 'commander' && !u.dead);

    for (const id of Array.from(this.committed)) {
      const u = sim.getUnit(id);
      if (!u || u.dead || u.kind === 'commander') this.committed.delete(id);
    }

    const uncommitted = army.filter((u) => !this.committed.has(u.id));
    const player = sim.players[0];
    const now = sim.time;
    const plan = this.plan;

    // Emergency defense: if the player is at our base, send staged units now.
    if (plan.emergencyDefense && uncommitted.length >= 2) {
      const threat = this.findBaseThreat(sim);
      if (threat) {
        const ids = uncommitted.map((u) => u.id);
        for (const id of ids) this.committed.add(id);
        sim.commandUnits(this.team, ids, 'attackMove', threat.x, threat.y);
        this.nextWaveTime = Math.min(this.nextWaveTime, now + 6);
        return;
      }
    }

    // Launch a wave when enough fresh units are ready.
    if (uncommitted.length >= this.waveSize && now >= this.nextWaveTime) {
      const target = this.pickWaveTarget(sim);
      const ids = uncommitted.map((u) => u.id);
      for (const id of ids) this.committed.add(id);
      sim.commandUnits(this.team, ids, 'attackMove', target.x, target.y);
      this.waveLog.push({ wave: this.waveIndex + 1, size: ids.length, time: +now.toFixed(1) });
      this.waveIndex++;
      this.waveSize = Math.min(plan.waveCap, Math.round(plan.waveSize + plan.waveGrowth * this.waveIndex));
      this.nextWaveTime = now + plan.waveInterval;
      sim.events.push({
        type: 'notice',
        team: 0,
        text: `Enemy attack wave ${this.waveIndex} is moving out — ${ids.length} units!`,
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
    if (idleIds.length > 0) {
      for (const id of idleIds) {
        const u = sim.getUnit(id);
        if (!u) continue;
        const target = this.nearestPlayerEntity(sim, u.x, u.y);
        if (!target) continue;
        sim.commandUnits(this.team, [id], 'attackMove', target.x, target.y);
      }
    }

    // Safety valve: if all player buildings are gone, push straight for the commander.
    if (player.builtBuildings === 0 && uncommitted.length === 0) return;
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
