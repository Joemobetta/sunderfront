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
} from '../art/models';
import { STRAIN_BY_ID } from '../art/strain';
import { TIER, WORLD, TEAM_FX } from '../art/palette';
import { WORLD_STYLE } from '../art/world-style';
import {
  MAX_SCORCH_MARKS,
  drawAttackReticle,
  drawBlightPatch,
  drawBuildBeam,
  drawBuildRangeRing,
  drawFxItem,
  drawNodePulse,
  drawParticle,
  drawPlacementRing,
  drawPuff,
  drawRadarRange,
  drawRallyLine,
  drawReclaimBeam,
  drawRepairRange,
  drawRocket,
  drawScorch,
  drawShell,
  drawTelegraph,
  rocketAim,
  spawnBlightBurstFx,
  spawnBossFx,
  spawnEliteSpawnFx,
  spawnExplosionFx,
  spawnFireFx,
  spawnHealPulseFx,
  spawnMoveMarkerFx,
  spawnRocketExhaustFx,
  spawnStrainSpawnFx,
  spawnTracerFx,
  spawnUnderAttackFx,
  type Fx,
  type Particle,
  type Puff,
} from '../art/fx';
import {
  drawAttackOrderLine,
  drawBlueprintProgress,
  drawBossAura,
  drawBuildingHealthBar,
  drawEliteAura,
  drawEnemyCommanderMarker,
  drawHoverRing,
  drawMoveOrderLine,
  drawRadarSweep,
  drawReclaimOrderLine,
  drawRepairAura,
  drawRepairLink,
  drawSelectionRing,
  drawUnitHealthBar,
  drawWreckRing,
} from '../art/overlay';
import {
  BUILDING_VISUAL_SIZE,
  createTextureBank,
  NODE_SIZES,
  STRAIN_ART_ID,
  UNIT_VISUAL_SIZE,
  type SpriteTexture,
  type TextureBank,
} from './textures';

