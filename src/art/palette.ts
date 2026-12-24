/* ============================================================================
   SUNDERFRONT — ART PALETTE (single source of colour)

   Every colour a replacement artist needs is here or derives from here.
   - VALE        : hex strings, used by Canvas 2D art (models, strain, terrain,
                   Canvas FX kit) and by inline SVG icons.
   - TEAM / TEAM_ART : the two faction colour sets. Team 0 = Vale
                   (moss body, teal-green band, gold trim). Team 1 = Gloam
                   (char body, ember band, orange trim). Every unit, building
                   and Warden is drawn with one team entry (`TeamArt`).
   - WORLD       : numeric twins (0xRRGGBB) used by the live Pixi layers
                   (world FX, overlay, sprite tints, minimap).
   - TEAM_MAIN / TEAM_BRIGHT / TEAM_FX : per-team numeric sets for world art.
   - healthColor / eliteColor : the only rules that pick a colour from state.

   Rules: no new hues outside VALE without an explicit note in ART-SWAP.md.
   Gloam violet is reserved for enemy Drain elites. Gloam strain art keeps its
   own subset in src/art/strain.ts (STRAIN_PALETTE).
   ============================================================================ */

export type Team = 0 | 1;
export type Tier = 1 | 2 | 3;

export interface TeamArt {
  main: string; bright: string; dark: string; name: string;
  id?: Team; body?: string; trim?: string; core?: string; fx?: string; fxBright?: string;
}

/** The Sundered Vale palette (Tael theme). Hex strings for Canvas 2D / SVG. */
export const VALE = {
  deepMoss: '#1e3a2f', moss: '#2f5d46', paleMoss: '#4a7c5c', stone: '#6b6f66',
  paleStone: '#9aa08f', waterTeal: '#1f6f6b', shallowTeal: '#3fa08f', sand: '#c2b280',
  char: '#2a1f1c', emberRed: '#b33a26', emberOrange: '#e06a2c', rust: '#8a4a2b',
  ash: '#7a756e', valeGold: '#e8b84b', brightGold: '#ffd97a', wardCyan: '#6fd8d2',
  gloamViolet: '#8a5fc0', panel: '#12241c', panelEdge: '#2f5d46',
  textCream: '#f2ead8', muted: '#b8c4b0', danger: '#d9534f', confirm: '#57b368',
  player: '#2ea36b', enemy: '#c93b2a',
  /* Atlantis-tech steampunk additions (Navi sheets, Joseph-approved style guide) */
  brass: '#b08a3e', brassBright: '#e6c56a', copper: '#9a5a34',
  crystal: '#39d5c0', crystalDeep: '#147d78', stoneLight: '#c9c2a8',
  slate: '#46545a', iron: '#333b42', parchment: '#e8dcc0',
} as const;

export const BASE = VALE.deepMoss;
export const INK = VALE.panel;
export const GLOW = VALE.brightGold;
export const CYAN = VALE.wardCyan;

/* Tael team colours: Vale teal-green + gold trim; Gloam ember + char trim. */
export const TEAM: [TeamArt, TeamArt] = [
  { id: 0, main: VALE.player, bright: VALE.brightGold, dark: VALE.moss, body: VALE.deepMoss,
    trim: VALE.brass, core: VALE.crystal, fx: VALE.valeGold, fxBright: VALE.brightGold, name: 'Vale' },
  { id: 1, main: VALE.enemy, bright: VALE.emberOrange, dark: VALE.rust, body: VALE.char,
    trim: VALE.copper, core: VALE.emberOrange, fx: VALE.enemy, fxBright: VALE.emberOrange, name: 'Gloam' },
];
export const TEAM_ART: Record<Team, TeamArt> = { 0: TEAM[0], 1: TEAM[1] };

/** Tier 1 art is used in game for now (T2/T3 progression comes in a later piece). */
export const TIER: Tier = 1;

/** Pixi numeric twins of the palette, plus the fixed FX tints used by the live world layers. */
export const WORLD = {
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
  /* fixed FX tints (rockets, shells, flashes, rims) */
  rocketFin: 0x1a1512,
  rocketBody: 0x2a1f1c,
  rocketCore: 0xffefc4,
  shellShadow: 0x02080a,
  shellTrail: 0xffb35c,
  muzzleHot: 0xfff6dd,
  explosionHot: 0xfff2cf,
  pingRim: 0xfff0e8,
  commanderRim: 0xfff2ea,
  blastRim: 0xffe3ad,
  repairMote: 0xb8ffe0,
  patchInner: 0xb7e06a,
  brass: 0xb08a3e, brassBright: 0xe6c56a, copper: 0x9a5a34,
  crystal: 0x39d5c0, crystalDeep: 0x147d78, stoneLight: 0xc9c2a8,
  slate: 0x46545a, iron: 0x333b42, parchment: 0xe8dcc0,
} as const;

export const TEAM_MAIN: [number, number] = [WORLD.player, WORLD.enemy];
export const TEAM_BRIGHT: [number, number] = [WORLD.goldBright, WORLD.emberOrange];
export const TEAM_FX: [number, number] = [WORLD.gold, WORLD.emberOrange];

/** '#rrggbb' -> 0xrrggbb (for passing hex palette colours to Pixi). */
export function hexNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

/** Health bar fill: confirm green -> vale gold -> danger red (Tael spec). */
export function healthColor(ratio: number): number {
  if (ratio > 0.55) return WORLD.confirm;
  return ratio > 0.28 ? WORLD.gold : WORLD.danger;
}

/** Gloam elite aura colour: blight = sickly green, mend = confirm green, drain = violet. */
export function eliteColor(kind: 'blight' | 'mend' | 'drain'): number {
  return kind === 'blight' ? WORLD.sickly : kind === 'mend' ? WORLD.confirm : WORLD.violet;
}
