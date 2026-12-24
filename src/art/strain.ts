/* ============================================================================
   SUNDERFRONT — v3 ADD-ON · GLOAM STRAIN VISUAL EXECUTION (Bogey, artwork only)
   Visual execution of Navi's Area 3 spec (Gloam strains + AI doctrines),
   layered on the v2 Tael-aligned set (textures-full-v2.ts). Code-drawn only,
   no generated images/art files. Nothing here is live until Joseph reviews
   and Buffy integrates. Preview: sunderfront-strain-art-v3.html ·
   Inventory: README-STRAIN-v3.md

   Navi's rules honoured:
   - The enemy gets exactly ONE strain per match; the player never does.
     Everything here is enemy/Gloam-side only — there is no player variant.
   - The strain is identifiable from the FIRST enemy unit: one small,
     consistent visual tell on EVERY enemy unit (silhouette treatment +
     tint/trim), a banner/icon over the enemy Core, and a brief spawn flash.
   - Buildings and the Warden get NO strain variant (enemy Core banner only).
   - Strain tell layers over T1-T3 in the same silhouette family: T1 base
     tell, T2 tell + trim pips, T3 tell enlarged + glow. Core shape and the
     v2 tier trim are never replaced, only layered on.
   - Atlantis-tech steampunk Gloam: copper / rust / ember spikes, slate and
     stoneLight for Hollow, brass only as tarnished doctrine trim. Violet is
     drain-elites-only and is NOT used for any strain/doctrine here.

   Navi named Scout/Soldier/Brute/Archer/Mage/Cleric/Siege generically; the
   tells below map onto the actual roster kinds (Commander + 11 units) —
   mapping table in README-STRAIN-v3.md. Kind-specific emphasis:
   Thornback extra-armours heavy/siege/tank (Brute/Siege equivalents);
   Ember-Eye optics are largest on artillery/rocket/missile/siege/airscout
   (Archer/Mage equivalents); Hollow streamers are longest on the fast kinds
   scout/raider/airscout/swarm.

   Integration: drop beside textures-full-v2.ts. Either bake strain textures
   with drawStrainModel() per kind/tier/strain (36 unit variants at T2, 108
   across T1-T3), or apply strainTransform() + strainOverlay() live in the
   renderer around the existing enemy draw. Core banner, spawn flash and
   doctrine banners are per-frame/UI draws (Canvas 2D here, Pixi Graphics
   mapping as v2 Part B). Doctrine banner/icon also provided as inline SVG
   strings for the HUD (same exports style as icons-full-v2.ts).
   ============================================================================ */

import { P, R, C, L, drawModel, MODEL_HALF } from './models';
import { VALE } from './palette';
import type { UnitKind } from './models';
import type { Tier } from './palette';

type Ctx = CanvasRenderingContext2D;
export type StrainId = 'hollow' | 'thornback' | 'emberEye';
export type DoctrineId = 'aggressor' | 'turtle' | 'swarm';

/* Tael palette subset for strains — every colour below is a VALE palette
   colour; no new hexes are introduced anywhere in this module. */
export const STRAIN_PALETTE = {
  enemy: VALE.enemy,            /* Gloam ember — base enemy band */
  char: VALE.char,              /* Gloam body / outline dark */
  emberOrange: VALE.emberOrange,/* Gloam core / Ember-Eye glow */
  emberRed: VALE.emberRed,
  ash: VALE.ash,                /* Hollow pale desaturated ash */
  paleStone: VALE.paleStone,    /* Hollow palest highlight */
  rust: VALE.rust,              /* Thornback armor plates */
  cream: VALE.textCream,        /* hot optic centre / banner text */
  panel: VALE.panel,            /* doctrine banner panel */
  panelEdge: VALE.panelEdge,    /* doctrine banner edge */
  copper: VALE.copper, brass: VALE.brass, brassBright: VALE.brassBright,
  iron: VALE.iron, slate: VALE.slate, stoneLight: VALE.stoneLight,
  parchment: VALE.parchment,
  /* gloamViolet intentionally absent: enemy elites only, never a strain. */
} as const;

