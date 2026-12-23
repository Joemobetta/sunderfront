import { BUILDING_DEFS, UNIT_DEFS } from './defs';
import type { Simulation } from './sim';
import type { BuildingKind, Team, UnitKind } from './types';

export type UnitBuildKind = Exclude<UnitKind, 'commander'>;

/**
 * Every gameplay action that changes the simulation is one of these commands.
 * In online matches only commands travel over the wire; both clients apply the
 * same list for the same tick in the same order (seat 0 first, then seat 1).
 */
export type GameCommand =
  | { op: 'place'; kind: BuildingKind; x: number; y: number; builderId: number | null }
  | { op: 'cancelBuild'; id: number }
  | { op: 'queue'; buildingId: number; kind: UnitBuildKind; count: number }
  | { op: 'cancelUnit'; buildingId: number; index: number }
  | { op: 'move'; ids: number[]; x: number; y: number; attackMove: boolean }
  | { op: 'attack'; ids: number[]; targetId: number }
  | { op: 'stop'; ids: number[] }
  | { op: 'reclaim'; ids: number[]; wreckId: number }
  | { op: 'rally'; buildingId: number; x: number; y: number };

function hasBuilding(kind: unknown): kind is BuildingKind {
  return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(BUILDING_DEFS, kind);
}

function hasUnit(kind: unknown): kind is UnitBuildKind {
  return typeof kind === 'string' && kind !== 'commander' && Object.prototype.hasOwnProperty.call(UNIT_DEFS, kind);
}

export function applyCommand(sim: Simulation, team: Team, cmd: GameCommand): void {
  switch (cmd.op) {
    case 'place': {
      if (!hasBuilding(cmd.kind)) return;
      if (typeof cmd.x !== 'number' || typeof cmd.y !== 'number' || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
      const builderId = cmd.builderId === null || cmd.builderId === undefined ? null : cmd.builderId;
      if (builderId !== null && !Number.isInteger(builderId)) return;
      sim.placeBlueprint(team, cmd.kind, cmd.x, cmd.y, false, builderId);
      return;
    }
    case 'cancelBuild': {
      if (!Number.isInteger(cmd.id)) return;
      sim.cancelBlueprint(team, cmd.id);
      return;
    }
    case 'queue': {
      if (!hasUnit(cmd.kind) || !Number.isInteger(cmd.buildingId)) return;
      const count = Math.max(1, Math.min(5, Math.floor(Number.isFinite(cmd.count) ? cmd.count : 1)));
      for (let i = 0; i < count; i++) {
        if (!sim.queueUnit(team, cmd.buildingId, cmd.kind)) break;
      }
      return;
    }
    case 'cancelUnit': {
      if (!Number.isInteger(cmd.buildingId) || !Number.isInteger(cmd.index)) return;
      sim.cancelFactoryItem(team, cmd.buildingId, cmd.index);
      return;
    }
    case 'move': {
      if (!Array.isArray(cmd.ids) || cmd.ids.length === 0) return;
      if (typeof cmd.x !== 'number' || typeof cmd.y !== 'number' || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
      sim.commandUnits(team, cmd.ids, cmd.attackMove ? 'attackMove' : 'move', cmd.x, cmd.y);
      return;
    }
    case 'attack': {
      if (!Array.isArray(cmd.ids) || cmd.ids.length === 0 || !Number.isInteger(cmd.targetId)) return;
      sim.commandAttack(team, cmd.ids, cmd.targetId);
      return;
    }
    case 'stop': {
      if (!Array.isArray(cmd.ids) || cmd.ids.length === 0) return;
      sim.commandStop(team, cmd.ids);
      return;
    }
    case 'reclaim': {
      if (!Array.isArray(cmd.ids) || cmd.ids.length === 0 || !Number.isInteger(cmd.wreckId)) return;
      sim.commandReclaim(team, cmd.ids, cmd.wreckId);
      return;
    }
    case 'rally': {
      if (!Number.isInteger(cmd.buildingId)) return;
      if (typeof cmd.x !== 'number' || typeof cmd.y !== 'number' || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
      sim.setRally(team, cmd.buildingId, cmd.x, cmd.y);
      return;
    }
  }
}
