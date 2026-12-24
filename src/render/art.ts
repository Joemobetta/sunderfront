/* ============================================================================
   SUNDERFRONT — FULL ARTWORK PASS v2 · THE SUNDERED VALE (Bogey, artwork only, code-drawn)
   Production art module for Joseph/Buffy review + integration.
   Part A: models (Warden, units, buildings, T1-T3, hull/turret splits,
   registerModelTextures). Part B: projectiles, effects, overlay, nodes.
   Icons are in icons-full-v2.ts (drop-in for src/ui/icons.ts).
   Preview: sunderfront-art-full-v2.html · Inventory: README-FULL-v2.md
   v2 aligns v1 to Tael's Area 1 layout-direction spec (forest chat Files,
   Dec 23): Sundered Vale palette, Vale/Gloam team colours + shape language,
   pointed vs broken roofs, hero halo, tier trim rule, FX colour rules.
   Counts/coverage identical to v1; v1 files kept for comparison.
   Nothing here is live until Joseph reviews and Buffy integrates.
   ============================================================================ */

/* ============================================================================
   Sunderfront — FULL artwork pass, part A: MODELS (Bogey, artwork only)
   TypeScript fragment mirroring models.js body-for-body, with typed
   signatures matching src/render/textures.ts conventions:
   drawX(ctx: CanvasRenderingContext2D, team: Team), centred at 0,0,
   facing +x. Code-drawn Canvas 2D only; no image files, no generated
   images. Three colours per model: team body (deep moss Vale / char Gloam), team band
   (Vale #2ea36b / Gloam #c93b2a), one glowing accent (GLOW or CYAN).
   Shape-first silhouettes, readable at 390x844 phone size.

   Self-contained: constants, TEAM_ART and the P/R/C/L helpers are defined
   below (same values as the sample / TEAM_ART in textures.ts), so this can
   be dropped into textures.ts and the duplicates deleted, or kept as its
   own module. The ONLY external type it may want is Pixi's Texture, and
   only if the host's makeTexture returns one:
     import type { Texture } from 'pixi.js'; // host-side, not required here
   registerModelTextures() therefore takes the host makeTexture(size, draw)
   as a callback parameter and stays generic over its return type.
   Map looks, music/sound and enemy variants are teammates' areas: not here.
   ============================================================================ */

export type Team = 0 | 1;
export type Tier = 1 | 2 | 3;
export type WardenLook = 'knight' | 'seer' | 'warden';
export interface TeamArt {
  main: string; bright: string; dark: string; name: string;
  id?: Team; body?: string; trim?: string; core?: string; fx?: string; fxBright?: string;
}
export type UnitKind =
  | 'commander' | 'scout' | 'raider' | 'tank' | 'rocket' | 'swarm'
  | 'heavy' | 'artillery' | 'builder' | 'airscout' | 'missile' | 'siege';
export type BuildingKind =
  | 'extractor' | 'extractor2' | 'generator' | 'energyStorage' | 'massStorage'
  | 'factory' | 'radar' | 'repair' | 'turret' | 'pdd';
export type ModelKind = UnitKind | BuildingKind;
type Ctx = CanvasRenderingContext2D;
/** A part body: receives the resolved team entry. */
export type TeamDraw = (c: Ctx, t: TeamArt) => void;
/** A wrapped part: accepts a team index (repo style) or a team entry. */
export type ModelPartDraw = (c: Ctx, team: Team | TeamArt) => void;

export const VALE = {
  deepMoss: '#1e3a2f', moss: '#2f5d46', paleMoss: '#4a7c5c', stone: '#6b6f66',
  paleStone: '#9aa08f', waterTeal: '#1f6f6b', shallowTeal: '#3fa08f', sand: '#c2b280',
  char: '#2a1f1c', emberRed: '#b33a26', emberOrange: '#e06a2c', rust: '#8a4a2b',
  ash: '#7a756e', valeGold: '#e8b84b', brightGold: '#ffd97a', wardCyan: '#6fd8d2',
  gloamViolet: '#8a5fc0', panel: '#12241c', panelEdge: '#2f5d46',
  textCream: '#f2ead8', muted: '#b8c4b0', danger: '#d9534f', confirm: '#57b368',
  player: '#2ea36b', enemy: '#c93b2a',
} as const;
export const BASE = VALE.deepMoss;
export const INK = VALE.panel;
export const GLOW = VALE.brightGold;
export const CYAN = VALE.wardCyan;
/* Tael team colours: Vale teal-green + gold trim; Gloam ember + char trim. */
export const TEAM: [TeamArt, TeamArt] = [
  { id: 0, main: VALE.player, bright: VALE.brightGold, dark: VALE.moss, body: VALE.deepMoss,
    trim: VALE.valeGold, core: VALE.brightGold, fx: VALE.valeGold, fxBright: VALE.brightGold, name: 'Vale' },
  { id: 1, main: VALE.enemy, bright: VALE.emberOrange, dark: VALE.rust, body: VALE.char,
    trim: VALE.char, core: VALE.emberOrange, fx: VALE.enemy, fxBright: VALE.emberOrange, name: 'Gloam' },
];
export const TEAM_ART: Record<Team, TeamArt> = { 0: TEAM[0], 1: TEAM[1] };