export interface StrainArt {
  id: StrainId; name: string; role: string;
  tell: string;          /* one-line description of the consistent tell */
  main: string; trim: string; glow: string;
  scaleX: number; scaleY: number; /* silhouette treatment vs base Gloam */
}
export const STRAINS: StrainArt[] = [
  { id: 'hollow', name: 'Hollow Husk', role: 'SPEED · FAST / FRAGILE',
    tell: 'pale slate/stone elongated silhouette + twin tattered rear streamers',
    main: STRAIN_PALETTE.ash, trim: STRAIN_PALETTE.stoneLight,
    glow: STRAIN_PALETTE.slate, scaleX: 1.14, scaleY: 0.84 },
  { id: 'thornback', name: 'Thornback', role: 'ARMOR · BULKY / PLATED',
    tell: 'wider heavier body + copper/rust riveted plates + ember-tipped thorn spikes',
    main: STRAIN_PALETTE.copper, trim: STRAIN_PALETTE.char,
    glow: STRAIN_PALETTE.emberOrange, scaleX: 0.96, scaleY: 1.12 },
  { id: 'emberEye', name: 'Ember-Eye', role: 'RANGE · GLOWING OPTICS',
    tell: 'twin glowing ember optics in copper housings at the front',
    main: STRAIN_PALETTE.emberOrange, trim: STRAIN_PALETTE.copper,
    glow: STRAIN_PALETTE.emberOrange, scaleX: 1, scaleY: 1 },
];
export const STRAIN_BY_ID: Record<StrainId, StrainArt> = {
  hollow: STRAINS[0], thornback: STRAINS[1], emberEye: STRAINS[2],
};

/* Kind emphasis sets (Navi generic -> actual roster, see README). */
export const STRAIN_FAST_KINDS: UnitKind[] = ['scout', 'raider', 'airscout', 'swarm'];
export const STRAIN_EXTRA_ARMOR_KINDS: UnitKind[] = ['heavy', 'siege', 'tank'];
export const STRAIN_RANGED_KINDS: UnitKind[] =
  ['artillery', 'rocket', 'missile', 'siege', 'airscout'];

/* Silhouette treatment per strain. Renderer/bake step applies this scale
   around the unit centre BEFORE the v2 enemy draw; strainOverlay() then
   draws the tell in unscaled space so tell size stays consistent. */
export function strainTransform(strain: StrainId): { scaleX: number; scaleY: number } {
  const s = STRAIN_BY_ID[strain];
  return { scaleX: s.scaleX, scaleY: s.scaleY };
}

/* ============================================================================
   STRAIN TELL OVERLAY — the consistent per-unit tell, any kind, any tier.
   Centred at 0,0, facing +x, s = MODEL_HALF[kind] half-extent (v2 units
   span roughly -s..+s). Draw AFTER the v2 enemy model draw.
   Tier layering: T1 base tell · T2 + strain trim pips · T3 tell enlarged
   (k=1.25) + glow ring segment. Same silhouette family at every tier.
   ============================================================================ */
export function strainOverlay(c: Ctx, strain: StrainId, kind: UnitKind, tier: Tier = 2): void {
  const s = MODEL_HALF[kind];
  const k = tier === 3 ? 1.25 : 1; /* T3 tell enlargement */
  if (strain === 'hollow') hollowTell(c, kind, s, k);
  else if (strain === 'thornback') thornbackTell(c, kind, s, k);
  else emberEyeTell(c, kind, s, k);
  if (tier >= 2) { /* strain trim pips, rear top/bottom (mirror of v2 tier pips) */
    const col = STRAIN_BY_ID[strain].main;
    for (const sy of [-1, 1]) {
      P(c, [[-s * 0.62, sy * s * 0.92 - 3.4], [-s * 0.62 + 3.4, sy * s * 0.92],
            [-s * 0.62, sy * s * 0.92 + 3.4], [-s * 0.62 - 3.4, sy * s * 0.92]], col);
      C(c, -s * 0.62, sy * s * 0.92, 1.2, STRAIN_PALETTE.parchment, null);
    }
  }
  if (tier === 3) { /* glow arc behind, strain colour — never a full ring,
                       so it cannot be mistaken for the v2 T3 tier ring */
    c.save(); c.shadowColor = STRAIN_BY_ID[strain].glow; c.shadowBlur = 10;
    c.beginPath(); c.arc(0, 0, s * 1.08, Math.PI * 0.62, Math.PI * 1.38);
    c.strokeStyle = STRAIN_BY_ID[strain].main; c.lineWidth = 2.6;
    c.lineCap = 'round'; c.stroke(); c.restore();
  }
}

/* Hollow Husk: pale, lean, long-limbed. Twin long pale-ash streamers sweep
   back from the rear flanks (longest on fast kinds), a pale ash stripe runs
   the spine, and the front pip goes pale — the whole unit reads washed-out
   and stretched next to base Gloam. */
