import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { BUILDING_DEFS } from '../game/defs';
import { MAP_HEIGHT, MAP_WIDTH } from '../game/map';
import type { Simulation } from '../game/sim';
import type {
  Blueprint,
  Building,
  BuildingKind,
  PlacementResult,
  ResourceNode,
  SimEvent,
  Strain,
  Team,
  Unit,
  UnitKind,
  Wreck,
} from '../game/types';
import { Camera } from './camera';
import {
  BLD_GUN_PIVOT,
  MODEL_HALF,
  UNIT_TURRET_PIVOT,
  type ModelKind,
  type Tier,
} from './art';
import { STRAIN_BY_ID } from './strain-art';
import {
  BUILDING_VISUAL_SIZE,
  createTextureBank,
  NODE_SIZES,
  STRAIN_ART_ID,
  UNIT_VISUAL_SIZE,
  type SpriteTexture,
  type TextureBank,
} from './textures';

const TAU = Math.PI * 2;
/** Tael/Bogey v2 palette (VALE) as numbers, plus the team sets. */
const C = {
  cream: 0xf2ead8,
  white: 0xffffff,
  gold: 0xe8b84b,
  goldBright: 0xffd97a,
  hotCore: 0xfff0cd,
  player: 0x2ea36b,
  playerDark: 0x1e3a2f,
  enemy: 0xc93b2a,
  emberOrange: 0xe06a2c,
  rust: 0x8a4a2b,
  ash: 0x7a756e,
  danger: 0xd9534f,
  coral: 0xe07856,
  confirm: 0x57b368,
  wardCyan: 0x6fd8d2,
  violet: 0x8a5fc0,
  sickly: 0x8fd14f,
  dark: 0x12241c,
  panelEdge: 0x2f5d46,
  smoke: 0x7a756e,
  scorch: 0x0b1512,
};
const TEAM_MAIN: [number, number] = [C.player, C.enemy];
const TEAM_BRIGHT: [number, number] = [C.goldBright, C.emberOrange];
const TEAM_FX: [number, number] = [C.gold, C.emberOrange];

/** Tier 1 art is used in game for now (T2/T3 progression comes in a later piece). */
const TIER: Tier = 1;

/** Furthest reach of a rotating part from its pivot (mirrors art.ts PART_REACH). */
const PART_REACH: Partial<Record<ModelKind, number>> = {
  tank: 42,
  heavy: 50,
  missile: 32,
  siege: 47,
  commander: 47,
  turret: 46,
  pdd: 31,
};

/**
 * Art pivots (UNIT_TURRET_PIVOT / BLD_GUN_PIVOT) are in model space; textures
 * are baked with scale (visualSize/2) / max(1.18*MODEL_HALF, PART_REACH).
 * Convert a model-space pivot to world pixels with the same scale.
 * Commander keeps the game's top-down pose (no side elevation); its art socket
 * sits at model (0,-6) and the turret pivot is (0,-4), which lines up with the
 * old world pivot (4,14) closely enough at the visual size (~104px).
 */
function pivotScale(kind: ModelKind): number {
  const isUnit = kind in UNIT_VISUAL_SIZE;
  const size = isUnit
    ? UNIT_VISUAL_SIZE[kind as UnitKind]
    : BUILDING_VISUAL_SIZE[kind as BuildingKind];
  return (size / 2) / Math.max(1.18 * MODEL_HALF[kind], PART_REACH[kind] ?? 0);
}

function hexNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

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
  texKey: string;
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

interface FloatText {
  obj: Text;
  x: number;
  y: number;
  t: number;
  life: number;
}

type Fx =
  | { kind: 'muzzle'; x: number; y: number; color: number; bright: number; t: number; life: number; heavy: boolean }
  | { kind: 'ping'; x: number; y: number; color: number; t: number; life: number }
  | { kind: 'tracer'; x1: number; y1: number; x2: number; y2: number; color: number; t: number; life: number; heavy: boolean }
  | { kind: 'explosion'; x: number; y: number; radius: number; color: number; bright: number; t: number; life: number; big: boolean }
  | { kind: 'marker'; x: number; y: number; color: number; mode: 'move' | 'attack' | 'rally'; t: number; life: number }
  | { kind: 'strainSpawn'; x: number; y: number; t: number; life: number; main: number; glow: number; radius: number }
  | { kind: 'eliteSpawn'; x: number; y: number; t: number; life: number; color: number }
  | { kind: 'healPulse'; x: number; y: number; radius: number; t: number; life: number }
  | { kind: 'blightBurst'; x: number; y: number; radius: number; t: number; life: number }
  | { kind: 'bossPulse'; x: number; y: number; t: number; life: number; color: number; big: boolean };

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

/** Health bar fill: confirm green -> vale gold -> danger red (Tael spec). */
function healthColor(ratio: number): number {
  if (ratio > 0.55) return C.confirm;
  return ratio > 0.28 ? C.gold : C.danger;
}