/* Host helpers (identical behaviour to the sample's P/R/C/L). */
export function P(c: Ctx, pts: number[][], fill: string, stroke: string | null = INK, lw = 2): void {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  c.closePath(); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function R(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
}
export function C(c: Ctx, x: number, y: number, r: number, fill: string, glow?: string | null): void {
  if (glow) { c.save(); c.shadowColor = glow; c.shadowBlur = 10; }
  c.beginPath(); c.arc(x, y, r, 0, 7);
  c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  if (glow) c.restore();
}
export function L(c: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, w = 3): void {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
}

/* Resolve a team index or TEAM entry to the TEAM entry object. */
function teamOf(team: Team | TeamArt): TeamArt { return typeof team === 'number' ? TEAM[team] : team; }

/* Wrap a {kind: draw(c, teamEntry)} table so every entry also accepts a
   team index. Bodies below always receive the resolved entry as `t`. */
function teamDraws<K extends string>(table: Record<K, TeamDraw>): Record<K, ModelPartDraw> {
  const out = {} as Record<K, ModelPartDraw>;
  for (const k of Object.keys(table) as K[]) {
    out[k] = (c, team) => table[k](c, teamOf(team));
  }
  return out;
}

/* Small shared detail: track/wheel tread ticks inside a rounded rect. */
function tread(c: Ctx, x: number, y: number, w: number, h: number, t: TeamArt): void {
  R(c, x, y, w, h, Math.min(5, h / 2), (t.body ?? BASE));
  for (let dx = x + 7; dx < x + w - 3; dx += 8) L(c, dx, y + 2.5, dx, y + h - 2.5, t.dark, 2.4);
}

/* ============================================================================
   WARDEN HERO — Knight / Seer / Warden looks, T1-T3.
   One shared body/helm language, three readable silhouettes
   (plume + shield / hood + orb staff / horn helm + spear), glowing visor
   eyes instead of facial detail so it survives small sizes.
   Drawn in a ~116 x 164 box centred at 0,0 (portrait scales it up).
   ============================================================================ */
export const WARDEN_LOOKS: { id: WardenLook; name: string; role: string }[] = [
  { id: 'knight', name: 'Knight', role: 'POINTED HELM · SHIELD' },
  { id: 'seer', name: 'Seer', role: 'HOOD · GOLD ORB' },
  { id: 'warden', name: 'Warden', role: 'HOOD · STAFF · HALO' },
];

export function warden(c: Ctx, look: WardenLook | 'portrait', team: Team | TeamArt, tier: Tier = 1): void {
  const t = teamOf(team);
  tier = tier || 1;
  if (look === 'portrait') look = 'warden'; /* sample alias: portrait = Warden look */
  /* Hero halo ring at every tier (Tael: heroes halo ring) — gold Vale,
     ember Gloam; T3 adds the larger banner halo behind. */
  c.save(); c.shadowColor = t.core ?? GLOW; c.shadowBlur = 10;
  c.beginPath(); c.ellipse(0, -64, 36, 12, 0, 0, 7);
  c.strokeStyle = t.id === 1 ? (t.fx ?? t.main) : (t.trim ?? GLOW); c.lineWidth = 3.4; c.stroke(); c.restore();
  C(c, 0, -76, 3.2, t.core ?? GLOW, t.core ?? GLOW);
  /* T3: banner poles + team banners behind the hero + halo ring
     (silhouette elements, read at phone size). */
  if (tier === 3) {
    for (const sx of [-1, 1]) {
      L(c, sx * 58, 70, sx * 58, -78, (t.body ?? BASE), 5);
      P(c, [[sx * 58, -78], [sx * 58, -30], [sx * 34, -54]], t.main);
      P(c, [[sx * 58, -70], [sx * 58, -38], [sx * 42, -54]], t.trim ?? GLOW);
      C(c, sx * 58, -82, 4.5, (t.core ?? GLOW), t.bright);
    }
    c.save(); c.shadowColor = t.bright; c.shadowBlur = 14;
    c.beginPath(); c.arc(0, -6, 84, 0, 7);
    c.strokeStyle = t.fx ?? t.main; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
  /* Cloak / torso / pauldrons. */
  P(c, [[-52, 74], [-40, -6], [-16, -26], [16, -26], [40, -6], [52, 74], [24, 60], [0, 70], [-24, 60]], (t.body ?? BASE));
  P(c, [[-52, 74], [-40, -6], [-28, -16], [-30, 58]], t.dark);
  P(c, [[52, 74], [40, -6], [28, -16], [30, 58]], t.dark);
  P(c, [[-18, -18], [18, -18], [24, 34], [0, 52], [-24, 34]], t.main); /* cloak chest panel */
  L(c, -18, -18, -24, 34, t.trim ?? GLOW, 3); L(c, 18, -18, 24, 34, t.trim ?? GLOW, 3);
  C(c, -40, -8, 17, (t.body ?? BASE)); C(c, 40, -8, 17, (t.body ?? BASE));
  P(c, [[-56, -14], [-40, -24], [-24, -14], [-30, -2], [-50, -2]], t.main);
  P(c, [[56, -14], [40, -24], [24, -14], [30, -2], [50, -2]], t.main);
  C(c, -40, -12, 3, (t.core ?? GLOW), t.bright); C(c, 40, -12, 3, (t.core ?? GLOW), t.bright); /* pauldron studs */
  /* Helm / hood by look. */
  if (look === 'knight') {
    P(c, [[-20, -22], [-16, -58], [0, -70], [16, -58], [20, -22], [10, -14], [-10, -14]], (t.body ?? BASE));
    P(c, [[0, -70], [6, -52], [0, -44], [-6, -52]], t.main);
    L(c, -14, -40, -14, -22, t.dark, 3); L(c, 14, -40, 14, -22, t.dark, 3); /* helm cheek guards */
    L(c, 0, -70, 0, -88, t.trim ?? GLOW, 7); C(c, 0, -90, 5, (t.core ?? GLOW), t.bright); /* plume */
  } else if (look === 'seer') {
    P(c, [[-26, -14], [-22, -56], [0, -76], [22, -56], [26, -14], [12, -24], [-12, -24]], (t.body ?? BASE));
    P(c, [[-26, -14], [-22, -56], [0, -76], [6, -60], [-12, -30], [-14, -14]], t.dark);
    P(c, [[26, -14], [22, -56], [12, -62], [14, -30], [16, -14]], t.dark);
    C(c, 0, -62, 6, (t.core ?? GLOW), t.bright); C(c, 0, -62, 2.6, (t.body ?? BASE), null); /* brow gem */
  } else { /* warden: hood + circlet (same family as Seer) */
    P(c, [[-27, -12], [-23, -54], [0, -78], [23, -54], [27, -12], [13, -23], [-13, -23]], (t.body ?? BASE));
    P(c, [[-27, -12], [-23, -54], [0, -78], [7, -60], [-13, -29], [-15, -12]], t.dark);
    P(c, [[27, -12], [23, -54], [13, -61], [15, -29], [17, -12]], t.dark);
    L(c, -17, -46, 0, -54, t.trim ?? GLOW, 3.4); L(c, 0, -54, 17, -46, t.trim ?? GLOW, 3.4); /* circlet */
    C(c, 0, -52, 5, (t.core ?? GLOW), t.bright);
  }
  /* Face shadow + glowing visor eyes (no facial detail to lose at small size). */
  P(c, [[-15, -34], [15, -34], [12, -8], [0, -2], [-12, -8]], INK);
  L(c, -11, -24, -3, -24, t.bright, 4); L(c, 3, -24, 11, -24, t.bright, 4);
  if (look === 'seer') L(c, 0, -18, 0, -8, t.bright, 3);
  /* Gorget, chest team band, glowing core. */
  P(c, [[-16, -10], [16, -10], [20, 2], [-20, 2]], t.dark);
  P(c, [[-24, 16], [24, 16], [18, 28], [-18, 28]], t.main);
  C(c, 0, 40, 9, (t.core ?? GLOW), t.bright); C(c, 0, 40, 4, (t.body ?? BASE), null);
  L(c, -13, 52, 13, 52, t.trim ?? GLOW, 3.5); /* belt line */
  /* T2+: bright pauldron trim, cloak hem band, larger core.
     T3: crown spikes + core ring (banners/halo drawn behind, above). */
  if (tier >= 2) {
    P(c, [[-56, -14], [-40, -24], [-24, -14], [-30, -6], [-50, -6]], t.trim ?? GLOW);
    P(c, [[56, -14], [40, -24], [24, -14], [30, -6], [50, -6]], t.trim ?? GLOW);
    P(c, [[-30, 58], [30, 58], [24, 70], [-24, 70]], t.main);
    C(c, 0, 40, tier === 3 ? 7 : 5.5, (t.core ?? GLOW), t.bright);
  }
  if (tier === 3) {
    for (const dx of [-14, 0, 14]) P(c, [[dx - 5, -66], [dx, -86], [dx + 5, -66]], t.trim ?? GLOW);
    C(c, 0, -88, 4, (t.core ?? GLOW), t.bright);
    c.save(); c.shadowColor = t.bright; c.shadowBlur = 10;
    c.beginPath(); c.arc(0, 40, 15, 0, 7);
    c.strokeStyle = t.bright; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
  /* Signature gear per look, drawn last so it overlaps the cloak. */
  if (look === 'knight') { /* tower shield */
    P(c, [[-58, 20], [-34, 12], [-34, 52], [-46, 66], [-58, 52]], (t.body ?? BASE));
    P(c, [[-52, 24], [-40, 19], [-40, 48], [-46, 56], [-52, 48]], t.main);
    L(c, -52, 24, -40, 19, t.trim ?? GLOW, 2.6); L(c, -52, 24, -52, 48, t.trim ?? GLOW, 2.6);
    C(c, -46, 36, 4.5, (t.core ?? GLOW), t.bright);
  }
  if (look === 'seer') { /* orb staff */
    L(c, 48, 66, 42, -52, (t.body ?? BASE), 6);
    L(c, 48, 66, 42, -52, t.dark, 2.5);
    C(c, 41, -62, 11, (t.body ?? BASE)); C(c, 41, -62, 6, t.core ?? GLOW, t.bright); C(c, 38, -65, 2, (t.core ?? GLOW), t.bright);
  }
  if (look === 'warden') { /* staff with gold orb (ember for Gloam) */
    L(c, -50, 66, -44, -38, (t.body ?? BASE), 6);
    L(c, -50, 66, -44, -38, t.trim ?? GLOW, 2.5);
    C(c, -43, -50, 12, (t.body ?? BASE)); C(c, -43, -50, 7, t.core ?? GLOW, t.bright);
    C(c, -46, -53, 2.2, VALE.textCream, t.bright);
    L(c, -55, -38, -31, -38, t.trim ?? GLOW, 3); /* orb cradle */
  }
}

/* Larger, more detailed bust for briefing/HUD use: backdrop halo ring,
   Warden scaled up, plus portrait-only detail (clasp chain, gem facets,
   pauldron rivets, cloak clasp) that would be noise at sprite size.
   Drawn in a ~230 x 250 box centred at 0,0. */
export function wardenPortrait(c: Ctx, look: WardenLook | 'portrait', team: Team | TeamArt, tier: Tier = 1): void {
  const t = teamOf(team);
  tier = tier || 1;
  /* Backdrop: double halo ring + rune ticks (team colour only). */
  c.save(); c.shadowColor = t.bright; c.shadowBlur = 16;
  c.beginPath(); c.arc(0, -6, 108, 0, 7); c.strokeStyle = t.id === 1 ? (t.fx ?? t.main) : (t.trim ?? GLOW); c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(0, -6, 96, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2; c.stroke();
  c.restore();
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    L(c, Math.cos(a) * 99, -6 + Math.sin(a) * 99, Math.cos(a) * 105, -6 + Math.sin(a) * 105, t.bright, 3);
  }
  c.save(); c.translate(0, 8); c.scale(1.42, 1.42);
  warden(c, look, t, tier);
  c.restore();
  /* Portrait-only detail, in portrait coordinates over the scaled bust. */
  for (const sx of [-1, 1]) { /* pauldron rivet rows */
    for (let i = 0; i < 3; i++) C(c, sx * (52 + i * 13), -6 + i * 4, 2.6, (t.core ?? GLOW), t.bright);
  }
  L(c, -30, 6, 0, 26, t.trim ?? GLOW, 2.5); L(c, 30, 6, 0, 26, t.trim ?? GLOW, 2.5); /* clasp chain */
  P(c, [[0, 20], [8, 32], [0, 46], [-8, 32]], (t.core ?? GLOW)); /* faceted chest gem */
  P(c, [[0, 20], [8, 32], [0, 32]], t.bright);
  C(c, 0, 32, 3, (t.body ?? BASE), null);
  L(c, -44, 96, 44, 96, t.trim ?? GLOW, 4); /* cloak hem rule */
  for (const dx of [-32, -16, 0, 16, 32]) C(c, dx, 96, 2.8, (t.core ?? GLOW), t.bright);
}

/* ============================================================================
   UNITS — Commander + 11. Merged draw in UNITS; split hull/turret parts in
   UNIT_HULL / UNIT_TURRET for tank, heavy, missile, siege, commander
   (the kinds whose turret rotates independently in textures.ts).
   Hull = body WITHOUT turret. Turret = turret alone, centred on its pivot
   (0,0), barrel/rack facing +x. Merged UNITS composes hull + turret at the
   hull pivot, so merged and split art can never drift apart.
   Non-split kinds appear in UNIT_HULL as their full body (no turret part).
   ============================================================================ */
export const UNIT_TURRET: Partial<Record<UnitKind, ModelPartDraw>> = teamDraws({
  tank(c, t) {
    C(c, 0, 0, 11, (t.body ?? BASE)); C(c, 0, 0, 7.5, t.dark);
    P(c, [[-9, -6], [6, -6], [10, 0], [6, 6], [-9, 6]], t.main);
    R(c, 6, -3, 30, 6, 3, (t.body ?? BASE)); /* barrel */
    R(c, 28, -4.5, 7, 9, 2, (t.body ?? BASE)); /* muzzle brake */
    C(c, 38, 0, 3.5, (t.core ?? GLOW), t.bright);
    C(c, -4, 0, 3, (t.core ?? GLOW), t.bright); /* turret core pip */
    L(c, -8, -8, -14, -16, t.main, 2.5); C(c, -14, -16, 2.2, t.bright, t.bright); /* antenna */
  },
  heavy(c, t) {
    C(c, 0, 0, 15, (t.body ?? BASE)); C(c, 0, 0, 11, t.dark);
    P(c, [[-12, -9], [9, -9], [13, 0], [9, 9], [-12, 9]], t.main);
    R(c, 9, -4.5, 34, 9, 4, (t.body ?? BASE)); /* main barrel */
    R(c, 36, -6.5, 8, 13, 2.5, (t.body ?? BASE)); /* muzzle brake */
    C(c, 46, 0, 4, (t.core ?? GLOW), t.bright);
    R(c, -2, -13, 16, 5, 2, (t.body ?? BASE)); /* coaxial stub */
    C(c, 15, -10.5, 2.4, (t.core ?? GLOW), t.bright);
    C(c, -3, 0, 5, (t.core ?? GLOW), t.bright); C(c, -3, 0, 2.2, (t.body ?? BASE), null);
  },
  missile(c, t) {
    R(c, -20, -12, 42, 24, 4, (t.body ?? BASE)); /* rack housing, tubes facing +x */
    P(c, [[-20, -12], [22, -12], [22, -6], [-20, -6]], t.main);
    for (const y of [-3, 5]) {
      R(c, -14, y, 34, 6.5, 3, t.dark); /* launch tube */
      P(c, [[20, y], [31, y + 3.2], [20, y + 6.5]], (t.core ?? GLOW)); /* missile tip */
      L(c, 14, y + 1, 14, y + 5.5, t.main, 2.5);
    }
    C(c, -15, 7, 3, CYAN, t.bright); /* targeting eye */
    L(c, -18, -12, -24, -20, t.main, 2.5); C(c, -24, -20, 2.2, t.bright, t.bright);
  },
  siege(c, t) {
    C(c, 0, 0, 17, (t.body ?? BASE)); C(c, 0, 0, 12, t.dark);
    P(c, [[-14, -10], [10, -10], [15, 0], [10, 10], [-14, 10]], t.main);
    L(c, 6, 0, 38, 0, (t.body ?? BASE), 14); /* mortar barrel, straight +x on the pivot */
    L(c, 6, 0, 38, 0, t.dark, 5);
    C(c, 40, 0, 6.5, (t.body ?? BASE)); C(c, 40, 0, 4, (t.core ?? GLOW), t.bright); /* muzzle ring + glow */
    C(c, -4, 0, 4.5, (t.core ?? GLOW), t.bright);
    P(c, [[-16, -14], [-6, -20], [-2, -12]], t.main); /* recoil fin */
    P(c, [[-16, 14], [-6, 20], [-2, 12]], t.main);
  },
  commander(c, t) {
    /* Upper gun housing centred on the pivot; crest fin + core ride with it. */
    P(c, [[-13, 10], [-10, -12], [2, -18], [14, -10], [15, 10], [6, 14], [-6, 14]], (t.body ?? BASE));
    P(c, [[-10, -12], [2, -18], [14, -10], [10, -4], [-6, -4]], t.main);
    P(c, [[-3, -18], [2, -30], [7, -18], [4, -10], [0, -10]], t.main); /* crest */
    C(c, 2, -31, 3.4, (t.core ?? GLOW), t.bright);
    R(c, 10, -5, 30, 7.5, 3, (t.body ?? BASE)); /* arm cannon */
    R(c, 34, -6.5, 7, 10.5, 2, (t.body ?? BASE));
    C(c, 43, -1.2, 3.6, (t.core ?? GLOW), t.bright);
    C(c, 0, 4, 6.5, (t.core ?? GLOW), t.bright); C(c, 0, 4, 2.8, (t.body ?? BASE), null); /* core */
    L(c, -11, 6, -17, 14, t.main, 3); /* shoulder strut */
  },
});

/* Hull pivot (where the turret centre sits) + merged pose angle per split kind. */
export const UNIT_TURRET_PIVOT: Partial<Record<UnitKind, { x: number; y: number; angle: number }>> = {
  tank: { x: -2, y: 0, angle: 0 },
  heavy: { x: -4, y: 0, angle: 0 },
  missile: { x: -2, y: -4, angle: -0.5 },
  siege: { x: -6, y: 0, angle: -0.27 },
  commander: { x: 0, y: -4, angle: 0 },
};

export const UNIT_HULL: Record<UnitKind, ModelPartDraw> = teamDraws({
  commander(c, t) {
    P(c, [[-24, 18], [-19, -8], [-8, -16], [10, -16], [20, -8], [24, 18], [10, 24], [-10, 24]], (t.body ?? BASE));
    P(c, [[-24, 18], [-19, -8], [-13, -8], [-14, 18]], t.main); /* side armour */
    P(c, [[24, 18], [20, -8], [14, -8], [15, 18]], t.main);
    P(c, [[-14, 12], [15, 12], [15, 19], [-14, 19]], t.dark); /* waist band */
    C(c, 0, -6, 8, INK); /* empty turret socket ring */
    c.beginPath(); c.arc(0, -6, 8, 0, 7); c.strokeStyle = t.main; c.lineWidth = 2.5; c.stroke();
    tread(c, -25, 19, 15, 9, t); tread(c, 10, 19, 15, 9, t); /* feet/tracks */
    C(c, -18, 6, 2.6, (t.core ?? GLOW), t.bright); C(c, 18, 6, 2.6, (t.core ?? GLOW), t.bright);
  },
  scout(c, t) { /* Dart Scout: needle dart, swept fins */
    P(c, [[30, 0], [4, -8], [-22, -20], [-14, -4], [-24, 0], [-14, 4], [-22, 20], [4, 8]], (t.body ?? BASE));
    P(c, [[30, 0], [8, -4], [-12, 0], [8, 4]], t.main);
    P(c, [[-14, -4], [-22, -20], [-8, -7]], t.dark);
    P(c, [[-14, 4], [-22, 20], [-8, 7]], t.dark);
    L(c, 18, 0, -10, 0, t.bright, 2);
    C(c, 6, 0, 4, CYAN, t.bright); C(c, -18, 0, 2.6, CYAN, t.bright); /* sensor + tail light */
  },
  raider(c, t) { /* Wasp Raider: twin swept wings, stinger gun */
    P(c, [[-4, -6], [-26, -26], [-10, -28], [8, -10]], t.main);
    P(c, [[-4, 6], [-26, 26], [-10, 28], [8, 10]], t.main);
    P(c, [[-8, -9], [-22, -23], [-12, -24], [2, -11]], t.dark);
    P(c, [[-8, 9], [-22, 23], [-12, 24], [2, 11]], t.dark);
    P(c, [[26, 0], [2, -9], [-20, -5], [-20, 5], [2, 9]], (t.body ?? BASE));
    P(c, [[14, -3], [-8, -3], [-8, 3], [14, 3]], t.main);
    L(c, 16, 0, 31, 0, (t.body ?? BASE), 4); C(c, 32, 0, 2.6, (t.core ?? GLOW), t.bright); /* stinger */
    C(c, -16, 0, 4, (t.core ?? GLOW), t.bright); C(c, 8, 0, 2.6, (t.core ?? GLOW), t.bright);
  },
  tank(c, t) { /* Striker Tank hull: twin tracks, wedge glacis, empty ring */
    tread(c, -26, -21, 52, 11, t); tread(c, -26, 10, 52, 11, t);
    P(c, [[-20, -12], [14, -12], [25, 0], [14, 12], [-20, 12]], (t.body ?? BASE));
    P(c, [[-20, -5], [17, -5], [21, 0], [17, 5], [-20, 5]], t.main);
    C(c, -2, 0, 10, INK);
    c.beginPath(); c.arc(-2, 0, 10, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    L(c, -18, -9, -10, -9, (t.core ?? GLOW), 2.5); L(c, -18, 9, -10, 9, (t.core ?? GLOW), 2.5); /* rear lights */
  },
  rocket(c, t) { /* Hail Rocket: triple tube bank on wheeled chassis */
    R(c, -24, -15, 44, 30, 5, (t.body ?? BASE));
    P(c, [[-24, -15], [20, -15], [20, -7], [-24, -7]], t.main);
    P(c, [[-24, 8], [20, 8], [20, 15], [-24, 15]], t.dark);
    for (const y of [-9.5, 0, 9.5]) {
      R(c, -6, y - 3.5, 34, 7, 3, (t.body ?? BASE));
      R(c, 22, y - 4.2, 6, 8.4, 2, t.dark); /* tube mouth */
      C(c, 29, y, 3.2, (t.core ?? GLOW), t.bright);
    }
    C(c, -17, 0, 5, CYAN, t.bright); /* guidance eye */
    tread(c, -23, 14, 15, 8, t); tread(c, 4, 14, 15, 8, t);
  },
  swarm(c, t) { /* Gnat Swarm: three darts in triangle formation */
    for (const [x, y, s] of [[15, 0, 1], [-13, -15, 0.82], [-13, 15, 0.82]]) {
      P(c, [[x + 16 * s, y], [x - 10 * s, y - 8 * s], [x - 6 * s, y], [x - 10 * s, y + 8 * s]], (t.body ?? BASE));
      P(c, [[x + 16 * s, y], [x, y - 3.5 * s], [x, y + 3.5 * s]], t.main);
      P(c, [[x - 6 * s, y - 3 * s], [x - 13 * s, y - 10 * s], [x - 4 * s, y - 1 * s]], t.dark);
      P(c, [[x - 6 * s, y + 3 * s], [x - 13 * s, y + 10 * s], [x - 4 * s, y + 1 * s]], t.dark);
      C(c, x + 2 * s, y, 2.6, (t.core ?? GLOW), t.bright);
    }
  },
  heavy(c, t) { /* Bastion Heavy hull: wide double tracks, slab sides */
    tread(c, -33, -27, 66, 14, t); tread(c, -33, 13, 66, 14, t);
    P(c, [[-27, -16], [20, -16], [33, 0], [20, 16], [-27, 16]], (t.body ?? BASE));
    P(c, [[-27, -7], [25, -7], [29, 0], [25, 7], [-27, 7]], t.main);
    P(c, [[-27, -16], [-12, -16], [-12, -10], [-24, -10]], t.dark); /* slab armour */
    P(c, [[-27, 16], [-12, 16], [-12, 10], [-24, 10]], t.dark);
    C(c, -4, 0, 13.5, INK);
    c.beginPath(); c.arc(-4, 0, 13.5, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 3; c.stroke();
    for (const y of [-11, 11]) C(c, 24, y, 2.6, (t.core ?? GLOW), t.bright); /* headlights */
  },
  artillery(c, t) { /* Longbow Artillery: braced tripod, long elevated barrel */
    P(c, [[-26, 22], [-6, -4], [8, 22]], (t.body ?? BASE)); /* rear brace legs */
    P(c, [[-26, -22], [-6, 4], [8, -22]], (t.body ?? BASE));
    L(c, -22, 18, 2, 18, t.dark, 3.5); L(c, -22, -18, 2, -18, t.dark, 3.5);
    C(c, -24, 22, 4.5, (t.body ?? BASE)); C(c, -24, -22, 4.5, (t.body ?? BASE)); /* brace feet */
    C(c, -4, 0, 12, (t.body ?? BASE)); C(c, -4, 0, 8, t.dark);
    P(c, [[-15, -6], [8, -6], [8, 6], [-15, 6]], t.main);
    L(c, 2, 0, 43, -15, (t.body ?? BASE), 7.5); /* barrel, elevated */
    L(c, 2, 0, 43, -15, t.main, 2.5);
    L(c, 30, -10.5, 36, -12.5, (t.body ?? BASE), 10); /* recoil sleeve */
    C(c, 44, -15.5, 4, (t.core ?? GLOW), t.bright);
    C(c, -8, 0, 3.4, (t.core ?? GLOW), t.bright);
  },
  builder(c, t) { /* Sapper Engineer: crane claw + sensor eye */
    R(c, -23, -17, 41, 34, 6, (t.body ?? BASE));
    P(c, [[-23, -17], [18, -17], [18, -8], [-23, -8]], t.main);
    P(c, [[-23, 9], [18, 9], [18, 17], [-23, 17]], t.dark);
    L(c, -18, 0, 12, 0, t.dark, 3); /* hull seam */
    L(c, 6, -10, 30, -27, (t.body ?? BASE), 6.5); /* crane arm */
    L(c, 6, -10, 30, -27, t.main, 2.5);
    L(c, 30, -27, 35, -13, (t.body ?? BASE), 5);
    P(c, [[28, -13], [41, -13], [34.5, -2]], (t.core ?? GLOW)); /* claw */
    C(c, -11, 3, 6, CYAN, t.bright); C(c, -11, 3, 2.6, (t.body ?? BASE), null); /* sensor eye */
    C(c, 8, 3, 3, (t.core ?? GLOW), t.bright);
    tread(c, -22, 16, 16, 9, t); tread(c, 2, 16, 16, 9, t);
  },
  airscout(c, t) { /* Zephyr Air Scout: rotor diamond */
    P(c, [[25, 0], [0, -21], [-25, 0], [0, 21]], (t.body ?? BASE));
    P(c, [[25, 0], [0, -8], [-16, 0], [0, 8]], t.main);
    P(c, [[0, -21], [7, -8], [-7, -8]], t.dark);
    P(c, [[0, 21], [7, 8], [-7, 8]], t.dark);
    L(c, -15, -15, 15, 15, t.bright, 2); L(c, 15, -15, -15, 15, t.bright, 2); /* rotor cross */
    C(c, 0, 0, 7.5, (t.body ?? BASE)); C(c, 0, 0, 4.2, CYAN, t.bright);
    C(c, 19, 0, 2.4, CYAN, t.bright); C(c, -19, 0, 2.4, (t.core ?? GLOW), t.bright);
  },
  missile(c, t) { /* Lancer Missile Rig hull: low chassis, empty rack mount */
    R(c, -27, -14, 49, 28, 5, (t.body ?? BASE));
    P(c, [[-27, 5], [22, 5], [22, 14], [-27, 14]], t.main);
    P(c, [[-27, -14], [22, -14], [22, -8], [-27, -8]], t.dark);
    R(c, -16, -7, 26, 11, 3, INK); /* rack socket */
    c.beginPath(); c.roundRect(-16, -7, 26, 11, 3);
    c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    C(c, 15, -2, 3.4, CYAN, t.bright); /* guidance eye */
    tread(c, -25, 13, 16, 9, t); tread(c, 5, 13, 16, 9, t);
  },
  siege(c, t) { /* Titan Mortar hull: widest tracks, armoured ring */
    tread(c, -35, -29, 70, 15, t); tread(c, -35, 14, 70, 15, t);
    P(c, [[-29, -18], [24, -18], [35, 0], [24, 18], [-29, 18]], (t.body ?? BASE));
    P(c, [[-29, -8], [27, -8], [31, 0], [27, 8], [-29, 8]], t.main);
    P(c, [[-29, -18], [-14, -18], [-14, -11], [-26, -11]], t.dark);
    P(c, [[-29, 18], [-14, 18], [-14, 11], [-26, 11]], t.dark);
    C(c, -6, 0, 15.5, INK);
    c.beginPath(); c.arc(-6, 0, 15.5, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 3; c.stroke();
    for (const y of [-13, 13]) C(c, 26, y, 2.8, (t.core ?? GLOW), t.bright);
  },
});

/* Merged units: split kinds compose hull + turret at the pivot/pose;
   every other kind is its hull body. Same (c, team) signature throughout. */
export const UNITS = {} as Record<UnitKind, ModelPartDraw>;
for (const k of Object.keys(UNIT_HULL) as UnitKind[]) {
  UNITS[k] = (c: Ctx, team: Team | TeamArt) => {
    const t = teamOf(team);
    teamShape(c, t, MODEL_HALF[k], false);
    UNIT_HULL[k](c, t);
    const turret = UNIT_TURRET[k];
    if (turret) {
      const p = UNIT_TURRET_PIVOT[k] as { x: number; y: number; angle: number };
      c.save(); c.translate(p.x, p.y); c.rotate(p.angle);
      turret(c, t); c.restore();
    }
  };
}

export const UNIT_META: [UnitKind, string, string][] = [
  ['commander', 'Commander', 'BUILDER · WAR MACHINE'],
  ['scout', 'Dart Scout', 'FAST RECON'],
  ['raider', 'Wasp Raider', 'FAST RAIDER'],
  ['tank', 'Striker Tank', 'LINE ARMOR'],
  ['rocket', 'Hail Rocket', 'SIEGE · LONG RANGE'],
  ['swarm', 'Gnat Swarm', 'CHEAP SWARM'],
  ['heavy', 'Bastion Heavy', 'ARMORED SIEGE'],
  ['artillery', 'Longbow Artillery', 'LONG-RANGE ARTILLERY'],
  ['builder', 'Sapper Engineer', 'FIELD BUILDER · RECLAIM'],
  ['airscout', 'Zephyr Air Scout', 'AIR SCOUT'],
  ['missile', 'Lancer Missile Rig', 'LONG-RANGE MISSILE'],
  ['siege', 'Titan Mortar', 'HEAVY SIEGE'],
];

/* ============================================================================
   BUILDINGS — 10. Merged draw in BLD; turret/pdd split into BLD_BASE
   (tower without gun) + BLD_GUN (gun alone, centred on its pivot, facing
   +x; the pdd fan is symmetric about +x so it can rotate to aim, and the
   merged pose rotates it upright). Generator has a boosted variant.
   ============================================================================ */
export const BLD_GUN: Partial<Record<BuildingKind, ModelPartDraw>> = teamDraws({
  turret(c, t) { /* Sentry gun: housing + one long barrel */
    C(c, 0, 0, 14, (t.body ?? BASE)); C(c, 0, 0, 8.5, t.dark);
    P(c, [[-11, -7], [7, -7], [11, 0], [7, 7], [-11, 7]], t.main);
    R(c, 7, -4, 33, 8, 3, (t.body ?? BASE));
    R(c, 33, -5.5, 7, 11, 2, (t.body ?? BASE)); /* muzzle brake */
    C(c, 42, 0, 4, (t.core ?? GLOW), t.bright);
    C(c, -3, 0, 3.4, (t.core ?? GLOW), t.bright);
    L(c, -9, -9, -15, -17, t.main, 2.5); C(c, -15, -17, 2.2, t.bright, t.bright);
  },
  pdd(c, t) { /* Pulse point-defence: dome + 5-barrel fan about +x */
    c.beginPath(); c.arc(0, 0, 16, -Math.PI / 2, Math.PI / 2); c.closePath();
    c.fillStyle = BASE; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.arc(0, 0, 11, -Math.PI / 2, Math.PI / 2); c.closePath();
    c.fillStyle = t.dark; c.fill();
    for (const a of [-0.85, -0.42, 0, 0.42, 0.85]) {
      L(c, Math.cos(a) * 9, Math.sin(a) * 9, Math.cos(a) * 27, Math.sin(a) * 27, (t.body ?? BASE), 4.5);
      C(c, Math.cos(a) * 28, Math.sin(a) * 28, 2.4, (t.core ?? GLOW), t.bright);
    }
    C(c, 2, 0, 4.5, (t.core ?? GLOW), t.bright); C(c, 2, 0, 2, (t.body ?? BASE), null);
  },
});

/* Gun pivot + merged pose angle per split building. */
export const BLD_GUN_PIVOT: Partial<Record<BuildingKind, { x: number; y: number; angle: number }>> = {
  turret: { x: 0, y: -14, angle: 0 },
  pdd: { x: 0, y: -6, angle: -Math.PI / 2 },
};

/* Generator, normal and boosted. Boosted = wider glow ring, longer
   radiators, bright core, orbiting charge pips — same three colours. */
function generatorDraw(c: Ctx, t: TeamArt, boosted: boolean): void {
  if (boosted) {
    c.save(); c.shadowColor = t.bright; c.shadowBlur = 16;
    c.beginPath(); c.arc(0, 0, 33, 0, 7); c.strokeStyle = t.main; c.lineWidth = 3; c.stroke();
    c.restore();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + 0.39;
      C(c, Math.cos(a) * 33, Math.sin(a) * 33, 3, (t.core ?? GLOW), t.bright); /* charge pips */
    }
  }
  for (let i = 0; i < 6; i++) { /* radiator fins */
    const a = i * Math.PI / 3, r1 = boosted ? 30 : 24, r2 = boosted ? 40 : 32;
    L(c, Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, t.main, boosted ? 6 : 5);
    if (boosted) C(c, Math.cos(a) * r2, Math.sin(a) * r2, 2.8, t.bright, t.bright);
  }
  C(c, 0, 0, 27, (t.body ?? BASE));
  C(c, 0, 0, 20, t.dark);
  c.beginPath(); c.arc(0, 0, 20, 0, 7); c.strokeStyle = t.main; c.lineWidth = 2.5; c.stroke();
  if (boosted) C(c, 0, 0, 13, t.main, t.bright);
  P(c, [[4, -16], [-8, 3], [-1, 3], [-4, 16], [9, -4], [2, -4]], (t.core ?? GLOW)); /* bolt */
  if (boosted) P(c, [[4, -16], [2, -4], [9, -4]], t.bright);
}
export function generatorBoosted(c: Ctx, team: Team | TeamArt): void { generatorDraw(c, teamOf(team), true); }
export function drawGeneratorVariant(c: Ctx, team: Team | TeamArt, boosted: boolean): void { generatorDraw(c, teamOf(team), !!boosted); }

export const BLD_BASE: Record<BuildingKind, ModelPartDraw> = teamDraws({
  extractor(c, t) { /* Mass Extractor: drill spire */
    P(c, [[-26, 24], [0, -29], [26, 24]], (t.body ?? BASE));
    P(c, [[-13, 2], [0, -29], [13, 2], [6, 2], [0, -15], [-6, 2]], t.main);
    L(c, -16, 12, 16, 12, t.dark, 3.5); /* cross brace */
    L(c, 0, -6, 0, 20, (t.body ?? BASE), 6); /* drill shaft */
    P(c, [[-6, 14], [6, 14], [0, 25]], (t.core ?? GLOW)); /* drill bit */
    C(c, 0, -24, 3.4, (t.core ?? GLOW), t.bright);
    R(c, -30, 22, 60, 8, 3, (t.body ?? BASE));
    C(c, -22, 26, 2.4, t.bright, t.bright); C(c, 22, 26, 2.4, t.bright, t.bright);
  },
  extractor2(c, t) { /* Deep Extractor: twin-shaft trapezoid */
    P(c, [[-31, 24], [-13, -31], [13, -31], [31, 24]], (t.body ?? BASE));
    P(c, [[-19, -2], [-9, -31], [9, -31], [19, -2], [9.5, -2], [5, -19], [-5, -19], [-9.5, -2]], t.main);
    L(c, -20, 12, 20, 12, t.dark, 3.5);
    L(c, -8, 0, -8, 20, (t.body ?? BASE), 5); L(c, 8, 0, 8, 20, (t.body ?? BASE), 5); /* twin shafts */
    P(c, [[-13, 15], [-3, 15], [-8, 25]], (t.core ?? GLOW));
    P(c, [[3, 15], [13, 15], [8, 25]], (t.core ?? GLOW));
    C(c, 0, 6, 5.5, (t.core ?? GLOW), t.bright); C(c, 0, 6, 2.4, (t.body ?? BASE), null);
    R(c, -35, 22, 70, 8, 3, (t.body ?? BASE));
    C(c, -27, 26, 2.4, t.bright, t.bright); C(c, 27, 26, 2.4, t.bright, t.bright);
  },
  generator(c, t) { generatorDraw(c, t, false); },
  energyStorage(c, t) { /* Energy Bank: cell tower */
    R(c, -20, -29, 40, 58, 9, (t.body ?? BASE));
    P(c, [[-20, -13], [20, -13], [20, 1], [-20, 1]], t.main);
    P(c, [[-20, 18], [20, 18], [20, 29], [-20, 29]], t.dark);
    for (const y of [-21, 8, 13]) L(c, -12, y, 12, y, CYAN, 3.5); /* charge bars */
    C(c, 0, -6, 4.5, (t.core ?? GLOW), t.bright);
    L(c, 0, -29, 0, -37, (t.body ?? BASE), 4); C(c, 0, -39, 3.4, CYAN, t.bright); /* terminal */
  },
  massStorage(c, t) { /* Mass Vault: gabled storehouse */
    P(c, [[-29, -10], [0, -31], [29, -10], [29, 27], [-29, 27]], (t.body ?? BASE));
    P(c, [[-29, -10], [0, -31], [29, -10], [17, -10], [0, -21], [-17, -10]], t.main);
    L(c, -29, -3, 29, -3, t.dark, 3.5); /* eave line */
    R(c, -13, -1, 26, 28, 3, t.dark); /* vault door */
    L(c, 0, -1, 0, 27, (t.body ?? BASE), 3);
    C(c, 0, 13, 6, (t.core ?? GLOW), t.bright); C(c, 0, 13, 2.6, (t.body ?? BASE), null); /* door core */
    C(c, 0, -26, 3, (t.core ?? GLOW), t.bright);
    R(c, -33, 25, 66, 7, 3, (t.body ?? BASE));
  },
  factory(c, t) { /* Land Factory: wide hall, build door, stack */
    R(c, -39, -24, 78, 51, 6, (t.body ?? BASE));
    P(c, [[-39, -24], [39, -24], [39, -13], [-39, -13]], t.main);
    P(c, [[-39, 18], [39, 18], [39, 27], [-39, 27]], t.dark);
    R(c, -17, -7, 34, 34, 3, INK); /* build door */
    P(c, [[-17, 27], [0, 3], [17, 27]], t.dark); /* unit silhouette inside */
    L(c, 0, 3, 0, 27, (t.body ?? BASE), 3);
    C(c, 0, -18.5, 4, (t.core ?? GLOW), t.bright);
    for (const x of [-30, 30]) { L(c, x, -8, x, 14, t.dark, 3.5); C(c, x, -10, 2.6, (t.core ?? GLOW), t.bright); }
    R(c, 24, -36, 10, 13, 2, (t.body ?? BASE)); /* exhaust stack */
    P(c, [[24, -36], [34, -36], [34, -31], [24, -31]], t.main);
    C(c, 29, -40, 3.5, (t.core ?? GLOW), t.bright);
  },
  radar(c, t) { /* Radar Array: dish on mast */
    P(c, [[-9, 28], [0, -8], [9, 28]], (t.body ?? BASE));
    L(c, -6, 16, 6, 16, t.dark, 3.5); L(c, -4, 4, 4, 4, t.dark, 3.5); /* mast braces */
    P(c, [[-9, 28], [9, 28], [6, 20], [-6, 20]], t.main);
    c.beginPath(); c.arc(7, -14, 24, -0.4, 2.2); /* dish */
    c.strokeStyle = t.main; c.lineWidth = 7; c.stroke();
    c.beginPath(); c.arc(7, -14, 24, -0.4, 2.2);
    c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
    c.beginPath(); c.arc(7, -14, 16, -0.2, 2.0);
    c.strokeStyle = t.dark; c.lineWidth = 3; c.stroke();
    L(c, 0, -8, 19, -25, (t.body ?? BASE), 4); /* feed arm */
    C(c, 21, -27, 4.5, (t.core ?? GLOW), t.bright); /* feed horn */
    C(c, 0, 10, 3.2, CYAN, t.bright);
    R(c, -23, 26, 46, 7, 3, (t.body ?? BASE));
  },
  repair(c, t) { /* Repair Bay: cross-marked dock */
    R(c, -31, -21, 62, 48, 7, (t.body ?? BASE));
    P(c, [[-31, -21], [31, -21], [31, -11], [-31, -11]], t.main);
    P(c, [[-31, 19], [31, 19], [31, 27], [-31, 27]], t.dark);
    P(c, [[-5, -3], [5, -3], [5, 5], [13, 5], [13, 15], [5, 15], [5, 23], [-5, 23], [-5, 15], [-13, 15], [-13, 5], [-5, 5]], (t.core ?? GLOW)); /* repair cross */
    for (const x of [-23, 23]) { L(c, x, -6, x, 14, t.dark, 3.5); C(c, x, 18, 3.4, t.bright, t.bright); }
    C(c, 0, -16, 3.4, (t.core ?? GLOW), t.bright);
  },
  turret(c, t) { /* Sentry Turret tower (gun split out in BLD_GUN.turret) */
    P(c, [[-24, 28], [-14, -12], [14, -12], [24, 28]], (t.body ?? BASE));
    P(c, [[-19, 7], [19, 7], [22, 19], [-22, 19]], t.main);
    P(c, [[-16, -12], [16, -12], [17, -4], [-17, -4]], t.dark); /* collar */
    C(c, 0, -14, 9, INK); /* gun socket */
    c.beginPath(); c.arc(0, -14, 9, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    L(c, -12, 0, -15, 24, t.dark, 3); L(c, 12, 0, 15, 24, t.dark, 3); /* buttresses */
    C(c, 0, 13, 3.2, (t.core ?? GLOW), t.bright);
    R(c, -29, 26, 58, 7, 3, (t.body ?? BASE));
  },
  pdd(c, t) { /* Pulse Point-Defence tower (gun split out in BLD_GUN.pdd) */
    P(c, [[-22, 28], [-16, -6], [16, -6], [22, 28]], (t.body ?? BASE));
    P(c, [[-18, 11], [18, 11], [20, 21], [-20, 21]], t.main);
    P(c, [[-17, -6], [17, -6], [18, 1], [-18, 1]], t.dark); /* collar */
    C(c, 0, -6, 8, INK); /* gun socket */
    c.beginPath(); c.arc(0, -6, 8, 0, 7); c.strokeStyle = t.dark; c.lineWidth = 2.5; c.stroke();
    L(c, -11, 4, -14, 24, t.dark, 3); L(c, 11, 4, 14, 24, t.dark, 3);
    C(c, 0, 16, 3.2, (t.core ?? GLOW), t.bright);
    R(c, -27, 26, 54, 7, 3, (t.body ?? BASE));
  },
});

/* Merged buildings: split kinds compose base + gun at the pivot/pose. */
export const BLD = {} as Record<BuildingKind, ModelPartDraw>;
for (const k of Object.keys(BLD_BASE) as BuildingKind[]) {
  BLD[k] = (c: Ctx, team: Team | TeamArt) => {
    const t = teamOf(team);
    teamShape(c, t, MODEL_HALF[k], true);
    BLD_BASE[k](c, t);
    const gun = BLD_GUN[k];
    if (gun) {
      const p = BLD_GUN_PIVOT[k] as { x: number; y: number; angle: number };
      c.save(); c.translate(p.x, p.y); c.rotate(p.angle);
      gun(c, t); c.restore();
    }
  };
}

export const BLD_META: [BuildingKind, string, string][] = [
  ['extractor', 'Mass Extractor', 'ECONOMY · MASS'],
  ['extractor2', 'Deep Extractor', 'TIER 2 · RICH MASS'],
  ['generator', 'Energy Generator', 'ECONOMY · ENERGY'],
  ['energyStorage', 'Energy Bank', 'STORAGE · ENERGY'],
  ['massStorage', 'Mass Vault', 'STORAGE · MASS'],
  ['factory', 'Land Factory', 'PRODUCTION'],
  ['radar', 'Radar Array', 'SENSOR'],
  ['repair', 'Repair Bay', 'SUPPORT · REPAIR'],
  ['turret', 'Sentry Turret', 'DEFENSE · LONG RANGE'],
  ['pdd', 'Pulse Point-Defence', 'DEFENSE · FAST FIRE'],
];

/* ============================================================================
   TEAM SHAPE LANGUAGE (Tael, Area 1 "The Sundered Vale") — colour-blind team
   read, drawn BEHIND the model at every tier (core shape never changes):
   Vale/player = smooth gold ground arc + pointed gold leaf, pointed roof;
   Gloam/enemy = broken ember spike ring + rear jagged spikes, broken roof.
   Big core first (model), one accent second (this marker + team band).
   ============================================================================ */
export function teamShape(c: Ctx, team: Team | TeamArt, halfExtent: number, building = false): void {
  const t = teamOf(team), s = halfExtent, enemy = t.id === 1;
  const trim = t.trim ?? GLOW, core = t.core ?? GLOW, fx = t.fx ?? t.main;
  if (building) { /* roof backdrop: pointed (Vale) vs broken/jagged (Gloam) */
    if (!enemy) {
      P(c, [[-s * 0.94, -s * 0.6], [0, -s * 1.14], [s * 0.94, -s * 0.6],
            [s * 0.7, -s * 0.6], [0, -s * 0.9], [-s * 0.7, -s * 0.6]], t.dark);
      L(c, -s * 0.94, -s * 0.6, 0, -s * 1.14, trim, 3.2);
      L(c, 0, -s * 1.14, s * 0.94, -s * 0.6, trim, 3.2);
      C(c, 0, -s * 1.14, 3, core, core);
    } else {
      P(c, [[-s * 0.94, -s * 0.52], [-s * 0.56, -s * 0.96], [-s * 0.3, -s * 0.66],
            [0, -s * 1.1], [s * 0.28, -s * 0.68], [s * 0.56, -s * 1.0], [s * 0.94, -s * 0.52],
            [s * 0.68, -s * 0.52], [s * 0.4, -s * 0.76], [s * 0.08, -s * 0.6],
            [-s * 0.22, -s * 0.78], [-s * 0.52, -s * 0.58], [-s * 0.68, -s * 0.52]], t.body ?? BASE);
      L(c, -s * 0.94, -s * 0.52, -s * 0.56, -s * 0.96, fx, 3);
      L(c, 0, -s * 1.1, s * 0.28, -s * 0.68, fx, 3);
      L(c, s * 0.56, -s * 1.0, s * 0.94, -s * 0.52, fx, 3);
      C(c, 0, -s * 1.1, 3, core, core);
    }
  }
  if (!enemy) { /* smooth gold ground arc + pointed leaf (rounded/pointed) */
    c.save(); c.shadowColor = core; c.shadowBlur = 8;
    c.beginPath(); c.ellipse(0, s * 0.6, s * 0.98, s * 0.34, 0, 0.15, Math.PI - 0.15);
    c.strokeStyle = trim; c.lineWidth = 3.4; c.lineCap = 'round'; c.stroke(); c.restore();
    P(c, [[s * 0.66, -s * 0.66], [s * 1.04, -s * 1.0], [s * 0.96, -s * 0.48]], trim);
    C(c, s * 0.84, -s * 0.72, 2.4, core, core);
  } else { /* broken ember spike ring + rear jagged spikes */
    for (let i = 0; i < 7; i++) {
      const a = 0.25 + i * (Math.PI - 0.5) / 6;
      const bx = Math.cos(a) * s * 0.92, by = s * 0.6 + Math.sin(a) * s * 0.3;
      const tx = Math.cos(a) * s * 1.14, ty = s * 0.6 + Math.sin(a) * s * 0.48;
      const px = -Math.sin(a) * s * 0.09, py = Math.cos(a) * s * 0.05;
      P(c, [[bx - px, by - py], [tx, ty], [bx + px, by + py]], fx);
    }
    for (const dy of [-0.42, 0, 0.42]) {
      P(c, [[-s * 0.82, dy * s - s * 0.13], [-s * 1.16, dy * s], [-s * 0.82, dy * s + s * 0.13]], fx);
    }
    C(c, -s * 0.9, -s * 0.62, 2.6, core, core);
  }
}

/* ============================================================================
   TIERS (Tael spec) — same silhouette family, core shape never changes:
   T1 plain · T2 trim band + one extra accent · T3 full trim + glow.
   Vale trim = gold; Gloam trim = char with ember core/fx glow.
   Overlay only, drawn AROUND the model (call before the model draw).
   s = half-extent. Split textures: overlay on hull/base only,
   turretTierPips on the turret/gun so nothing doubles when it rotates.
   ============================================================================ */
export function tierOverlay(c: Ctx, team: Team | TeamArt, tier: Tier, halfExtent: number): void {
  const t = teamOf(team), s = halfExtent;
  if (!tier || tier < 2) return;
  const trim = t.trim ?? GLOW, core = t.core ?? GLOW, fx = t.fx ?? t.main;
  if (tier === 3) { /* full trim + glow ring, crown, banner */
    c.save(); c.shadowColor = t.fxBright ?? t.bright; c.shadowBlur = 12;
    c.beginPath(); c.arc(0, 0, s * 0.92, 0, 7);
    c.strokeStyle = fx; c.lineWidth = 2.5; c.stroke(); c.restore();
    for (const dx of [-0.45, 0, 0.45]) {
      P(c, [[dx * s - 5, -s * 0.78], [dx * s, -s * 1.18], [dx * s + 5, -s * 0.78]], trim);
    }
    C(c, 0, -s * 1.18, 3.2, core, core);
    L(c, -s * 0.95, s * 0.55, -s * 0.95, -s * 0.85, t.body ?? BASE, 3.5);
    P(c, [[-s * 0.95, -s * 0.85], [-s * 0.95, -s * 0.35], [-s * 0.45, -s * 0.6]], t.main);
    L(c, -s * 0.95, -s * 0.85, -s * 0.45, -s * 0.6, trim, 2.4);
    C(c, -s * 0.95, -s * 0.88, 2.8, core, core);
  }
  /* T2+ trim band: top/bottom trim plates, rear chevron, accent pips. */
  P(c, [[-s * 0.7, -s * 0.98], [s * 0.35, -s * 0.98], [s * 0.7, -s * 0.72], [-s * 0.35, -s * 0.72]], trim);
  P(c, [[-s * 0.7, s * 0.98], [s * 0.35, s * 0.98], [s * 0.7, s * 0.72], [-s * 0.35, s * 0.72]], trim);
  L(c, -s * 0.7, -s * 0.98, s * 0.35, -s * 0.98, core, 2.2);
  L(c, -s * 0.7, s * 0.98, s * 0.35, s * 0.98, core, 2.2);
  P(c, [[-s * 0.85, -s * 0.28], [-s * 0.55, 0], [-s * 0.85, s * 0.28],
        [-s * 0.68, s * 0.28], [-s * 0.42, 0], [-s * 0.68, -s * 0.28]], t.main);
  C(c, s * 0.55, -s * 0.85, 3, core, core);
  C(c, s * 0.55, s * 0.85, 3, core, core);
  if (tier === 3) C(c, 0, 0, 4, core, core);
}

/* Split turret/gun marker: team shape pip at every tier (Vale smooth gold
   arc-dot, Gloam ember rear spike), T2 trim pips, T3 core pips + trim fin.
   Rotates cleanly with the part; no ring/banner. */
export function turretTierPips(c: Ctx, team: Team | TeamArt, tier: Tier): void {
  const t = teamOf(team);
  const trim = t.trim ?? GLOW, core = t.core ?? GLOW, fx = t.fx ?? t.main;
  if (t.id === 1) P(c, [[-11, -4], [-18, 0], [-11, 4]], fx);
  else { c.beginPath(); c.arc(-12, 0, 5, 0.6, Math.PI * 2 - 0.6);
         c.strokeStyle = trim; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
         C(c, -12, 0, 2, core, core); }
  if (!tier || tier < 2) return;
  const col = tier === 3 ? core : trim;
  C(c, -8, -11, 2.8, col, core); C(c, -8, 11, 2.8, col, core);
  if (tier === 3) P(c, [[-13, -5], [-19, 0], [-13, 5]], trim);
}


/* ============================================================================
   DISPATCHER + SIZES + COUNTS
   Half-extents match the drawn silhouettes; visual sizes mirror
   UNIT_VISUAL_SIZE / BUILDING_VISUAL_SIZE in textures.ts.
   ============================================================================ */
export const MODEL_HALF: Record<ModelKind, number> = {
  commander: 36, scout: 30, raider: 30, tank: 34, rocket: 32, swarm: 30,
  heavy: 40, artillery: 40, builder: 36, airscout: 26, missile: 36, siege: 40,
  extractor: 32, extractor2: 36, generator: 34, energyStorage: 30,
  massStorage: 32, factory: 40, radar: 34, repair: 32, turret: 36, pdd: 32,
};
export const UNIT_VISUAL_SIZE: Record<UnitKind, number> = {
  scout: 56, raider: 60, tank: 64, rocket: 64, heavy: 96, artillery: 86,
  builder: 60, airscout: 66, swarm: 44, missile: 74, siege: 108, commander: 104,
};
export const BUILDING_VISUAL_SIZE: Record<BuildingKind, number> = {
  extractor: 96, extractor2: 110, generator: 92, energyStorage: 86,
  massStorage: 88, factory: 156, radar: 100, repair: 92, turret: 88, pdd: 82,
};
export const UNIT_KINDS: UnitKind[] = UNIT_META.map((m) => m[0]);
export const BUILDING_KINDS: BuildingKind[] = BLD_META.map((m) => m[0]);
export const MODEL_KINDS: ModelKind[] = [...UNIT_KINDS, ...BUILDING_KINDS]; /* all 22 kinds */

/* Draw any of the 22 kinds (merged hull+turret / base+gun) with its tier
   look, centred at 0,0 facing +x. kind 'generatorBoosted' is accepted as an
   extra alias for the boosted generator (not one of the 22 roster kinds). */
export function drawModel(c: Ctx, kind: ModelKind | 'generatorBoosted', team: Team | TeamArt, tier: Tier = 1): void {
  const t = teamOf(team);
  tier = tier || 1;
  if (kind === 'generatorBoosted') {
    teamShape(c, t, MODEL_HALF.generator + 8, true);
    tierOverlay(c, t, tier, MODEL_HALF.generator + 8);
    generatorBoosted(c, t);
  } else if ((UNITS as Partial<Record<ModelKind, ModelPartDraw>>)[kind]) {
    tierOverlay(c, t, tier, MODEL_HALF[kind as ModelKind]);
    (UNITS as Partial<Record<ModelKind, ModelPartDraw>>)[kind]?.(c, t);
  } else if ((BLD as Partial<Record<ModelKind, ModelPartDraw>>)[kind]) {
    tierOverlay(c, t, tier, MODEL_HALF[kind as ModelKind]);
    (BLD as Partial<Record<ModelKind, ModelPartDraw>>)[kind]?.(c, t);
  } else {
    throw new Error('drawModel: unknown kind "' + kind + '"');
  }
  if (tier === 3) C(c, 0, 0, 3.4, (t.core ?? GLOW), t.bright); /* core pip on top */
}

/* Exact counts, computed from the tables above so they cannot drift.
   registeredTextures = per team x tier: 12 unit hull/merged + 5 unit
   turrets + 10 building base/merged + 2 building guns + 1 boosted
   generator = 30, x 2 teams x 3 tiers = 180. */
export const MODEL_COUNTS = {
  unitKinds: UNIT_KINDS.length,                 /* 12 */
  buildingKinds: BUILDING_KINDS.length,         /* 10 */
  totalKinds: MODEL_KINDS.length,               /* 22 */
  teams: 2,
  tiers: 3,
  mergedVariants: MODEL_KINDS.length * 2 * 3,   /* 132 = 22 x 2 x 3 */
  boostedGeneratorVariants: 2 * 3,              /* 6, extra alias kind */
  unitHullParts: Object.keys(UNIT_HULL).length, /* 12 (7 full bodies + 5 hulls) */
  unitTurretParts: Object.keys(UNIT_TURRET).length, /* 5 */
  buildingBaseParts: Object.keys(BLD_BASE).length,  /* 10 (8 full + 2 bases) */
  buildingGunParts: Object.keys(BLD_GUN).length,    /* 2 */
  generatorVariants: 2,                         /* normal + boosted */
  wardenLooks: WARDEN_LOOKS.length,             /* 3 */
  wardenVariants: WARDEN_LOOKS.length * 2 * 3,  /* 18 */
  wardenPortraitVariants: WARDEN_LOOKS.length * 2 * 3, /* 18 */
  texturesPerTeamTier: 12 + 5 + 10 + 2 + 1,     /* 30 */
  registeredTextures: 30 * 2 * 3,               /* 180 */
};

/* Convenience bundle for hosts that prefer one namespace object. */
export const MODELS = {
  WARDEN_LOOKS, warden, wardenPortrait,
  UNITS, UNIT_HULL, UNIT_TURRET, UNIT_TURRET_PIVOT, UNIT_META, UNIT_KINDS,
  BLD, BLD_BASE, BLD_GUN, BLD_GUN_PIVOT, BLD_META, BUILDING_KINDS,
  generatorBoosted, drawGeneratorVariant,
  teamShape, tierOverlay, turretTierPips, drawModel,
  MODEL_KINDS, MODEL_HALF, UNIT_VISUAL_SIZE, BUILDING_VISUAL_SIZE, MODEL_COUNTS,
};

/* ============================================================================
   REPO-NAMED EXPORTS — drop-in replacements for the draw functions in
   src/render/textures.ts (same names/signatures), plus the Warden.
   Hull/base exports exclude the rotating part, exactly as the repo splits
   them; merged art is UNITS / BLD / drawModel above.
   ============================================================================ */
export function drawScout(ctx: Ctx, team: Team): void { UNIT_HULL.scout(ctx, TEAM_ART[team]); }
export function drawRaider(ctx: Ctx, team: Team): void { UNIT_HULL.raider(ctx, TEAM_ART[team]); }
export function drawRocketUnit(ctx: Ctx, team: Team): void { UNIT_HULL.rocket(ctx, TEAM_ART[team]); }
export function drawSwarm(ctx: Ctx, team: Team): void { UNIT_HULL.swarm(ctx, TEAM_ART[team]); }
export function drawArtillery(ctx: Ctx, team: Team): void { UNIT_HULL.artillery(ctx, TEAM_ART[team]); }
export function drawBuilder(ctx: Ctx, team: Team): void { UNIT_HULL.builder(ctx, TEAM_ART[team]); }
export function drawAirscout(ctx: Ctx, team: Team): void { UNIT_HULL.airscout(ctx, TEAM_ART[team]); }
export function drawTankHull(ctx: Ctx, team: Team): void { UNIT_HULL.tank(ctx, TEAM_ART[team]); }
export function drawTankTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.tank?.(ctx, TEAM_ART[team]); }
export function drawHeavyHull(ctx: Ctx, team: Team): void { UNIT_HULL.heavy(ctx, TEAM_ART[team]); }
export function drawHeavyTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.heavy?.(ctx, TEAM_ART[team]); }
export function drawMissileHull(ctx: Ctx, team: Team): void { UNIT_HULL.missile(ctx, TEAM_ART[team]); }
export function drawMissileTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.missile?.(ctx, TEAM_ART[team]); }
export function drawSiegeHull(ctx: Ctx, team: Team): void { UNIT_HULL.siege(ctx, TEAM_ART[team]); }
export function drawSiegeTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.siege?.(ctx, TEAM_ART[team]); }
export function drawCommanderHull(ctx: Ctx, team: Team): void { UNIT_HULL.commander(ctx, TEAM_ART[team]); }
export function drawCommanderTurret(ctx: Ctx, team: Team): void { UNIT_TURRET.commander?.(ctx, TEAM_ART[team]); }
export function drawExtractor(ctx: Ctx, team: Team): void { BLD_BASE.extractor(ctx, TEAM_ART[team]); }
export function drawExtractor2(ctx: Ctx, team: Team): void { BLD_BASE.extractor2(ctx, TEAM_ART[team]); }
export function drawGenerator(ctx: Ctx, team: Team, boosted: boolean): void {
  drawGeneratorVariant(ctx, TEAM_ART[team], boosted);
}
export function drawEnergyStorage(ctx: Ctx, team: Team): void { BLD_BASE.energyStorage(ctx, TEAM_ART[team]); }
export function drawMassStorage(ctx: Ctx, team: Team): void { BLD_BASE.massStorage(ctx, TEAM_ART[team]); }
export function drawFactory(ctx: Ctx, team: Team): void { BLD_BASE.factory(ctx, TEAM_ART[team]); }
export function drawRadar(ctx: Ctx, team: Team): void { BLD_BASE.radar(ctx, TEAM_ART[team]); }
export function drawRepair(ctx: Ctx, team: Team): void { BLD_BASE.repair(ctx, TEAM_ART[team]); }
export function drawTurretBase(ctx: Ctx, team: Team): void { BLD_BASE.turret(ctx, TEAM_ART[team]); }
export function drawTurretGun(ctx: Ctx, team: Team): void { BLD_GUN.turret?.(ctx, TEAM_ART[team]); }
export function drawPddBase(ctx: Ctx, team: Team): void { BLD_BASE.pdd(ctx, TEAM_ART[team]); }
export function drawPddGun(ctx: Ctx, team: Team): void { BLD_GUN.pdd?.(ctx, TEAM_ART[team]); }
export function drawWarden(ctx: Ctx, look: WardenLook, team: Team, tier: Tier = 1): void {
  warden(ctx, look, TEAM_ART[team], tier);
}
export function drawWardenPortrait(ctx: Ctx, look: WardenLook, team: Team, tier: Tier = 1): void {
  wardenPortrait(ctx, look, TEAM_ART[team], tier);
}

/* ============================================================================
   TEXTURE REGISTRATION
   Registers, for every team (0|1) and tier (1|2|3):
     `${team}_${kind}_t${tier}`            hull (split kinds) / merged body
     `${team}_${kind}_turret_t${tier}`     unit turret / building gun part
     `${team}_generator_boosted_t${tier}`  boosted generator
   = 30 keys per team-tier, 180 total (MODEL_COUNTS.registeredTextures).
   Tier overlay rides on the hull/base texture; turret/gun textures get
   turretTierPips instead, so nothing doubles when the part rotates.
   Art is authored around MODEL_HALF extents; each texture is scaled so the
   full tier silhouette (crown at 1.18 x half, or the turret barrel reach)
   fits the repo visual size without clipping, hull and turret at the SAME
   scale so the parts stay registered. The host makeTexture(size, draw)
   must centre the origin (textures.ts makeTexture already does:
   scale + translate(size/2, size/2)) and return whatever the bank stores
   (SpriteTexture in the repo). Returns the number of textures registered.
   Warden textures are NOT registered: no size/hook exists in the repo yet
   (briefing/HUD/Commander-skin decision is Joseph's) — drawWarden /
   drawWardenPortrait are ready to register once that lands.
   ============================================================================ */
export type MakeTexture<T = unknown> = (size: number, draw: (ctx: Ctx) => void) => T;

/* Furthest reach of each rotating part from its pivot (barrel/tip extent),
   so turret textures scale identically to their hull and never clip. */
const PART_REACH: Partial<Record<ModelKind, number>> = {
  tank: 42, heavy: 50, missile: 32, siege: 47, commander: 47, turret: 46, pdd: 31,
};

export function registerModelTextures<T>(
  bank: Record<string, T>,
  makeTexture: MakeTexture<T>,
): number {
  let registered = 0;
  const put = (key: string, size: number, scale: number, draw: (ctx: Ctx) => void): void => {
    bank[key] = makeTexture(size, (ctx) => { ctx.scale(scale, scale); draw(ctx); });
    registered++;
  };
  for (const team of [0, 1] as Team[]) {
    const t = TEAM_ART[team];
    for (const tier of [1, 2, 3] as Tier[]) {
      for (const kind of UNIT_KINDS) {
        const size = UNIT_VISUAL_SIZE[kind];
        const scale = (size / 2) / Math.max(1.18 * MODEL_HALF[kind], PART_REACH[kind] ?? 0);
        put(`${team}_${kind}_t${tier}`, size, scale, (ctx) => {
          teamShape(ctx, t, MODEL_HALF[kind], false);
          tierOverlay(ctx, t, tier, MODEL_HALF[kind]);
          UNIT_HULL[kind](ctx, t);
          if (tier === 3) C(ctx, 0, 0, 3.4, (t.core ?? GLOW), t.bright);
        });
        const turret = UNIT_TURRET[kind];
        if (turret) {
          put(`${team}_${kind}_turret_t${tier}`, size, scale, (ctx) => {
            turret(ctx, t);
            turretTierPips(ctx, t, tier);
          });
        }
      }
      for (const kind of BUILDING_KINDS) {
        const size = BUILDING_VISUAL_SIZE[kind];
        const scale = (size / 2) / Math.max(1.18 * MODEL_HALF[kind], PART_REACH[kind] ?? 0);
        put(`${team}_${kind}_t${tier}`, size, scale, (ctx) => {
          teamShape(ctx, t, MODEL_HALF[kind], true);
          tierOverlay(ctx, t, tier, MODEL_HALF[kind]);
          BLD_BASE[kind](ctx, t);
          if (tier === 3) C(ctx, 0, 0, 3.4, (t.core ?? GLOW), t.bright);
        });
        const gun = BLD_GUN[kind];
        if (gun) {
          put(`${team}_${kind}_turret_t${tier}`, size, scale, (ctx) => {
            gun(ctx, t);
            turretTierPips(ctx, t, tier);
          });
        }
      }
      const genSize = BUILDING_VISUAL_SIZE.generator;
      const genScale = (genSize / 2) / (1.18 * (MODEL_HALF.generator + 8));
      put(`${team}_generator_boosted_t${tier}`, genSize, genScale, (ctx) => {
        teamShape(ctx, t, MODEL_HALF.generator + 8, true);
        tierOverlay(ctx, t, tier, MODEL_HALF.generator + 8);
        generatorBoosted(ctx, t);
        if (tier === 3) C(ctx, 0, 0, 3.4, (t.core ?? GLOW), t.bright);
      });
    }
  }
  return registered;
}


/* ============================================================================
   SUNDERFRONT — FULL ARTWORK PASS, PART B: PROJECTILES + EFFECTS + OVERLAY + NODES
   TypeScript twin of fx.js (identical drawing code, typed signatures).
   Bogey, artwork only. Code-drawn, no image files, no generated images.
   Nothing here is posted/deployed; fragment for Joseph's review / integration.

   HOST CONTRACT: same as fx.js — the host provides BASE/INK/GLOW/CYAN, TEAM and
   helpers P/R/C/L (declared below; in the repo these map to textures.ts
   fillPoly/fillRR/circle/line + the P / TEAM_ART palettes). Every draw fn takes
   a CanvasRenderingContext2D and the team object (TEAM[0]/TEAM[1]) as `tm`.
   `time` = continuous seconds; `k` = one-shot progress 0..1 (clamped).
   All randomness is seeded (fxRng); same seed + same time = same frame.

   CANVAS vs PIXI GRAPHICS — chosen split:
   - Texture-bakeable sprites (drawMassNode, drawVentNode, drawShadow, and the
     static frame of any effect) stay Canvas 2D: bake once via textures.ts
     makeTexture(NODE_SIZES.mass/massRich/vent) / makeShadowTexture, exactly
     like the current node/shadow textures.
   - Per-frame effects (projectiles, muzzles, impacts, event FX, beams, overlay)
     are written against Canvas 2D for preview parity with fx.js, but every
     primitive used has a 1:1 Pixi Graphics equivalent already used in
     renderer.ts: arc/ellipse/circle + stroke({width,color,alpha,cap}),
     poly([...]).fill({color,alpha}), moveTo/lineTo chains, roundRect.
     Port = swap ctx calls for Graphics calls on the same layer the repo uses
     today (groundGfx / fxGfx / overlayGfx / decalsGfx — see fx-notes.md for
     the per-function layer map) and convert hex strings to 0x numbers
     (TEAM_COLORS / TEAM_BRIGHT_NUM). Alpha handling (globalAlpha) becomes the
     alpha field of each fill/stroke. shadowBlur glows become a translucent
     disc under the shape (fxGlowDisc already does that without shadowBlur).
   ============================================================================ */

export type MarkerMode = 'move' | 'attack' | 'rally';
export type OrderMode = 'move' | 'attackMove' | 'attack' | 'reclaim' | 'rally';
export type RangeKind = 'radar' | 'repair' | 'build';
export type NodeKind = 'mass' | 'vent';

/* BASE/INK/GLOW/CYAN/TEAM/P/R/C/L defined in Part A above. */
void TEAM; // host parity; draw fns receive the team object as `tm`

/* ---- local palette: the single semantic accents (repo colours, kept) ---- */
const FX_AMBER = VALE.valeGold;      // Mass / reclaim / shell = Vale gold (magic)
const FX_AMBER_HOT = VALE.emberOrange; // shell core / exhaust = ember orange (corruption)
const FX_RED = VALE.danger;          // danger / enemy commander / low HP
const FX_GREEN = VALE.confirm;       // repair / confirm
const FX_CYAN = VALE.wardCyan;       // ward domes / vent / radar sensor
const FX_WHITE = VALE.textCream;     // hot core = text cream
const FX_SMOKE = VALE.ash;           // puffs = ash
const FX_EMBER_RED = VALE.emberRed;  // Gloam embers
const FX_VIOLET = VALE.gloamViolet;  // enemy elites only, sparingly
const FX_TAU = Math.PI * 2;

/* ---- small deterministic helpers ---- */
function fxClamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
function fxEaseOut(k: number): number { k = fxClamp01(k); return 1 - (1 - k) * (1 - k); }
function fxRng(seed: number): () => number { // LCG, same family as sample rng(); deterministic per seed
  let s = (Math.floor(Math.abs(seed || 1)) % 2147483647) || 1;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
function fxDisc(c: Ctx, x: number, y: number, r: number, col: string, alpha?: number): void {
  if (r <= 0) return;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.beginPath(); c.arc(x, y, r, 0, FX_TAU); c.fillStyle = col; c.fill(); c.restore();
}
function fxRing(c: Ctx, x: number, y: number, r: number, col: string, w: number, alpha?: number): void {
  if (r <= 0) return;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.beginPath(); c.arc(x, y, r, 0, FX_TAU);
  c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.restore();
}
function fxArc(c: Ctx, x: number, y: number, r: number, a0: number, a1: number, col: string, w: number, alpha?: number): void {
  if (r <= 0) return;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha; c.lineCap = 'round';
  c.beginPath(); c.arc(x, y, r, a0, a1);
  c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.restore();
}
function fxLineA(c: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, w: number, alpha?: number): void { // L() with alpha
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha; L(c, x1, y1, x2, y2, col, w); c.restore();
}
function fxDiamond(c: Ctx, x: number, y: number, d: number, fill: string, alpha?: number): void {
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
  P(c, [[x, y - d], [x + d, y], [x, y + d], [x - d, y]], fill, INK, 1.6); c.restore();
}
function fxDashedLine(c: Ctx, x1: number, y1: number, x2: number, y2: number, col: string, w: number, alpha: number, dash: number, gap: number, phase?: number): void {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len, uy = dy / len, step = dash + gap;
  let d = -((phase || 0) % step);
  c.save(); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath();
  while (d < len) {
    const a = Math.max(0, d), b = Math.min(len, d + dash);
    if (b > a) { c.moveTo(x1 + ux * a, y1 + uy * a); c.lineTo(x1 + ux * b, y1 + uy * b); }
    d += step;
  }
  c.stroke(); c.restore();
}
function fxDashedCircle(c: Ctx, x: number, y: number, r: number, col: string, w: number, alpha: number, dashes: number, phase?: number): void {
  const step = FX_TAU / dashes;
  c.save(); c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < dashes; i++) {
    const a0 = (phase || 0) + i * step;
    c.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r);
    c.arc(x, y, r, a0, a0 + step * 0.56);
  }
  c.stroke(); c.restore();
}
function fxGlowDisc(c: Ctx, x: number, y: number, r: number, col: string, alpha?: number): void { // soft radial glow, texture-bakeable
  if (r <= 0) return;
  const g = c.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.save(); c.globalAlpha = alpha == null ? 0.5 : alpha;
  c.beginPath(); c.arc(x, y, r, 0, FX_TAU); c.fillStyle = g; c.fill(); c.restore();
}

/* ============================================================================
   1 · PROJECTILES  (defs.ts: projectile 'tracer' | 'rocket' | 'shell';
       types.ts Projectile kind is 'rocket'|'shell' — tracer is instant-hit,
       drawn from the 'tracer' sim event, life 0.09s / heavy 0.14s.
       Rocket big variant: renderer p.damage >= 70 — Lancer Missile Rig 88 is
       big, Hail Rocket 48 is not. Shells: Heavy 80 / Artillery 155 / Siege 175.)
   ============================================================================ */

/* Tracer: instant beam. k = progress over its 0.09/0.14s life.
   Full-length team halo + white-hot core (repo), plus a bright head segment
   that races muzzle->target in the first half so direction reads at phone size. */
export function projTracer(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, k: number, heavy?: boolean): void {
  const fade = 1 - fxClamp01(k), w = heavy ? 3.4 : 1.9;
  fxLineA(c, x1, y1, x2, y2, (tm.fx ?? tm.main), w + 3.4, fade * 0.22);
  fxLineA(c, x1, y1, x2, y2, '#ffd97a', w, fade * 0.92);
  const head = fxClamp01(k * 2.2), tail = Math.max(0, head - 0.28);
  fxLineA(c, x1 + (x2 - x1) * tail, y1 + (y2 - y1) * tail,
             x1 + (x2 - x1) * head, y1 + (y2 - y1) * head, FX_WHITE, w + 1.6, fade);
  fxDisc(c, x1, y1, (heavy ? 5.4 : 3.4) * (0.4 + 0.6 * fade), FX_WHITE, fade * 0.78);
  fxDisc(c, x2, y2, (heavy ? 4 : 2.6) * (0.4 + 0.6 * fade), (tm.core ?? GLOW), fade * 0.85);
}
export function fxTracer(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, k: number, heavy?: boolean): void { projTracer(c, x1, y1, x2, y2, tm, k, heavy); }

/* Rocket in flight, centred at (x,y) heading `angle`. Dark-base dart body,
   team band, glowing nose; exhaust = amber cone + white-hot core + flicker.
   big (damage>=70): longer/wider body, twin fins, bigger exhaust + glow.
   Smoke puffs behind it are fxPuffs() spawned by the renderer (repo: every
   0.035s) — this fn draws the body + exhaust flame only. */
export function projRocket(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, time: number, big?: boolean): void {
  const s = big ? 1.45 : 1;
  c.save(); c.translate(x, y); c.rotate(angle);
  const flick = 0.85 + 0.3 * Math.sin(time * 47 + x * 0.1);
  // exhaust flame (behind body, -x)
  c.save(); c.globalAlpha = 0.38;
  P(c, [[-4 * s, -3.4 * s], [-21 * s * flick, 0], [-4 * s, 3.4 * s]], FX_AMBER_HOT, null);
  c.restore();
  c.save(); c.globalAlpha = 0.92;
  P(c, [[-3 * s, -1.8 * s], [-12 * s * flick, 0], [-3 * s, 1.8 * s]], '#ffd97a', null);
  c.restore();
  // fins (big = twin swept fins, reads as "heavy missile" by shape alone)
  P(c, [[-8 * s, -2 * s], [-13 * s, -(big ? 8 : 5.5) * s], [-5 * s, -4.5 * s]], tm.dark);
  P(c, [[-8 * s, 2 * s], [-13 * s, (big ? 8 : 5.5) * s], [-5 * s, 4.5 * s]], tm.dark);
  if (big) { // second fin pair, team colour
    P(c, [[-2 * s, -3 * s], [-6 * s, -8.5 * s], [1 * s, -4.5 * s]], tm.main);
    P(c, [[-2 * s, 3 * s], [-6 * s, 8.5 * s], [1 * s, 4.5 * s]], tm.main);
  }
  // body: dark base dart + team band + glowing nose (repo white body -> base+band)
  P(c, [[11 * s, 0], [2 * s, -3.6 * s], [-8 * s, -3.6 * s], [-8 * s, 3.6 * s], [2 * s, 3.6 * s]], (tm.body ?? BASE));
  P(c, [[4 * s, -3.6 * s], [-3 * s, -3.6 * s], [-3 * s, 3.6 * s], [4 * s, 3.6 * s]], tm.main, null);
  P(c, [[11 * s, 0], [4 * s, -3.6 * s], [4 * s, 3.6 * s]], '#f2ead8');
  fxGlowDisc(c, 11 * s, 0, (big ? 13 : 9), tm.bright, 0.35);
  C(c, 8.5 * s, 0, big ? 2.8 : 2.2, FX_WHITE, tm.bright);
  c.restore();
}

/* Shell in flight. (x,y) = GROUND position; k = age/duration 0..1 (repo arc:
   lift = sin(k*pi) * max(12, duration*38) — pass that height as liftH, or the
   default 34). Draws ground shadow (shrinks at apex), gold/ember trail, glowing
   shell with dark casing band. big = splash>=100 (Siege) vs Heavy/Artillery. */
export function projShell(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, big?: boolean, liftH?: number): void {
  const t = fxClamp01(k), lift = Math.sin(t * Math.PI) * (liftH == null ? 34 : liftH);
  const ux = Math.cos(angle), uy = Math.sin(angle), s = big ? 1.35 : 1;
  // ground shadow: smallest/darkest read of height at apex (repo ellipse)
  c.save(); c.globalAlpha = 0.34;
  c.beginPath();
  c.ellipse(x + 2, y + 3, (4.5 - 1.5 * Math.sin(t * Math.PI)) * s,
            (3 - Math.sin(t * Math.PI)) * s, 0, 0, FX_TAU);
  c.fillStyle = '#2a1f1c'; c.fill(); c.restore();
  // trail, lagging the arc
  fxLineA(c, x - ux * 24 * s, y - uy * 24 * s - lift * 0.8, x, y - lift, (tm.fx ?? tm.main), 4 * s, 0.3);
  fxLineA(c, x - ux * 12 * s, y - uy * 12 * s - lift * 0.92, x, y - lift, (tm.core ?? GLOW), 2 * s, 0.8);
  // shell body: amber glow, hot core, dark band so it is not just a dot
  fxGlowDisc(c, x, y - lift, 15 * s, FX_AMBER_HOT, 0.45);
  C(c, x, y - lift, 4.2 * s, (tm.core ?? GLOW), FX_AMBER);
  c.save(); c.translate(x, y - lift); c.rotate(angle);
  P(c, [[-1.5 * s, -4 * s], [1.5 * s, -4 * s], [1.5 * s, 4 * s], [-1.5 * s, 4 * s]], (tm.body ?? BASE), null);
  c.restore();
  fxDisc(c, x - ux * s, y - lift - uy * s, 2 * s, FX_WHITE, 1);
  if (big) fxRing(c, x, y - lift, 8.5 * s, tm.main, 1.8, 0.55); // team halo = siege shell
}

/* ---- Muzzles: one per projectile kind (+ generic fxMuzzle). k = 0..1 over
        repo life 0.075s, heavy 0.11s. `angle` = firing direction. ---- */
export function fxMuzzle(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, heavy?: boolean): void { // generic star flash (repo 'muzzle' fx)
  const fade = 1 - fxClamp01(k), r = heavy ? 15 : 9;
  fxDisc(c, x, y, r * (0.55 + 0.45 * fade), tm.main, fade * 0.4);
  fxDisc(c, x, y, r * 0.5 * fade + 2.2, '#ffd97a', fade * 0.95);
  for (let i = 0; i < 4; i++) { // 4-point star, one spike along the barrel
    const a = angle + i * Math.PI / 2 + 0.5;
    fxLineA(c, x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35,
               x + Math.cos(a) * r * (0.7 + 0.55 * (1 - fade)),
               y + Math.sin(a) * r * (0.7 + 0.55 * (1 - fade)),
               tm.bright, heavy ? 3 : 2, fade * 0.9);
  }
  if (heavy) fxRing(c, x, y, r * 1.2, tm.main, 2, fade * 0.6);
}
export function muzzleTracer(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, heavy?: boolean): void { fxMuzzle(c, x, y, angle, tm, k, heavy); }

export function muzzleRocket(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, big?: boolean): void { // launch: backblast cone + smoke ring
  const fade = 1 - fxClamp01(k), s = big ? 1.45 : 1;
  c.save(); c.translate(x, y); c.rotate(angle);
  c.save(); c.globalAlpha = fade * 0.5; // backblast cone behind the tube
  P(c, [[-2 * s, -4 * s], [-(26 + 18 * (1 - fade)) * s, 0], [-2 * s, 4 * s]], FX_AMBER_HOT, null);
  c.restore();
  c.save(); c.globalAlpha = fade * 0.9;
  P(c, [[-2 * s, -2 * s], [-15 * s, 0], [-2 * s, 2 * s]], '#ffd97a', null);
  c.restore();
  fxDisc(c, 3 * s, 0, 6 * s * fade + 2, FX_WHITE, fade * 0.9); // ignition flash at tube mouth
  c.restore();
  fxRing(c, x, y, (8 + 20 * fxEaseOut(k)) * s, FX_SMOKE, 3.5 * s, fade * 0.45); // smoke ring
  fxRing(c, x, y, (5 + 12 * fxEaseOut(k)) * s, tm.main, 2, fade * 0.6);
}

export function muzzleShell(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, k: number, big?: boolean): void { // cannon: big flash + shock ring + debris
  const fade = 1 - fxClamp01(k), s = big ? 1.4 : 1.1;
  fxMuzzle(c, x, y, angle, tm, k, true);
  fxRing(c, x, y, (10 + 26 * fxEaseOut(k)) * s, tm.bright, 2.6, fade * 0.55);
  const rng = fxRng(17 + Math.round(x + y));
  for (let i = 0; i < 6; i++) { // ejecta sparks, biased along barrel
    const a = angle + (rng() - 0.5) * 1.1, d = (12 + rng() * 20) * fxEaseOut(k) * s;
    fxDisc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 1.8, i % 2 ? (tm.core ?? GLOW) : tm.bright, fade);
  }
}