function hollowTell(c: Ctx, kind: UnitKind, s: number, k: number): void {
  const fast = STRAIN_FAST_KINDS.indexOf(kind) >= 0;
  const len = s * (fast ? 1.05 : 0.8) * k;
  for (const sy of [-1, 1]) {
    P(c, [[-s * 0.55, sy * s * 0.42], [-s * 0.55 - len, sy * s * 0.78],
          [-s * 0.55 - len * 0.72, sy * s * 0.3], [-s * 0.4, sy * s * 0.18]],
      STRAIN_PALETTE.slate);
    P(c, [[-s * 0.55, sy * s * 0.42], [-s * 0.55 - len * 0.72, sy * s * 0.66],
          [-s * 0.55 - len * 0.72, sy * s * 0.3], [-s * 0.4, sy * s * 0.18]],
      STRAIN_PALETTE.ash, null);
    L(c, -s * 0.55, sy * s * 0.42, -s * 0.55 - len, sy * s * 0.78,
      STRAIN_PALETTE.stoneLight, 2.4);
    /* long thin limb strut under each streamer */
    L(c, -s * 0.3, sy * s * 0.55, -s * 0.3 - len * 0.62, sy * s * 0.92,
      STRAIN_PALETTE.iron, 3);
    L(c, -s * 0.3, sy * s * 0.55, -s * 0.3 - len * 0.62, sy * s * 0.92,
      STRAIN_PALETTE.ash, 1.6);
  }
  /* pale spine stripe + washed front pip */
  P(c, [[-s * 0.7, -s * 0.13], [s * 0.62, -s * 0.13], [s * 0.78, 0],
        [s * 0.62, s * 0.13], [-s * 0.7, s * 0.13]], STRAIN_PALETTE.slate);
  L(c, -s * 0.7, 0, s * 0.62, 0, STRAIN_PALETTE.stoneLight, 2.4);
  for (let i = 0; i < 3; i++) /* cracked vertebra rivets */
    C(c, -s * 0.42 + i * s * 0.42, 0, 1.7, STRAIN_PALETTE.iron, null);
  P(c, [[s * 0.66, -4.2 * k], [s * 0.66 + 4.2 * k, 0], [s * 0.66, 4.2 * k],
        [s * 0.66 - 4.2 * k, 0]], STRAIN_PALETTE.stoneLight);
  C(c, s * 0.66, 0, 1.6 * k, STRAIN_PALETTE.char, null);
}

/* Thornback: bulky, plated, thorn-spiked back. Rust armor plates cap the
   top/bottom flanks and a row of char thorn spikes with ember tips runs
   along the back (rear spine, pointing back/up). Brute/Siege equivalents
   (heavy, siege, tank) get a second plate row and larger spikes. */
function thornbackTell(c: Ctx, kind: UnitKind, s: number, k: number): void {
  const extra = STRAIN_EXTRA_ARMOR_KINDS.indexOf(kind) >= 0;
  for (const sy of [-1, 1]) {
    /* flank armor plate */
    P(c, [[-s * 0.78, sy * s * 0.98], [s * 0.3, sy * s * 0.98],
          [s * 0.62, sy * s * 0.66], [-s * 0.5, sy * s * 0.66]],
      STRAIN_PALETTE.copper);
    for (let i = 0; i < 3; i++) /* plate rivets */
      C(c, -s * 0.58 + i * s * 0.42, sy * s * 0.84, 1.8, STRAIN_PALETTE.iron, null);
    L(c, -s * 0.78, sy * s * 0.98, s * 0.3, sy * s * 0.98,
      STRAIN_PALETTE.emberOrange, 2.2);
    if (extra) { /* second, inner plate row on Brute/Siege equivalents */
      P(c, [[-s * 0.62, sy * s * 0.62], [s * 0.42, sy * s * 0.62],
            [s * 0.6, sy * s * 0.4], [-s * 0.42, sy * s * 0.4]],
        STRAIN_PALETTE.char);
      L(c, -s * 0.62, sy * s * 0.62, s * 0.42, sy * s * 0.62,
        STRAIN_PALETTE.rust, 2.4);
    }
  }
  /* thorn spikes along the back: 5 spikes, centre largest */
  const spike = s * (extra ? 0.52 : 0.4) * k;
  for (let i = 0; i < 5; i++) {
    const y = (i - 2) * s * 0.34;
    const len = spike * (1 - Math.abs(i - 2) * 0.16);
    P(c, [[-s * 0.72, y - s * 0.11], [-s * 0.72 - len, y],
          [-s * 0.72, y + s * 0.11]], STRAIN_PALETTE.iron);
    L(c, -s * 0.72, y - s * 0.11, -s * 0.72, y + s * 0.11, STRAIN_PALETTE.copper, 3);
    C(c, -s * 0.72 - len, y, 2 * k, STRAIN_PALETTE.emberOrange,
      STRAIN_PALETTE.emberOrange);
  }
  /* rust brow plate at the front so the tell also reads head-on */
  P(c, [[s * 0.52, -s * 0.34], [s * 0.86, -s * 0.16], [s * 0.86, s * 0.16],
        [s * 0.52, s * 0.34]], STRAIN_PALETTE.copper);
  L(c, s * 0.62, -s * 0.26, s * 0.62, s * 0.26, STRAIN_PALETTE.emberOrange, 2.4);
  C(c, s * 0.74, 0, 2, STRAIN_PALETTE.iron, null);
}

