import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { BUILDING_DEFS, TEAM_COLORS } from '../game/defs';
import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';
import type { Simulation } from '../game/sim';
import type {
  Blueprint,
  Building,
  BuildingKind,
  PlacementResult,
  ResourceNode,
  SimEvent,
  Team,
  Unit,
  UnitKind,
  Wreck,
} from '../game/types';
import { Camera } from './camera';
import {
  BUILDING_VISUAL_SIZE,
  COMMANDER_TURRET_PIVOT,
  createTextureBank,
  NODE_SIZES,
  UNIT_VISUAL_SIZE,
  type SpriteTexture,
  type TextureBank,
} from './textures';

const TAU = Math.PI * 2;
const TEAM_BRIGHT_NUM: [number, number] = [0x93ffe2, 0xffb4a3];
const C_WHITE = 0xf4fbf8;
const C_AMBER = 0xffc35c;
const C_AMBER_LIGHT = 0xffe6ad;
const C_RED = 0xff6b62;
const C_GOOD = 0x70f0c2;

interface PlacementState {
  team: Team;
  kind: BuildingKind;
  result: PlacementResult;
  /** When set, the ghost is validated against this Sapper Engineer instead of the Commander. */
  builderId?: number | null;
}

interface UnitView {
  base: Sprite;
  turret: Sprite | null;
  shadow: Sprite;
  baseScale: number;
  lastHp: number;
  flash: number;
  /** Seconds of combat/damage left for which the health bar stays visible. */
  combat: number;
  born: number;
  seen: number;
  kind: UnitKind;
  hasTurret: boolean;
}

interface BuildingView {
  base: Sprite;
  turret: Sprite | null;
  shadow: Sprite;
  baseScale: number;
  lastHp: number;
  flash: number;
  combat: number;
  born: number;
  seen: number;
  isTurret: boolean;
}

interface BlueprintView {
  base: Sprite;
  shadow: Sprite;
  seen: number;
}

interface WreckView {
  base: Sprite;
  baseScale: number;
  seen: number;
}

type Fx =
  | { kind: 'muzzle'; x: number; y: number; color: number; bright: number; t: number; life: number; heavy: boolean }
  | { kind: 'ping'; x: number; y: number; color: number; t: number; life: number }
  | { kind: 'tracer'; x1: number; y1: number; x2: number; y2: number; color: number; t: number; life: number; heavy: boolean }
  | { kind: 'explosion'; x: number; y: number; radius: number; color: number; bright: number; t: number; life: number; big: boolean }
  | { kind: 'marker'; x: number; y: number; color: number; mode: 'move' | 'attack' | 'rally'; t: number; life: number };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  drag: number;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  grow: number;
  color: number;
  alpha: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function healthColor(ratio: number, team: Team): number {
  if (ratio > 0.32) return TEAM_COLORS[team].num;
  return ratio > 0.16 ? 0xffc35c : 0xff5a52;
}

export class Renderer {
  readonly camera = new Camera();
  app: Application | null = null;
  bank!: TextureBank;

  selection: Set<number> = new Set();
  hoverId: number | null = null;
  hoverWreckId: number | null = null;
  placement: PlacementState | null = null;
  attackCursor: { x: number; y: number } | null = null;
  showGrid: boolean = false;
  /** Team the local player controls (0 in solo and for the host, 1 for the guest). */
  localTeam: Team = 0;
  /** Online matches hide enemy units and buildings outside the local player's vision. */
  fogEnabled = false;

  private world!: Container;
  private terrainSprite!: Sprite;
  private decalsGfx!: Graphics;
  private nodeLayer!: Container;
  private groundGfx!: Graphics;
  private shadowLayer!: Container;
  private wreckLayer!: Container;
  private buildingLayer!: Container;
  private unitLayer!: Container;
  private ghostSprite!: Sprite;
  private fxGfx!: Graphics;
  private overlayGfx!: Graphics;

  private unitViews = new Map<number, UnitView>();
  private buildingViews = new Map<number, BuildingView>();
  private blueprintViews = new Map<number, BlueprintView>();
  private wreckViews = new Map<number, WreckView>();
  private frameId = 0;

  private fx: Fx[] = [];
  private particles: Particle[] = [];
  private puffs: Puff[] = [];
  private scorchCount = 0;
  private rocketPuffTimers = new Map<number, number>();
  private fxSeed = 1234567;
  private renderTime = 0;

  async init(stageEl: HTMLElement, sim: Simulation): Promise<void> {
    this.app = new Application();
    await this.app.init({
      resizeTo: window,
      antialias: true,
      backgroundColor: 0x07151a,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      powerPreference: 'high-performance',
    });
    const canvas = this.app.canvas as HTMLCanvasElement;
    canvas.id = 'game-canvas';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    stageEl.appendChild(canvas);

    this.world = new Container();
    this.world.eventMode = 'none';
    this.app.stage.addChild(this.world);

    this.terrainSprite = new Sprite(Texture.EMPTY);
    this.terrainSprite.width = MAP_WIDTH;
    this.terrainSprite.height = MAP_HEIGHT;
    this.world.addChild(this.terrainSprite);

    this.decalsGfx = new Graphics();
    this.world.addChild(this.decalsGfx);

    this.nodeLayer = new Container();
    this.world.addChild(this.nodeLayer);

    this.groundGfx = new Graphics();
    this.world.addChild(this.groundGfx);

    this.shadowLayer = new Container();
    this.world.addChild(this.shadowLayer);

    this.wreckLayer = new Container();
    this.world.addChild(this.wreckLayer);

    this.buildingLayer = new Container();
    this.world.addChild(this.buildingLayer);

    this.unitLayer = new Container();
    this.world.addChild(this.unitLayer);

    this.ghostSprite = new Sprite(Texture.EMPTY);
    this.ghostSprite.anchor.set(0.5);
    this.ghostSprite.visible = false;
    this.world.addChild(this.ghostSprite);

    this.fxGfx = new Graphics();
    this.world.addChild(this.fxGfx);

    this.overlayGfx = new Graphics();
    this.world.addChild(this.overlayGfx);

    this.camera.setViewport(this.app.screen.width, this.app.screen.height);
    this.reset(sim);
  }

  handleResize(): void {
    if (!this.app) return;
    this.camera.setViewport(this.app.screen.width, this.app.screen.height);
  }

  reset(sim: Simulation): void {
    // Rebuild the terrain and sprite bank only when the match uses a different map.
    if (!this.bank || this.bank.mapId !== sim.map.id) {
      this.bank = createTextureBank(sim.map);
      this.terrainSprite.texture = this.bank.terrain;
      this.terrainSprite.width = MAP_WIDTH;
      this.terrainSprite.height = MAP_HEIGHT;
    }
    this.unitLayer.removeChildren();
    this.buildingLayer.removeChildren();
    this.shadowLayer.removeChildren();
    this.wreckLayer.removeChildren();
    this.nodeLayer.removeChildren();
    this.unitViews.clear();
    this.buildingViews.clear();
    this.blueprintViews.clear();
    this.wreckViews.clear();
    this.fx = [];
    this.particles = [];
    this.puffs = [];
    this.scorchCount = 0;
    this.rocketPuffTimers.clear();
    this.selection.clear();
    this.hoverId = null;
    this.hoverWreckId = null;
    this.placement = null;
    this.attackCursor = null;
    this.decalsGfx.clear();
    this.ghostSprite.visible = false;

    for (const node of sim.map.nodes) this.createNodeSprite(node);
  }