/* ---- Impacts: one per projectile kind. k = 0..1 over impact life. ---- */
export function impactTracer(c: Ctx, x: number, y: number, tm: TeamArt, k: number, heavy?: boolean, seed?: number): void { // spark burst (repo tracer particles)
  const fade = 1 - fxClamp01(k), rng = fxRng(seed == null ? 41 : seed);
  fxDisc(c, x, y, (heavy ? 7 : 4.5) * (0.4 + 0.6 * fade), (tm.core ?? GLOW), fade * 0.85);
  const n = heavy ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const a = rng() * FX_TAU, d = (6 + rng() * (heavy ? 22 : 13)) * fxEaseOut(k);
    fxLineA(c, x + Math.cos(a) * d * 0.4, y + Math.sin(a) * d * 0.4,
               x + Math.cos(a) * d, y + Math.sin(a) * d,
               i % 2 ? FX_WHITE : (tm.core ?? GLOW), 1.8, fade);
  }
  fxRing(c, x, y, 3 + 9 * fxEaseOut(k), tm.main, 1.8, fade * 0.5);
}
export function impactRocket(c: Ctx, x: number, y: number, tm: TeamArt, k: number, big?: boolean, seed?: number): void { // repo rocket hit: explosion r=25, not big
  fxExplosion(c, x, y, big ? 34 : 25, tm, k, big, seed);
}
export function impactShell(c: Ctx, x: number, y: number, radius: number, tm: TeamArt, k: number, big?: boolean, seed?: number): void { // repo shell: radius=splash, big if >=100
  fxExplosion(c, x, y, radius, tm, k, big, seed);
  // lingering scorch ring inside the splash radius (decal itself: scorchDecal)
  fxRing(c, x, y, radius * 0.55, INK, 5, (1 - fxClamp01(k)) * 0.35);
}