/* Ember-Eye: glowing ember eyes / long optics. Twin ember-orange lenses at
   the front with cream hot centres; ranged kinds get one large optic lens
   on a short stalk plus a smaller mate, so the tell reads as optics, not
   just eyes. Glow is the tell — it must survive 24px. */
function emberEyeTell(c: Ctx, kind: UnitKind, s: number, k: number): void {
  const ranged = STRAIN_RANGED_KINDS.indexOf(kind) >= 0;
  if (ranged) {
    /* long optic: stalk + big lens, upper front */
    L(c, s * 0.3, -s * 0.3, s * 0.72, -s * 0.52, STRAIN_PALETTE.iron, 5);
    L(c, s * 0.3, -s * 0.3, s * 0.72, -s * 0.52, STRAIN_PALETTE.copper, 2.4);
    C(c, s * 0.78, -s * 0.56, s * 0.26 * k, STRAIN_PALETTE.copper, null);
    C(c, s * 0.78, -s * 0.56, s * 0.21 * k, STRAIN_PALETTE.emberOrange,
      STRAIN_PALETTE.emberOrange);
    C(c, s * 0.78, -s * 0.56, s * 0.1 * k, STRAIN_PALETTE.cream,
      STRAIN_PALETTE.emberOrange);
    C(c, s * 0.78, -s * 0.56, s * 0.045 * k, STRAIN_PALETTE.char, null);
    /* smaller mate lens, lower front */
    C(c, s * 0.72, s * 0.42, s * 0.13 * k, STRAIN_PALETTE.emberOrange,
      STRAIN_PALETTE.emberOrange);
    C(c, s * 0.72, s * 0.42, s * 0.055 * k, STRAIN_PALETTE.cream, null);
    /* ember sight-line tick ahead of the optic */
    L(c, s * 1.02, -s * 0.56, s * 1.22, -s * 0.56, STRAIN_PALETTE.emberOrange, 2.4);
  } else {
    for (const sy of [-1, 1]) {
      C(c, s * 0.68, sy * s * 0.3, s * 0.19 * k, STRAIN_PALETTE.copper, null);
      C(c, s * 0.68, sy * s * 0.3, s * 0.15 * k, STRAIN_PALETTE.emberOrange,
        STRAIN_PALETTE.emberOrange);
      C(c, s * 0.68, sy * s * 0.3, s * 0.065 * k, STRAIN_PALETTE.cream, null);
      /* ember brow slash over each eye */
      L(c, s * 0.5, sy * s * 0.52, s * 0.84, sy * s * 0.44,
        STRAIN_PALETTE.enemy, 3);
    }
  }
}

/* Convenience: full strained enemy unit — v2 Gloam model under the strain
   silhouette treatment, tell layered on top. Enemy team (1) only; there is
   deliberately no player-side entry point. */
export function drawStrainModel(c: Ctx, kind: UnitKind, strain: StrainId, tier: Tier = 2): void {
  const t = strainTransform(strain);
  c.save(); c.scale(t.scaleX, t.scaleY);
  drawModel(c, kind, 1, tier);
  c.restore();
  strainOverlay(c, strain, kind, tier);
}

/* ============================================================================
   STRAIN GLYPH / ICON — one glyph per strain, used on the Core banner, the
   spawn flash and HUD chips. Drawn centred at 0,0 in a `size` box.
   Hollow = pale elongated slit + speed lines · Thornback = spiked shield ·
   Ember-Eye = glowing eye.
   ============================================================================ */
export function strainGlyph(c: Ctx, strain: StrainId, size: number): void {
  const u = size / 24; /* design on a 24 grid, like v2 icons */
  c.save(); c.scale(u, u);
  if (strain === 'hollow') {
    P(c, [[-3, -7], [9, -2.4], [11, 0], [9, 2.4], [-3, 7], [-6, 0]],
      STRAIN_PALETTE.slate);
    L(c, -3, 0, 9, 0, STRAIN_PALETTE.stoneLight, 2.2);
    C(c, 6.5, 0, 2, STRAIN_PALETTE.char, null);
    for (const dy of [-6, 0, 6])
      L(c, -11, dy, -6.5, dy * 0.7, STRAIN_PALETTE.ash, 2.2);
  } else if (strain === 'thornback') {
    P(c, [[-6, -8], [6, -8], [8, -2], [5, 7], [0, 10], [-5, 7], [-8, -2]],
      STRAIN_PALETTE.copper);
    P(c, [[-3.4, -5], [3.4, -5], [4.4, -1], [2.6, 5], [0, 7], [-2.6, 5], [-4.4, -1]],
      STRAIN_PALETTE.char);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.62;
      const bx = Math.cos(a) * 7.4, by = Math.sin(a) * 7.4;
      P(c, [[bx - 1.8, by + 1.4], [Math.cos(a) * 11.4, Math.sin(a) * 11.4],
            [bx + 1.8, by + 1.4]], STRAIN_PALETTE.char);
      C(c, Math.cos(a) * 11.4, Math.sin(a) * 11.4, 1.1,
        STRAIN_PALETTE.emberOrange, STRAIN_PALETTE.emberOrange);
    }
    C(c, 0, 0.5, 2.2, STRAIN_PALETTE.emberOrange, STRAIN_PALETTE.emberOrange);
  } else {
    P(c, [[-11, 0], [-4, -6.4], [4, -6.4], [11, 0], [4, 6.4], [-4, 6.4]],
      STRAIN_PALETTE.char);
    C(c, 0, 0, 5.2, STRAIN_PALETTE.emberOrange, STRAIN_PALETTE.emberOrange);
    C(c, 0, 0, 2.6, STRAIN_PALETTE.cream, STRAIN_PALETTE.emberOrange);
    C(c, 0, 0, 1.2, STRAIN_PALETTE.char, null);
    L(c, -8, -8.6, -4.6, -6.8, STRAIN_PALETTE.enemy, 2.4);
    L(c, 8, -8.6, 4.6, -6.8, STRAIN_PALETTE.enemy, 2.4);
  }
  c.restore();
}

