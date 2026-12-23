import { applyCommand, type GameCommand } from '../game/commands';
import { resolveMapId } from '../game/map';
import { Simulation } from '../game/sim';
import type { SimEvent, Team } from '../game/types';
import { INPUT_DELAY_TICKS, TICK_DT, type LogEntry } from './protocol';

export interface LockstepOptions {
  seed: number;
  names: [string, string];
  localTeam: Team;
  /** Shared map id chosen by the host. Both clients build the same map from tick 0. */
  mapId?: string;
  /** Commands that were already confirmed before a reconnect; replay them on a fresh Simulation. */
  resumeTick?: number;
  log?: LogEntry[];
  /** Returns true when the input packet was handed to the network. */
  sendInput: (tick: number, cmds: GameCommand[]) => boolean;
  onLocalFinish: (tick: number, result: { winner: Team; reason: string }) => void;
  /** Called after every newly executed tick (used by tests). */
  onTick?: (tick: number) => void;
}

const MAX_CATCHUP_TICKS = 5;

/**
 * Fixed-step deterministic lockstep.
 * Each side sends one input packet per tick (empty or with commands). Tick N runs
 * only when both seats' packets for N are present. Packets are sent a few ticks
 * ahead so normal network latency does not stall the game.
 */
export class Lockstep {
  sim: Simulation;
  readonly localTeam: Team;
  readonly seed: number;
  nextTick = 0;
  sentUpTo = 0;
  waitingForRemote = false;
  finished = false;
  halted = false;

  private localTicks = new Map<number, GameCommand[]>();
  private remoteTicks: [Map<number, GameCommand[]>, Map<number, GameCommand[]>] = [new Map(), new Map()];
  private pendingCmds: GameCommand[] = [];
  private acc = 0;
  private eventBuffer: SimEvent[] = [];
  private readonly sendInput: (tick: number, cmds: GameCommand[]) => boolean;
  private readonly onLocalFinish: (tick: number, result: { winner: Team; reason: string }) => void;
  private readonly onTick?: (tick: number) => void;

  constructor(opts: LockstepOptions) {
    this.seed = opts.seed >>> 0;
    this.localTeam = opts.localTeam;
    this.sim = new Simulation(this.seed, opts.names, resolveMapId(opts.mapId));
    this.sendInput = opts.sendInput;
    this.onLocalFinish = opts.onLocalFinish;
    this.onTick = opts.onTick;

    const resumeTick = Math.max(0, Math.floor(opts.resumeTick ?? 0));
    if (resumeTick > 0 && opts.log) {
      const byTick = new Map<number, [GameCommand[] | null, GameCommand[] | null]>();
      for (const entry of opts.log) {
        if (!entry || entry.tick < 0 || entry.tick >= resumeTick) continue;
        if (entry.seat !== 0 && entry.seat !== 1) continue;
        let slot = byTick.get(entry.tick);
        if (!slot) {
          slot = [null, null];
          byTick.set(entry.tick, slot);
        }
        slot[entry.seat] = entry.cmds;
      }
      let tick = 0;
      for (; tick < resumeTick && !this.sim.result; tick++) {
        const slot = byTick.get(tick);
        if (slot) {
          for (const cmd of slot[0] ?? []) applyCommand(this.sim, 0, cmd);
          for (const cmd of slot[1] ?? []) applyCommand(this.sim, 1, cmd);
        }
        this.sim.update(TICK_DT);
        this.sim.events.length = 0;
        this.onTick?.(tick + 1);
      }
      this.nextTick = tick;
      this.sentUpTo = tick;
      if (this.sim.result) this.finished = true;
    }
  }

  enqueue(cmd: GameCommand): void {
    if (this.finished || this.halted) return;
    this.pendingCmds.push(cmd);
    this.pump();
  }

  /** Number of local commands still waiting for a free lookahead tick. */
  pendingCount(predicate: (cmd: GameCommand) => boolean): number {
    let n = 0;
    for (const cmd of this.pendingCmds) if (predicate(cmd)) n++;
    return n;
  }