  private createNodeSprite(node: ResourceNode): void {
    let st: SpriteTexture;
    let size: number;
    if (node.type === 'mass') {
      const rich = node.richness > 1;
      st = rich ? this.bank.nodes.massRich : this.bank.nodes.mass;
      size = rich ? NODE_SIZES.massRich : NODE_SIZES.mass;
    } else {
      st = this.bank.nodes.vent;
      size = NODE_SIZES.vent;
    }
    const s = new Sprite(st.texture);
    s.anchor.set(0.5);
    s.scale.set(size / st.texture.width);
    s.position.set(node.x, node.y);
    this.nodeLayer.addChild(s);
  }

  handleEvents(events: SimEvent[]): void {
    for (const e of events) {
      if (e.type === 'fire') {
        this.fx.push({
          kind: 'muzzle',
          x: e.x,
          y: e.y,
          color: TEAM_COLORS[e.team].num,
          bright: TEAM_BRIGHT_NUM[e.team],
          t: 0,
          life: e.heavy ? 0.11 : 0.075,
          heavy: e.heavy,
        });
        if (e.heavy) {
          for (let i = 0; i < 2; i++) {
            const a = this.rand() * TAU;
            this.puffs.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 26,
              vy: Math.sin(a) * 26 - 6,
              life: 0.3 + this.rand() * 0.2,
              maxLife: 0.5,
              size: 4 + this.rand() * 2,
              grow: 16,
              color: 0xa9bab5,
              alpha: 0.24,
            });
          }
        }
      } else if (e.type === 'underAttack') {
        this.fx.push({ kind: 'ping', x: e.x, y: e.y, color: C_RED, t: 0, life: 2.1 });
      } else if (e.type === 'tracer') {
        this.fx.push({
          kind: 'tracer',
          x1: e.x1,
          y1: e.y1,
          x2: e.x2,
          y2: e.y2,
          color: TEAM_COLORS[e.team].num,
          t: 0,
          life: e.heavy ? 0.14 : 0.09,
          heavy: e.heavy,
        });
        const n = e.heavy ? 4 : 2;
        for (let i = 0; i < n; i++) {
          const a = this.rand() * TAU;
          const sp = 30 + this.rand() * 90;
          this.particles.push({
            x: e.x2,
            y: e.y2,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0.16 + this.rand() * 0.14,
            maxLife: 0.3,
            size: 1.5 + this.rand() * 1.8,
            color: this.rand() > 0.5 ? C_AMBER_LIGHT : C_WHITE,
            drag: 3.5,
          });
        }
      } else if (e.type === 'explosion') {
        const color = TEAM_COLORS[e.team].num;
        const bright = TEAM_BRIGHT_NUM[e.team];
        this.fx.push({
          kind: 'explosion',
          x: e.x,
          y: e.y,
          radius: e.radius,
          color,
          bright,
          t: 0,
          life: e.big ? 0.62 : 0.4,
          big: e.big,
        });
        const pc = e.big ? 20 : 7;
        for (let i = 0; i < pc; i++) {
          const a = this.rand() * TAU;
          const sp = (e.big ? 70 : 40) + this.rand() * (e.big ? 260 : 150);
          this.particles.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0.28 + this.rand() * (e.big ? 0.55 : 0.35),
            maxLife: e.big ? 0.8 : 0.55,
            size: (e.big ? 2.6 : 1.7) + this.rand() * (e.big ? 3.4 : 2.2),
            color: this.rand() > 0.45 ? C_AMBER : this.rand() > 0.4 ? bright : C_WHITE,
            drag: 2.4,
          });
        }
        const puffCount = e.big ? 8 : 3;
        for (let i = 0; i < puffCount; i++) {
          const a = this.rand() * TAU;
          const sp = 12 + this.rand() * (e.big ? 55 : 28);
          this.puffs.push({
            x: e.x + (this.rand() - 0.5) * e.radius * 0.5,
            y: e.y + (this.rand() - 0.5) * e.radius * 0.5,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0.55 + this.rand() * 0.55,
            maxLife: 1.1,
            size: e.radius * (e.big ? 0.34 : 0.3) + this.rand() * e.radius * 0.2,
            grow: e.radius * 0.34,
            color: 0x8fa3a0,
            alpha: 0.3,
          });
        }
        if (this.scorchCount > 90) {
          this.decalsGfx.clear();
          this.scorchCount = 0;
        }
        this.scorchCount++;
        const sr = e.big ? e.radius * 0.95 : Math.max(9, e.radius * 0.55);
        this.decalsGfx
          .ellipse(e.x + 2, e.y + 3, sr, sr * 0.74)
          .fill({ color: 0x02080a, alpha: e.big ? 0.34 : 0.22 });
      } else if (e.type === 'moveMarker') {
        const color = e.mode === 'attack' ? 0xffb35c : TEAM_COLORS[e.team].num;
        this.fx.push({
          kind: 'marker',
          x: e.x,
          y: e.y,
          color,
          mode: e.mode,
          t: 0,
          life: 0.68,
        });
      }
    }
  }

  private rand(): number {
    this.fxSeed = (Math.imul(this.fxSeed, 1664525) + 1013904223) >>> 0;
    return this.fxSeed / 4294967296;
  }

  // ---------------------------------------------------------------------------
  // Per-frame sync
  // ---------------------------------------------------------------------------

  render(dt: number, sim: Simulation): void {
    if (!this.app) return;
    this.renderTime += dt;
    const frame = ++this.frameId;

    // Camera transform
    this.world.position.set(this.camera.offsetX, this.camera.offsetY);
    this.world.scale.set(this.camera.zoom);

    this.syncUnits(sim, frame, dt);
    this.syncBuildings(sim, frame, dt);
    this.syncBlueprints(sim, frame);
    this.syncWrecks(sim, frame);

    this.drawGround(sim);
    this.drawFx(dt, sim);
    this.drawOverlay(sim, dt);
  }

  private makeShadow(width: number, height: number): Sprite {
    const s = new Sprite(this.bank.shadow);
    s.anchor.set(0.5);
    s.width = width;
    s.height = height;
    s.alpha = 0.82;
    return s;
  }

  private createUnitView(u: Unit): UnitView {
    const size = UNIT_VISUAL_SIZE[u.kind];
    const st = this.bank.units[`${u.team}_${u.kind}`];
    const base = new Sprite(st.texture);
    base.anchor.set(0.5);
    const baseScale = size / st.texture.width;
    base.scale.set(baseScale);
    base.position.set(u.x, u.y);
    base.rotation = u.facing;
    this.unitLayer.addChild(base);

    let turret: Sprite | null = null;
    if (u.def.hasTurret) {
      const tt = this.bank.units[`${u.team}_${u.kind}_turret`];
      turret = new Sprite(tt.texture);
      turret.anchor.set(0.5);
      turret.scale.set(size / tt.texture.width);
      turret.position.set(u.x, u.y);
      turret.rotation = u.aimAngle;
      this.unitLayer.addChild(turret);
    }

    const flying = !!u.def.flying;
    const shadow = this.makeShadow(u.radius * (flying ? 4.1 : 3.05), u.radius * (flying ? 3.1 : 2.15));
    shadow.position.set(u.x + (flying ? 12 : 5), u.y + (flying ? 16 : 7));
    this.shadowLayer.addChild(shadow);

    const view: UnitView = {
      base,
      turret,
      shadow,
      baseScale,
      lastHp: u.hp,
      flash: 0,
      combat: 0,
      born: this.renderTime,
      seen: 0,
      kind: u.kind,
      hasTurret: u.def.hasTurret,
    };
    this.unitViews.set(u.id, view);
    return view;
  }

  private isEntityVisible(sim: Simulation, e: Unit | Building): boolean {
    if (!this.fogEnabled) return true;
    if (e.team === this.localTeam) return true;
    return sim.isVisibleTo(this.localTeam, e);
  }

  private isBlueprintVisible(sim: Simulation, bp: Blueprint): boolean {
    if (!this.fogEnabled) return true;
    if (bp.team === this.localTeam) return true;
    return sim.isPositionVisibleTo(this.localTeam, bp.x, bp.y, bp.def.radius);
  }

  private isWreckVisible(sim: Simulation, w: Wreck): boolean {
    if (!this.fogEnabled) return true;
    return sim.isPositionVisibleTo(this.localTeam, w.x, w.y, w.radius);
  }

  private syncUnits(sim: Simulation, frame: number, dt: number): void {
    for (const u of sim.units) {
      if (u.dead) continue;
      if (!this.isEntityVisible(sim, u)) continue;
      let v = this.unitViews.get(u.id);
      if (!v) v = this.createUnitView(u);
      v.seen = frame;

      if (u.hp < v.lastHp - 0.01) {
        v.flash = 0.13;
        v.combat = 2.6;
      }
      v.lastHp = u.hp;
      if (u.targetId !== null) v.combat = Math.max(v.combat, 0.8);
      if (v.combat > 0) v.combat = Math.max(0, v.combat - dt);
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt);

      const age = Math.max(0, this.renderTime - v.born);
      const pop = clamp(age / 0.24, 0, 1);
      const popScale = 0.62 + 0.38 * (1 - Math.pow(1 - pop, 3));
      const flashScale = v.flash > 0 ? 1.06 : 1;
      const scale = v.baseScale * popScale * flashScale;
      const flying = !!u.def.flying;
      // Aircraft hover above the ground and bob gently; their shadow stays on the ground plane.
      const lift = flying ? 12 + Math.sin(this.renderTime * 2.6 + u.id * 1.3) * 2.4 : 0;
      const drawY = u.y - lift;
      const hoverScale = flying ? 1 + 0.025 * Math.sin(this.renderTime * 3.1 + u.id) : 1;

      v.base.position.set(u.x, drawY);
      v.base.rotation = u.facing;
      v.base.scale.set(scale * hoverScale);
      const tint = v.flash > 0 ? 0xffe6da : 0xffffff;
      v.base.tint = tint;

      if (v.turret) {
        if (u.kind === 'commander') {
          const px = COMMANDER_TURRET_PIVOT.x * Math.cos(u.facing) - COMMANDER_TURRET_PIVOT.y * Math.sin(u.facing);
          const py = COMMANDER_TURRET_PIVOT.x * Math.sin(u.facing) + COMMANDER_TURRET_PIVOT.y * Math.cos(u.facing);
          v.turret.position.set(u.x + px, drawY + py);
        } else {
          v.turret.position.set(u.x, drawY);
        }
        v.turret.rotation = u.aimAngle;
        v.turret.scale.set(scale);
        v.turret.tint = tint;
      }

      v.shadow.position.set(u.x + (flying ? 12 : 5), u.y + (flying ? 16 : 7));
      v.shadow.alpha = (flying ? 0.5 : 0.82) * pop;
    }

    for (const [id, v] of this.unitViews) {
      if (v.seen === frame) continue;
      v.base.parent?.removeChild(v.base);
      v.turret?.parent?.removeChild(v.turret);
      v.shadow.parent?.removeChild(v.shadow);
      this.unitViews.delete(id);
    }
  }

  private createBuildingView(b: Building): BuildingView {
    const size = BUILDING_VISUAL_SIZE[b.kind];
    const key = b.kind === 'generator' && b.boosted ? `${b.team}_generator_boosted` : `${b.team}_${b.kind}`;
    const st = this.bank.buildings[key];
    const base = new Sprite(st.texture);
    base.anchor.set(0.5);
    const baseScale = size / st.texture.width;
    base.scale.set(baseScale);
    base.position.set(b.x, b.y);
    this.buildingLayer.addChild(base);

    let turret: Sprite | null = null;
    if (b.def.turret) {
      const tt = this.bank.buildings[`${b.team}_${b.kind}_turret`];
      if (tt) {
        turret = new Sprite(tt.texture);
        turret.anchor.set(0.5);
        turret.scale.set(size / tt.texture.width);
        turret.position.set(b.x, b.y);
        turret.rotation = b.aimAngle;
        this.buildingLayer.addChild(turret);
      }
    }

    const shadow = this.makeShadow(b.radius * 2.95, b.radius * 2.25);
    shadow.position.set(b.x + 8, b.y + 10);
    this.shadowLayer.addChild(shadow);

    const view: BuildingView = {
      base,
      turret,
      shadow,
      baseScale,
      lastHp: b.hp,
      flash: 0,
      combat: 0,
      born: this.renderTime,
      seen: 0,
      isTurret: !!b.def.turret,
    };
    this.buildingViews.set(b.id, view);
    return view;
  }

  private syncBuildings(sim: Simulation, frame: number, dt: number): void {
    for (const b of sim.buildings) {
      if (b.dead) continue;
      if (!this.isEntityVisible(sim, b)) continue;
      let v = this.buildingViews.get(b.id);
      if (!v) v = this.createBuildingView(b);
      v.seen = frame;

      if (b.hp < v.lastHp - 0.01) {
        v.flash = 0.13;
        v.combat = 2.6;
      }
      v.lastHp = b.hp;
      if (b.targetId !== null) v.combat = Math.max(v.combat, 0.8);
      if (v.combat > 0) v.combat = Math.max(0, v.combat - dt);
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt);

      const age = Math.max(0, this.renderTime - v.born);
      const pop = clamp(age / 0.34, 0, 1);
      const popScale = 0.8 + 0.2 * (1 - Math.pow(1 - pop, 3));
      const flashScale = v.flash > 0 ? 1.035 : 1;
      const scale = v.baseScale * popScale * flashScale;
      const tint = v.flash > 0 ? 0xffe6da : 0xffffff;

      v.base.scale.set(scale);
      v.base.tint = tint;
      if (v.turret) {
        v.turret.position.set(b.x, b.y);
        v.turret.rotation = b.aimAngle;
        v.turret.scale.set(scale);
        v.turret.tint = tint;
      }
      v.shadow.position.set(b.x + 8, b.y + 10);
      v.shadow.alpha = 0.82 * pop;
    }

    for (const [id, v] of this.buildingViews) {
      if (v.seen === frame) continue;
      v.base.parent?.removeChild(v.base);
      v.turret?.parent?.removeChild(v.turret);
      v.shadow.parent?.removeChild(v.shadow);
      this.buildingViews.delete(id);
    }
  }

  private syncBlueprints(sim: Simulation, frame: number): void {
    for (const bp of sim.blueprints) {
      if (!this.isBlueprintVisible(sim, bp)) continue;
      let v = this.blueprintViews.get(bp.id);
      if (!v) {
        const size = BUILDING_VISUAL_SIZE[bp.kind];
        const key = `${bp.team}_${bp.kind}`;
        const st = this.bank.buildings[key];
        const base = new Sprite(st.texture);
        base.anchor.set(0.5);
        base.scale.set(size / st.texture.width);
        base.alpha = 0.3;
        base.position.set(bp.x, bp.y);
        base.tint = 0xbfe9ff;
        this.buildingLayer.addChild(base);
        const shadow = this.makeShadow(bp.def.radius * 2.8, bp.def.radius * 2.1);
        shadow.position.set(bp.x + 8, bp.y + 10);
        shadow.alpha = 0.3;
        this.shadowLayer.addChild(shadow);
        v = { base, shadow, seen: frame };
        this.blueprintViews.set(bp.id, v);
      }
      v.seen = frame;
      const active = this.isBlueprintActive(sim, bp);
      v.base.alpha = active ? 0.34 + 0.07 * Math.sin(this.renderTime * 6) : 0.24;
      v.shadow.alpha = 0.3;
    }

    for (const [id, v] of this.blueprintViews) {
      if (v.seen === frame) continue;
      v.base.parent?.removeChild(v.base);
      v.shadow.parent?.removeChild(v.shadow);
      this.blueprintViews.delete(id);
    }
  }

  private syncWrecks(sim: Simulation, frame: number): void {
    for (const w of sim.wrecks as Wreck[]) {
      if (!this.isWreckVisible(sim, w)) continue;
      let v = this.wreckViews.get(w.id);
      if (!v) {
        const isUnit = w.source === 'unit';
        const key = `${w.team}_${w.kind}`;
        const st = isUnit ? this.bank.units[key] : this.bank.buildings[key];
        if (!st) continue;
        const size = isUnit ? UNIT_VISUAL_SIZE[w.kind as UnitKind] : BUILDING_VISUAL_SIZE[w.kind as BuildingKind];
        const base = new Sprite(st.texture);
        base.anchor.set(0.5);
        const baseScale = size / st.texture.width;
        base.scale.set(baseScale);
        base.position.set(w.x, w.y);
        base.rotation = w.rotation;
        base.tint = 0x5f6b68;
        base.alpha = 0.78;
        this.wreckLayer.addChild(base);
        // Scorch under the wreck.
        const sr = w.radius * 1.7;
        this.decalsGfx.ellipse(w.x + 2, w.y + 3, sr, sr * 0.72).fill({ color: 0x02080a, alpha: 0.4 });
        v = { base, baseScale, seen: frame };
        this.wreckViews.set(w.id, v);
      }
      v.seen = frame;
      const frac = clamp(w.mass / Math.max(0.01, w.maxMass), 0, 1);
      const shrink = 0.74 + 0.26 * frac;
      v.base.scale.set(v.baseScale * shrink);
      v.base.alpha = 0.42 + 0.36 * frac;
    }

    for (const [id, v] of this.wreckViews) {
      if (v.seen === frame) continue;
      v.base.parent?.removeChild(v.base);
      this.wreckViews.delete(id);
    }
  }

  private isBlueprintActive(sim: Simulation, bp: Blueprint): boolean {
    return sim.isBlueprintActive(bp);
  }

  // ---------------------------------------------------------------------------
  // Ground graphics: node pulses, placement ghost, range rings, rally lines
  // ---------------------------------------------------------------------------

  private drawGround(sim: Simulation): void {
    const g = this.groundGfx;
    g.clear();

    // Free resource node pulses
    for (const node of sim.map.nodes) {
      if (node.reservedBy !== null) continue;
      const color = node.type === 'mass' ? C_AMBER : 0x62dcff;
      const phase = this.renderTime * 2.3 + node.id * 1.17;
      const pulse = 0.5 + 0.5 * Math.sin(phase);
      const rad = node.radius + 7 + pulse * 3.5;
      g.circle(node.x, node.y, rad).stroke({ width: 2.2, color, alpha: 0.24 + pulse * 0.2 });
      if (node.type === 'mass' && node.richness > 1) {
        g.circle(node.x, node.y, rad + 7).stroke({ width: 1.5, color, alpha: 0.12 + pulse * 0.12 });
      }
    }

    // Rally point for a selected factory
    if (this.selection.size === 1) {
      const id = this.selection.values().next().value as number;
      const b = sim.getBuilding(id);
      if (b && b.kind === 'factory' && b.team === this.localTeam && !b.dead) {
        const dx = b.rallyX - b.x;
        const dy = b.rallyY - b.y;
        const len = Math.hypot(dx, dy) || 1;
        const sx = b.x + (dx / len) * (b.radius + 6);
        const sy = b.y + (dy / len) * (b.radius + 6);
        this.dashedLine(g, sx, sy, b.rallyX, b.rallyY, 0x6ff0cc, 2, 0.5, 14, 10);
        this.flagMarker(g, b.rallyX, b.rallyY, 0x6ff0cc, 0.9);
      }
    }

    // Radar sensor rings (always faint for own arrays) and Repair Bay circles.
    for (const b of sim.buildings) {
      if (b.dead) continue;
      const own = b.team === this.localTeam;
      if (this.fogEnabled && !own && !sim.isVisibleTo(this.localTeam, b)) continue;
      const emphasize = this.selection.has(b.id) || this.hoverId === b.id;
      if (b.kind === 'radar' && (own || emphasize)) {
        const R = b.def.sensorRadius ?? 900;
        this.dashedCircle(
          g,
          b.x,
          b.y,
          R,
          own ? 0x62dcff : C_RED,
          emphasize ? 2.6 : 1.6,
          emphasize ? 0.4 : 0.13,
          78,
          this.renderTime * 0.05 + b.id,
        );
      } else if (b.kind === 'repair' && (own || emphasize)) {
        const R = b.def.repairRadius ?? 320;
        g.circle(b.x, b.y, R).stroke({ width: emphasize ? 2.4 : 1.6, color: 0x72f0b4, alpha: emphasize ? 0.36 : 0.13 });
      }
    }

    // Attack-move target reticle
    if (this.attackCursor) {
      const { x, y } = this.attackCursor;
      const r = 15 + Math.sin(this.renderTime * 6) * 2;
      g.circle(x, y, r).stroke({ width: 2, color: 0xffb35c, alpha: 0.9 });
      g.circle(x, y, 2.4).fill({ color: 0xffb35c, alpha: 0.95 });
      g.moveTo(x - r - 6, y).lineTo(x - r + 3, y).moveTo(x + r - 3, y).lineTo(x + r + 6, y);
      g.moveTo(x, y - r - 6).lineTo(x, y - r + 3).moveTo(x, y + r - 3).lineTo(x, y + r + 6);
      g.stroke({ width: 2, color: 0xffb35c, alpha: 0.9, cap: 'round' });
    }

    // Placement preview
    this.ghostSprite.visible = false;
    if (this.placement) {
      const { team, kind, result } = this.placement;
      const def = BUILDING_DEFS[kind];
      const worker = this.placement.builderId != null ? sim.getUnit(this.placement.builderId) : sim.getCommander(team);
      const teamColor = TEAM_COLORS[team].num;
      const valid = result.valid;

      if (worker) {
        const range = worker.def.buildRange ?? (worker.kind === 'builder' ? 300 : 470);
        const inRange = Math.hypot(worker.x - result.x, worker.y - result.y) <= range;
        const ringColor = inRange ? teamColor : C_AMBER;
        this.dashedCircle(g, worker.x, worker.y, range, ringColor, 2, worker.kind === 'builder' ? 0.5 : 0.34, 34, this.renderTime * 0.08);
      }

      const color = valid ? C_GOOD : C_RED;
      g.circle(result.x, result.y, def.radius + 5).fill({ color, alpha: 0.1 });
      g.circle(result.x, result.y, def.radius + 5).stroke({ width: 2.6, color, alpha: 0.95 });
      g.circle(result.x, result.y, 5).fill({ color, alpha: 0.8 });
      if (result.snapped) {
        g.circle(result.x, result.y, 46).stroke({ width: 1.8, color: valid ? C_AMBER : C_RED, alpha: 0.55 });
      }
      if (!valid) {
        const r = def.radius + 11;
        g.moveTo(result.x - r, result.y - r).lineTo(result.x + r, result.y + r);
        g.moveTo(result.x + r, result.y - r).lineTo(result.x - r, result.y + r);
        g.stroke({ width: 3.2, color: C_RED, alpha: 0.85, cap: 'round' });
      }

      const key = `${team}_${kind}`;
      const st = this.bank.buildings[key];
      this.ghostSprite.texture = st.texture;
      const size = BUILDING_VISUAL_SIZE[kind];
      this.ghostSprite.scale.set(size / st.texture.width);
      this.ghostSprite.position.set(result.x, result.y);
      this.ghostSprite.alpha = valid ? 0.86 : 0.42;
      this.ghostSprite.visible = true;
    }
  }

  private dashedCircle(
    g: Graphics,
    cx: number,
    cy: number,
    r: number,
    color: number,
    width: number,
    alpha: number,
    dashes: number,
    phase: number,
  ): void {
    const step = TAU / dashes;
    for (let i = 0; i < dashes; i++) {
      const a0 = phase + i * step;
      const a1 = a0 + step * 0.56;
      g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
      g.arc(cx, cy, r, a0, a1);
    }
    g.stroke({ width, color, alpha, cap: 'round' });
  }

  private dashedLine(
    g: Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    width: number,
    alpha: number,
    dash: number,
    gap: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    let d = 0;
    while (d < len) {
      const e = Math.min(len, d + dash);
      g.moveTo(x1 + ux * d, y1 + uy * d).lineTo(x1 + ux * e, y1 + uy * e);
      d += dash + gap;
    }
    g.stroke({ width, color, alpha, cap: 'round' });
  }

  private flagMarker(g: Graphics, x: number, y: number, color: number, alpha: number): void {
    g.moveTo(x, y).lineTo(x, y - 18).stroke({ width: 2.2, color, alpha, cap: 'round' });
    g.poly([x, y - 18, x + 13, y - 13, x, y - 8]).fill({ color, alpha });
    g.circle(x, y, 3.4).stroke({ width: 2, color, alpha });
  }

  // ---------------------------------------------------------------------------
  // FX: tracers, explosions, particles, rockets, shells, build beams
  // ---------------------------------------------------------------------------

  private addPuff(p: Puff): void {
    if (this.puffs.length > 180) this.puffs.shift();
    this.puffs.push(p);
  }

  private drawFx(dt: number, sim: Simulation): void {
    const g = this.fxGfx;
    g.clear();

    // Build beams (active construction)
    for (const bp of sim.blueprints) {
      if (!this.isBlueprintVisible(sim, bp)) continue;
      if (!this.isBlueprintActive(sim, bp)) continue;
      const worker = sim.getBlueprintBuilder(bp);
      if (!worker) continue;
      const color = TEAM_COLORS[bp.team].num;
      const bright = TEAM_BRIGHT_NUM[bp.team];
      const emitterAngle = worker.facing - 0.5;
      const emitterDist = worker.radius + (worker.kind === 'commander' ? 20 : 13);
      const ex = worker.x + Math.cos(emitterAngle) * emitterDist;
      const ey = worker.y + Math.sin(emitterAngle) * emitterDist;
      const pulse = 0.72 + 0.28 * Math.sin(this.renderTime * 16 + bp.id);
      g.moveTo(ex, ey).lineTo(bp.x, bp.y).stroke({ width: 7, color, alpha: 0.16 * pulse });
      g.moveTo(ex, ey).lineTo(bp.x, bp.y).stroke({ width: 2.4, color: bright, alpha: 0.8 * pulse });
      for (let k = 0; k < 3; k++) {
        const t = (this.renderTime * 1.5 + k / 3 + (bp.id % 5) * 0.07) % 1;
        const px = ex + (bp.x - ex) * t;
        const py = ey + (bp.y - ey) * t;
        const wobble = Math.sin(t * Math.PI) * 9;
        g.circle(px + wobble * 0.3, py - wobble, 2 + Math.sin(this.renderTime * 22 + k * 2) * 0.6).fill({ color: C_AMBER_LIGHT, alpha: 0.9 });
      }
      // Construction sparks around the site
      for (let k = 0; k < 4; k++) {
        const a = this.renderTime * 1.8 + k * (Math.PI / 2) + bp.id;
        const rr = bp.def.radius * 0.55 + ((k * 7 + bp.id) % 4) * 3;
        g.circle(bp.x + Math.cos(a) * rr, bp.y + Math.sin(a) * rr * 0.8, 1.8).fill({ color: bright, alpha: 0.8 });
      }
    }

    // Reclaim beams: Commanders and Sapper Engineers pull Mass from wrecks.
    for (const u of sim.units) {
      if (u.dead || u.order.type !== 'reclaim') continue;
      if (!this.isEntityVisible(sim, u)) continue;
      const wreck = sim.getWreck(u.order.wreckId);
      if (!wreck) continue;
      if (!this.isWreckVisible(sim, wreck)) continue;
      const d = Math.hypot(wreck.x - u.x, wreck.y - u.y);
      const reach = (u.kind === 'builder' ? u.def.buildRange ?? 300 : 150) + 40;
      if (d <= reach) {
        const pulse = 0.7 + 0.3 * Math.sin(this.renderTime * 15 + u.id);
        const color = TEAM_COLORS[u.team].num;
        g.moveTo(wreck.x, wreck.y).lineTo(u.x, u.y).stroke({ width: 6, color: 0xffc35c, alpha: 0.16 * pulse, cap: 'round' });
        g.moveTo(wreck.x, wreck.y).lineTo(u.x, u.y).stroke({ width: 2.2, color: C_AMBER_LIGHT, alpha: 0.8 * pulse, cap: 'round' });
        for (let k = 0; k < 5; k++) {
          const t = (this.renderTime * 1.9 + k / 5 + (u.id % 7) * 0.05) % 1;
          const px = wreck.x + (u.x - wreck.x) * t;
          const py = wreck.y + (u.y - wreck.y) * t;
          const side = Math.sin(t * Math.PI) * 12;
          g.circle(px + side * 0.35, py - side, 2.4 + Math.sin(this.renderTime * 20 + k) * 0.7).fill({ color: k % 2 === 0 ? C_AMBER : C_AMBER_LIGHT, alpha: 0.95 });
        }
        g.circle(u.x, u.y, 8 + 2 * Math.sin(this.renderTime * 9 + u.id)).stroke({ width: 2, color, alpha: 0.45 });
      } else {
        this.dashedLine(g, u.x, u.y, wreck.x, wreck.y, 0xffc35c, 1.6, 0.28, 9, 8);
      }
    }

    // Update & draw smoke puffs
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.puffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-1.6 * dt);
      p.vy *= Math.exp(-1.6 * dt);
      p.size += p.grow * dt;
      const a = (p.life / p.maxLife) * p.alpha;
      g.circle(p.x, p.y, p.size).fill({ color: p.color, alpha: a });
    }

    // Active projectiles
    for (const p of sim.projectiles) {
      if (this.fogEnabled && p.team !== this.localTeam && !sim.isPositionVisibleTo(this.localTeam, p.x, p.y, 8)) continue;
      if (p.kind === 'rocket') {
        const bigRocket = p.damage >= 70;
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        let timer = (this.rocketPuffTimers.get(p.id) ?? 0) - dt;
        if (timer <= 0) {
          timer = 0.035;
          this.addPuff({
            x: p.x - ux * 8 + (this.rand() - 0.5) * 4,
            y: p.y - uy * 8 + (this.rand() - 0.5) * 4,
            vx: -ux * 24 + (this.rand() - 0.5) * 16,
            vy: -uy * 24 + (this.rand() - 0.5) * 16 - 8,
            life: 0.36 + this.rand() * 0.2,
            maxLife: 0.56,
            size: 3.2 + this.rand() * 1.8,
            grow: 14,
            color: 0xa9bab5,
            alpha: 0.25,
          });
        }
        this.rocketPuffTimers.set(p.id, timer);
        const teamColor = TEAM_COLORS[p.team].num;
        const bright = TEAM_BRIGHT_NUM[p.team];
        // Exhaust trail
        const tailX = p.x - ux * 19;
        const tailY = p.y - uy * 19;
        g.moveTo(tailX, tailY).lineTo(p.x - ux * 4, p.y - uy * 4).stroke({ width: bigRocket ? 6.5 : 5, color: 0xffa64c, alpha: 0.38, cap: 'round' });
        g.moveTo(p.x - ux * 11, p.y - uy * 11).lineTo(p.x - ux * 3, p.y - uy * 3).stroke({ width: bigRocket ? 2.8 : 2.2, color: 0xffefc4, alpha: 0.92, cap: 'round' });
        const fx = p.x + ux * 9;
        const fy = p.y + uy * 9;
        const bx = p.x - ux * 7;
        const by = p.y - uy * 7;
        const px = -uy;
        const py = ux;
        g.poly([fx, fy, bx + px * 3.5, by + py * 3.5, bx - px * 3.5, by - py * 3.5]).fill({ color: 0xe9f3ef, alpha: 1 });
        g.poly([p.x + ux * 3, p.y + uy * 3, bx + px * 2.2, by + py * 2.2, bx - px * 2.2, by - py * 2.2]).fill({ color: teamColor, alpha: 1 });
        g.circle(fx - ux * 2, fy - uy * 2, bigRocket ? 2.8 : 2.2).fill({ color: C_WHITE, alpha: 0.95 });
        g.circle(p.x + ux * 9, p.y + uy * 9, bigRocket ? 7 : 5).fill({ color: bright, alpha: 0.24 });
      } else {
        const t = clamp(p.age / p.duration, 0, 1);
        const lift = Math.sin(t * Math.PI) * Math.max(12, p.duration * 38);
        const totalDx = p.tx - p.sx;
        const totalDy = p.ty - p.sy;
        const totalLen = Math.hypot(totalDx, totalDy) || 1;
        const ux = totalDx / totalLen;
        const uy = totalDy / totalLen;
        // Shadow on ground
        g.ellipse(p.x + 2, p.y + 3, 4.5 - 1.5 * Math.sin(t * Math.PI), 3 - Math.sin(t * Math.PI)).fill({ color: 0x02080a, alpha: 0.34 });
        // Trail
        g.moveTo(p.x - ux * 24, p.y - uy * 24 - lift * 0.8).lineTo(p.x, p.y - lift).stroke({ width: 4, color: 0xffb35c, alpha: 0.3, cap: 'round' });
        g.moveTo(p.x - ux * 12, p.y - uy * 12 - lift * 0.92).lineTo(p.x, p.y - lift).stroke({ width: 2, color: C_AMBER_LIGHT, alpha: 0.8, cap: 'round' });
        g.circle(p.x, p.y - lift, 7.5).fill({ color: 0xff9b45, alpha: 0.25 });
        g.circle(p.x, p.y - lift, 4.2).fill({ color: C_AMBER_LIGHT, alpha: 1 });
        g.circle(p.x - ux, p.y - lift - uy, 2).fill({ color: C_WHITE, alpha: 1 });
      }
    }

    // FX list (muzzle flashes, attack pings, tracers, explosions, markers)
    for (const f of this.fx) {
      f.t += dt;
      if (f.kind === 'muzzle') {
        const k = 1 - clamp(f.t / f.life, 0, 1);
        const r = f.heavy ? 15 : 9;
        g.circle(f.x, f.y, r * (0.55 + 0.45 * k)).fill({ color: f.color, alpha: k * 0.4 });
        g.circle(f.x, f.y, r * 0.5 * k + 2.2).fill({ color: 0xfff6dd, alpha: k * 0.95 });
        for (let i = 0; i < 4; i++) {
          const a = i * 1.57 + 0.5 + ((f.x + f.y) % 1) * 2;
          g.moveTo(f.x + Math.cos(a) * r * 0.35, f.y + Math.sin(a) * r * 0.35).lineTo(
            f.x + Math.cos(a) * r * (0.7 + 0.55 * (1 - k)),
            f.y + Math.sin(a) * r * (0.7 + 0.55 * (1 - k)),
          );
        }
        g.stroke({ width: f.heavy ? 3 : 2, color: f.bright, alpha: k * 0.9, cap: 'round' });
        if (f.heavy) g.circle(f.x, f.y, r * 1.2).stroke({ width: 2, color: f.color, alpha: k * 0.6 });
      } else if (f.kind === 'ping') {
        const p = clamp(f.t / f.life, 0, 1);
        const end = 1 - p;
        for (let i = 0; i < 3; i++) {
          const lt = (f.t - i * 0.42) / 0.85;
          if (lt <= 0 || lt >= 1) continue;
          const rr = 22 + lt * 95;
          g.circle(f.x, f.y, rr).stroke({ width: 3.4 - lt * 1.5, color: f.color, alpha: (1 - lt) * 0.9 * (0.5 + 0.5 * end) });
        }
        const pulse = 0.55 + 0.45 * Math.sin(this.renderTime * 11);
        const d = 11 + 2 * pulse;
        g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).fill({ color: f.color, alpha: 0.92 * (0.35 + 0.65 * end) });
        g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).stroke({ width: 1.8, color: 0xfff0e8, alpha: 0.9 * end });
        g.circle(f.x, f.y, 3.2).fill({ color: 0xffffff, alpha: 0.85 * end });
      } else if (f.kind === 'tracer') {
        const k = 1 - clamp(f.t / f.life, 0, 1);
        const width = f.heavy ? 3.4 : 1.9;
        g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width: width + 3.4, color: f.color, alpha: k * 0.22, cap: 'round' });
        g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width, color: 0xfff0cd, alpha: k * 0.92, cap: 'round' });
        g.circle(f.x1, f.y1, (f.heavy ? 5.4 : 3.4) * (0.4 + 0.6 * k)).fill({ color: C_WHITE, alpha: k * 0.78 });
        g.circle(f.x2, f.y2, (f.heavy ? 4 : 2.6) * (0.4 + 0.6 * k)).fill({ color: C_AMBER_LIGHT, alpha: k * 0.85 });
      } else if (f.kind === 'explosion') {
        const p = clamp(f.t / f.life, 0, 1);
        const ease = 1 - Math.pow(1 - p, 2);
        const radius = f.radius * (0.25 + 0.85 * ease);
        // Hot flash
        g.circle(f.x, f.y, f.radius * (0.45 + 0.35 * ease)).fill({ color: f.bright, alpha: (1 - p) * 0.36 });
        g.circle(f.x, f.y, f.radius * (0.2 + 0.3 * ease)).fill({ color: 0xfff2cf, alpha: (1 - p) * 0.62 });
        // Outer shock ring
        g.circle(f.x, f.y, radius).stroke({ width: Math.max(1.2, (f.big ? 6 : 4) * (1 - p)), color: f.color, alpha: (1 - p) * 0.8 });
        g.circle(f.x, f.y, radius * 0.62).stroke({ width: 2.2 * (1 - p) + 0.6, color: f.bright, alpha: (1 - p) * 0.6 });
        if (f.big) {
          g.circle(f.x, f.y, radius * 1.25).stroke({ width: 2.2, color: 0xffe3ad, alpha: (1 - p) * 0.42 });
          // Radial debris rays
          for (let k = 0; k < 7; k++) {
            const a = k * 0.9 + f.radius;
            const r0 = radius * 0.5;
            const r1 = radius * (0.9 + (k % 3) * 0.16);
            g.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0).lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
          }
          g.stroke({ width: 2.2, color: f.bright, alpha: (1 - p) * 0.55, cap: 'round' });
        }
      } else if (f.kind === 'marker') {
        const p = clamp(f.t / f.life, 0, 1);
        const k = 1 - p;
        if (f.mode === 'move') {
          const d = 15 * (0.55 + 0.45 * k);
          g.poly([f.x, f.y - d, f.x + d, f.y, f.x, f.y + d, f.x - d, f.y]).stroke({ width: 2.3, color: f.color, alpha: k * 0.95 });
          g.circle(f.x, f.y, 2.8).fill({ color: f.color, alpha: k });
        } else if (f.mode === 'attack') {
          const r = 18 * (0.72 + 0.28 * (1 - p));
          g.circle(f.x, f.y, r).stroke({ width: 2.4, color: f.color, alpha: k * 0.95 });
          g.moveTo(f.x - r - 7, f.y).lineTo(f.x - r + 3, f.y).moveTo(f.x + r - 3, f.y).lineTo(f.x + r + 7, f.y);
          g.moveTo(f.x, f.y - r - 7).lineTo(f.x, f.y - r + 3).moveTo(f.x, f.y + r - 3).lineTo(f.x, f.y + r + 7);
          g.stroke({ width: 2.3, color: f.color, alpha: k * 0.95, cap: 'round' });
          g.circle(f.x, f.y, 3).fill({ color: f.color, alpha: k });
        } else {
          this.flagMarker(g, f.x, f.y, f.color, k * 0.95);
          g.circle(f.x, f.y, 14 + p * 12).stroke({ width: 2, color: f.color, alpha: k * 0.5 });
        }
      }
    }
    this.fx = this.fx.filter((f) => f.t < f.life);

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      const k = p.life / p.maxLife;
      g.circle(p.x, p.y, p.size * (0.45 + 0.55 * k)).fill({ color: p.color, alpha: Math.min(1, k * 1.4) });
    }
  }

  // ---------------------------------------------------------------------------
  // Overlay: selection rings, health bars, blueprint progress, order lines
  // ---------------------------------------------------------------------------

  private drawOverlay(sim: Simulation, _dt: number): void {
    const g = this.overlayGfx;
    g.clear();

    // Radar sweeps and Repair Bay healing links.
    for (const b of sim.buildings) {
      if (b.dead) continue;
      if (!this.isEntityVisible(sim, b)) continue;
      const bright = TEAM_BRIGHT_NUM[b.team];
      if (b.kind === 'radar') {
        const a0 = this.renderTime * 1.5 + b.id;
        g.moveTo(b.x, b.y).arc(b.x, b.y, 38, a0, a0 + 1.0).stroke({ width: 4, color: bright, alpha: 0.5, cap: 'round' });
        g.circle(b.x, b.y, 3).fill({ color: bright, alpha: 0.9 });
      } else if (b.kind === 'repair') {
        const pulse = 0.5 + 0.5 * Math.sin(this.renderTime * 3.4 + b.id);
        g.circle(b.x, b.y, 36 + pulse * 5).stroke({ width: 2.4, color: 0x72f0b4, alpha: 0.25 + pulse * 0.25 });
        const R = b.def.repairRadius ?? 320;
        let links = 0;
        const link = (ex: number, ey: number, hp: number, maxHp: number) => {
          if (links >= 6 || hp >= maxHp - 0.5) return;
          if (Math.hypot(ex - b.x, ey - b.y) > R) return;
          links++;
          const ph = (this.renderTime * 1.4 + links * 0.21) % 1;
          this.dashedLine(g, b.x, b.y, ex, ey, 0x72f0b4, 1.6, 0.32, 8, 7);
          g.circle(b.x + (ex - b.x) * ph, b.y + (ey - b.y) * ph, 3.4).fill({ color: 0xb8ffe0, alpha: 0.9 });
        };
        for (const u of sim.units) {
          if (!u.dead && u.team === b.team) link(u.x, u.y - (u.def.flying ? 12 : 0), u.hp, u.maxHp);
        }
        for (const ob of sim.buildings) {
          if (!ob.dead && ob.team === b.team) link(ob.x, ob.y, ob.hp, ob.maxHp);
        }
      }
    }

    // Wrecks: outer ring shows how much reclaimable Mass is left.
    for (const w of sim.wrecks) {
      if (!this.isWreckVisible(sim, w)) continue;
      const frac = clamp(w.mass / Math.max(0.01, w.maxMass), 0, 1);
      const r = w.radius + 12;
      g.circle(w.x, w.y, r).stroke({ width: 5, color: 0x041014, alpha: 0.5 });
      if (frac > 0.005) {
        const a1 = -Math.PI / 2 + TAU * frac;
        g.moveTo(w.x, w.y - r).arc(w.x, w.y, r, -Math.PI / 2, a1);
        g.stroke({ width: 3.2, color: C_AMBER, alpha: 0.86, cap: 'round' });
      }
      const pulse = 0.7 + 0.3 * Math.sin(this.renderTime * 4 + w.id);
      g.poly([w.x, w.y - r - 13, w.x + 5, w.y - r - 7, w.x, w.y - r - 1, w.x - 5, w.y - r - 7]).fill({ color: C_AMBER_LIGHT, alpha: 0.85 * pulse });
      if (this.hoverWreckId === w.id) {
        g.circle(w.x, w.y, r + 6).stroke({ width: 2.2, color: C_WHITE, alpha: 0.75 });
      }
    }

    // Blueprint progress arcs + bars
    for (const bp of sim.blueprints) {
      if (!this.isBlueprintVisible(sim, bp)) continue;
      const active = this.isBlueprintActive(sim, bp);
      const teamColor = TEAM_COLORS[bp.team].num;
      const bright = TEAM_BRIGHT_NUM[bp.team];
      const ringR = bp.def.radius + 9;
      const progress = clamp(bp.progress, 0, 1);
      g.circle(bp.x, bp.y, ringR).stroke({ width: 4.2, color: 0x041014, alpha: 0.62 });
      if (progress > 0.002) {
        const a1 = -Math.PI / 2 + TAU * progress;
        g.moveTo(bp.x, bp.y - ringR).arc(bp.x, bp.y, ringR, -Math.PI / 2, a1);
        g.stroke({ width: 4.2, color: active ? bright : teamColor, alpha: active ? 0.96 : 0.62, cap: 'round' });
      }
      const w = bp.kind === 'factory' ? 62 : 46;
      this.drawBar(g, bp.x, bp.y - bp.def.radius - 25, w, progress, active ? teamColor : 0x8fa3a0, 5);
      // Paused icon ticks
      if (!active) {
        g.moveTo(bp.x - 4, bp.y - bp.def.radius - 34).lineTo(bp.x - 4, bp.y - bp.def.radius - 28);
        g.moveTo(bp.x + 4, bp.y - bp.def.radius - 34).lineTo(bp.x + 4, bp.y - bp.def.radius - 28);
        g.stroke({ width: 2.6, color: 0xd3e3df, alpha: 0.85, cap: 'round' });
      }
    }

    // Order lines for a small selection
    if (this.selection.size > 0 && this.selection.size <= 22) {
      for (const id of this.selection) {
        const u = sim.getUnit(id);
        if (!u || u.dead || u.team !== this.localTeam) continue;
        if (u.order.type === 'move' || u.order.type === 'attackMove') {
          const col = u.order.type === 'attackMove' ? 0xffb35c : 0x5fe8c4;
          this.dashedLine(g, u.x, u.y, u.order.x, u.order.y, col, 1.6, 0.26, 9, 8);
        } else if (u.order.type === 'attack') {
          const t = sim.getEntity(u.order.targetId);
          if (t) {
            this.dashedLine(g, u.x, u.y, t.x, t.y, 0xff8a6e, 1.6, 0.25, 9, 8);
          }
        } else if (u.order.type === 'reclaim') {
          const w = sim.getWreck(u.order.wreckId);
          if (w) this.dashedLine(g, u.x, u.y, w.x, w.y, 0xffc35c, 1.6, 0.3, 9, 8);
        }
      }
    }

    // Hover ring
    if (this.hoverId !== null && !this.selection.has(this.hoverId)) {
      const e = sim.getEntity(this.hoverId);
      if (e && !e.dead && this.isEntityVisible(sim, e)) {
        const isB = sim.getBuilding(e.id) !== null;
        const rr = e.radius + (isB ? 16 : 11);
        g.circle(e.x, e.y, rr).stroke({ width: 1.8, color: 0xf2fbf9, alpha: 0.42 });
      }
    }

    // Selection rings
    for (const id of this.selection) {
      const e = sim.getEntity(id);
      if (!e || e.dead || !this.isEntityVisible(sim, e)) continue;
      const isB = sim.getBuilding(id) !== null;
      const color = TEAM_COLORS[e.team].num;
      const bright = TEAM_BRIGHT_NUM[e.team];
      const rr = e.radius + (isB ? 15 : 10);
      g.circle(e.x, e.y, rr).stroke({ width: 2.6, color: bright, alpha: 0.95 });
      g.circle(e.x, e.y, rr + 5).stroke({ width: 5, color, alpha: 0.17 });
      const isCommander = !isB && (e as Unit).kind === 'commander';
      if (isCommander) {
        for (let k = 0; k < 4; k++) {
          const a = this.renderTime * 0.7 + k * (Math.PI / 2);
          const r0 = rr + 3;
          const r1 = rr + 9;
          g.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0).lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
        }
        g.stroke({ width: 2.6, color: bright, alpha: 0.8, cap: 'round' });
      }
    }

    // Enemy Commander marker: shown when the enemy Commander has been scouted.
    const enemyTeam: Team = this.localTeam === 0 ? 1 : 0;
    const enemyCmd = sim.getCommander(enemyTeam);
    if (
      enemyCmd &&
      !enemyCmd.dead &&
      sim.isPositionVisibleTo(this.localTeam, enemyCmd.x, enemyCmd.y, enemyCmd.radius)
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(this.renderTime * 4.2);
      const rr = enemyCmd.radius + 21 + pulse * 3;
      this.dashedCircle(g, enemyCmd.x, enemyCmd.y, rr, C_RED, 2.6, 0.55 + pulse * 0.35, 8, this.renderTime * 0.8);
      g.circle(enemyCmd.x, enemyCmd.y, rr + 7).stroke({ width: 5, color: C_RED, alpha: 0.12 + pulse * 0.08 });
      const my = enemyCmd.y - enemyCmd.radius - 50 - pulse * 4;
      const d = 9;
      g.poly([enemyCmd.x, my - d, enemyCmd.x + d, my, enemyCmd.x, my + d, enemyCmd.x - d, my]).fill({ color: C_RED, alpha: 0.95 });
      g.poly([enemyCmd.x, my - d, enemyCmd.x + d, my, enemyCmd.x, my + d, enemyCmd.x - d, my]).stroke({ width: 1.8, color: 0xfff2ea, alpha: 0.9 });
      g.circle(enemyCmd.x, my, 3).fill({ color: 0xfff2ea, alpha: 0.95 });
      g.moveTo(enemyCmd.x - 5, my + 17).lineTo(enemyCmd.x, my + 23).lineTo(enemyCmd.x + 5, my + 17);
      g.stroke({ width: 2.6, color: C_RED, alpha: 0.9, cap: 'round', join: 'round' });
    }

    // Health bars — units. Bars only show while damaged or in combat.
    for (const u of sim.units) {
      if (u.dead || !this.isEntityVisible(sim, u)) continue;
      const selected = this.selection.has(u.id);
      const hovered = this.hoverId === u.id;
      const view = this.unitViews.get(u.id);
      const inCombat = u.targetId !== null || (view?.combat ?? 0) > 0;
      if (u.hp >= u.maxHp - 0.5 && !inCombat) continue;
      const isCommander = u.kind === 'commander';
      const pct = clamp(u.hp / u.maxHp, 0, 1);
      const w = isCommander
        ? 62
        : u.kind === 'siege'
          ? 52
          : u.kind === 'heavy'
            ? 42
            : u.kind === 'missile'
              ? 38
              : u.kind === 'artillery'
                ? 38
                : u.kind === 'tank'
                  ? 33
                  : u.kind === 'rocket'
                    ? 31
                    : u.kind === 'builder' || u.kind === 'raider'
                      ? 28
                      : u.kind === 'swarm'
                        ? 21
                        : 25;
      const yOff = isCommander
        ? 37
        : u.kind === 'siege'
          ? 42
          : u.kind === 'heavy'
            ? 33
            : u.kind === 'missile'
              ? 30
              : u.kind === 'artillery'
                ? 31
                : u.kind === 'tank'
                  ? 25
                  : u.kind === 'airscout'
                    ? 42
                    : u.kind === 'swarm'
                      ? 18
                      : 22;
      const color = healthColor(pct, u.team);
      this.drawBar(g, u.x, u.y - yOff, w, pct, color, isCommander ? 6 : 4.4, selected || hovered);
      if (isCommander) {
        // Commander chevron pip above bar
        g.poly([u.x - 4, u.y - yOff - 10, u.x, u.y - yOff - 15, u.x + 4, u.y - yOff - 10, u.x, u.y - yOff - 6]).fill({ color: brightColor(u.team), alpha: 0.95 });
      }
    }

    // Health bars — buildings. Bars only show while damaged or in combat.
    for (const b of sim.buildings) {
      if (b.dead || !this.isEntityVisible(sim, b)) continue;
      const selected = this.selection.has(b.id);
      const hovered = this.hoverId === b.id;
      const view = this.buildingViews.get(b.id);
      const inCombat = b.targetId !== null || (view?.combat ?? 0) > 0;
      if (b.hp >= b.maxHp - 0.5 && !inCombat) continue;
      const pct = clamp(b.hp / b.maxHp, 0, 1);
      const w = b.kind === 'factory' ? 68 : b.kind === 'extractor2' || b.kind === 'radar' || b.kind === 'massStorage' ? 50 : b.kind === 'extractor' || b.kind === 'generator' || b.kind === 'repair' ? 48 : 42;
      const yOff = b.radius + (b.kind === 'factory' ? 26 : 20);
      this.drawBar(g, b.x, b.y - yOff, w, pct, healthColor(pct, b.team), 4.4 + 1, selected || hovered);
    }
  }

  private drawBar(
    g: Graphics,
    cx: number,
    cy: number,
    width: number,
    ratio: number,
    color: number,
    height: number,
    highlight = false,
  ): void {
    const x = cx - width / 2;
    const y = cy - height / 2;
    const r = Math.min(height / 2, 3);
    g.roundRect(x - 1.6, y - 1.6, width + 3.2, height + 3.2, r + 1).fill({ color: 0x041014, alpha: 0.78 });
    if (highlight) {
      g.roundRect(x - 1.6, y - 1.6, width + 3.2, height + 3.2, r + 1).stroke({ width: 1.2, color: 0xe8f7f3, alpha: 0.6 });
    }
    const w = Math.max(0, width * clamp(ratio, 0, 1));
    if (w > 0.5) {
      g.roundRect(x, y, w, height, r).fill({ color, alpha: 0.96 });
      g.roundRect(x, y, w, Math.max(1.2, height * 0.36), r).fill({ color: 0xffffff, alpha: 0.22 });
    }
    if (width >= 38) {
      g.moveTo(cx, y + 0.6).lineTo(cx, y + height - 0.6).stroke({ width: 1, color: 0x041014, alpha: 0.4 });
    }
  }
}

function brightColor(team: Team): number {
  return TEAM_BRIGHT_NUM[team];
}