/* Strain icon chip: glyph on a char hex with strain-colour edge (HUD use). */
export function strainIcon(c: Ctx, strain: StrainId, size: number): void {
  const u = size / 24;
  c.save(); c.scale(u, u);
  P(c, [[0, -11.4], [9.9, -5.7], [9.9, 5.7], [0, 11.4], [-9.9, 5.7], [-9.9, -5.7]],
    STRAIN_PALETTE.iron, STRAIN_BY_ID[strain].main, 1.8);
  P(c, [[0, -9.6], [8.3, -4.8], [8.3, 4.8], [0, 9.6], [-8.3, 4.8], [-8.3, -4.8]],
    STRAIN_PALETTE.char, STRAIN_PALETTE.copper, 1);
  c.restore();
  strainGlyph(c, strain, size * 0.78);
}

/* ============================================================================
   ENEMY CORE STRAIN BANNER — hangs over the enemy Core (Commander/base).
   The only strain marking buildings/Core get. Pole + swallowtail banner in
   strain colours with the strain glyph; `wave` 0..1 animates the cloth.
   Drawn with pole base at 0,0, banner rising to about -64.
   ============================================================================ */
export function drawCoreStrainBanner(c: Ctx, strain: StrainId, wave: number = 0): void {
  const art = STRAIN_BY_ID[strain];
  const sway = Math.sin(wave * Math.PI * 2) * 3;
  L(c, 0, 0, 0, -66, STRAIN_PALETTE.iron, 5);
  L(c, 0, 0, 0, -66, STRAIN_PALETTE.copper, 2.2);
  P(c, [[0, -74], [4, -69], [0, -64], [-4, -69]], art.main);
  C(c, 0, -69, 1.6, STRAIN_PALETTE.parchment, null);
  /* swallowtail cloth */
  P(c, [[2, -64], [38 + sway, -58], [30 + sway, -48], [38 + sway, -38],
        [2, -32]], art.main);
  P(c, [[2, -64], [38 + sway, -58], [34 + sway, -52], [2, -46]],
    STRAIN_PALETTE.char);
  L(c, 2, -64, 38 + sway, -58, art.trim, 2.4);
  c.save(); c.translate(17 + sway * 0.6, -48);
  strainGlyph(c, strain, 26);
  c.restore();
  /* small pennant under the banner, strain trim */
  P(c, [[2, -28], [22 + sway, -24], [2, -19]], art.trim);
}

/* ============================================================================
   SPAWN FLASH — brief strain-coloured flash when an enemy unit spawns, so
   the strain reads even before the unit moves. t01 = 0..1 over the flash
   lifetime (suggest ~0.45s); radius ≈ unit half-extent. Deterministic
   particles (seeded by index) so preview and game agree.
   ============================================================================ */
export function fxStrainSpawn(c: Ctx, strain: StrainId, t01: number, radius: number): void {
  const art = STRAIN_BY_ID[strain];
  const t = Math.max(0, Math.min(1, t01));
  const fade = 1 - t;
  c.save();
  /* expanding ground ring, strain colour */
  c.globalAlpha = fade * 0.95;
  c.save(); c.shadowColor = art.glow; c.shadowBlur = 12;
  c.beginPath(); c.ellipse(0, radius * 0.55, radius * (0.35 + t * 0.95),
    radius * (0.14 + t * 0.36), 0, 0, 7);
  c.strokeStyle = art.main; c.lineWidth = 3.4 - t * 1.6; c.stroke(); c.restore();
  /* vertical flash column + glyph flare at the start */
  c.globalAlpha = fade * fade;
  P(c, [[-radius * 0.34, radius * 0.6], [0, -radius * 1.7],
        [radius * 0.34, radius * 0.6]], art.main, null);
  c.globalAlpha = fade;
  c.save(); c.translate(0, -radius * 0.95);
  strainGlyph(c, strain, radius * (0.9 + t * 0.5));
  c.restore();
  /* strain particles bursting outward/up */
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.35;
    const d = radius * (0.25 + t * (0.85 + (i % 4) * 0.14));
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d * 0.42 - t * radius * 0.75;
    c.globalAlpha = fade * (0.55 + (i % 3) * 0.2);
    C(c, px, py, 2.4 - t * 1.1, i % 3 === 0 ? art.trim : art.main, art.glow);
  }
  c.restore();
}