/* ============================================================================
   2 · SIGNATURE EFFECTS (Joseph's duty list: summon circles, ward domes,
       embers, trails) — carried from sample 01, same look, fragment form.
   ============================================================================ */
export function fxSummon(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number): void {
  c.save(); c.translate(x, y); c.scale(1, 0.42); // ground ellipse
  c.save(); c.shadowColor = (tm.fxBright ?? tm.bright); c.shadowBlur = 12;
  c.beginPath(); c.arc(0, 0, r, 0, FX_TAU); c.strokeStyle = (tm.fx ?? tm.main); c.lineWidth = 3.5; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.72, 0, FX_TAU); c.strokeStyle = (tm.fxBright ?? tm.bright); c.lineWidth = 2; c.stroke();
  c.restore();
  for (let i = 0; i < 8; i++) { // rotating rune ticks
    const a = time * 1.4 + i * Math.PI / 4;
    L(c, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82,
         Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, (tm.fxBright ?? tm.bright), 3.5);
  }
  for (let i = 0; i < 3; i++) { // counter-rotating inner triangle glyph
    const a = -time * 0.9 + i * 2.1;
    L(c, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55,
         Math.cos(a + 2.1) * r * 0.55, Math.sin(a + 2.1) * r * 0.55, (tm.fx ?? tm.main), 2);
  }
  c.restore();
  const pulse = 0.75 + 0.25 * Math.sin(time * 3); // rising core glow
  fxGlowDisc(c, x, y, r * 0.85 * pulse, (tm.fxBright ?? tm.bright), 0.55);
  for (let i = 0; i < 6; i++) { // motes spiralling up
    const ph = (time * 0.55 + i / 6) % 1;
    fxDisc(c, x + Math.cos(ph * 9 + i) * r * 0.5 * (1 - ph), y - ph * r * 1.15,
           2.6 * (1 - ph) + 0.8, (tm.fxBright ?? tm.bright), 0.9);
  }
}