  receiveRemote(seat: Team, tick: number, cmds: GameCommand[]): void {
    if (seat === this.localTeam) return;
    if (!Number.isInteger(tick) || tick < this.nextTick) return;
    const map = this.remoteTicks[seat];
    if (!map.has(tick)) map.set(tick, Array.isArray(cmds) ? cmds : []);
  }

  /** After a reconnect the server resets one seat's input stream to `fromTick`. */
  onResync(seat: Team, fromTick: number): void {
    const map = this.remoteTicks[seat];
    for (const tick of Array.from(map.keys())) {
      if (tick >= fromTick) map.delete(tick);
    }
  }

  takeEvents(): SimEvent[] {
    if (this.eventBuffer.length === 0) return [];
    const out = this.eventBuffer;
    this.eventBuffer = [];
    return out;
  }

  /** Stop sending inputs and stepping (used when the server ends the match). */
  halt(): void {
    this.halted = true;
  }

  /**
   * Advance toward real time. Returns the number of ticks executed this call.
   * If the remote packet for the next tick is missing, the simulation waits.
   */
  advance(dt: number): number {
    if (this.finished || this.halted) return 0;
    this.pump();
    const clampedDt = Math.min(Math.max(dt, 0), 0.25);
    this.acc = Math.min(this.acc + clampedDt, TICK_DT * 12);
    let steps = 0;
    while (this.acc + 1e-9 >= TICK_DT && steps < MAX_CATCHUP_TICKS && !this.finished && !this.halted) {
      if (!this.canStep()) {
        this.waitingForRemote = true;
        break;
      }
      this.waitingForRemote = false;
      this.stepOne();
      this.acc = Math.max(0, this.acc - TICK_DT);
      steps++;
      this.pump();
    }
    if (steps >= MAX_CATCHUP_TICKS) this.acc = Math.min(this.acc, TICK_DT * 2);
    if (this.finished) this.waitingForRemote = false;
    return steps;
  }

  private canStep(): boolean {
    const tick = this.nextTick;
    if (!this.localTicks.has(tick)) return false;
    return this.remoteTicks[1 - this.localTeam].has(tick);
  }

  private pump(): void {
    if (this.finished || this.halted) return;
    while (this.sentUpTo <= this.nextTick + INPUT_DELAY_TICKS + 2) {
      const wantsSend = this.pendingCmds.length > 0 || this.sentUpTo <= this.nextTick + INPUT_DELAY_TICKS;
      if (!wantsSend) break;
      const cmds = this.pendingCmds.length > 0 ? this.pendingCmds.splice(0) : [];
      const ok = this.sendInput(this.sentUpTo, cmds);
      if (!ok) {
        if (cmds.length > 0) this.pendingCmds.unshift(...cmds);
        break;
      }
      this.localTicks.set(this.sentUpTo, cmds);
      this.sentUpTo++;
    }
  }

  private stepOne(): void {
    const tick = this.nextTick;
    const seat0 = this.localTeam === 0 ? this.localTicks.get(tick) : this.remoteTicks[0].get(tick);
    const seat1 = this.localTeam === 1 ? this.localTicks.get(tick) : this.remoteTicks[1].get(tick);
    for (const cmd of seat0 ?? []) applyCommand(this.sim, 0, cmd);
    for (const cmd of seat1 ?? []) applyCommand(this.sim, 1, cmd);
    this.localTicks.delete(tick);
    this.remoteTicks[0].delete(tick);
    this.remoteTicks[1].delete(tick);

    this.sim.update(TICK_DT);
    this.nextTick++;
    for (const e of this.sim.events) this.eventBuffer.push(e);
    this.sim.events.length = 0;
    this.onTick?.(this.nextTick);

    if (this.sim.result && !this.finished) {
      this.finished = true;
      this.waitingForRemote = false;
      this.onLocalFinish(this.nextTick, this.sim.result);
    }
  }
}