/* ============================================================================
   DOCTRINE BANNERS — Aggressor / Turtle / Swarm, visible UI banner at
   match start (Navi: doctrine shown, like the strain). Tael UI palette:
   panel #12241c, edge #2f5d46, cream #f2ead8 text; doctrine accent ember
   (Aggressor), ward-cyan-free moss/cream (Turtle), ash/ember mix (Swarm).
   Canvas draw for in-game banner + inline SVG string for HUD.
   ============================================================================ */
export interface DoctrineArt {
  id: DoctrineId; name: string; role: string; accent: string;
}
export const DOCTRINES: DoctrineArt[] = [
  { id: 'aggressor', name: 'Aggressor', role: 'PUSHES EARLY · HUNTS YOUR CORE',
    accent: STRAIN_PALETTE.enemy },
  { id: 'turtle', name: 'Turtle', role: 'FORTIFIES · LATE DEATHBALL',
    accent: VALE.brass },
  { id: 'swarm', name: 'Swarm', role: 'CHEAP UNITS · MANY FRONTS',
    accent: STRAIN_PALETTE.emberOrange },
];
export const DOCTRINE_BY_ID: Record<DoctrineId, DoctrineArt> = {
  aggressor: DOCTRINES[0], turtle: DOCTRINES[1], swarm: DOCTRINES[2],
};

/* Doctrine glyph centred at 0,0 in a `size` box (24-grid design). */
export function doctrineGlyph(c: Ctx, doctrine: DoctrineId, size: number): void {
  const u = size / 24;
  c.save(); c.scale(u, u);
  if (doctrine === 'aggressor') {
    /* triple forward chevrons, ember */
    for (let i = 0; i < 3; i++) {
      const x = -8 + i * 6.4;
      P(c, [[x, -7.5], [x + 6, 0], [x, 7.5], [x + 2.6, 0]],
        i === 2 ? STRAIN_PALETTE.emberOrange : STRAIN_PALETTE.enemy);
    }
    L(c, -10, 9.6, 10, 9.6, STRAIN_PALETTE.emberOrange, 2.2);
  } else if (doctrine === 'turtle') {
    /* ward dome over a keep */
    c.beginPath(); c.arc(0, 5.5, 10.4, Math.PI, 0);
    c.strokeStyle = STRAIN_PALETTE.brass; c.lineWidth = 2.8; c.stroke();
    c.beginPath(); c.arc(0, 5.5, 7, Math.PI, 0);
    c.strokeStyle = STRAIN_PALETTE.cream; c.lineWidth = 1.6; c.stroke();
    R(c, -5.4, -0.5, 10.8, 7.4, 1.4, STRAIN_PALETTE.slate);
    P(c, [[-6.6, -0.5], [0, -5.6], [6.6, -0.5]], STRAIN_PALETTE.copper);
    C(c, 0, 3.4, 1.9, STRAIN_PALETTE.parchment, STRAIN_PALETTE.brassBright);
    L(c, -10.6, 8.6, 10.6, 8.6, STRAIN_PALETTE.brass, 2.6);
  } else {
    /* swarm: many small ember triangles converging */
    const pts: number[][] = [[-8, -6], [-3.4, -8.4], [2, -7], [7.4, -8],
      [-9.4, 0.6], [-4, -1.6], [1.6, -0.4], [7, 0.8], [10, -3.4],
      [-6.4, 6.4], [-1, 5.2], [4.6, 6.8], [9.6, 5.4]];
    pts.forEach((p, i) => {
      const r = i % 3 === 0 ? 2.9 : 2.2;
      P(c, [[p[0] + r, p[1]], [p[0] - r * 0.8, p[1] - r * 0.72],
            [p[0] - r * 0.8, p[1] + r * 0.72]],
        i % 3 === 0 ? STRAIN_PALETTE.emberOrange : STRAIN_PALETTE.enemy);
    });
  }
  c.restore();
}

/* Match-start doctrine banner: panel + edge + glyph + name/role text.
   Drawn with top-left at 0,0, default 340x84 (fits 390px phone width). */