export function fxDome(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number): void { // ward dome over a building/unit
  const a = 0.16 + 0.06 * Math.sin(time * 2.2);
  c.save(); c.globalAlpha = a;
  c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.closePath();
  c.fillStyle = FX_CYAN; c.fill(); c.restore();
  c.save(); c.shadowColor = FX_CYAN; c.shadowBlur = 10;
  c.beginPath(); c.arc(x, y, r, Math.PI, 0);
  c.strokeStyle = FX_CYAN; c.lineWidth = 3; c.stroke(); c.restore();
  for (const f of [0.45, 0.75]) { // latitude rings
    c.save(); c.globalAlpha = 0.55;
    c.beginPath(); c.ellipse(x, y, r * f, r * f * 0.42, 0, Math.PI, 0);
    c.strokeStyle = FX_CYAN; c.lineWidth = 1.6; c.stroke(); c.restore();
  }
  for (let i = 0; i < 7; i++) { // rim runes
    const an = Math.PI + i * Math.PI / 6;
    fxDisc(c, x + Math.cos(an) * r, y + Math.sin(an) * r, 2.6, tm.core ?? GLOW, 0.95);
  }
  c.save(); c.beginPath(); c.ellipse(x, y, r, r * 0.3, 0, 0, FX_TAU);
  c.strokeStyle = FX_CYAN; c.lineWidth = 2.5; c.stroke(); c.restore();
}

