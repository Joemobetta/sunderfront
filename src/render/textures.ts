import { Texture } from 'pixi.js';
import type { MapData, Strain, UnitKind } from '../game/types';
import {
  BUILDING_VISUAL_SIZE,
  MODEL_HALF,
  MODEL_KINDS,
  UNIT_HULL,
  UNIT_KINDS,
  UNIT_VISUAL_SIZE,
  registerModelTextures,
  teamShape,
  type ModelKind,
} from '../art/models';
import { TEAM_ART } from '../art/palette';
import { drawMassNode, drawShadow, drawVentNode } from '../art/fx-kit';
import { strainOverlay, strainTransform, type StrainId } from '../art/strain';
import { drawTerrain } from '../art/terrain';

export { BUILDING_VISUAL_SIZE, UNIT_VISUAL_SIZE };

export interface SpriteTexture {
  texture: Texture;
  width: number;
  height: number;
}

export interface TextureBank {
  mapId: string;
  terrain: Texture;
  terrainCanvas: HTMLCanvasElement;
  shadow: Texture;
  nodes: { mass: SpriteTexture; massRich: SpriteTexture; vent: SpriteTexture };
  /** Keyed `${team}_${kind}_t${tier}` and `${team}_${kind}_turret_t${tier}` (tier 1 is used today). */
  units: Record<string, SpriteTexture>;
  buildings: Record<string, SpriteTexture>;
  /** Gloam (team 1) strained hull textures, keyed `${kind}_${strain}` (T1). */
  strainUnits: Record<string, SpriteTexture>;
}

export const NODE_SIZES = { mass: 112, massRich: 124, vent: 100 };

/** Game strain ids (Navi spec) -> Bogey v3 art strain ids. */
export const STRAIN_ART_ID: Record<Strain, StrainId> = {
  husk: 'hollow',
  thornback: 'thornback',
  embereye: 'emberEye',
};

/** Furthest reach of a rotating part from its pivot (matches src/art/models.ts PART_REACH). */
const PART_REACH: Partial<Record<ModelKind, number>> = {
  tank: 42,
  heavy: 50,
  missile: 32,
  siege: 47,
  commander: 47,
  turret: 46,
  pdd: 31,
};

/** Extra room for the v3 strain tells (streamers / spikes) behind the hull. */
export const STRAIN_BAKE_FACTOR = 0.86;

function makeTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void): SpriteTexture {
  const px = Math.max(64, Math.round(size * 2));
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const scale = px / size;
  ctx.scale(scale, scale);
  ctx.translate(size / 2, size / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx);
  return { texture: Texture.from(canvas), width: size, height: size };
}

function bakeStrainTextures(): Record<string, SpriteTexture> {
  const out: Record<string, SpriteTexture> = {};
  const team = TEAM_ART[1];
  for (const kind of UNIT_KINDS) {
    const size = UNIT_VISUAL_SIZE[kind];
    const scale =
      ((size / 2) / Math.max(1.18 * MODEL_HALF[kind], PART_REACH[kind] ?? 0)) * STRAIN_BAKE_FACTOR;
    for (const artId of ['hollow', 'thornback', 'emberEye'] as StrainId[]) {
      out[`${kind}_${artId}`] = makeTexture(size, (ctx) => {
        ctx.scale(scale, scale);
        teamShape(ctx, team, MODEL_HALF[kind], false);
        const tr = strainTransform(artId);
        ctx.save();
        ctx.scale(tr.scaleX, tr.scaleY);
        UNIT_HULL[kind](ctx, team);
        ctx.restore();
        strainOverlay(ctx, artId, kind, 1);
      });
    }
  }
  return out;
}

export function createTextureBank(map: MapData): TextureBank {
  const terrainCanvas = drawTerrain(map);
  const terrain = Texture.from(terrainCanvas);

  const units: Record<string, SpriteTexture> = {};
  const buildings: Record<string, SpriteTexture> = {};
  // Bogey v2 model pack: 180 textures (2 teams x 3 tiers x 30 keys).
  registerModelTextures(units, (size, draw) => makeTexture(size, (ctx) => draw(ctx)));
  registerModelTextures(buildings, (size, draw) => makeTexture(size, (ctx) => draw(ctx)));

  const nodes = {
    mass: makeTexture(NODE_SIZES.mass, (ctx) => drawMassNode(ctx, 0, 0, 46, false)),
    massRich: makeTexture(NODE_SIZES.massRich, (ctx) => drawMassNode(ctx, 0, 0, 52, true)),
    vent: makeTexture(NODE_SIZES.vent, (ctx) => drawVentNode(ctx, 0, 0, 42)),
  };

  const shadow = makeTexture(96, (ctx) => drawShadow(ctx, 0, 0, 96, 96, 1)).texture;

  return {
    mapId: map.id,
    terrain,
    terrainCanvas,
    shadow,
    nodes,
    units,
    buildings,
    strainUnits: bakeStrainTextures(),
  };
}

/** Exposed for tests/tools: number of model textures registered per bank (2 x 180). */
export const MODEL_TEXTURE_COUNT = MODEL_KINDS.length;
export type { UnitKind };