export function drawDoctrineBanner(c: Ctx, doctrine: DoctrineId, w: number = 340, h: number = 84): void {
  const d = DOCTRINE_BY_ID[doctrine];
  R(c, 1, 1, w - 2, h - 2, 12, STRAIN_PALETTE.panel);
  c.beginPath(); c.roundRect(1, 1, w - 2, h - 2, 12);
  c.strokeStyle = STRAIN_PALETTE.brass; c.lineWidth = 2.6; c.stroke();
  c.beginPath(); c.roundRect(5, 5, w - 10, h - 10, 9);
  c.strokeStyle = STRAIN_PALETTE.panelEdge; c.lineWidth = 1.2; c.stroke();
  for (const [rx, ry] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]])
    C(c, rx, ry, 2, STRAIN_PALETTE.brassBright, null);
  /* accent stripe + glyph chip */
  P(c, [[1, 13], [9, 1], [17, 1], [9, h - 1], [1, h - 13]], d.accent, null);
  c.save(); c.translate(52, h / 2);
  c.beginPath(); c.arc(0, 0, 30, 0, 7);
  c.fillStyle = STRAIN_PALETTE.iron; c.fill();
  c.strokeStyle = d.accent; c.lineWidth = 2.4; c.stroke();
  doctrineGlyph(c, doctrine, 46);
  c.restore();
  c.fillStyle = STRAIN_PALETTE.stoneLight; c.font = '700 11px system-ui, sans-serif';
  c.fillText('ENEMY DOCTRINE', 96, h / 2 - 16);
  c.fillStyle = STRAIN_PALETTE.parchment; c.font = '800 27px system-ui, sans-serif';
  c.fillText(d.name.toUpperCase(), 95, h / 2 + 12);
  c.fillStyle = STRAIN_PALETTE.stoneLight; c.font = '600 11.5px system-ui, sans-serif';
  c.fillText(d.role, 96, h / 2 + 30);
}

/* Inline SVG equivalents for the HUD (icons-full-v2.ts style, 24 viewBox
   glyphs + wide banner). Palette colours only, no external refs. */
export function strainIconSvg(strain: StrainId): string {
  const art = STRAIN_BY_ID[strain];
  const glyph = strain === 'hollow'
    ? '<path d="M9 5 21 9.6 23 12 21 14.4 9 19 6 12z" fill="' + STRAIN_PALETTE.slate + '"/><path d="M9 12h12" stroke="' + STRAIN_PALETTE.stoneLight + '" stroke-width="2"/><circle cx="18.5" cy="12" r="2" fill="' + STRAIN_PALETTE.char + '"/><path d="M1 6h4.5M1 12h4.5M1 18h4.5" stroke="' + STRAIN_PALETTE.ash + '" stroke-width="2.2" stroke-linecap="round"/>'
    : strain === 'thornback'
    ? '<path d="M6 4h12l2 6-3 9-5 3-5-3-3-9z" fill="' + STRAIN_PALETTE.copper + '"/><path d="M8.6 7h6.8l1 4-1.8 6L12 18.6 9.4 17 7.6 11z" fill="' + STRAIN_PALETTE.char + '"/><path d="M12 1.6 13.4 4h-2.8zM4.4 4.4 7 5.6 5.4 7.6zM19.6 4.4 17 5.6l1.6 2z" fill="' + STRAIN_PALETTE.char + '"/><circle cx="12" cy="12.5" r="2.2" fill="' + STRAIN_PALETTE.emberOrange + '"/>'
    : '<path d="M1 12 8 5.6h8L23 12l-7 6.4H8z" fill="' + STRAIN_PALETTE.char + '"/><circle cx="12" cy="12" r="5.2" fill="' + STRAIN_PALETTE.emberOrange + '"/><circle cx="12" cy="12" r="2.6" fill="' + STRAIN_PALETTE.cream + '"/><circle cx="12" cy="12" r="1.2" fill="' + STRAIN_PALETTE.char + '"/>';
  return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">'
    + '<path d="M12 .6 21.9 6.3v11.4L12 23.4 2.1 17.7V6.3z" fill="' + STRAIN_PALETTE.iron
    + '" stroke="' + art.main + '" stroke-width="1.8" stroke-linejoin="round"/>'
    + '<g transform="translate(2.6 2.6) scale(.783)">' + glyph + '</g></svg>';
}