export function fxEmbers(c: Ctx, x: number, y: number, w: number, h: number, tm: TeamArt, time: number, seed?: number): void { // rising sparks in a box
  void tm;
  const rng = fxRng(seed == null ? 31 : seed);
  for (let i = 0; i < 26; i++) {
    const bx = rng(), sp = 0.12 + rng() * 0.25, ph = rng(), sz = 1.4 + rng() * 2.2;
    const u = (time * sp + ph) % 1;
    const yy = y + h - u * h, xx = x + bx * w + Math.sin(time * 2 + i) * 7;
    const fade = Math.max(0, 1 - Math.abs(u - 0.5) * 1.6);
    fxDisc(c, xx + u * 12, yy, sz, i % 3 === 0 ? FX_SMOKE : i % 3 === 1 ? FX_AMBER_HOT : FX_EMBER_RED, fade);
  }
}

/* Trail/wake behind a moving unit: fading team-colour discs trailing opposite
   `angle`. (Sample drew the raider too; here wake only — host draws the unit.) */
export function fxTrail(c: Ctx, x: number, y: number, angle: number, tm: TeamArt, time: number, len?: number): void {
  const n = 9, step = (len == null ? 117 : len) / n;
  const ux = Math.cos(angle), uy = Math.sin(angle), px = -uy, py = ux;
  for (let i = n; i >= 1; i--) {
    const sway = Math.sin(time * 6 - i * 0.7) * 3;
    fxDisc(c, x - ux * i * step + px * sway, y - uy * i * step + py * sway,
           4 + i * 0.9, (tm.fx ?? tm.main), 0.05 + 0.045 * (n + 1 - i));
  }
  fxGlowDisc(c, x, y, 16, (tm.fxBright ?? tm.bright), 0.3);
}

/* ============================================================================
   3 · EVENT FX (renderer Fx union: muzzle / ping / tracer / explosion / marker,
       plus Particle + Puff systems). Lives: muzzle .075/.11, ping 2.1,
       tracer .09/.14, explosion .4/.62, marker .68 seconds.
   ============================================================================ */

/* Under-attack ping: 3 expanding red rings + pulsing diamond (repo). k over 2.1s. */
export function fxPing(c: Ctx, x: number, y: number, tm: TeamArt, k: number, time?: number): void {
  void tm;
  const p = fxClamp01(k), end = 1 - p, t = p * 2.1;
  for (let i = 0; i < 3; i++) {
    const lt = (t - i * 0.42) / 0.85;
    if (lt <= 0 || lt >= 1) continue;
    fxRing(c, x, y, 22 + lt * 95, FX_RED, 3.4 - lt * 1.5, (1 - lt) * 0.9 * (0.5 + 0.5 * end));
  }
  const pulse = 0.55 + 0.45 * Math.sin((time == null ? t : time) * 11);
  const d = 11 + 2 * pulse;
  fxDiamond(c, x, y, d, FX_RED, 0.92 * (0.35 + 0.65 * end));
  fxDisc(c, x, y, 3.2, FX_WHITE, 0.85 * end);
}

/* Explosion: hot flash, team shock ring, bright inner ring; big adds outer
   amber ring + 7 radial debris rays + seeded debris chunks (repo, + chunks). */
export function fxExplosion(c: Ctx, x: number, y: number, radius: number, tm: TeamArt, k: number, big?: boolean, seed?: number): void {
  const p = fxClamp01(k), ease = fxEaseOut(p), fade = 1 - p;
  const rr = radius * (0.25 + 0.85 * ease);
  fxDisc(c, x, y, radius * (0.45 + 0.35 * ease), tm.bright, fade * 0.36);
  fxDisc(c, x, y, radius * (0.2 + 0.3 * ease), '#ffd97a', fade * 0.62);
  fxRing(c, x, y, rr, tm.main, Math.max(1.2, (big ? 6 : 4) * fade), fade * 0.8);
  fxRing(c, x, y, rr * 0.62, tm.bright, 2.2 * fade + 0.6, fade * 0.6);
  if (big) {
    fxRing(c, x, y, rr * 1.25, '#ffd97a', 2.2, fade * 0.42);
    for (let i = 0; i < 7; i++) { // radial debris rays
      const a = i * 0.9 + radius;
      fxLineA(c, x + Math.cos(a) * rr * 0.5, y + Math.sin(a) * rr * 0.5,
                 x + Math.cos(a) * rr * (0.9 + (i % 3) * 0.16),
                 y + Math.sin(a) * rr * (0.9 + (i % 3) * 0.16), tm.bright, 2.2, fade * 0.55);
    }
    const rng = fxRng(seed == null ? 97 : seed); // tumbling dark chunks
    for (let i = 0; i < 8; i++) {
      const a = rng() * FX_TAU, d = rr * (0.35 + rng() * 0.75), s = 2.5 + rng() * 3.5;
      c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(a + p * 4); c.globalAlpha = fade;
      P(c, [[-s, -s * 0.6], [s, -s * 0.4], [s * 0.6, s], [-s * 0.7, s * 0.7]], (tm.body ?? BASE));
      c.restore();
    }
  }
}

/* Order markers (repo moveMarker): move = shrinking diamond, attack = reticle,
   rally = flag + expanding ring. Attack marker accent is amber (repo 0xffb35c). */
export function flagMarker(c: Ctx, x: number, y: number, tm: TeamArt, alpha?: number): void { // also the selected-factory rally flag
  const a = alpha == null ? 0.9 : alpha;
  fxLineA(c, x, y, x, y - 18, tm.main, 2.2, a);
  c.save(); c.globalAlpha = a;
  P(c, [[x, y - 18], [x + 13, y - 13], [x, y - 8]], tm.main, INK, 1.6); c.restore();
  fxRing(c, x, y, 3.4, tm.main, 2, a);
}
export function fxMarker(c: Ctx, x: number, y: number, mode: MarkerMode, tm: TeamArt, k: number): void {
  const p = fxClamp01(k), fade = 1 - p;
  if (mode === 'attack') {
    const r = 18 * (0.72 + 0.28 * p), col = '#e8b84b';
    fxRing(c, x, y, r, col, 2.4, fade * 0.95);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      fxLineA(c, x + dx * (r + 7), y + dy * (r + 7), x + dx * (r - 3), y + dy * (r - 3),
                 col, 2.3, fade * 0.95);
    }
    fxDisc(c, x, y, 3, col, fade);
  } else if (mode === 'rally') {
    flagMarker(c, x, y, tm, fade * 0.95);
    fxRing(c, x, y, 14 + p * 12, tm.main, 2, fade * 0.5);
  } else { // move
    const d = 15 * (0.55 + 0.45 * fade);    c.save(); c.globalAlpha = fade * 0.95;
    P(c, [[x, y - d], [x + d, y], [x, y + d], [x - d, y]], 'rgba(0,0,0,0)', tm.main, 2.3);
    c.restore();
    fxDisc(c, x, y, 2.8, tm.main, fade);
  }
}

