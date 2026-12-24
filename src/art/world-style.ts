/* ============================================================================
   SUNDERFRONT — WORLD STYLE (sprite tints, alphas, pop/bob motion, float text)

   Visual tunables used by the sprite layer in src/render/renderer.ts. The
   renderer owns sprite lifecycle and game-state sync; every value that decides
   how a sprite LOOKS (tint, alpha, scale, pop, hover bob, floating text) is
   read from WORLD_STYLE so an art swap can change feel without touching sim
   code. Colours are Pixi numbers (see WORLD in ./palette).
   Look: high-res 64-bit retro medieval Atlantis-tech steampunk — brass /
   teal-crystal / gold-ley for Vale, copper / rust / ember for Gloam wreckage,
   parchment-and-iron UI ink. Sizes, offsets and timings are unchanged.
   ============================================================================ */

export const WORLD_STYLE = {
  /* Sprite drop shadows (texture: src/art/fx-kit.ts drawShadow, baked 96px) */
  shadowBaseAlpha: 0.86,
  unitShadowDx: 5,
  unitShadowDy: 7,
  unitShadowW: 3.05,
  unitShadowH: 2.15,
  flyingShadowDx: 12,
  flyingShadowDy: 16,
  flyingShadowW: 4.1,
  flyingShadowH: 3.1,
  flyingShadowAlpha: 0.5,
  bossShadowMul: 1.75,
  bossScale: 1.75,
  buildingShadowW: 2.95,
  buildingShadowH: 2.25,
  buildingShadowDx: 8,
  buildingShadowDy: 10,

  /* Hit feedback */
  hitFlashTint: 0xffe9b8, /* brassBright parchment flash */
  hitFlashTime: 0.13,
  combatMemory: 2.6,
  combatSticky: 0.8,

  /* Unit spawn pop + aircraft hover */
  unitPopTime: 0.24,
  unitPopFrom: 0.62,
  unitFlashScale: 1.06,
  flyingLift: 12,
  flyingBobAmp: 2.4,
  flyingBobSpeed: 2.6,
  flyingHoverScale: 0.025,
  flyingHoverSpeed: 3.1,

  /* Building spawn pop */
  buildingPopTime: 0.34,
  buildingPopFrom: 0.8,
  buildingFlashScale: 1.035,

  /* Blueprint ghost (unbuilt structure) */
  blueprintTint: 0xa8f2e4, /* teal crystal hologram over brass frame */
  blueprintAlpha: 0.34,
  blueprintActiveBase: 0.38,
  blueprintActiveSwing: 0.07,
  blueprintActiveSpeed: 6,
  blueprintIdleAlpha: 0.27,
  blueprintShadowAlpha: 0.3,
  blueprintShadowW: 2.8,
  blueprintShadowH: 2.1,
  blueprintShadowDx: 8,
  blueprintShadowDy: 10,

  /* Wreck (destroyed unit/building remnant; shrinks and fades as it is reclaimed) */
  wreckTint: 0x6b5a4a, /* tarnished copper / rusted iron */
  wreckAlpha: 0.82,
  wreckMinScale: 0.74,
  wreckScaleRange: 0.26,
  wreckMinAlpha: 0.42,
  wreckAlphaRange: 0.36,
  wreckScorchR: 1.7,
  wreckScorchRy: 0.72,
  wreckScorchAlpha: 0.4,

  /* Building placement ghost */
  ghostAlphaValid: 0.9,
  ghostAlphaInvalid: 0.45,

  /* Floating world text ("-8 Ley", resource ticks) */
  floatText: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: 30,
    fontWeight: '700',
    strokeColor: 0x1c2429, /* iron ink, reads on stone + parchment */
    strokeWidth: 6,
    life: 1.15,
    rise: 42,
    fadePower: 3,
    popScale: 0.18,
    popTime: 0.15,
  },
} as const;