/** Furthest reach of a rotating part from its pivot (mirrors src/art/models.ts PART_REACH). */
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

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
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
      backgroundColor: WORLD.dark,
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
        const s = spawnFireFx(e.x, e.y, e.team, e.heavy, () => this.rand());
        this.fx.push(s.fx);
        for (const p of s.puffs) this.puffs.push(p);
      } else if (e.type === 'underAttack') {
        this.fx.push(spawnUnderAttackFx(e.x, e.y));
      } else if (e.type === 'tracer') {
        const s = spawnTracerFx(e.x1, e.y1, e.x2, e.y2, e.team, e.heavy, () => this.rand());
        this.fx.push(s.fx);
        for (const p of s.particles) this.particles.push(p);
      } else if (e.type === 'explosion') {
        const s = spawnExplosionFx(e.x, e.y, e.radius, e.team, e.big, () => this.rand());
        this.fx.push(s.fx);
        for (const p of s.particles) this.particles.push(p);
        for (const p of s.puffs) this.puffs.push(p);
        if (this.scorchCount > MAX_SCORCH_MARKS) {
          this.decalsGfx.clear();
          this.scorchCount = 0;
        }
        this.scorchCount++;
        drawScorch(this.decalsGfx, s.scorch.x, s.scorch.y, s.scorch.rx, s.scorch.ry, s.scorch.alpha);
      } else if (e.type === 'moveMarker') {
        this.fx.push(spawnMoveMarkerFx(e.x, e.y, e.team, e.mode));
      } else if (e.type === 'unitSpawned') {
        // Enemy spawns flash in the match strain colour (v3 strain art).
        if (e.team === 1 && this.enemyStrain) {
          const art = STRAIN_BY_ID[STRAIN_ART_ID[this.enemyStrain]];
          this.fx.push(spawnStrainSpawnFx(e.x, e.y, art.main, art.glow, UNIT_VISUAL_SIZE[e.kind] * 0.3));
        }
      } else if (e.type === 'eliteSpawn') {
        this.fx.push(spawnEliteSpawnFx(e.x, e.y, e.elite));
      } else if (e.type === 'healPulse') {
        this.fx.push(spawnHealPulseFx(e.x, e.y, e.radius));
      } else if (e.type === 'blightPatch') {
        this.fx.push(spawnBlightBurstFx(e.x, e.y, e.radius));
      } else if (e.type === 'drain') {
        this.addFloat(e.x, e.y - 26, `-${Math.round(e.amount)} Ley`, WORLD.violet);
      } else if (e.type === 'bossSpawn') {
        this.fx.push(spawnBossFx('spawn', e.x, e.y));
      } else if (e.type === 'bossPhase') {
        this.fx.push(spawnBossFx('phase', e.x, e.y));
      } else if (e.type === 'bossCore') {
        this.fx.push(spawnBossFx(e.open ? 'coreOpen' : 'coreClose', e.x, e.y));
      } else if (e.type === 'bossDown') {
        this.fx.push(spawnBossFx('down', e.x, e.y));
      }
    }
  }

  private addFloat(x: number, y: number, text: string, color: number): void {
    if (!this.textLayer) return;
    const ft = WORLD_STYLE.floatText;
    const obj = new Text({
      text,
      style: new TextStyle({
        fontFamily: ft.fontFamily,
        fontSize: ft.fontSize,
        fontWeight: ft.fontWeight,
        fill: color,
        stroke: { color: ft.strokeColor, width: ft.strokeWidth },
        align: 'center',
      }),
    });
    obj.anchor.set(0.5);
    obj.position.set(x, y);
    this.textLayer.addChild(obj);
    this.floats.push({ obj, x, y, t: 0, life: ft.life });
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
      const ft = WORLD_STYLE.floatText;
      const k = f.t / f.life;
      f.obj.position.set(f.x, f.y - f.t * ft.rise);
      f.obj.alpha = 1 - Math.pow(k, ft.fadePower);
      f.obj.scale.set(1 + ft.popScale * Math.max(0, 1 - f.t / ft.popTime));
    }
  }

  private makeShadow(width: number, height: number): Sprite {
    const s = new Sprite(this.bank.shadow);
    s.anchor.set(0.5);
    s.width = width;
    s.height = height;
    s.alpha = WORLD_STYLE.shadowBaseAlpha;
    return s;
  }

  private createUnitView(u: Unit): UnitView {
    const boss = u.isBoss;
    const size = UNIT_VISUAL_SIZE[u.kind] * (boss ? WORLD_STYLE.bossScale : 1);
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
    const shadowMul = boss ? WORLD_STYLE.bossShadowMul : 1;
    const shadow = this.makeShadow(
      u.radius * (flying ? WORLD_STYLE.flyingShadowW : WORLD_STYLE.unitShadowW) * shadowMul,
      u.radius * (flying ? WORLD_STYLE.flyingShadowH : WORLD_STYLE.unitShadowH) * shadowMul,
    );
    shadow.position.set(
      u.x + (flying ? WORLD_STYLE.flyingShadowDx : WORLD_STYLE.unitShadowDx),
      u.y + (flying ? WORLD_STYLE.flyingShadowDy : WORLD_STYLE.unitShadowDy),
    );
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
        v.flash = WORLD_STYLE.hitFlashTime;
        v.combat = WORLD_STYLE.combatMemory;
      }
      v.lastHp = u.hp;
      if (u.targetId !== null) v.combat = Math.max(v.combat, WORLD_STYLE.combatSticky);
      if (v.combat > 0) v.combat = Math.max(0, v.combat - dt);
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt);

      const age = Math.max(0, this.renderTime - v.born);
      const pop = clamp(age / WORLD_STYLE.unitPopTime, 0, 1);
      const popScale = WORLD_STYLE.unitPopFrom + (1 - WORLD_STYLE.unitPopFrom) * (1 - Math.pow(1 - pop, 3));
      const flashScale = v.flash > 0 ? WORLD_STYLE.unitFlashScale : 1;
      const baseScale = v.baseScale * popScale * flashScale;
      const flying = !!u.def.flying;
      // Aircraft hover above the ground and bob gently; their shadow stays on the ground plane.
      const lift = flying ? WORLD_STYLE.flyingLift + Math.sin(this.renderTime * WORLD_STYLE.flyingBobSpeed + u.id * 1.3) * WORLD_STYLE.flyingBobAmp : 0;
      const drawY = u.y - lift;
      const hoverScale = flying ? 1 + WORLD_STYLE.flyingHoverScale * Math.sin(this.renderTime * WORLD_STYLE.flyingHoverSpeed + u.id) : 1;
      const bossScale = u.isBoss ? WORLD_STYLE.bossScale : 1;

      v.base.position.set(u.x, drawY);
      v.base.rotation = u.facing;
      v.base.scale.set(baseScale * hoverScale);
      const tint = v.flash > 0 ? WORLD_STYLE.hitFlashTint : 0xffffff;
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

      v.shadow.position.set(
        u.x + (flying ? WORLD_STYLE.flyingShadowDx : WORLD_STYLE.unitShadowDx),
        u.y + (flying ? WORLD_STYLE.flyingShadowDy : WORLD_STYLE.unitShadowDy),
      );
      v.shadow.alpha = (flying ? WORLD_STYLE.flyingShadowAlpha : WORLD_STYLE.shadowBaseAlpha) * pop;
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

    const shadow = this.makeShadow(b.radius * WORLD_STYLE.buildingShadowW, b.radius * WORLD_STYLE.buildingShadowH);
    shadow.position.set(b.x + WORLD_STYLE.buildingShadowDx, b.y + WORLD_STYLE.buildingShadowDy);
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
        v.flash = WORLD_STYLE.hitFlashTime;
        v.combat = WORLD_STYLE.combatMemory;
      }
      v.lastHp = b.hp;
      if (b.targetId !== null) v.combat = Math.max(v.combat, WORLD_STYLE.combatSticky);
      if (v.combat > 0) v.combat = Math.max(0, v.combat - dt);
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt);

      const age = Math.max(0, this.renderTime - v.born);
      const pop = clamp(age / WORLD_STYLE.buildingPopTime, 0, 1);
      const popScale = WORLD_STYLE.buildingPopFrom + (1 - WORLD_STYLE.buildingPopFrom) * (1 - Math.pow(1 - pop, 3));
      const flashScale = v.flash > 0 ? WORLD_STYLE.buildingFlashScale : 1;
      const scale = v.baseScale * popScale * flashScale;
      const tint = v.flash > 0 ? WORLD_STYLE.hitFlashTint : 0xffffff;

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
      v.shadow.position.set(b.x + WORLD_STYLE.buildingShadowDx, b.y + WORLD_STYLE.buildingShadowDy);
      v.shadow.alpha = WORLD_STYLE.shadowBaseAlpha * pop;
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
        base.alpha = WORLD_STYLE.blueprintAlpha;
        base.position.set(bp.x, bp.y);
        base.tint = WORLD_STYLE.blueprintTint;
        this.buildingLayer.addChild(base);
        const shadow = this.makeShadow(bp.def.radius * WORLD_STYLE.blueprintShadowW, bp.def.radius * WORLD_STYLE.blueprintShadowH);
        shadow.position.set(bp.x + WORLD_STYLE.blueprintShadowDx, bp.y + WORLD_STYLE.blueprintShadowDy);
        shadow.alpha = WORLD_STYLE.blueprintShadowAlpha;
        this.shadowLayer.addChild(shadow);
        v = { base, shadow, seen: frame };
        this.blueprintViews.set(bp.id, v);
      }
      v.seen = frame;
      const active = this.isBlueprintActive(sim, bp);
      v.base.alpha = active
        ? WORLD_STYLE.blueprintActiveBase + WORLD_STYLE.blueprintActiveSwing * Math.sin(this.renderTime * WORLD_STYLE.blueprintActiveSpeed)
        : WORLD_STYLE.blueprintIdleAlpha;
      v.shadow.alpha = WORLD_STYLE.blueprintShadowAlpha;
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
        base.tint = WORLD_STYLE.wreckTint;
        base.alpha = WORLD_STYLE.wreckAlpha;
        this.wreckLayer.addChild(base);
        // Scorch under the wreck.
        const sr = w.radius * WORLD_STYLE.wreckScorchR;
        drawScorch(this.decalsGfx, w.x + 2, w.y + 3, sr, sr * WORLD_STYLE.wreckScorchRy, WORLD_STYLE.wreckScorchAlpha);

        v = { base, baseScale, seen: frame };
        this.wreckViews.set(w.id, v);
      }
      v.seen = frame;
      const frac = clamp(w.mass / Math.max(0.01, w.maxMass), 0, 1);
      const shrink = WORLD_STYLE.wreckMinScale + WORLD_STYLE.wreckScaleRange * frac;
      v.base.scale.set(v.baseScale * shrink);
      v.base.alpha = WORLD_STYLE.wreckMinAlpha + WORLD_STYLE.wreckAlphaRange * frac;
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
    const time = this.renderTime;

    // Free resource node pulses (Iron = vale gold, Ley vents = ward cyan).
    for (const node of sim.map.nodes) {
      if (node.reservedBy !== null) continue;
      drawNodePulse(g, node, time);
    }

    // Blight elite death patches: sickly pulsing burn ring for their 6s life.
    for (const p of sim.patches) drawBlightPatch(g, p, time);

    // Danger telegraphs (coral/red ground rings that fill over the cast time).
    for (const u of sim.units) {
      if (u.dead || !u.telegraph) continue;
      if (!this.isEntityVisible(sim, u)) continue;
      drawTelegraph(g, u.telegraph, u.x, u.y, u.radius, u.def.range);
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
        drawRallyLine(g, sx, sy, b.rallyX, b.rallyY, TEAM_FX[b.team]);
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
        drawRadarRange(g, b.x, b.y, R, own ? WORLD.wardCyan : WORLD.danger, emphasize, time * 0.05 + b.id);
      } else if (b.kind === 'repair' && (own || emphasize)) {
        const R = b.def.repairRadius ?? 320;
        drawRepairRange(g, b.x, b.y, R, emphasize);
      }
    }

    // Attack-move target reticle
    if (this.attackCursor) drawAttackReticle(g, this.attackCursor.x, this.attackCursor.y, time);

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
        const ringColor = inRange ? teamColor : WORLD.gold;
        drawBuildRangeRing(g, worker.x, worker.y, range, ringColor, worker.kind === 'builder' ? 0.5 : 0.34, time * 0.08);
      }

      drawPlacementRing(g, result.x, result.y, def.radius, valid, result.snapped);

      const key = `${team}_${kind}_t${TIER}`;
      const st = this.bank.buildings[key];
      this.ghostSprite.texture = st.texture;
      const size = BUILDING_VISUAL_SIZE[kind];
      this.ghostSprite.scale.set(size / st.texture.width);
      this.ghostSprite.position.set(result.x, result.y);
      this.ghostSprite.alpha = valid ? WORLD_STYLE.ghostAlphaValid : WORLD_STYLE.ghostAlphaInvalid;
      this.ghostSprite.visible = true;
    }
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
    const time = this.renderTime;

    // Build beams (active construction)
    for (const bp of sim.blueprints) {
      if (!this.isBlueprintVisible(sim, bp)) continue;
      if (!this.isBlueprintActive(sim, bp)) continue;
      const worker = sim.getBlueprintBuilder(bp);
      if (!worker) continue;
      drawBuildBeam(g, worker, { x: bp.x, y: bp.y, id: bp.id, radius: bp.def.radius }, bp.team, time);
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
      drawReclaimBeam(g, wreck, { x: u.x, y: u.y, id: u.id, team: u.team }, d <= reach, time);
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
      drawPuff(g, p);
    }

    // Active projectiles
    for (const p of sim.projectiles) {
      if (this.fogEnabled && p.team !== this.localTeam && !sim.isPositionVisibleTo(this.localTeam, p.x, p.y, 8)) continue;
      if (p.kind === 'rocket') {
        const { ux, uy } = rocketAim(p);
        let timer = (this.rocketPuffTimers.get(p.id) ?? 0) - dt;
        if (timer <= 0) {
          timer = 0.035;
          this.addPuff(spawnRocketExhaustFx(p.x, p.y, ux, uy, () => this.rand()));
        }
        this.rocketPuffTimers.set(p.id, timer);
        drawRocket(g, p);
      } else {
        drawShell(g, p);
      }
    }

    // FX list (muzzle flashes, attack pings, tracers, explosions, markers, events)
    for (const f of this.fx) {
      f.t += dt;
      drawFxItem(g, f, time);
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
      drawParticle(g, p);
    }
  }

  // ---------------------------------------------------------------------------
  // Overlay: selection rings, health bars, blueprint progress, order lines
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // Overlay: selection rings, health bars, blueprint progress, order lines
  // ---------------------------------------------------------------------------

  private drawOverlay(sim: Simulation, _dt: number): void {
    const g = this.overlayGfx;
    g.clear();
    const time = this.renderTime;

    // Radar sweeps and Repair Bay healing links.
    for (const b of sim.buildings) {
      if (b.dead) continue;
      if (!this.isEntityVisible(sim, b)) continue;
      if (b.kind === 'radar') {
        drawRadarSweep(g, b.x, b.y, b.id, time);
      } else if (b.kind === 'repair') {
        drawRepairAura(g, b.x, b.y, b.id, time);
        const R = b.def.repairRadius ?? 320;
        let links = 0;
        const link = (ex: number, ey: number, hp: number, maxHp: number) => {
          if (links >= 6 || hp >= maxHp - 0.5) return;
          if (Math.hypot(ex - b.x, ey - b.y) > R) return;
          links++;
          drawRepairLink(g, b.x, b.y, ex, ey, links, time);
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
        drawEliteAura(g, { x: u.x, y: u.y, radius: u.radius, id: u.id, kind: u.kind, elite: u.elite, fleeing: u.fleeing }, time);
      }
      if (u.isBoss) drawBossAura(g, u, time, selected);
    }

    // Wrecks: outer ring shows how much reclaimable Iron is left.
    for (const w of sim.wrecks) {
      if (!this.isWreckVisible(sim, w)) continue;
      const frac = clamp(w.mass / Math.max(0.01, w.maxMass), 0, 1);
      drawWreckRing(g, { x: w.x, y: w.y, radius: w.radius, id: w.id, frac, hovered: this.hoverWreckId === w.id }, time);
    }

    // Blueprint progress arcs + bars
    for (const bp of sim.blueprints) {
      if (!this.isBlueprintVisible(sim, bp)) continue;
      drawBlueprintProgress(
        g,
        { x: bp.x, y: bp.y, kind: bp.kind, radius: bp.def.radius, progress: bp.progress, team: bp.team },
        this.isBlueprintActive(sim, bp),
        time,
      );
    }

    // Order lines for a small selection
    if (this.selection.size > 0 && this.selection.size <= 22) {
      for (const id of this.selection) {
        const u = sim.getUnit(id);
        if (!u || u.dead || u.team !== this.localTeam) continue;
        if (u.order.type === 'move' || u.order.type === 'attackMove') {
          drawMoveOrderLine(g, u.x, u.y, u.order.x, u.order.y, u.order.type === 'attackMove', u.team);
        } else if (u.order.type === 'attack') {
          const t = sim.getEntity(u.order.targetId);
          if (t) drawAttackOrderLine(g, u.x, u.y, t.x, t.y, t.radius, time);
        } else if (u.order.type === 'reclaim') {
          const w = sim.getWreck(u.order.wreckId);
          if (w) drawReclaimOrderLine(g, u.x, u.y, w.x, w.y);
        }
      }
    }

    // Hover ring (thin white)
    if (this.hoverId !== null && !this.selection.has(this.hoverId)) {
      const e = sim.getEntity(this.hoverId);
      if (e && !e.dead && this.isEntityVisible(sim, e)) {
        drawHoverRing(g, e.x, e.y, e.radius, sim.getBuilding(e.id) !== null, time);
      }
    }

    // Selection rings: white outer + faction inner + halo (Tael spec).
    for (const id of this.selection) {
      const e = sim.getEntity(id);
      if (!e || e.dead || !this.isEntityVisible(sim, e)) continue;
      const isB = sim.getBuilding(id) !== null;
      drawSelectionRing(
        g,
        { x: e.x, y: e.y, radius: e.radius, team: e.team, isBuilding: isB, isCommander: !isB && (e as Unit).kind === 'commander' },
        time,
      );
    }

    // Enemy Commander marker: shown when the enemy Commander has been scouted.
    const enemyTeam: Team = this.localTeam === 0 ? 1 : 0;
    const enemyCmd = sim.getCommander(enemyTeam);
    if (
      enemyCmd &&
      !enemyCmd.dead &&
      sim.isPositionVisibleTo(this.localTeam, enemyCmd.x, enemyCmd.y, enemyCmd.radius)
    ) {
      drawEnemyCommanderMarker(g, enemyCmd.x, enemyCmd.y, enemyCmd.radius, time);
    }

    // Health bars — units. Bars only show while damaged or in combat.
    for (const u of sim.units) {
      if (u.dead || !this.isEntityVisible(sim, u)) continue;
      const view = this.unitViews.get(u.id);
      const inCombat = u.targetId !== null || (view?.combat ?? 0) > 0;
      if (u.hp >= u.maxHp - 0.5 && !inCombat && !u.isBoss) continue;
      drawUnitHealthBar(g, u, this.selection.has(u.id), this.hoverId === u.id);
    }

    // Health bars — buildings. Bars only show while damaged or in combat.
    for (const b of sim.buildings) {
      if (b.dead || !this.isEntityVisible(sim, b)) continue;
      const view = this.buildingViews.get(b.id);
      const inCombat = b.targetId !== null || (view?.combat ?? 0) > 0;
      if (b.hp >= b.maxHp - 0.5 && !inCombat) continue;
      drawBuildingHealthBar(g, b, this.selection.has(b.id), this.hoverId === b.id);
    }
  }
}