/* Particle burst, stateless: positions are a pure function of (seed, k) with
   drag easing, so a preview scrub and the game agree. Repo counts: tracer hit
   2/4, explosion 7/20 — pass count; big = faster/larger (repo speeds/sizes). */
export function fxParticles(c: Ctx, x: number, y: number, tm: TeamArt, k: number, seed?: number, count?: number, big?: boolean): void {
  const p = fxClamp01(k), rng = fxRng(seed == null ? 7 : seed);
  const n = count == null ? (big ? 20 : 7) : count;
  for (let i = 0; i < n; i++) {
    const a = rng() * FX_TAU;
    const sp = (big ? 70 : 40) + rng() * (big ? 260 : 150);   // repo px/s
    const life = 0.28 + rng() * (big ? 0.55 : 0.35);           // repo seconds
    const size = (big ? 2.6 : 1.7) + rng() * (big ? 3.4 : 2.2);
    const pick = rng();
    const col = pick > 0.55 ? FX_AMBER : pick > 0.25 ? tm.bright : FX_WHITE;
    const age = p * (big ? 0.8 : 0.55);                        // repo maxLife
    if (age > life) continue;
    const d = sp * (1 - Math.exp(-2.4 * age)) / 2.4;           // drag-integrated travel
    const kk = 1 - age / life;
    fxDisc(c, x + Math.cos(a) * d, y + Math.sin(a) * d,
           size * (0.45 + 0.55 * kk), col, Math.min(1, kk * 1.4));
  }
}

/* Smoke puffs, stateless like fxParticles. Repo sources: heavy muzzle (2),
   explosion (3/8), rocket exhaust trail. scale ~ explosion radius/25. */
export function fxPuffs(c: Ctx, x: number, y: number, k: number, seed?: number, count?: number, scale?: number): void {
  const p = fxClamp01(k), rng = fxRng(seed == null ? 13 : seed);
  const n = count == null ? 6 : count, s = scale == null ? 1 : scale;
  for (let i = 0; i < n; i++) {
    const a = rng() * FX_TAU, sp = (12 + rng() * 40) * s;
    const ox = (rng() - 0.5) * 14 * s, oy = (rng() - 0.5) * 14 * s;
    const size0 = (5 + rng() * 6) * s, age = p * 1.1;          // repo maxLife 1.1
    const d = sp * (1 - Math.exp(-1.6 * age)) / 1.6;
    fxDisc(c, x + ox + Math.cos(a) * d, y + oy + Math.sin(a) * d - age * 9 * s,
           size0 + age * 10 * s, FX_SMOKE, (1 - p) * 0.3);
  }
}

/* ============================================================================
   4 · BEAMS + SENSOR/HEAL LINKS (drawFx build/reclaim, drawOverlay radar/repair)
   ============================================================================ */
export function buildBeam(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, time: number, seed?: number): void { // worker -> blueprint
  const pulse = 0.72 + 0.28 * Math.sin(time * 16 + (seed || 0));
  fxLineA(c, x1, y1, x2, y2, tm.main, 7, 0.16 * pulse);
  fxLineA(c, x1, y1, x2, y2, tm.bright, 2.4, 0.8 * pulse);
  for (let i = 0; i < 3; i++) { // energy motes travelling to the site, arcing up
    const t = (time * 1.5 + i / 3 + ((seed || 0) % 5) * 0.07) % 1;
    const wob = Math.sin(t * Math.PI) * 9;
    fxDisc(c, x1 + (x2 - x1) * t + wob * 0.3, y1 + (y2 - y1) * t - wob,
           2 + Math.sin(time * 22 + i * 2) * 0.6, (tm.core ?? GLOW), 0.9);
  }
  for (let i = 0; i < 4; i++) { // construction sparks orbiting the site
    const a = time * 1.8 + i * Math.PI / 2 + (seed || 0);
    fxDisc(c, x2 + Math.cos(a) * 22, y2 + Math.sin(a) * 17.6, 1.8, tm.bright, 0.8);
  }
  fxGlowDisc(c, x1, y1, 13, tm.bright, 0.4); // emitter glow
}

export function reclaimBeam(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, time: number, seed?: number, inRange?: boolean): void {
  // (x1,y1)=wreck, (x2,y2)=worker: Mass motes flow wreck -> worker (repo).
  if (inRange === false) { // out of reach: dashed amber intent line only
    fxDashedLine(c, x2, y2, x1, y1, FX_AMBER, 1.6, 0.28, 9, 8, time * 18);
    return;
  }
  const pulse = 0.7 + 0.3 * Math.sin(time * 15 + (seed || 0));
  fxLineA(c, x1, y1, x2, y2, FX_AMBER, 6, 0.16 * pulse);
  fxLineA(c, x1, y1, x2, y2, (tm.core ?? GLOW), 2.2, 0.8 * pulse);
  for (let i = 0; i < 5; i++) {
    const t = (time * 1.9 + i / 5 + ((seed || 0) % 7) * 0.05) % 1;
    const side = Math.sin(t * Math.PI) * 12;
    fxDisc(c, x1 + (x2 - x1) * t + side * 0.35, y1 + (y2 - y1) * t - side,
           2.4 + Math.sin(time * 20 + i) * 0.7, i % 2 ? (tm.core ?? GLOW) : FX_AMBER, 0.95);
  }
  fxRing(c, x2, y2, 8 + 2 * Math.sin(time * 9 + (seed || 0)), tm.main, 2, 0.45);
}

export function radarSweep(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, seed?: number): void { // rotating sweep wedge + blips
  const a0 = time * 1.5 + (seed || 0);
  c.save(); c.globalAlpha = 0.13; // swept wedge
  c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a0, a0 + 1.0); c.closePath();
  c.fillStyle = FX_CYAN; c.fill(); c.restore();
  fxArc(c, x, y, r, a0, a0 + 1.0, tm.bright, 4, 0.5);        // repo leading arc (r=38 in game)
  fxLineA(c, x, y, x + Math.cos(a0 + 1.0) * r, y + Math.sin(a0 + 1.0) * r, tm.bright, 2, 0.65);
  fxDisc(c, x, y, 3, tm.bright, 0.9);
  const rng = fxRng(seed == null ? 53 : seed); // blips flash as the sweep passes
  for (let i = 0; i < 4; i++) {
    const ba = rng() * FX_TAU, bd = r * (0.35 + rng() * 0.55);
    let rel = (a0 + 1.0 - ba) % FX_TAU; if (rel < 0) rel += FX_TAU;
    const glow = Math.max(0, 1 - rel / 1.6);
    if (glow > 0.02) fxDisc(c, x + Math.cos(ba) * bd, y + Math.sin(ba) * bd, 2.6, FX_CYAN, glow);
  }
}

export function repairLink(c: Ctx, x1: number, y1: number, x2: number, y2: number, tm: TeamArt, time: number, seed?: number): void { // repair bay -> damaged ally
  void tm;
  fxDashedLine(c, x1, y1, x2, y2, FX_GREEN, 1.6, 0.32, 8, 7, -time * 22);
  const ph = (time * 1.4 + ((seed || 0) % 6) * 0.21) % 1;    // healing mote (repo)
  fxDisc(c, x1 + (x2 - x1) * ph, y1 + (y2 - y1) * ph, 3.4, '#f2ead8', 0.9);
  // plus-sign sparkle at the patient end, so "healing" reads by shape
  const tw = 0.6 + 0.4 * Math.sin(time * 5 + (seed || 0));
  fxLineA(c, x2 - 5 * tw, y2 - 12, x2 + 5 * tw, y2 - 12, FX_GREEN, 2.4, 0.9);
  fxLineA(c, x2, y2 - 12 - 5 * tw, x2, y2 - 12 + 5 * tw, FX_GREEN, 2.4, 0.9);
}
export function repairAura(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, seed?: number): void { // pulsing ring on the bay itself (repo)
  void tm;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.4 + (seed || 0));
  fxRing(c, x, y, r + pulse * 5, FX_GREEN, 2.4, 0.25 + pulse * 0.25);
}

/* ============================================================================
   5 · OVERLAY (drawOverlay + drawGround): rings, order lines, bars, markers.
       Radii are entity radius + repo offsets, passed in by the caller.
   ============================================================================ */
export function selectionRing(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, commander?: boolean): void {
  fxRing(c, x, y, r + 5, tm.main, 5, 0.17);                  // repo halo
  fxRing(c, x, y, r, tm.bright, 2.6, 0.95);
  // corner ticks so selection reads even where the ring crosses bright art
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2 + (commander ? time * 0.7 : 0);
    const rr = commander ? r + 9 : r + 4;
    fxLineA(c, x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1),
               x + Math.cos(a) * rr, y + Math.sin(a) * rr, tm.bright, 2.6, 0.85);
  }
}
export function hoverRing(c: Ctx, x: number, y: number, r: number, time: number): void {
  fxRing(c, x, y, r, '#f2ead8', 1.8, 0.42 + 0.14 * Math.sin(time * 5));
}
export function orderLine(c: Ctx, x1: number, y1: number, x2: number, y2: number, mode: OrderMode, tm: TeamArt, time: number): void {
  // repo colours: move shallow teal, attackMove gold, attack ember orange, reclaim gold
  const col = mode === 'attackMove' ? '#e8b84b' : mode === 'attack' ? '#e06a2c'
            : mode === 'reclaim' ? FX_AMBER : mode === 'rally' ? '#57b368' : '#3fa08f';
  fxDashedLine(c, x1, y1, x2, y2, col, 1.6, mode === 'rally' ? 0.5 : 0.26,
               mode === 'rally' ? 14 : 9, mode === 'rally' ? 10 : 8, -time * 26);
  if (mode === 'rally') flagMarker(c, x2, y2, tm, 0.9);
  else fxDiamond(c, x2, y2, 5, col, 0.8); // destination pip
}

/* Health bar centred at (x,y), width w. Fill = team colour, amber <=32%,
   red <=16% (repo healthColor). Segment pips at 25/50/75% when w>=38 (repo
   centre tick, extended); commander adds the chevron pip above (repo). */
export function healthBar(c: Ctx, x: number, y: number, w: number, ratio: number, tm: TeamArt, commander?: boolean, highlight?: boolean): void {
  const h = commander ? 6 : 4.4, pct = fxClamp01(ratio);
  const col = pct > 0.32 ? tm.main : pct > 0.16 ? FX_AMBER : FX_RED;
  R(c, x - w / 2 - 1.6, y - h / 2 - 1.6, w + 3.2, h + 3.2, 3, 'rgba(18,36,28,0.78)');
  if (highlight) {
    c.save(); c.globalAlpha = 0.6; c.strokeStyle = '#f2ead8'; c.lineWidth = 1.2;
    c.beginPath(); c.roundRect(x - w / 2 - 1.6, y - h / 2 - 1.6, w + 3.2, h + 3.2, 3);
    c.stroke(); c.restore();
  }
  const fw = w * pct;
  if (fw > 0.5) {
    c.save(); c.beginPath(); c.roundRect(x - w / 2, y - h / 2, fw, h, 2);
    c.fillStyle = col; c.globalAlpha = 0.96; c.fill();
    c.beginPath(); c.roundRect(x - w / 2, y - h / 2, fw, Math.max(1.2, h * 0.36), 2);
    c.fillStyle = FX_WHITE; c.globalAlpha = 0.22; c.fill(); c.restore();
  }
  if (w >= 38) for (const f of [0.25, 0.5, 0.75]) { // segment pips
    fxLineA(c, x - w / 2 + w * f, y - h / 2 + 0.6, x - w / 2 + w * f, y + h / 2 - 0.6,
               '#12241c', 1, 0.4);
  }
  if (commander) { // chevron pip above the bar (repo)
    P(c, [[x - 4, y - h / 2 - 7], [x, y - h / 2 - 12], [x + 4, y - h / 2 - 7],
          [x, y - h / 2 - 3]], tm.bright, INK, 1.2);
  }
}

/* Blueprint progress: dark track ring + team arc from top (repo ringR =
   def.radius+9), brighter while a builder is actively working; head pip. */
export function blueprintArc(c: Ctx, x: number, y: number, r: number, progress: number, tm: TeamArt, active: boolean, time: number): void {
  const p = fxClamp01(progress);
  fxRing(c, x, y, r, '#12241c', 4.2, 0.62);
  if (p > 0.002) {
    fxArc(c, x, y, r, -Math.PI / 2, -Math.PI / 2 + FX_TAU * p,
          active ? tm.bright : tm.main, 4.2, active ? 0.96 : 0.62);
    const a = -Math.PI / 2 + FX_TAU * p;
    fxDisc(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 3.2, (tm.core ?? GLOW), active ? 0.95 : 0.5);
  }
  if (active) { // working sparkle at top of the arc
    const tw = 0.5 + 0.5 * Math.sin(time * 6);
    fxDisc(c, x, y - r, 2 + 2 * tw, FX_WHITE, 0.5 + 0.4 * tw);
  }
}
export function blueprintBar(c: Ctx, x: number, y: number, w: number, progress: number, tm: TeamArt, active: boolean): void { // repo drawBar above site
  const p = fxClamp01(progress), h = 5;
  R(c, x - w / 2 - 1.6, y - h / 2 - 1.6, w + 3.2, h + 3.2, 3, 'rgba(18,36,28,0.78)');
  if (w * p > 0.5) {
    c.save(); c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w * p, h, 2);
    c.fillStyle = active ? tm.main : FX_SMOKE; c.globalAlpha = 0.96; c.fill(); c.restore();
  }
}
export function pausedTicks(c: Ctx, x: number, y: number, scale: number, time: number): void { // "paused" || above an inactive blueprint
  const s = scale == null ? 1 : scale;
  const a = 0.7 + 0.15 * Math.sin(time * 3);
  fxLineA(c, x - 4 * s, y - 3 * s, x - 4 * s, y + 3 * s, '#b8c4b0', 2.6 * s, a);
  fxLineA(c, x + 4 * s, y - 3 * s, x + 4 * s, y + 3 * s, '#b8c4b0', 2.6 * s, a);
}

/* Wreck ring: amber arc = Mass left (repo r = wreck.radius+12), pulsing
   diamond pip on top, white ring on hover. */
export function wreckRing(c: Ctx, x: number, y: number, r: number, frac: number, time: number, hover?: boolean, seed?: number): void {
  const f = fxClamp01(frac);
  fxRing(c, x, y, r, '#12241c', 5, 0.5);
  if (f > 0.005) fxArc(c, x, y, r, -Math.PI / 2, -Math.PI / 2 + FX_TAU * f, FX_AMBER, 3.2, 0.86);
  const pulse = 0.7 + 0.3 * Math.sin(time * 4 + (seed || 0));
  fxDiamond(c, x, y - r - 7, 5, GLOW, 0.85 * pulse);
  if (hover) fxRing(c, x, y, r + 6, FX_WHITE, 2.2, 0.75);
}

/* Enemy Commander marker (scouted): rotating red dashed ring + halo +
   bouncing diamond + chevron below it (repo). r = commander radius. */
export function enemyCommanderMarker(c: Ctx, x: number, y: number, r: number, time: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
  const rr = r + 21 + pulse * 3;
  fxDashedCircle(c, x, y, rr, FX_RED, 2.6, 0.55 + pulse * 0.35, 8, time * 0.8);
  fxRing(c, x, y, rr + 7, FX_RED, 5, 0.12 + pulse * 0.08);
  const my = y - r - 50 - pulse * 4, d = 9;
  fxDiamond(c, x, my, d, FX_RED, 0.95);
  fxDisc(c, x, my, 3.4, FX_VIOLET, 0.95); /* Gloam violet: enemy elite only */
  c.save(); c.globalAlpha = 0.9; c.strokeStyle = FX_RED; c.lineWidth = 2.6;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 5, my + 17); c.lineTo(x, my + 23); c.lineTo(x + 5, my + 17);
  c.stroke(); c.restore();
}