export function doctrineIconSvg(doctrine: DoctrineId): string {
  const glyph = doctrine === 'aggressor'
    ? '<path d="M4 4.5 10 12l-6 7.5 2.6 0L12.6 12 6.6 4.5z" fill="' + STRAIN_PALETTE.enemy + '"/><path d="M10.4 4.5 16.4 12l-6 7.5h2.6L19 12l-6-7.5z" fill="' + STRAIN_PALETTE.emberOrange + '"/><path d="M2 21.6h20" stroke="' + STRAIN_PALETTE.emberOrange + '" stroke-width="2.2" stroke-linecap="round"/>'
    : doctrine === 'turtle'
    ? '<path d="M1.6 17.5a10.4 10.4 0 0 1 20.8 0" fill="none" stroke="' + STRAIN_PALETTE.brass + '" stroke-width="2.8"/><path d="M5 17.5a7 7 0 0 1 14 0" fill="none" stroke="' + STRAIN_PALETTE.cream + '" stroke-width="1.6"/><rect x="6.6" y="11.5" width="10.8" height="7.4" rx="1.4" fill="' + STRAIN_PALETTE.slate + '"/><path d="M5.4 11.5 12 6.4l6.6 5.1z" fill="' + STRAIN_PALETTE.copper + '"/><circle cx="12" cy="15.4" r="1.9" fill="' + STRAIN_PALETTE.cream + '"/><path d="M1.4 20.6h21.2" stroke="' + STRAIN_PALETTE.brass + '" stroke-width="2.6" stroke-linecap="round"/>'
    : '<path d="M6.9 6 4.6 4 4.6 8zM14.9 5 12.6 3l0 4zM21.4 8.6 19.1 6.6l0 4zM5.6 12.6 3.3 10.6l0 4zM13.6 11.6l-2.3-2 0 4zM19 12.8l-2.3-2 0 4zM8.6 18.4l-2.3-2 0 4zM16.6 18.8l-2.3-2 0 4z" fill="' + STRAIN_PALETTE.enemy + '"/><path d="M10.9 4.6 8.6 2.6l0 4zM17.9 13.4l-2.3-2 0 4zM12.6 17.2l-2.3-2 0 4z" fill="' + STRAIN_PALETTE.emberOrange + '"/>';
  return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' + glyph + '</svg>';
}

export function doctrineBannerSvg(doctrine: DoctrineId): string {
  const d = DOCTRINE_BY_ID[doctrine];
  return '<svg viewBox="0 0 340 84" fill="none" aria-hidden="true">'
    + '<rect x="1" y="1" width="338" height="82" rx="12" fill="' + STRAIN_PALETTE.panel
    + '" stroke="' + STRAIN_PALETTE.brass + '" stroke-width="2.6"/>'
    + '<path d="M1 13 9 1h8L9 83H1z" fill="' + d.accent + '"/>'
    + '<circle cx="52" cy="42" r="30" fill="' + STRAIN_PALETTE.iron + '" stroke="' + d.accent
    + '" stroke-width="2.4"/>'
    + '<g transform="translate(29 19) scale(1.917)">' + doctrineIconSvg(doctrine)
      .replace('<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">', '').replace('</svg>', '')
    + '</g>'
    + '<text x="96" y="26" fill="' + STRAIN_PALETTE.stoneLight + '" font-family="system-ui, sans-serif" font-size="11" font-weight="700">ENEMY DOCTRINE</text>'
    + '<text x="95" y="54" fill="' + STRAIN_PALETTE.parchment + '" font-family="system-ui, sans-serif" font-size="27" font-weight="800">'
    + d.name.toUpperCase() + '</text>'
    + '<text x="96" y="72" fill="' + STRAIN_PALETTE.stoneLight + '" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600">'
    + d.role + '</text></svg>';
}

/* Exact counts, computed from the tables above. */
export const STRAIN_COUNTS = {
  strains: STRAINS.length,                    /* 3 */
  doctrines: DOCTRINES.length,                /* 3 */
  unitKinds: 12,                              /* Commander + 11, enemy side only */
  strainedVariantsT2: 12 * STRAINS.length,    /* 36 at base tier */
  strainedVariantsAllTiers: 12 * STRAINS.length * 3, /* 108 across T1-T3 */
  coreBanners: STRAINS.length,                /* 3 */
  strainIcons: STRAINS.length,                /* 3 canvas + 3 SVG */
  spawnFlashes: STRAINS.length,               /* 3 */
  doctrineBanners: DOCTRINES.length,          /* 3 canvas + 3 SVG */
  buildingStrainVariants: 0,                  /* by spec: Core banner only */
  playerStrainVariants: 0,                    /* by spec: player never */
};

/* Convenience bundle, same style as v2 MODELS. */
export const STRAIN_ART = {
  STRAINS, STRAIN_BY_ID, STRAIN_PALETTE, DOCTRINES, DOCTRINE_BY_ID,
  STRAIN_FAST_KINDS, STRAIN_EXTRA_ARMOR_KINDS, STRAIN_RANGED_KINDS,
  strainTransform, strainOverlay, drawStrainModel,
  strainGlyph, strainIcon, strainIconSvg,
  drawCoreStrainBanner, fxStrainSpawn,
  doctrineGlyph, drawDoctrineBanner, doctrineIconSvg, doctrineBannerSvg,
  STRAIN_COUNTS,
};