function eliteColor(kind: 'blight' | 'mend' | 'drain'): number {
  return kind === 'blight' ? C.sickly : kind === 'mend' ? C.confirm : C.violet;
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
  private textLayer!: Container;

  private unitViews = new Map<number, UnitView>();
  private buildingViews = new Map<number, BuildingView>();
  private blueprintViews = new Map<number, BlueprintView>();
  private wreckViews = new Map<number, WreckView>();
  private floats: FloatText[] = [];
  private frameId = 0;

  private fx: Fx[] = [];
  private particles: Particle[] = [];
  private puffs: Puff[] = [];
  private scorchCount = 0;
  private rocketPuffTimers = new Map<number, number>();
  private fxSeed = 1234567;
  private renderTime = 0;
  /** Current match Gloam strain (for enemy spawn flashes). */
  private enemyStrain: Strain | null = null;

  async init(stageEl: HTMLElement, sim: Simulation): Promise<void> {
    this.app = new Application();
    await this.app.init({
      resizeTo: window,
      antialias: true,
      backgroundColor: C.dark,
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

    this.textLayer = new Container();
    this.world.addChild(this.textLayer);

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
    this.enemyStrain = sim.strain;
    this.unitLayer.removeChildren();
    this.buildingLayer.removeChildren();
    this.shadowLayer.removeChildren();
    this.wreckLayer.removeChildren();
    this.nodeLayer.removeChildren();
    for (const f of this.floats) f.obj.destroy();
    this.floats = [];
    this.textLayer?.removeChildren();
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
          color: TEAM_FX[e.team],
          bright: TEAM_BRIGHT[e.team],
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
              color: C.smoke,
              alpha: 0.24,
            });
          }
        }
      } else if (e.type === 'underAttack') {
        this.fx.push({ kind: 'ping', x: e.x, y: e.y, color: C.danger, t: 0, life: 2.1 });
      } else if (e.type === 'tracer') {
        this.fx.push({
          kind: 'tracer',
          x1: e.x1,
          y1: e.y1,
          x2: e.x2,
          y2: e.y2,
          color: TEAM_FX[e.team],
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
            color: this.rand() > 0.45 ? C.goldBright : C.cream,
            drag: 3.5,
          });
        }
      } else if (e.type === 'explosion') {
        const color = TEAM_FX[e.team];
        const bright = TEAM_BRIGHT[e.team];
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
            color: this.rand() > 0.55 ? C.gold : this.rand() > 0.4 ? bright : C.cream,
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
            color: C.smoke,
            alpha: 0.28,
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
          .fill({ color: C.scorch, alpha: e.big ? 0.34 : 0.22 });
      } else if (e.type === 'moveMarker') {
        const color = e.mode === 'attack' ? C.gold : TEAM_FX[e.team];
        this.fx.push({
          kind: 'marker',
          x: e.x,
          y: e.y,
          color,
          mode: e.mode,
          t: 0,
          life: 0.68,
        });
      } else if (e.type === 'unitSpawned') {
        // Enemy spawns flash in the match strain colour (v3 strain art).
        if (e.team === 1 && this.enemyStrain) {
          const art = STRAIN_BY_ID[STRAIN_ART_ID[this.enemyStrain]];
          this.fx.push({
            kind: 'strainSpawn',
            x: e.x,
            y: e.y,
            t: 0,
            life: 0.45,
            main: hexNum(art.main),
            glow: hexNum(art.glow),
            radius: UNIT_VISUAL_SIZE[e.kind] * 0.3,
          });
        }
      } else if (e.type === 'eliteSpawn') {
        this.fx.push({
          kind: 'eliteSpawn',
          x: e.x,
          y: e.y,
          t: 0,
          life: 0.9,
          color: eliteColor(e.elite),
        });
      } else if (e.type === 'healPulse') {
        this.fx.push({ kind: 'healPulse', x: e.x, y: e.y, radius: e.radius, t: 0, life: 0.65 });
      } else if (e.type === 'blightPatch') {
        this.fx.push({ kind: 'blightBurst', x: e.x, y: e.y, radius: e.radius, t: 0, life: 0.7 });
      } else if (e.type === 'drain') {
        this.addFloat(e.x, e.y - 26, `-${Math.round(e.amount)} Ley`, C.violet);
      } else if (e.type === 'bossSpawn') {
        this.fx.push({ kind: 'bossPulse', x: e.x, y: e.y, t: 0, life: 1.4, color: C.emberOrange, big: true });
      } else if (e.type === 'bossPhase') {
        this.fx.push({ kind: 'bossPulse', x: e.x, y: e.y, t: 0, life: 1.1, color: C.danger, big: true });
      } else if (e.type === 'bossCore') {
        this.fx.push({ kind: 'bossPulse', x: e.x, y: e.y, t: 0, life: 0.9, color: e.open ? C.goldBright : C.ash, big: false });
      } else if (e.type === 'bossDown') {
        this.fx.push({ kind: 'bossPulse', x: e.x, y: e.y, t: 0, life: 1.8, color: C.goldBright, big: true });
      }
    }
  }

  private addFloat(x: number, y: number, text: string, color: number): void {
    if (!this.textLayer) return;
    const obj = new Text({
      text,
      style: new TextStyle({
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: 30,
        fontWeight: '700',
        fill: color,
        stroke: { color: C.dark, width: 6 },
        align: 'center',
      }),
    });
    obj.anchor.set(0.5);
    obj.position.set(x, y);
    this.textLayer.addChild(obj);
    this.floats.push({ obj, x, y, t: 0, life: 1.15 });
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
    this.enemyStrain = sim.strain;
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
    this.updateFloats(dt);
  }

  private updateFloats(dt: number): void {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      if (f.t >= f.life) {
        f.obj.parent?.removeChild(f.obj);
        f.obj.destroy();
        this.floats.splice(i, 1);
        continue;
      }
      const k = f.t / f.life;
      f.obj.position.set(f.x, f.y - f.t * 42);
      f.obj.alpha = 1 - Math.pow(k, 3);
      f.obj.scale.set(1 + 0.18 * Math.max(0, 1 - f.t / 0.15));
    }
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
    const boss = u.isBoss;
    const size = UNIT_VISUAL_SIZE[u.kind] * (boss ? 1.75 : 1);
    const artStrain = u.team === 1 && u.strain ? STRAIN_ART_ID[u.strain] : null;
    let texKey = `${u.team}_${u.kind}_t${TIER}`;
    let st = this.bank.units[texKey];
    if (artStrain) {
      const sk = `${u.kind}_${artStrain}`;
      const strained = this.bank.strainUnits[sk];
      if (strained) {
        st = strained;
        texKey = sk;
      }
    }
    const base = new Sprite(st.texture);
    base.anchor.set(0.5);
    const baseScale = size / st.texture.width;
    base.scale.set(baseScale);
    base.position.set(u.x, u.y);
    base.rotation = u.facing;
    this.unitLayer.addChild(base);

    let turret: Sprite | null = null;
    if (u.def.hasTurret) {
      const tt = this.bank.units[`${u.team}_${u.kind}_turret_t${TIER}`];
      if (tt) {
        turret = new Sprite(tt.texture);
        turret.anchor.set(0.5);
        turret.scale.set(size / tt.texture.width);
        turret.position.set(u.x, u.y);
        turret.rotation = u.aimAngle;
        this.unitLayer.addChild(turret);
      }
    }

    const flying = !!u.def.flying;
    const shadowMul = boss ? 1.75 : 1;
    const shadow = this.makeShadow(
      u.radius * (flying ? 4.1 : 3.05) * shadowMul,
      u.radius * (flying ? 3.1 : 2.15) * shadowMul,
    );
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
      hasTurret: !!turret,
      texKey,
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
      const baseScale = v.baseScale * popScale * flashScale;
      const flying = !!u.def.flying;
      // Aircraft hover above the ground and bob gently; their shadow stays on the ground plane.
      const lift = flying ? 12 + Math.sin(this.renderTime * 2.6 + u.id * 1.3) * 2.4 : 0;
      const drawY = u.y - lift;
      const hoverScale = flying ? 1 + 0.025 * Math.sin(this.renderTime * 3.1 + u.id) : 1;
      const bossScale = u.isBoss ? 1.75 : 1;

      v.base.position.set(u.x, drawY);
      v.base.rotation = u.facing;
      v.base.scale.set(baseScale * hoverScale);
      const tint = v.flash > 0 ? 0xfff0e0 : 0xffffff;
      v.base.tint = tint;

      if (v.turret) {
        const pv = UNIT_TURRET_PIVOT[u.kind];
        if (pv) {
          const sc = pivotScale(u.kind) * bossScale;
          const pxm = pv.x * sc;
          const pym = pv.y * sc;
          const fx = pxm * Math.cos(u.facing) - pym * Math.sin(u.facing);
          const fy = pxm * Math.sin(u.facing) + pym * Math.cos(u.facing);
          v.turret.position.set(u.x + fx, drawY + fy);
        } else {
          v.turret.position.set(u.x, drawY);
        }
        v.turret.rotation = u.aimAngle;
        v.turret.scale.set(baseScale);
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
    const key =
      b.kind === 'generator' && b.boosted
        ? `${b.team}_generator_boosted_t${TIER}`
        : `${b.team}_${b.kind}_t${TIER}`;
    const st = this.bank.buildings[key];
    const base = new Sprite(st.texture);
    base.anchor.set(0.5);
    const baseScale = size / st.texture.width;
    base.scale.set(baseScale);
    base.position.set(b.x, b.y);
    this.buildingLayer.addChild(base);

    let turret: Sprite | null = null;
    if (b.def.turret) {
      const tt = this.bank.buildings[`${b.team}_${b.kind}_turret_t${TIER}`];
      if (tt) {
        turret = new Sprite(tt.texture);
        turret.anchor.set(0.5);
        turret.scale.set(size / tt.texture.width);
        const pv = BLD_GUN_PIVOT[b.kind];
        if (pv) {
          const sc = pivotScale(b.kind);
          // Buildings do not rotate: pivot offset stays fixed, the gun turns around it.
          turret.position.set(b.x + pv.x * sc, b.y + pv.y * sc);
        } else {
          turret.position.set(b.x, b.y);
        }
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
      const tint = v.flash > 0 ? 0xfff0e0 : 0xffffff;

      v.base.scale.set(scale);
      v.base.tint = tint;
      if (v.turret) {
        const pv = BLD_GUN_PIVOT[b.kind];
        if (pv) {
          const sc = pivotScale(b.kind);
          v.turret.position.set(b.x + pv.x * sc, b.y + pv.y * sc);
        } else {
          v.turret.position.set(b.x, b.y);
        }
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
        const key = `${bp.team}_${bp.kind}_t${TIER}`;
        const st = this.bank.buildings[key];
        const base = new Sprite(st.texture);
        base.anchor.set(0.5);
        base.scale.set(size / st.texture.width);
        base.alpha = 0.3;
        base.position.set(bp.x, bp.y);
        base.tint = 0xffe9b0;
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
        const key = `${w.team}_${w.kind}_t${TIER}`;
        const st = isUnit ? this.bank.units[key] : this.bank.buildings[key];
        if (!st) continue;
        const size = isUnit
          ? UNIT_VISUAL_SIZE[w.kind as UnitKind]
          : BUILDING_VISUAL_SIZE[w.kind as BuildingKind];
        const base = new Sprite(st.texture);
        base.anchor.set(0.5);
        const baseScale = size / st.texture.width;
        base.scale.set(baseScale);
        base.position.set(w.x, w.y);
        base.rotation = w.rotation;
        base.tint = 0x55635a;
        base.alpha = 0.78;
        this.wreckLayer.addChild(base);
        // Scorch under the wreck.
        const sr = w.radius * 1.7;
        this.decalsGfx.ellipse(w.x + 2, w.y + 3, sr, sr * 0.72).fill({ color: C.scorch, alpha: 0.4 });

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
  // Ground graphics: node pulses, death patches, telegraphs, placement ghost
  // ---------------------------------------------------------------------------

  private drawGround(sim: Simulation): void {
    const g = this.groundGfx;
    g.clear();

    // Free resource node pulses (Iron = vale gold, Ley vents = ward cyan).
    for (const node of sim.map.nodes) {
      if (node.reservedBy !== null) continue;
      const color = node.type === 'mass' ? C.gold : C.wardCyan;
      const phase = this.renderTime * 2.3 + node.id * 1.17;
      const pulse = 0.5 + 0.5 * Math.sin(phase);
      const rad = node.radius + 7 + pulse * 3.5;
      g.circle(node.x, node.y, rad).stroke({ width: 2.2, color, alpha: 0.24 + pulse * 0.2 });
      if (node.type === 'mass' && node.richness > 1) {
        g.circle(node.x, node.y, rad + 7).stroke({ width: 1.5, color, alpha: 0.12 + pulse * 0.12 });
      }
    }

    // Blight elite death patches: sickly pulsing burn ring for their 6s life.
    for (const p of sim.patches) {
      const k = clamp(p.ttl / Math.max(0.01, p.maxTtl), 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(this.renderTime * 6 + p.id);
      g.circle(p.x, p.y, p.radius).fill({ color: C.sickly, alpha: 0.1 + 0.06 * pulse });
      g.circle(p.x, p.y, p.radius).stroke({ width: 3, color: C.sickly, alpha: 0.35 + 0.35 * k });
      g.circle(p.x, p.y, p.radius * (0.45 + 0.3 * pulse)).stroke({ width: 2, color: 0xb7e06a, alpha: 0.3 + 0.3 * k });
      g.circle(p.x, p.y, p.radius * k).stroke({ width: 1.6, color: C.confirm, alpha: 0.4 });
    }

    // Danger telegraphs (coral/red ground rings that fill over the cast time).
    for (const u of sim.units) {
      if (u.dead || !u.telegraph) continue;
      if (!this.isEntityVisible(sim, u)) continue;
      this.drawTelegraph(g, u);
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
        this.dashedLine(g, sx, sy, b.rallyX, b.rallyY, TEAM_FX[b.team], 2, 0.5, 14, 10);
        this.flagMarker(g, b.rallyX, b.rallyY, TEAM_FX[b.team], 0.9);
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
          own ? C.wardCyan : C.danger,
          emphasize ? 2.6 : 1.6,
          emphasize ? 0.4 : 0.13,
          78,
          this.renderTime * 0.05 + b.id,
        );
      } else if (b.kind === 'repair' && (own || emphasize)) {
        const R = b.def.repairRadius ?? 320;
        g.circle(b.x, b.y, R).stroke({ width: emphasize ? 2.4 : 1.6, color: C.confirm, alpha: emphasize ? 0.36 : 0.13 });
      }
    }

    // Attack-move target reticle
    if (this.attackCursor) {
      const { x, y } = this.attackCursor;
      const r = 15 + Math.sin(this.renderTime * 6) * 2;
      g.circle(x, y, r).stroke({ width: 2, color: C.gold, alpha: 0.9 });
      g.circle(x, y, 2.4).fill({ color: C.gold, alpha: 0.95 });
      g.moveTo(x - r - 6, y).lineTo(x - r + 3, y).moveTo(x + r - 3, y).lineTo(x + r + 6, y);
      g.moveTo(x, y - r - 6).lineTo(x, y - r + 3).moveTo(x, y + r - 3).lineTo(x, y + r + 6);
      g.stroke({ width: 2, color: C.gold, alpha: 0.9, cap: 'round' });
    }

    // Placement preview
    this.ghostSprite.visible = false;
    if (this.placement) {
      const { team, kind, result } = this.placement;
      const def = BUILDING_DEFS[kind];
      const worker = this.placement.builderId != null ? sim.getUnit(this.placement.builderId) : sim.getCommander(team);
      const teamColor = TEAM_FX[team];
      const valid = result.valid;

      if (worker) {
        const range = worker.def.buildRange ?? (worker.kind === 'builder' ? 300 : 470);
        const inRange = Math.hypot(worker.x - result.x, worker.y - result.y) <= range;
        const ringColor = inRange ? teamColor : C.gold;
        this.dashedCircle(g, worker.x, worker.y, range, ringColor, 2, worker.kind === 'builder' ? 0.5 : 0.34, 34, this.renderTime * 0.08);
      }

      const color = valid ? C.confirm : C.danger;
      g.circle(result.x, result.y, def.radius + 5).fill({ color, alpha: 0.1 });
      g.circle(result.x, result.y, def.radius + 5).stroke({ width: 2.6, color, alpha: 0.95 });
      g.circle(result.x, result.y, 5).fill({ color, alpha: 0.8 });
      if (result.snapped) {
        g.circle(result.x, result.y, 46).stroke({ width: 1.8, color: valid ? C.gold : C.danger, alpha: 0.55 });
      }
      if (!valid) {
        const r = def.radius + 11;
        g.moveTo(result.x - r, result.y - r).lineTo(result.x + r, result.y + r);
        g.moveTo(result.x + r, result.y - r).lineTo(result.x - r, result.y + r);
        g.stroke({ width: 3.2, color: C.danger, alpha: 0.85, cap: 'round' });
      }

      const key = `${team}_${kind}_t${TIER}`;
      const st = this.bank.buildings[key];
      this.ghostSprite.texture = st.texture;
      const size = BUILDING_VISUAL_SIZE[kind];
      this.ghostSprite.scale.set(size / st.texture.width);
      this.ghostSprite.position.set(result.x, result.y);
      this.ghostSprite.alpha = valid ? 0.86 : 0.42;
      this.ghostSprite.visible = true;
    }
  }

  /** Danger telegraph: coral/red ring or lane that fills over the cast time. */
  private drawTelegraph(g: Graphics, u: Unit): void {
    const t = u.telegraph;
    if (!t || t.dur <= 0) return;
    const p = clamp(t.t / t.dur, 0, 1);
    const col = C.danger;
    const edge = C.coral;
    const ax = t.x ?? u.x;
    const ay = t.y ?? u.y;
    if (t.kind === 'lane') {
      const len = t.length ?? 420;
      const halfW = (t.width ?? 70) / 2;
      const a = t.angle;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const px = -uy;
      const py = ux;
      const quad = (l0: number, l1: number) => [
        ax + ux * l0 + px * halfW, ay + uy * l0 + py * halfW,
        ax + ux * l1 + px * halfW, ay + uy * l1 + py * halfW,
        ax + ux * l1 - px * halfW, ay + uy * l1 - py * halfW,
        ax + ux * l0 - px * halfW, ay + uy * l0 - py * halfW,
      ];
      g.poly(quad(0, len)).fill({ color: col, alpha: 0.12 });
      g.poly(quad(0, len)).stroke({ width: 2.4, color: col, alpha: 0.72 });
      g.poly(quad(0, len * p)).fill({ color: col, alpha: 0.32 });
      g.poly(quad(len * p - 6, len * p + 6)).fill({ color: edge, alpha: 0.85 });
    } else if (t.kind === 'swipe') {
      const r = t.radius ?? 150;
      const a0 = t.angle - 1.15;
      const sweep = 2.3;
      g.moveTo(ax, ay).arc(ax, ay, r, a0, a0 + sweep).closePath().fill({ color: col, alpha: 0.1 });
      g.moveTo(ax, ay).arc(ax, ay, r, a0, a0 + sweep).closePath().stroke({ width: 2.6, color: col, alpha: 0.7 });
      if (p > 0.01) {
        g.moveTo(ax, ay).arc(ax, ay, r, a0, a0 + sweep * p).closePath().fill({ color: col, alpha: 0.32 });
        const aTip = a0 + sweep * p;
        g.moveTo(ax, ay).lineTo(ax + Math.cos(aTip) * r, ay + Math.sin(aTip) * r).stroke({ width: 2.6, color: edge, alpha: 0.9, cap: 'round' });
      }
    } else {
      const r = t.kind === 'slam' ? (t.radius ?? 96) : u.radius + 26;
      g.circle(ax, ay, r).fill({ color: col, alpha: 0.1 });
      g.circle(ax, ay, r).stroke({ width: 2.6, color: col, alpha: 0.75 });
      if (p > 0.01) {
        g.circle(ax, ay, r * p).fill({ color: col, alpha: 0.3 });
        g.circle(ax, ay, r * p).stroke({ width: 2.2, color: edge, alpha: 0.9 });
      }
      if (t.kind === 'charge') {
        const reach = (u.def.range ?? 180) * 1.2;
        g.moveTo(u.x, u.y)
          .lineTo(u.x + Math.cos(t.angle) * reach, u.y + Math.sin(t.angle) * reach)
          .stroke({ width: 1.8, color: col, alpha: 0.3 + 0.4 * p, cap: 'round' });
      }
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
      const color = TEAM_FX[bp.team];
      const bright = TEAM_BRIGHT[bp.team];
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
        g.circle(px + wobble * 0.3, py - wobble, 2 + Math.sin(this.renderTime * 22 + k * 2) * 0.6).fill({ color: C.goldBright, alpha: 0.9 });
      }
      // Construction sparks around the site
      for (let k = 0; k < 4; k++) {
        const a = this.renderTime * 1.8 + k * (Math.PI / 2) + bp.id;
        const rr = bp.def.radius * 0.55 + ((k * 7 + bp.id) % 4) * 3;
        g.circle(bp.x + Math.cos(a) * rr, bp.y + Math.sin(a) * rr * 0.8, 1.8).fill({ color: bright, alpha: 0.8 });
      }
    }

    // Reclaim beams: Commanders and Sapper Engineers pull Iron from wrecks.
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
        const color = TEAM_MAIN[u.team];
        g.moveTo(wreck.x, wreck.y).lineTo(u.x, u.y).stroke({ width: 6, color: C.gold, alpha: 0.16 * pulse, cap: 'round' });
        g.moveTo(wreck.x, wreck.y).lineTo(u.x, u.y).stroke({ width: 2.2, color: C.goldBright, alpha: 0.8 * pulse, cap: 'round' });
        for (let k = 0; k < 5; k++) {
          const t = (this.renderTime * 1.9 + k / 5 + (u.id % 7) * 0.05) % 1;
          const px = wreck.x + (u.x - wreck.x) * t;
          const py = wreck.y + (u.y - wreck.y) * t;
          const side = Math.sin(t * Math.PI) * 12;
          g.circle(px + side * 0.35, py - side, 2.4 + Math.sin(this.renderTime * 20 + k) * 0.7).fill({ color: k % 2 === 0 ? C.gold : C.goldBright, alpha: 0.95 });
        }
        g.circle(u.x, u.y, 8 + 2 * Math.sin(this.renderTime * 9 + u.id)).stroke({ width: 2, color, alpha: 0.45 });
      } else {
        this.dashedLine(g, u.x, u.y, wreck.x, wreck.y, C.gold, 1.6, 0.28, 9, 8);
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
            color: C.smoke,
            alpha: 0.25,
          });
        }
        this.rocketPuffTimers.set(p.id, timer);
        const teamColor = TEAM_FX[p.team];
        const bright = TEAM_BRIGHT[p.team];
        const s = bigRocket ? 1.35 : 1;
        const px = -uy;
        const py = ux;
        const bx = p.x - ux * 8 * s;
        const by = p.y - uy * 8 * s;
        // Exhaust: ember cone + hot inner core
        const tailX = p.x - ux * 20 * s;
        const tailY = p.y - uy * 20 * s;
        g.moveTo(tailX, tailY).lineTo(p.x - ux * 4 * s, p.y - uy * 4 * s).stroke({ width: (bigRocket ? 7 : 5) * 1, color: C.emberOrange, alpha: 0.38, cap: 'round' });
        g.moveTo(p.x - ux * 11 * s, p.y - uy * 11 * s).lineTo(p.x - ux * 3 * s, p.y - uy * 3 * s).stroke({ width: bigRocket ? 2.8 : 2.2, color: 0xffefc4, alpha: 0.92, cap: 'round' });
        // Fins (dark base; big adds a second swept pair in team colour)
        g.poly([bx + px * 2 * s, by + py * 2 * s, bx - ux * 5 * s + px * (bigRocket ? 8 : 5.5) * s, by - uy * 5 * s + py * (bigRocket ? 8 : 5.5) * s, bx + ux * 3 * s + px * 4.5 * s, by + uy * 3 * s + py * 4.5 * s]).fill({ color: 0x1a1512, alpha: 1 });
        g.poly([bx + px * 2 * s, by + py * 2 * s, bx - ux * 5 * s + px * (bigRocket ? 8 : 5.5) * s, by - uy * 5 * s + py * (bigRocket ? 8 : 5.5) * s, bx + ux * 3 * s + px * 4.5 * s, by + uy * 3 * s + py * 4.5 * s]).stroke({ width: 1.4, color: teamColor, alpha: 0.7 });
        if (bigRocket) {
          g.poly([p.x + ux * 5 * s, p.y + uy * 5 * s, p.x + ux * 5 * s + px * 4.5 * s + ux * 6 * s, p.y + uy * 5 * s + py * 4.5 * s + uy * 6 * s, p.x + ux * 10 * s + px * 8.5 * s, p.y + uy * 10 * s + py * 8.5 * s]).fill({ color: bright, alpha: 0.9 });
          g.poly([p.x + ux * 5 * s, p.y + uy * 5 * s, p.x + ux * 5 * s - px * 4.5 * s + ux * 6 * s, p.y + uy * 5 * s - py * 4.5 * s + uy * 6 * s, p.x + ux * 10 * s - px * 8.5 * s, p.y + uy * 10 * s - py * 8.5 * s]).fill({ color: bright, alpha: 0.9 });
        }
        // Body: dark dart + team band + cream nose
        g.poly([p.x + ux * 11 * s, p.y + uy * 11 * s, p.x + ux * 2 * s + px * 3.6 * s, p.y + uy * 2 * s + py * 3.6 * s, bx + px * 3.6 * s, by + py * 3.6 * s, bx - px * 3.6 * s, by - py * 3.6 * s, p.x + ux * 2 * s - px * 3.6 * s, p.y + uy * 2 * s - py * 3.6 * s]).fill({ color: 0x2a1f1c, alpha: 1 });
        g.poly([p.x + ux * 4 * s + px * 3.6 * s, p.y + uy * 4 * s + py * 3.6 * s, p.x - ux * 3 * s + px * 3.6 * s, p.y - uy * 3 * s + py * 3.6 * s, p.x - ux * 3 * s - px * 3.6 * s, p.y - uy * 3 * s - py * 3.6 * s, p.x + ux * 4 * s - px * 3.6 * s, p.y + uy * 4 * s - py * 3.6 * s]).fill({ color: teamColor, alpha: 1 });
        g.poly([p.x + ux * 11 * s, p.y + uy * 11 * s, p.x + ux * 4 * s + px * 3.6 * s, p.y + uy * 4 * s + py * 3.6 * s, p.x + ux * 4 * s - px * 3.6 * s, p.y + uy * 4 * s - py * 3.6 * s]).fill({ color: 0xf2ead8, alpha: 1 });
        g.circle(p.x + ux * 8.5 * s, p.y + uy * 8.5 * s, bigRocket ? 7 : 5).fill({ color: bright, alpha: 0.3 });
        g.circle(p.x + ux * 8.5 * s, p.y + uy * 8.5 * s, bigRocket ? 2.8 : 2.2).fill({ color: C.white, alpha: 0.95 });
      } else {
        const t = clamp(p.age / p.duration, 0, 1);
        const lift = Math.sin(t * Math.PI) * Math.max(12, p.duration * 38);
        const bigShell = p.splash >= 100;
        const s = bigShell ? 1.35 : 1;
        const totalDx = p.tx - p.sx;
        const totalDy = p.ty - p.sy;
        const totalLen = Math.hypot(totalDx, totalDy) || 1;
        const ux = totalDx / totalLen;
        const uy = totalDy / totalLen;
        // Shadow on ground
        g.ellipse(p.x + 2, p.y + 3, Math.max(0.5, (4.5 - 1.5 * Math.sin(t * Math.PI)) * s), Math.max(0.5, (3 - Math.sin(t * Math.PI)) * s)).fill({ color: 0x02080a, alpha: 0.34 });
        // Trail
        g.moveTo(p.x - ux * 24 * s, p.y - uy * 24 * s - lift * 0.8).lineTo(p.x, p.y - lift).stroke({ width: 4 * s, color: 0xffb35c, alpha: 0.3, cap: 'round' });
        g.moveTo(p.x - ux * 12 * s, p.y - uy * 12 * s - lift * 0.92).lineTo(p.x, p.y - lift).stroke({ width: 2 * s, color: C.goldBright, alpha: 0.8, cap: 'round' });
        // Shell body: ember glow, hot gold core, cream pip, dark casing band
        g.circle(p.x, p.y - lift, 15 * s).fill({ color: C.emberOrange, alpha: 0.22 });
        g.circle(p.x, p.y - lift, 4.2 * s).fill({ color: C.goldBright, alpha: 1 });
        g.circle(p.x, p.y - lift, 4.2 * s).stroke({ width: 1.6, color: C.gold, alpha: 1 });
        g.circle(p.x - ux * 1 * s, p.y - lift - uy * 1 * s, 2 * s).fill({ color: C.cream, alpha: 1 });
        if (bigShell) {
          g.circle(p.x, p.y - lift, 8.5 * s).stroke({ width: 1.8, color: TEAM_FX[p.team], alpha: 0.55 });
        }
      }
    }

    // FX list (muzzle flashes, attack pings, tracers, explosions, markers, events)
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
        const prog = clamp(f.t / f.life, 0, 1);
        const k = 1 - prog;
        const width = f.heavy ? 3.4 : 1.9;
        g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width: width + 3.4, color: f.color, alpha: k * 0.22, cap: 'round' });
        g.moveTo(f.x1, f.y1).lineTo(f.x2, f.y2).stroke({ width, color: C.hotCore, alpha: k * 0.92, cap: 'round' });
        // Bright racing head segment (v2 art: races muzzle -> target in the first half)
        const head = clamp(prog * 2.2, 0, 1);
        const tail = Math.max(0, head - 0.28);
        g.moveTo(f.x1 + (f.x2 - f.x1) * tail, f.y1 + (f.y2 - f.y1) * tail)
          .lineTo(f.x1 + (f.x2 - f.x1) * head, f.y1 + (f.y2 - f.y1) * head)
          .stroke({ width: width + 1.6, color: C.white, alpha: k, cap: 'round' });
        g.circle(f.x1, f.y1, (f.heavy ? 5.4 : 3.4) * (0.4 + 0.6 * k)).fill({ color: C.white, alpha: k * 0.78 });
        g.circle(f.x2, f.y2, (f.heavy ? 4 : 2.6) * (0.4 + 0.6 * k)).fill({ color: C.goldBright, alpha: k * 0.85 });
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
      } else if (f.kind === 'strainSpawn') {
        const t = clamp(f.t / f.life, 0, 1);
        const fade = 1 - t;
        // Expanding ground ring in the strain colour
        g.ellipse(f.x, f.y + f.radius * 0.55, f.radius * (0.35 + t * 0.95), f.radius * (0.14 + t * 0.36)).stroke({ width: 3.4 - t * 1.6, color: f.main, alpha: fade * 0.95 });
        // Short vertical flash column at the start
        g.moveTo(f.x, f.y + 4).lineTo(f.x, f.y - f.radius * (1.2 + 1.6 * t)).stroke({ width: 5 * fade + 1, color: f.glow, alpha: fade * fade * 0.8, cap: 'round' });
        g.circle(f.x, f.y, f.radius * (0.5 + 0.5 * t)).stroke({ width: 2, color: f.glow, alpha: fade * 0.8 });
      } else if (f.kind === 'eliteSpawn') {
        const t = clamp(f.t / f.life, 0, 1);
        const fade = 1 - t;
        const rr = 26 + t * 74;
        g.circle(f.x, f.y, rr).stroke({ width: 3.4 * fade + 1, color: f.color, alpha: fade * 0.9 });
        g.circle(f.x, f.y, rr * 0.6).stroke({ width: 2, color: f.color, alpha: fade * 0.6 });
        // Small crown of ticks above the unit
        for (let i = -1; i <= 1; i++) {
          g.poly([f.x + i * 10 - 4, f.y - 46, f.x + i * 10, f.y - 60 - 6 * fade, f.x + i * 10 + 4, f.y - 46]).fill({ color: f.color, alpha: fade });
        }
      } else if (f.kind === 'healPulse') {
        const t = clamp(f.t / f.life, 0, 1);
        const fade = 1 - t;
        g.circle(f.x, f.y, Math.max(4, f.radius * (0.35 + 0.65 * t))).stroke({ width: 3 * fade + 1, color: C.confirm, alpha: fade * 0.7 });
        g.circle(f.x, f.y, Math.max(3, f.radius * 0.55 * t)).fill({ color: C.confirm, alpha: fade * 0.1 });
      } else if (f.kind === 'blightBurst') {
        const t = clamp(f.t / f.life, 0, 1);
        const fade = 1 - t;
        g.circle(f.x, f.y, f.radius * (0.3 + 0.7 * t)).fill({ color: C.sickly, alpha: fade * 0.16 });
        g.circle(f.x, f.y, f.radius * (0.3 + 0.7 * t)).stroke({ width: 3.4 * fade + 1, color: C.sickly, alpha: fade * 0.85 });
      } else if (f.kind === 'bossPulse') {
        const t = clamp(f.t / f.life, 0, 1);
        const fade = 1 - t;
        const base = f.big ? 90 : 54;
        g.circle(f.x, f.y, base * (0.4 + 1.5 * t)).stroke({ width: (f.big ? 6 : 3.4) * fade + 1, color: f.color, alpha: fade * 0.8 });
        if (f.big) g.circle(f.x, f.y, base * (0.25 + 1.0 * t)).stroke({ width: 2.6, color: C.goldBright, alpha: fade * 0.6 });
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
      if (b.kind === 'radar') {
        const a0 = this.renderTime * 1.5 + b.id;
        g.moveTo(b.x, b.y).arc(b.x, b.y, 38, a0 - 0.55, a0).closePath().fill({ color: C.wardCyan, alpha: 0.14 });
        g.arc(b.x, b.y, 38, a0 - 0.55, a0).stroke({ width: 4, color: C.wardCyan, alpha: 0.55, cap: 'round' });
        g.circle(b.x, b.y, 3).fill({ color: C.wardCyan, alpha: 0.9 });
      } else if (b.kind === 'repair') {
        const pulse = 0.5 + 0.5 * Math.sin(this.renderTime * 3.4 + b.id);
        g.circle(b.x, b.y, 36 + pulse * 5).stroke({ width: 2.4, color: C.confirm, alpha: 0.25 + pulse * 0.25 });
        const R = b.def.repairRadius ?? 320;
        let links = 0;
        const link = (ex: number, ey: number, hp: number, maxHp: number) => {
          if (links >= 6 || hp >= maxHp - 0.5) return;
          if (Math.hypot(ex - b.x, ey - b.y) > R) return;
          links++;
          const ph = (this.renderTime * 1.4 + links * 0.21) % 1;
          this.dashedLine(g, b.x, b.y, ex, ey, C.confirm, 1.6, 0.36, 8, 7);
          g.circle(b.x + (ex - b.x) * ph, b.y + (ey - b.y) * ph, 3.4).fill({ color: 0xb8ffe0, alpha: 0.9 });
          // plus-sign sparkle at the patient end
          const tw = 0.6 + 0.4 * Math.sin(this.renderTime * 5 + links);
          g.moveTo(ex - 5 * tw, ey - 12).lineTo(ex + 5 * tw, ey - 12).moveTo(ex, ey - 12 - 5 * tw).lineTo(ex, ey - 12 + 5 * tw);
          g.stroke({ width: 2.4, color: C.confirm, alpha: 0.9, cap: 'round' });
        };
        for (const u of sim.units) {
          if (!u.dead && u.team === b.team && u.hp < u.maxHp - 0.5) link(u.x, u.y - (u.def.flying ? 12 : 0), u.hp, u.maxHp);
        }
        for (const ob of sim.buildings) {
          if (!ob.dead && ob.team === b.team && ob.hp < ob.maxHp - 0.5) link(ob.x, ob.y, ob.hp, ob.maxHp);
        }
      }
    }

    // Gloam elites and the Tide Leviathan: auras, crown marks, open core.
    for (const u of sim.units) {
      if (u.dead || !this.isEntityVisible(sim, u)) continue;
      const selected = this.selection.has(u.id);
      if (u.elite) {
        const ec = eliteColor(u.elite);
        const rr = u.radius + (u.kind === 'siege' || u.kind === 'heavy' ? 24 : 16);
        const pulse = 0.5 + 0.5 * Math.sin(this.renderTime * 4 + u.id);
        g.circle(u.x, u.y, rr + 4 + pulse * 2).stroke({ width: 2.6, color: ec, alpha: 0.45 + 0.3 * pulse });
        if (u.elite === 'blight') {
          // thorn crown above the unit
          const cy = u.y - rr - 26 - pulse * 2;
          for (let i = -1; i <= 1; i++) {
            g.poly([u.x + i * 9 - 4, cy + 8, u.x + i * 9, cy - 6, u.x + i * 9 + 4, cy + 8]).fill({ color: ec, alpha: 0.95 });
          }
          g.poly([u.x - 15, cy + 9, u.x + 15, cy + 9, u.x, cy + 14]).fill({ color: C.sickly, alpha: 0.9 });
        } else if (u.elite === 'mend') {
          // soft mend aura ring + plus sign
          g.circle(u.x, u.y, 120 + pulse * 14).stroke({ width: 1.8, color: C.confirm, alpha: 0.12 + 0.1 * pulse });
          g.circle(u.x, u.y, rr + 10 + pulse * 3).stroke({ width: 2, color: C.confirm, alpha: 0.35 + 0.3 * pulse });
          const py = u.y - rr - 28;
          g.moveTo(u.x - 6, py).lineTo(u.x + 6, py).moveTo(u.x, py - 6).lineTo(u.x, py + 6);
          g.stroke({ width: 3.4, color: C.confirm, alpha: 0.95, cap: 'round' });
        } else {
          // Drain: violet tendrils curling around the ring
          for (let i = 0; i < 4; i++) {
            const a = this.renderTime * 1.4 + i * (Math.PI / 2) + u.id * 0.3;
            const r0 = rr + 6;
            const r1 = rr + 20 + pulse * 4;
            g.moveTo(u.x + Math.cos(a) * r0, u.y + Math.sin(a) * r0);
            g.arc(u.x, u.y, r1, a, a + 0.6);
            g.stroke({ width: 2.6, color: C.violet, alpha: 0.75, cap: 'round' });
          }
          g.circle(u.x, u.y, rr + 3).stroke({ width: 2.2, color: C.violet, alpha: 0.5 + 0.25 * pulse });
        }
        if (u.fleeing) {
          const py = u.y - rr - 22;
          g.poly([u.x - 16, py, u.x - 6, py - 8, u.x + 4, py, u.x + 14, py - 8]).stroke({ width: 2.6, color: C.violet, alpha: 0.9, cap: 'round', join: 'round' });
        }
      }
      if (u.isBoss) {
        const env = u.enraged ? C.danger : C.emberOrange;
        const pulse = 0.5 + 0.5 * Math.sin(this.renderTime * 3.2 + u.id);
        g.circle(u.x, u.y, u.radius + 30 + pulse * 6).stroke({ width: 3, color: env, alpha: 0.35 + 0.25 * pulse });
        if (u.enraged) g.circle(u.x, u.y, u.radius + 46 + pulse * 8).stroke({ width: 2, color: C.danger, alpha: 0.3 + 0.25 * pulse });
        // Chest core weak point: glows bright gold while open for double damage.
        if (u.coreOpen > 0) {
          const cx = u.x + Math.cos(u.facing) * 34;
          const cy = u.y + Math.sin(u.facing) * 34;
          const cp = 0.5 + 0.5 * Math.sin(this.renderTime * 9);
          g.circle(cx, cy, 34 + cp * 6).fill({ color: C.goldBright, alpha: 0.22 + 0.12 * cp });
          this.dashedCircle(g, cx, cy, 30 + cp * 4, C.goldBright, 3, 0.95, 10, this.renderTime * 1.8);
          g.circle(cx, cy, 15 + cp * 3).fill({ color: C.cream, alpha: 0.95 });
          g.circle(cx, cy, 8).fill({ color: C.white, alpha: 1 });
        } else {
          // Closed core: dim ember scar so players learn where it opens.
          const cx = u.x + Math.cos(u.facing) * 34;
          const cy = u.y + Math.sin(u.facing) * 34;
          g.circle(cx, cy, 14).fill({ color: C.rust, alpha: 0.55 });
          g.circle(cx, cy, 14).stroke({ width: 2, color: C.emberOrange, alpha: 0.55 });
        }
        if (selected) this.dashedCircle(g, u.x, u.y, u.radius + 52, C.goldBright, 2.4, 0.6, 16, this.renderTime * 0.7);
      }
    }

    // Wrecks: outer ring shows how much reclaimable Iron is left.
    for (const w of sim.wrecks) {
      if (!this.isWreckVisible(sim, w)) continue;
      const frac = clamp(w.mass / Math.max(0.01, w.maxMass), 0, 1);
      const r = w.radius + 12;
      g.circle(w.x, w.y, r).stroke({ width: 5, color: C.dark, alpha: 0.5 });
      if (frac > 0.005) {
        const a1 = -Math.PI / 2 + TAU * frac;
        g.moveTo(w.x, w.y - r).arc(w.x, w.y, r, -Math.PI / 2, a1);
        g.stroke({ width: 3.2, color: C.gold, alpha: 0.86, cap: 'round' });
      }
      const pulse = 0.7 + 0.3 * Math.sin(this.renderTime * 4 + w.id);
      g.poly([w.x, w.y - r - 13, w.x + 5, w.y - r - 7, w.x, w.y - r - 1, w.x - 5, w.y - r - 7]).fill({ color: C.goldBright, alpha: 0.85 * pulse });
      if (this.hoverWreckId === w.id) {
        g.circle(w.x, w.y, r + 6).stroke({ width: 2.2, color: C.cream, alpha: 0.75 });
      }
    }

    // Blueprint progress arcs + bars
    for (const bp of sim.blueprints) {
      if (!this.isBlueprintVisible(sim, bp)) continue;
      const active = this.isBlueprintActive(sim, bp);
      const teamColor = TEAM_FX[bp.team];
      const bright = TEAM_BRIGHT[bp.team];
      const ringR = bp.def.radius + 9;
      const progress = clamp(bp.progress, 0, 1);
      g.circle(bp.x, bp.y, ringR).stroke({ width: 4.2, color: C.dark, alpha: 0.62 });
      if (progress > 0.002) {
        const a1 = -Math.PI / 2 + TAU * progress;
        g.moveTo(bp.x, bp.y - ringR).arc(bp.x, bp.y, ringR, -Math.PI / 2, a1);
        g.stroke({ width: 4.2, color: active ? bright : teamColor, alpha: active ? 0.96 : 0.62, cap: 'round' });
        const hx = bp.x + Math.cos(a1) * ringR;
        const hy = bp.y + Math.sin(a1) * ringR;
        g.circle(hx, hy, 3.2).fill({ color: C.goldBright, alpha: active ? 0.95 : 0.5 });
      }
      const w = bp.kind === 'factory' ? 62 : 46;
      this.drawBar(g, bp.x, bp.y - bp.def.radius - 25, w, progress, active ? teamColor : C.ash, 5);
      // Paused icon ticks
      if (!active) {
        const ty = bp.y - bp.def.radius - 31;
        g.moveTo(bp.x - 4, ty - 3).lineTo(bp.x - 4, ty + 3).moveTo(bp.x + 4, ty - 3).lineTo(bp.x + 4, ty + 3);
        g.stroke({ width: 2.6, color: C.cream, alpha: 0.85, cap: 'round' });
      }
    }

    // Order lines for a small selection
    if (this.selection.size > 0 && this.selection.size <= 22) {
      for (const id of this.selection) {
        const u = sim.getUnit(id);
        if (!u || u.dead || u.team !== this.localTeam) continue;
        if (u.order.type === 'move' || u.order.type === 'attackMove') {
          const col = u.order.type === 'attackMove' ? C.gold : TEAM_FX[u.team];
          this.dashedLine(g, u.x, u.y, u.order.x, u.order.y, col, 1.8, 0.3, 9, 8);
          g.poly([u.order.x, u.order.y - 5, u.order.x + 5, u.order.y, u.order.x, u.order.y + 5, u.order.x - 5, u.order.y]).fill({ color: col, alpha: 0.8 });
        } else if (u.order.type === 'attack') {
          const t = sim.getEntity(u.order.targetId);
          if (t) {
            this.dashedLine(g, u.x, u.y, t.x, t.y, C.coral, 1.8, 0.3, 9, 8);
            this.dashedCircle(g, t.x, t.y, t.radius + 8, C.coral, 1.8, 0.7, 12, this.renderTime * 1.4);
          }
        } else if (u.order.type === 'reclaim') {
          const w = sim.getWreck(u.order.wreckId);
          if (w) this.dashedLine(g, u.x, u.y, w.x, w.y, C.gold, 1.8, 0.32, 9, 8);
        }
      }
    }

    // Hover ring (thin white)
    if (this.hoverId !== null && !this.selection.has(this.hoverId)) {
      const e = sim.getEntity(this.hoverId);
      if (e && !e.dead && this.isEntityVisible(sim, e)) {
        const isB = sim.getBuilding(e.id) !== null;
        const rr = e.radius + (isB ? 16 : 11);
        g.circle(e.x, e.y, rr).stroke({ width: 1.8, color: C.cream, alpha: 0.42 + 0.14 * Math.sin(this.renderTime * 5) });
      }
    }

    // Selection rings: white outer + faction inner + halo (Tael spec).
    for (const id of this.selection) {
      const e = sim.getEntity(id);
      if (!e || e.dead || !this.isEntityVisible(sim, e)) continue;
      const isB = sim.getBuilding(id) !== null;
      const color = TEAM_MAIN[e.team];
      const bright = TEAM_BRIGHT[e.team];
      const rr = e.radius + (isB ? 15 : 10);
      g.circle(e.x, e.y, rr + 8).stroke({ width: 5, color, alpha: 0.16 });
      g.circle(e.x, e.y, rr + 3).stroke({ width: 2.2, color: C.white, alpha: 0.9 });
      g.circle(e.x, e.y, rr).stroke({ width: 2.6, color: bright, alpha: 0.95 });
      const isCommander = !isB && (e as Unit).kind === 'commander';
      if (isCommander) {
        for (let k = 0; k < 4; k++) {
          const a = this.renderTime * 0.7 + k * (Math.PI / 2) + Math.PI / 4;
          const r0 = rr + 2;
          const r1 = rr + 10;
          g.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0).lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
        }
        g.stroke({ width: 2.6, color: C.white, alpha: 0.85, cap: 'round' });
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
      this.dashedCircle(g, enemyCmd.x, enemyCmd.y, rr, C.danger, 2.6, 0.55 + pulse * 0.35, 8, this.renderTime * 0.8);
      g.circle(enemyCmd.x, enemyCmd.y, rr + 7).stroke({ width: 5, color: C.danger, alpha: 0.12 + pulse * 0.08 });
      const my = enemyCmd.y - enemyCmd.radius - 50 - pulse * 4;
      const d = 9;
      g.poly([enemyCmd.x, my - d, enemyCmd.x + d, my, enemyCmd.x, my + d, enemyCmd.x - d, my]).fill({ color: C.danger, alpha: 0.95 });
      g.poly([enemyCmd.x, my - d, enemyCmd.x + d, my, enemyCmd.x, my + d, enemyCmd.x - d, my]).stroke({ width: 1.8, color: 0xfff2ea, alpha: 0.9 });
      g.circle(enemyCmd.x, my, 3).fill({ color: 0xfff2ea, alpha: 0.95 });
      g.moveTo(enemyCmd.x - 5, my + 17).lineTo(enemyCmd.x, my + 23).lineTo(enemyCmd.x + 5, my + 17);
      g.stroke({ width: 2.6, color: C.danger, alpha: 0.9, cap: 'round', join: 'round' });
    }

    // Health bars — units. Bars only show while damaged or in combat.
    for (const u of sim.units) {
      if (u.dead || !this.isEntityVisible(sim, u)) continue;
      const selected = this.selection.has(u.id);
      const hovered = this.hoverId === u.id;
      const view = this.unitViews.get(u.id);
      const inCombat = u.targetId !== null || (view?.combat ?? 0) > 0;
      if (u.hp >= u.maxHp - 0.5 && !inCombat && !u.isBoss) continue;
      const isCommander = u.kind === 'commander';
      const pct = clamp(u.hp / u.maxHp, 0, 1);
      const w = u.isBoss
        ? 110
        : isCommander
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
      const yOff = u.isBoss
        ? 64
        : isCommander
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
      const color = healthColor(pct);
      this.drawBar(g, u.x, u.y - yOff, w, pct, color, u.isBoss ? 8 : isCommander ? 6 : 4.4, selected || hovered || !!u.elite);
      if (isCommander) {
        // Commander chevron pip above bar
        g.poly([u.x - 4, u.y - yOff - 10, u.x, u.y - yOff - 15, u.x + 4, u.y - yOff - 10, u.x, u.y - yOff - 6]).fill({ color: TEAM_BRIGHT[u.team], alpha: 0.95 });
      }
      if (u.elite) {
        const ec = eliteColor(u.elite);
        g.poly([u.x, u.y - yOff - 15, u.x + 5, u.y - yOff - 10, u.x, u.y - yOff - 5, u.x - 5, u.y - yOff - 10]).fill({ color: ec, alpha: 0.95 });
      }
      if (u.isBoss) {
        const col = u.enraged ? C.danger : C.emberOrange;
        g.poly([u.x, u.y - yOff - 18, u.x + 7, u.y - yOff - 10, u.x, u.y - yOff - 4, u.x - 7, u.y - yOff - 10]).fill({ color: col, alpha: 0.95 });
        for (const dx of [-1, 1]) {
          g.poly([u.x + dx * 110 - 5, u.y - yOff - 10, u.x + dx * 110, u.y - yOff + 2, u.x + dx * 110 + 5, u.y - yOff - 10]).fill({ color: col, alpha: 0.9 });
        }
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
      this.drawBar(g, b.x, b.y - yOff, w, pct, healthColor(pct), 5.4, selected || hovered);
    }
  }

  /** White-bordered health bar with green-to-gold-to-red fill, quarter pips, highlight. */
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
    g.roundRect(x - 1.8, y - 1.8, width + 3.6, height + 3.6, r + 1.2).fill({ color: C.dark, alpha: 0.8 });
    const w = Math.max(0, width * clamp(ratio, 0, 1));
    if (w > 0.5) {
      g.roundRect(x, y, w, height, r).fill({ color, alpha: 0.96 });
      g.roundRect(x, y, w, Math.max(1.2, height * 0.34), r).fill({ color: C.white, alpha: 0.24 });
    }
    if (width >= 34) {
      for (const f of [0.25, 0.5, 0.75]) {
        g.moveTo(x + width * f, y + 0.6).lineTo(x + width * f, y + height - 0.6).stroke({ width: 1, color: C.dark, alpha: 0.5 });
      }
    }
    // White border (brighter when highlighted).
    g.roundRect(x - 1.8, y - 1.8, width + 3.6, height + 3.6, r + 1.2).stroke({
      width: highlight ? 1.8 : 1.4,
      color: highlight ? C.white : C.cream,
      alpha: highlight ? 0.95 : 0.72,
    });
  }
}