/* ---- Ground-layer extras (drawGround / decals) ---- */
export function nodePulse(c: Ctx, x: number, y: number, r: number, kind: NodeKind, rich: boolean, time: number, seed?: number): void { // free-node pulse ring
  const col = kind === 'vent' ? FX_CYAN : FX_AMBER;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.3 + (seed || 0) * 1.17);
  fxRing(c, x, y, r + 7 + pulse * 3.5, col, 2.2, 0.24 + pulse * 0.2);
  if (kind === 'mass' && rich) fxRing(c, x, y, r + 14 + pulse * 3.5, col, 1.5, 0.12 + pulse * 0.12);
}
export function attackReticle(c: Ctx, x: number, y: number, time: number): void { // attack-move cursor reticle (repo)
  const r = 15 + Math.sin(time * 6) * 2, col = '#e8b84b';
  fxRing(c, x, y, r, col, 2, 0.9);
  fxDisc(c, x, y, 2.4, col, 0.95);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    fxLineA(c, x + dx * (r + 6), y + dy * (r + 6), x + dx * (r - 3), y + dy * (r - 3), col, 2, 0.9);
  }
}
export function placementRing(c: Ctx, x: number, y: number, r: number, valid: boolean, snapped: boolean, time: number): void { // building placement ghost ring
  void time;
  const col = valid ? '#57b368' : FX_RED;
  fxDisc(c, x, y, r, col, 0.1);
  fxRing(c, x, y, r, col, 2.6, 0.95);
  fxDisc(c, x, y, 5, col, 0.8);
  if (snapped) fxRing(c, x, y, 46, valid ? FX_AMBER : FX_RED, 1.8, 0.55);
  if (!valid) { // red X (repo)
    const rr = r + 6;
    fxLineA(c, x - rr, y - rr, x + rr, y + rr, FX_RED, 3.2, 0.85);
    fxLineA(c, x + rr, y - rr, x - rr, y + rr, FX_RED, 3.2, 0.85);
  }
}
export function rangeRing(c: Ctx, x: number, y: number, r: number, tm: TeamArt, time: number, kind: RangeKind, emphasize?: boolean): void {
  // kind: 'radar' dashed cyan/red sensor, 'repair' green circle, 'build' dashed team
  if (kind === 'repair') {
    fxRing(c, x, y, r, FX_GREEN, emphasize ? 2.4 : 1.6, emphasize ? 0.36 : 0.13);
  } else if (kind === 'build') {
    fxDashedCircle(c, x, y, r, tm.main, 2, emphasize ? 0.5 : 0.34, 34, time * 0.08);
  } else {
    fxDashedCircle(c, x, y, r, FX_CYAN, emphasize ? 2.6 : 1.6, emphasize ? 0.4 : 0.13, 78, time * 0.05);
  }
}
export function scorchDecal(c: Ctx, x: number, y: number, r: number, alpha?: number, seed?: number): void { // persistent scorch under explosion/wreck
  const a = alpha == null ? 0.3 : alpha;
  c.save(); c.globalAlpha = a;
  c.beginPath(); c.ellipse(x + 2, y + 3, r, r * 0.74, 0, 0, FX_TAU);
  c.fillStyle = '#2a1f1c'; c.fill(); c.restore();
  const rng = fxRng(seed == null ? 23 : seed); // cracked edge ticks
  for (let i = 0; i < 7; i++) {
    const ang = rng() * FX_TAU, r0 = r * (0.55 + rng() * 0.2), r1 = r * (0.9 + rng() * 0.25);
    fxLineA(c, x + Math.cos(ang) * r0, y + Math.sin(ang) * r0 * 0.74,
               x + Math.cos(ang) * r1, y + Math.sin(ang) * r1 * 0.74, INK, 2, a * 0.9);
  }
}
export function damageFlash(c: Ctx, x: number, y: number, r: number, k: number, tm: TeamArt): void { // hit feedback ring (repo: sprite tint+scale pop)
  const fade = 1 - fxClamp01(k);
  fxRing(c, x, y, r * (0.8 + 0.35 * fxEaseOut(k)), '#ffd97a', 3, fade * 0.8);
  fxDisc(c, x, y, r * 0.7, tm.bright, fade * 0.18);
}

/* ============================================================================
   6 · TEXTURE-LAYER SPRITES (textures.ts: nodes mass/massRich/vent + shadow).
       Bakeable: draw once at time=0 into NODE_SIZES canvases (112/124/100)
       centred, or per-frame at (x,y,r). Dark base + ONE accent (gold Mass,
       ward-cyan vent) — nodes are neutral, so no team band; shape carries meaning:
       jagged crystal cluster = Mass, ringed vent with swirl core = energy.
   ============================================================================ */
export function drawMassNode(c: Ctx, x: number, y: number, r: number, rich: boolean, time?: number, seed?: number): void {
  const t = time || 0; void seed; // layout is fixed-formula (repo), seed reserved
  // scorched crater
  fxGlowDisc(c, x, y + 1, r, INK, 0.55);
  c.save(); c.beginPath(); c.ellipse(x, y + 1, r * 0.92, r * 0.84, 0, 0, FX_TAU);
  c.fillStyle = 'rgba(42,31,28,0.55)'; c.fill(); c.restore();
  for (let i = 0; i < 9; i++) { // cracks, alternating gold-lit / dark (repo)
    const a = i * 0.71 + (rich ? 4.7 : 2.3);
    fxLineA(c, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4,
               x + Math.cos(a - 0.03) * r * 0.86, y + Math.sin(a - 0.03) * r * 0.86,
               i % 2 ? INK : FX_AMBER, i % 2 ? 2.6 : 1.8, i % 2 ? 0.7 : 0.35);
  }
  fxGlowDisc(c, x, y, r * (rich ? 0.72 : 0.58), FX_AMBER, 0.5); // warm ground glow
  const count = rich ? 8 : 6, shards = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * FX_TAU + (rich ? 1.41 : 0.69);
    const dist = r * (0.1 + ((i * 7 + (rich ? 3 : 1)) % 4) * 0.034);
    shards.push({ x: x + Math.cos(a) * dist, y: y + Math.sin(a) * dist, ang: a,
                  len: r * ((rich ? 0.58 : 0.48) + ((i * 5) % 4) * 0.036),
                  wid: r * ((rich ? 0.19 : 0.164) - (i % 3) * 0.022) });
  }
  shards.sort((p, q) => p.len - q.len);
  const crystal = (cx: number, cy: number, ang: number, len: number, wid: number, bright: number): void => {
    c.save(); c.translate(cx, cy); c.rotate(ang);
    const base = len * 0.12;
    c.save(); c.shadowColor = FX_AMBER; c.shadowBlur = rich ? 10 : 7;
    P(c, [[base, -wid * 0.28], [len * 0.42, -wid / 2], [len * 0.86, -wid * 0.22], [len, 0],
          [len * 0.58, wid * 0.36], [base, wid * 0.28]],
      bright > 0.95 ? '#ffd97a' : rich ? '#e8b84b' : '#e8b84b', INK, 1.7);
    c.restore();
    P(c, [[base, 0], [len * 0.58, wid * 0.36], [len, 0], [len * 0.86, -wid * 0.22],
          [len * 0.42, -wid / 2]], 'rgba(138,74,43,0.42)', 'rgba(42,31,28,0.6)', 1.1); // facet
    fxLineA(c, base + 1, -wid * 0.12, len - 2.5, -0.6, '#f2ead8', 1.5, 0.72);      // edge light
    c.restore();
  };
  for (const s of shards) crystal(s.x, s.y, s.ang, s.len, s.wid, 0.8);
  crystal(x, y + 1, -Math.PI / 2 + 0.22, r * (rich ? 0.64 : 0.54),
          r * (rich ? 0.25 : 0.216), 1.05); // dominant centre crystal
  for (let i = 0; i < (rich ? 7 : 4); i++) { // sparkle motes (twinkle if time given)
    const a = i * 1.7 + (rich ? 4.7 : 2.3), rr = r * (0.4 + ((i * 11) % 17) / 50);
    const tw = t ? 0.55 + 0.45 * Math.sin(t * 3 + i * 1.9) : 1;
    fxDisc(c, x + Math.cos(a) * rr, y + Math.sin(a) * rr, 1.5, GLOW, tw);
  }
  if (rich) { // rich = double gold arc brackets (repo) — reads "more" by shape
    fxArc(c, x, y + 1, r * 0.86, 0.4, 1.4, '#ffd97a', 2.2, 0.5);
    fxArc(c, x, y + 1, r * 0.86, 3.5, 4.5, '#ffd97a', 2.2, 0.35);
    fxArc(c, x, y + 1, r * 0.95, 2.2, 2.9, FX_AMBER, 2.6, 0.55);
    fxArc(c, x, y + 1, r * 0.95, 5.3, 6.0, FX_AMBER, 2.6, 0.55);
  }
}

export function drawVentNode(c: Ctx, x: number, y: number, r: number, time?: number, seed?: number): void {
  const t = time || 0;
  fxGlowDisc(c, x, y + 1, r, '#2a1f1c', 0.6); // scorched base
  c.save(); c.beginPath(); c.ellipse(x, y + 1, r * 0.92, r * 0.86, 0, 0, FX_TAU);
  c.fillStyle = 'rgba(18,36,28,0.55)'; c.fill(); c.restore();
  const poly = (rr: number, n: number, rot: number, fill: string, stroke: string, lw: number): void => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * FX_TAU;
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
    }
    P(c, pts, fill, stroke, lw);
  };
  poly(r * 0.8, 10, 0.2, BASE, INK, 3.2);                    // containment ring (dark base)
  poly(r * 0.68, 10, 0.2, '#1e3a2f', 'rgba(111,216,210,0.35)', 1.5);
  for (let i = 0; i < 5; i++) { // ring segments
    const a = (i / 5) * FX_TAU + 0.35 + t * 0.15;
    fxArc(c, x, y, r * 0.74, a, a + 0.62, i % 2 ? '#1e3a2f' : '#1f6f6b', 4.2, 1);
  }
  for (let i = 0; i < 8; i++) { // intake slots with cyan slit
    const a = (i / 8) * FX_TAU + 0.15;
    c.save(); c.translate(x, y); c.rotate(a);
    R(c, r * 0.34, -r * 0.062, r * 0.24, r * 0.124, 2, '#12241c');
    fxLineA(c, r * 0.4, 0, r * 0.52, 0, FX_CYAN, 1.3, 0.5);
    c.restore();
  }
  fxGlowDisc(c, x, y, r * 0.52, FX_CYAN, 0.55);
  C(c, x, y, r * 0.37, '#1f6f6b', FX_CYAN);                  // deep core well
  C(c, x, y, r * 0.31, FX_CYAN, FX_CYAN);
  C(c, x, y, r * 0.18, CYAN, null);
  for (let i = 0; i < 3; i++) { // swirl arcs (rotate slowly if time given)
    const a = i * 2.09 + t * 0.8;
    fxArc(c, x, y, r * (0.16 + i * 0.05), a, a + 1.35, 'rgba(31,111,107,0.65)', 2.2, 1);
  }
  fxDisc(c, x, y, r * 0.084, FX_WHITE, 1);
  for (let i = 0; i < 10; i++) { // bolts
    const a = (i / 10) * FX_TAU + 0.2 + Math.PI / 10;
    fxDisc(c, x + Math.cos(a) * r * 0.63, y + Math.sin(a) * r * 0.63, 1.3, '#b8c4b0', 0.9);
  }
  for (const [dx, dy] of [[-0.56, -0.48], [0.58, -0.44], [-0.54, 0.5], [0.54, 0.52]]) {
    fxDisc(c, x + dx * r, y + dy * r, 1.7, CYAN, 0.9);      // corner light nodes
  }
  void seed;
}

/* Soft elliptical drop shadow (repo makeShadowTexture 96x96 radial, sprite
   alpha 0.82 ground / 0.5 flying). Bake once, scale per entity; or draw live. */
export function drawShadow(c: Ctx, x: number, y: number, w: number, h: number, alpha?: number): void {
  c.save(); c.translate(x, y); c.scale(1, h / w);
  const g = c.createRadialGradient(0, 0, w * 0.04, 0, 0, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalAlpha = alpha == null ? 0.82 : alpha;
  c.beginPath(); c.arc(0, 0, w / 2, 0, FX_TAU); c.fillStyle = g; c.fill();
  c.restore();
}

/* ============================================================================
   PREVIEW META + COUNTS (host page builds one card per entry; key = draw id)
   ============================================================================ */
export const FX_META: ReadonlyArray<readonly [string, string, string]> = [
  ['tracer', 'Tracer projectile', 'Instant beam, racing head · life 0.09s'],
  ['tracerHeavy', 'Tracer — heavy', 'Commander/turret weight · life 0.14s'],
  ['rocket', 'Rocket projectile', 'Hail Rocket (dmg 48) · fins, exhaust flame'],
  ['rocketBig', 'Rocket — big', 'Lancer Missile (dmg 88 ≥ 70) · twin fins'],
  ['shell', 'Shell projectile', 'Arced shell, ground shadow, gold/ember trail'],
  ['shellBig', 'Shell — big', 'Titan Mortar splash 100 · team halo'],
  ['muzzleTracer', 'Muzzle — tracer', '4-point star flash'],
  ['muzzleRocket', 'Muzzle — rocket', 'Backblast cone + smoke ring'],
  ['muzzleShell', 'Muzzle — shell', 'Cannon flash, shock ring, ejecta'],
  ['impactTracer', 'Impact — tracer', 'Spark burst'],
  ['impactRocket', 'Impact — rocket', 'Explosion r25 (big r34)'],
  ['impactShell', 'Impact — shell', 'Splash explosion + scorch ring'],
  ['summon', 'Summon circle', 'Rotating rune ring, rising motes'],
  ['dome', 'Ward dome', 'Translucent dome, rim runes'],
  ['embers', 'Embers', 'Rising team-tinted sparks'],
  ['trail', 'Trail / wake', 'Fading team-colour wake'],
  ['ping', 'Under-attack ping', 'Red expanding rings + diamond · 2.1s'],
  ['explosion', 'Explosion — small', 'Flash, shock ring, inner ring'],
  ['explosionBig', 'Explosion — big', '+ outer ring, debris rays/chunks'],
  ['markerMove', 'Marker — move', 'Shrinking diamond'],
  ['markerAttack', 'Marker — attack', 'Amber reticle'],
  ['markerRally', 'Marker — rally', 'Flag + expanding ring'],
  ['particles', 'Particles', 'Seeded burst, drag easing'],
  ['puffs', 'Smoke puffs', 'Seeded drifting smoke'],
  ['buildBeam', 'Build beam', 'Worker → blueprint, motes, sparks'],
  ['reclaimBeam', 'Reclaim beam', 'Wreck → worker Mass motes (dashed = out of range)'],
  ['radarSweep', 'Radar sweep', 'Rotating wedge, arc, blips'],
  ['repairLink', 'Repair link', 'Dashed heal link, mote, plus sparkle'],
  ['selectionRing', 'Selection ring', 'Team ring + corner ticks (Commander ticks rotate)'],
  ['hoverRing', 'Hover ring', 'Thin white ring'],
  ['orderLine', 'Order line', 'Dashed, colour by order mode'],
  ['healthBar', 'Health bar', 'Team/amber/red, segment pips, Commander chevron'],
  ['blueprintArc', 'Blueprint arc + bar', 'Progress ring, head pip, bar'],
  ['wreckRing', 'Wreck ring', 'Amber Mass-left arc + pip'],
  ['pausedTicks', 'Paused ticks', '|| over inactive blueprint'],
  ['enemyCommander', 'Enemy Commander marker', 'Red dashed ring, diamond, chevron'],
  ['massNode', 'Mass node', 'Amber crystal cluster (112px)'],
  ['massRichNode', 'Mass node — rich', 'Bigger cluster, arc brackets (124px)'],
  ['ventNode', 'Vent node', 'Ringed ward-cyan vent, swirl core (100px)'],
  ['shadow', 'Drop shadow', 'Soft ellipse, bakeable 96px'],
  ['nodePulse', 'Node pulse', 'Free-node ground pulse ring'],
  ['attackReticle', 'Attack reticle', 'Attack-move cursor'],
  ['placementRing', 'Placement ring', 'Valid/invalid ghost ring + X'],
  ['rangeRing', 'Range ring', 'Radar / repair / build radius'],
  ['scorch', 'Scorch decal', 'Persistent burn ellipse + cracks'],
];
export const FX_COUNTS: Readonly<Record<string, number>> = {
  previewCards: 45,
  drawFunctions: 44,       // exported draw fns incl. aliases fxTracer/muzzleTracer
  projectileKinds: 3,      // tracer / rocket / shell (defs.ts)
  projectileVariants: 6,   // tracer, tracerHeavy, rocket, rocketBig, shell, shellBig
  muzzles: 3, impacts: 3, markers: 3,
  signatureFx: 4,          // summon, dome, embers, trail
  eventFx: 5,              // muzzle, ping, tracer, explosion, marker (renderer Fx union)
  beamsAndLinks: 4,        // build, reclaim, radar sweep, repair link (+repair aura)
  overlay: 8,              // selection, hover, order line, health bar, blueprint arc,
                           // wreck ring, paused ticks, enemy commander marker
  groundExtras: 5,         // node pulse, attack reticle, placement, range ring, scorch
  nodeSprites: 3,          // mass, massRich, vent (+ shadow = 4 texture sprites)
};
