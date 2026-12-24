import type { BuildingKind, UnitKind } from '../game/types';

/**
 * Code-only sound engine using the Web Audio API.
 *
 * No audio files are loaded: every effect is synthesized from oscillators and
 * filtered noise. The AudioContext is created lazily on the first user gesture,
 * all playback is best-effort and never blocks the game loop, and rate limits
 * stop large fights from flooding the audio graph.
 */

type FireKind = UnitKind | BuildingKind;
/** What the game asks the music for: menu screen, or a match (build/battle by combat heat). */
export type SoundMood = 'menu' | 'match' | 'build' | 'battle';
/** The layer a listener can hear right now. */
export type MusicAudibleMood = 'off' | 'menu' | 'build' | 'battle' | 'crossfade';

interface SoundPrefs {
  muted: boolean;
  volume: number;
  music?: boolean;
}

interface MusicVoice {
  nodes: AudioScheduledSourceNode[];
  ends: number;
}

const STORAGE_KEY = 'sunderfront.sound.v1';
const MAX_STARTS_PER_WINDOW = 12;
const RATE_WINDOW_MS = 220;
/** Default slider volume for a new player. Gentle enough for phone speakers. */
const DEFAULT_VOLUME = 0.6;
/** Scales the slider (0..1) down to a safe master gain. */
const MASTER_SCALE = 0.5;

// --- Music scheduler constants (Gem's direction: 96 BPM, D Dorian / D Aeolian) ---
const MUSIC_BPM = 96;
/** One 16th note at 96 BPM (2.5 s bar, 16 steps). */
const MUSIC_STEP = 60 / MUSIC_BPM / 4;
const MUSIC_LOOKAHEAD = 0.45;
const MUSIC_TICK_MS = 140;
/** Voice cap so mid-range phones stay clean. */
const MAX_MUSIC_VOICES = 8;
/** Battle mood stays latched this long after combat stops (avoids ping-pong). */
const BATTLE_HOLD_MS = 6500;
/** Master high-pass keeps sub rumble out of phone speakers. */
const HIGH_PASS_HZ = 70;

const NOTE = {
  D2: 73.42, G2: 98.0, A2: 110.0, C3: 130.81, D3: 146.83, F3: 174.61, A3: 220.0,
  C4: 261.63, D4: 293.66, F4: 349.23, G4: 392.0, A4: 440.0,
  C5: 523.25, D5: 587.33, F5: 698.46, A5: 880.0, D6: 1174.66,
} as const;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private mutedFlag = false;
  private volumeValue = DEFAULT_VOLUME;
  private musicEnabledFlag = true;
  private unlocked = false;
  private installCalled = false;

  // Music graph: music buses -> master (so mute/volume always apply).
  private musicGain: GainNode | null = null;
  private menuBus: GainNode | null = null;
  private buildBus: GainNode | null = null;
  private battleBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private barIndex = 0;
  private musicVoices: MusicVoice[] = [];
  private musicNotesScheduled = 0;
  private musicEverStarted = false;
  private moodMode: SoundMood = 'menu';
  private menuLevel = 0;
  private buildLevel = 0;
  private battleLevel = 0;
  // Combat heat (0..1): rises with reported combat, decays when quiet.
  private combatHeat = 0;
  private heatTarget = 0;
  private lastCombatAt = -1e9;
  private battleHoldUntil = -1e9;
  private lastHeatTick = 0;

  private lastPlay = new Map<string, number>();
  private recentStarts: number[] = [];
  private playedCounts: Record<string, number> = {};
  private totalPlayed = 0;

  constructor() {
    this.loadPrefs();
  }

  get muted(): boolean {
    return this.mutedFlag;
  }

  get volume(): number {
    return this.volumeValue;
  }

  /** Attach one-time listeners that unlock audio on the first tap, click or key press. */
  installUnlock(): void {
    if (this.installCalled) return;
    this.installCalled = true;
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  }

  /** Create or resume the AudioContext from within a user gesture. */
  unlock(): void {
    this.unlocked = true;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = this.mutedFlag ? 0 : this.volumeValue * MASTER_SCALE;
        // Gentle tone filter rolls off the very top end so square/saw layers do not
        // sound harsh on small phone speakers. The compressor keeps busy fights
        // from clipping when several sounds start together.
        const toneFilter = ctx.createBiquadFilter();
        toneFilter.type = 'lowpass';
        toneFilter.frequency.value = 6500;
        toneFilter.Q.value = 0.5;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -16;
        limiter.knee.value = 18;
        limiter.ratio.value = 5;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.16;
        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        highPass.frequency.value = HIGH_PASS_HZ;
        highPass.Q.value = 0.6;
        master.connect(highPass);
        highPass.connect(toneFilter);
        toneFilter.connect(limiter);
        limiter.connect(ctx.destination);

        // Music buses sit under the same master gain, so mute and volume apply to both.
        const music = ctx.createGain();
        music.gain.value = 1;
        music.connect(master);
        const menu = ctx.createGain();
        const build = ctx.createGain();
        const battle = ctx.createGain();
        menu.gain.value = 0;
        build.gain.value = 0;
        battle.gain.value = 0;
        menu.connect(music);
        build.connect(music);
        battle.connect(music);
        this.musicGain = music;
        this.menuBus = menu;
        this.buildBus = build;
        this.battleBus = battle;

        this.ctx = ctx;
        this.master = master;
        this.noiseBuffer = this.makeNoise(ctx);
        ctx.addEventListener?.('statechange', () => {
          // If the browser suspends audio (tab switch, phone call), resume on next chance.
          if (this.ctx === ctx && ctx.state === 'suspended' && this.unlocked) {
            void ctx.resume().catch(() => {});
          }
          if (this.ctx === ctx && ctx.state === 'running' && this.unlocked) {
            this.maybeStartMusic();
          }
        });
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.maybeStartMusic();
    } catch {
      // Sound is optional: ignore unavailable or blocked audio hardware.
    }
  }

  setMuted(muted: boolean): void {
    this.mutedFlag = !!muted;
    this.applyGain();
    this.savePrefs();
    if (this.mutedFlag) this.stopMusic();
    else this.maybeStartMusic();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.mutedFlag);
    return this.mutedFlag;
  }

  setVolume(volume: number): void {
    this.volumeValue = clamp(Number.isFinite(volume) ? volume : DEFAULT_VOLUME, 0, 1);
    this.applyGain();
    this.savePrefs();
  }

  private applyGain(): void {
    if (!this.ctx || !this.master) return;
    try {
      const target = this.mutedFlag ? 0 : this.volumeValue * MASTER_SCALE;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } catch {
      // Ignore gain automation errors.
    }
  }

  private loadPrefs(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SoundPrefs>;
      if (typeof parsed.muted === 'boolean') this.mutedFlag = parsed.muted;
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        this.volumeValue = clamp(parsed.volume, 0, 1);
      }
      if (typeof parsed.music === 'boolean') this.musicEnabledFlag = parsed.music;
    } catch {
      // Private mode or bad stored data: keep defaults.
    }
  }

  private savePrefs(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ muted: this.mutedFlag, volume: this.volumeValue, music: this.musicEnabledFlag }),
      );
    } catch {
      // Ignore storage errors.
    }
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.8));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x1234567;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    return buffer;
  }

  /** Returns true when a new sound may start now. Keeps voice counts and flood rate under control. */
  private allow(key: string, minGapMs: number): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.unlocked) return false;
    if (this.mutedFlag || this.volumeValue <= 0.001) return false;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = performance.now();
      const last = this.lastPlay.get(key) ?? -1e9;
      if (now - last < minGapMs) return false;
      while (this.recentStarts.length > 0 && now - this.recentStarts[0] > RATE_WINDOW_MS) {
        this.recentStarts.shift();
      }
      if (this.recentStarts.length >= MAX_STARTS_PER_WINDOW) return false;
      this.lastPlay.set(key, now);
      this.recentStarts.push(now);
      return true;
    } catch {
      return false;
    }
  }

  private notePlayed(key: string): void {
    this.playedCounts[key] = (this.playedCounts[key] ?? 0) + 1;
    this.totalPlayed++;
  }

  // ---------------------------------------------------------------------------
  // Synthesis primitives
  // ---------------------------------------------------------------------------

  private tone(opts: {
    type?: OscillatorType;
    f0: number;
    f1?: number;
    dur: number;
    gain: number;
    delay?: number;
    attack?: number;
  }): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    try {
      const t0 = ctx.currentTime + (opts.delay ?? 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = opts.type ?? 'sine';
      const f0 = Math.max(20, opts.f0);
      const f1 = Math.max(20, opts.f1 ?? opts.f0);
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + opts.dur);
      const attack = Math.max(0.002, opts.attack ?? 0.004);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, opts.gain), t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + opts.dur + 0.03);
    } catch {
      // Ignore scheduling failures.
    }
  }

  private noise(opts: {
    dur: number;
    gain: number;
    type?: BiquadFilterType;
    f0: number;
    f1?: number;
    q?: number;
    delay?: number;
  }): void {
    const ctx = this.ctx;
    const master = this.master;
    const buf = this.noiseBuffer;
    if (!ctx || !master || !buf) return;
    try {
      const t0 = ctx.currentTime + (opts.delay ?? 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = opts.type ?? 'lowpass';
      filter.Q.value = opts.q ?? 0.8;
      const f0 = Math.max(30, opts.f0);
      const f1 = Math.max(30, opts.f1 ?? opts.f0);
      filter.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(f1, t0 + opts.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, opts.gain), t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(t0, (this.totalPlayed * 0.073) % 0.4);
      src.stop(t0 + opts.dur + 0.03);
    } catch {
      // Ignore scheduling failures.
    }
  }

  // ---------------------------------------------------------------------------
  // Game sounds
  // ---------------------------------------------------------------------------

  /** Distinct short firing sound for every unit and armed building. */
  playFire(kind: FireKind, source: 'unit' | 'building', loudness = 1): void {
    const key = `fire:${kind}`;
    const heavyKinds = new Set(['heavy', 'artillery', 'siege', 'missile', 'commander', 'turret']);
    const gap = heavyKinds.has(kind) ? 95 : kind === 'swarm' || kind === 'pdd' ? 110 : 55;
    if (!this.allow(key, gap)) return;
    const g = clamp(loudness, 0.15, 1);
    try {
      switch (kind) {
        case 'commander':
          this.tone({ type: 'square', f0: 160, f1: 56, dur: 0.15, gain: 0.13 * g });
          this.tone({ type: 'sine', f0: 92, f1: 40, dur: 0.17, gain: 0.16 * g });
          this.noise({ dur: 0.1, gain: 0.1 * g, type: 'lowpass', f0: 1100, f1: 380 });
          break;
        case 'scout':
          this.tone({ type: 'triangle', f0: 880, f1: 1480, dur: 0.05, gain: 0.085 * g });
          this.noise({ dur: 0.035, gain: 0.045 * g, type: 'bandpass', f0: 2400, q: 0.9 });
          break;
        case 'raider':
          this.tone({ type: 'square', f0: 330, f1: 140, dur: 0.035, gain: 0.055 * g });
          this.tone({ type: 'square', f0: 290, f1: 125, dur: 0.035, gain: 0.05 * g, delay: 0.055 });
          this.noise({ dur: 0.045, gain: 0.065 * g, type: 'bandpass', f0: 1400, q: 1.2 });
          break;
        case 'tank':
          this.tone({ type: 'sine', f0: 125, f1: 42, dur: 0.15, gain: 0.2 * g });
          this.noise({ dur: 0.11, gain: 0.13 * g, type: 'lowpass', f0: 1300, f1: 300 });
          this.tone({ type: 'square', f0: 240, f1: 90, dur: 0.04, gain: 0.05 * g });
          break;
        case 'rocket':
          this.noise({ dur: 0.3, gain: 0.15 * g, type: 'bandpass', f0: 520, f1: 1900, q: 1.1 });
          this.tone({ type: 'triangle', f0: 210, f1: 640, dur: 0.22, gain: 0.07 * g });
          this.tone({ type: 'sine', f0: 90, f1: 55, dur: 0.1, gain: 0.1 * g });
          break;
        case 'heavy':
          this.tone({ type: 'sine', f0: 86, f1: 29, dur: 0.3, gain: 0.24 * g });
          this.noise({ dur: 0.24, gain: 0.17 * g, type: 'lowpass', f0: 720, f1: 180 });
          this.tone({ type: 'square', f0: 190, f1: 60, dur: 0.07, gain: 0.06 * g });
          break;
        case 'artillery':
          this.tone({ type: 'sine', f0: 72, f1: 24, dur: 0.36, gain: 0.25 * g });
          this.noise({ dur: 0.32, gain: 0.18 * g, type: 'lowpass', f0: 520, f1: 120 });
          this.tone({ type: 'triangle', f0: 180, f1: 82, dur: 0.16, gain: 0.07 * g });
          break;
        case 'builder':
          this.tone({ type: 'triangle', f0: 640, f1: 320, dur: 0.07, gain: 0.085 * g });
          this.tone({ type: 'sine', f0: 900, f1: 500, dur: 0.055, gain: 0.055 * g, delay: 0.035 });
          break;
        case 'airscout':
          this.tone({ type: 'sine', f0: 1040, f1: 1620, dur: 0.045, gain: 0.075 * g });
          this.tone({ type: 'triangle', f0: 540, f1: 360, dur: 0.055, gain: 0.045 * g });
          break;
        case 'swarm':
          this.tone({ type: 'triangle', f0: 520, f1: 260, dur: 0.032, gain: 0.065 * g });
          this.noise({ dur: 0.028, gain: 0.04 * g, type: 'bandpass', f0: 1700, q: 0.8 });
          break;
        case 'missile':
          this.noise({ dur: 0.34, gain: 0.16 * g, type: 'bandpass', f0: 320, f1: 2300, q: 1.6 });
          this.tone({ type: 'triangle', f0: 260, f1: 940, dur: 0.26, gain: 0.08 * g });
          this.tone({ type: 'sine', f0: 95, f1: 48, dur: 0.12, gain: 0.13 * g });
          break;
        case 'siege':
          this.tone({ type: 'sine', f0: 66, f1: 21, dur: 0.42, gain: 0.28 * g });
          this.noise({ dur: 0.38, gain: 0.2 * g, type: 'lowpass', f0: 420, f1: 95 });
          this.tone({ type: 'square', f0: 220, f1: 104, dur: 0.11, gain: 0.055 * g, delay: 0.015 });
          break;
        case 'turret': {
          this.noise({ dur: 0.06, gain: 0.13 * g, type: 'bandpass', f0: 1900, q: 0.7 });
          this.tone({ type: 'square', f0: 430, f1: 135, dur: 0.085, gain: 0.095 * g });
          this.tone({ type: 'sine', f0: 105, f1: 48, dur: 0.11, gain: 0.16 * g });
          break;
        }
        case 'pdd':
          this.tone({ type: 'triangle', f0: 980, f1: 420, dur: 0.05, gain: 0.07 * g });
          this.tone({ type: 'sine', f0: 1500, f1: 620, dur: 0.04, gain: 0.04 * g });
          this.noise({ dur: 0.03, gain: 0.05 * g, type: 'bandpass', f0: 2300, q: 1.6 });
          break;
        default:
          this.tone({ type: 'square', f0: 220, f1: 90, dur: 0.08, gain: 0.09 * g });
      }
      if (source === 'building' && kind !== 'turret' && kind !== 'pdd') {
        this.tone({ type: 'sine', f0: 130, f1: 55, dur: 0.1, gain: 0.1 * g });
      }
      this.notePlayed(key);
    } catch {
      // Ignore.
    }
  }

  playBuildPlaced(): void {
    if (!this.allow('buildPlaced', 90)) return;
    this.tone({ type: 'sine', f0: 250, f1: 185, dur: 0.09, gain: 0.13, attack: 0.003 });
    this.tone({ type: 'triangle', f0: 420, f1: 340, dur: 0.06, gain: 0.07, delay: 0.045 });
    this.notePlayed('buildPlaced');
  }

  playBuildComplete(): void {
    if (!this.allow('buildComplete', 160)) return;
    this.tone({ type: 'triangle', f0: 392, dur: 0.13, gain: 0.13 });
    this.tone({ type: 'triangle', f0: 523, dur: 0.16, gain: 0.13, delay: 0.1 });
    this.tone({ type: 'sine', f0: 784, dur: 0.2, gain: 0.06, delay: 0.16 });
    this.notePlayed('buildComplete');
  }

  playUnitReady(): void {
    if (!this.allow('unitReady', 130)) return;
    this.tone({ type: 'triangle', f0: 660, dur: 0.07, gain: 0.085 });
    this.tone({ type: 'triangle', f0: 880, dur: 0.1, gain: 0.095, delay: 0.06 });
    this.notePlayed('unitReady');
  }

  playReclaim(): void {
    if (!this.allow('reclaim', 200)) return;
    this.tone({ type: 'sine', f0: 520, f1: 1040, dur: 0.15, gain: 0.11 });
    this.tone({ type: 'triangle', f0: 780, f1: 1320, dur: 0.16, gain: 0.08, delay: 0.08 });
    this.noise({ dur: 0.14, gain: 0.035, type: 'highpass', f0: 3200, delay: 0.03 });
    this.notePlayed('reclaim');
  }

  playAlert(): void {
    if (!this.allow('alert', 1100)) return;
    this.tone({ type: 'triangle', f0: 470, f1: 440, dur: 0.12, gain: 0.12 });
    this.tone({ type: 'triangle', f0: 370, f1: 340, dur: 0.12, gain: 0.12, delay: 0.15 });
    this.tone({ type: 'sine', f0: 940, f1: 880, dur: 0.12, gain: 0.05, delay: 0.31 });
    this.notePlayed('alert');
  }

  playOutcome(won: boolean): void {
    const key = won ? 'victory' : 'defeat';
    if (!this.allow(key, 500)) return;
    try {
      if (won) {
        const notes = [392, 523, 659, 784, 1047];
        notes.forEach((f, i) => {
          this.tone({ type: 'triangle', f0: f, dur: 0.34, gain: 0.15, delay: i * 0.13 });
          this.tone({ type: 'triangle', f0: f / 2, dur: 0.24, gain: 0.06, delay: i * 0.13 });
        });
        this.tone({ type: 'sine', f0: 1568, dur: 0.5, gain: 0.07, delay: 0.68 });
      } else {
        const notes = [349, 294, 247, 175];
        notes.forEach((f, i) => {
          this.tone({ type: 'triangle', f0: f, f1: f * 0.94, dur: 0.36, gain: 0.11, delay: i * 0.19 });
          this.tone({ type: 'sine', f0: f / 2, dur: 0.42, gain: 0.12, delay: i * 0.19 });
        });
        this.noise({ dur: 0.5, gain: 0.06, type: 'lowpass', f0: 380, delay: 0.66 });
      }
      this.notePlayed(key);
    } catch {
      // Ignore.
    }
  }

  // ---------------------------------------------------------------------------
  // Extra small SFX from Gem's keep list (cheap, distinct, rate limited)
  // ---------------------------------------------------------------------------

  /** Crisp, subtle stone/wood click for UI taps. */
  playUiTap(): void {
    if (!this.allow('uiTap', 45)) return;
    this.tone({ type: 'triangle', f0: 760, f1: 520, dur: 0.035, gain: 0.06 });
    this.noise({ dur: 0.025, gain: 0.03, type: 'bandpass', f0: 1900, q: 1.4 });
    this.notePlayed('uiTap');
  }

  /** Rising filtered shimmer + airy burst: spell cast confirmation. */
  playSpellCast(): void {
    if (!this.allow('spellCast', 140)) return;
    this.tone({ type: 'triangle', f0: 330, f1: 720, dur: 0.2, gain: 0.07 });
    this.tone({ type: 'sine', f0: 660, f1: 1320, dur: 0.24, gain: 0.045, delay: 0.04 });
    this.noise({ dur: 0.22, gain: 0.05, type: 'bandpass', f0: 1500, f1: 4200, q: 0.9 });
    this.notePlayed('spellCast');
  }

  /** Crystal tension ping then pitch shatter: a ward breaks. */
  playWardCrack(): void {
    if (!this.allow('wardCrack', 180)) return;
    this.tone({ type: 'sine', f0: 1480, f1: 1100, dur: 0.16, gain: 0.08 });
    this.tone({ type: 'triangle', f0: 990, f1: 240, dur: 0.2, gain: 0.08, delay: 0.1 });
    this.noise({ dur: 0.12, gain: 0.06, type: 'highpass', f0: 2600, delay: 0.1 });
    this.notePlayed('wardCrack');
  }

  /** Clean bright harmonic ping for relics, Ley surges and capture beats. */
  playCrystalChime(): void {
    if (!this.allow('crystalChime', 220)) return;
    this.tone({ type: 'sine', f0: 1046.5, dur: 0.5, gain: 0.06, attack: 0.003 });
    this.tone({ type: 'sine', f0: 1568, dur: 0.42, gain: 0.035, delay: 0.02 });
    this.notePlayed('crystalChime');
  }

  /** Deep sub swell + harmonic bloom for elite arrivals and summons. */
  playSummonPulse(): void {
    if (!this.allow('summonPulse', 400)) return;
    this.tone({ type: 'sine', f0: 62, f1: 48, dur: 0.7, gain: 0.2, attack: 0.08 });
    this.tone({ type: 'triangle', f0: 196, dur: 0.6, gain: 0.055, attack: 0.12, delay: 0.06 });
    this.tone({ type: 'triangle', f0: 293.66, dur: 0.55, gain: 0.045, attack: 0.12, delay: 0.12 });
    this.noise({ dur: 0.5, gain: 0.05, type: 'lowpass', f0: 300, f1: 900, delay: 0.05 });
    this.notePlayed('summonPulse');
  }

  /** Low brass + water-roar stinger for the Tide Leviathan. */
  playBossRoar(): void {
    if (!this.allow('bossRoar', 1200)) return;
    this.tone({ type: 'sawtooth', f0: 58, f1: 41, dur: 1.2, gain: 0.11, attack: 0.08 });
    this.tone({ type: 'triangle', f0: 87, f1: 65, dur: 1.1, gain: 0.09, attack: 0.08, delay: 0.05 });
    this.noise({ dur: 1.1, gain: 0.1, type: 'lowpass', f0: 240, f1: 620, q: 1.1, delay: 0.05 });
    this.notePlayed('bossRoar');
  }

  // ---------------------------------------------------------------------------
  // Procedural music (Gem: 96 BPM, D Dorian / D Aeolian, three moods)
  // ---------------------------------------------------------------------------

  get musicEnabled(): boolean {
    return this.musicEnabledFlag;
  }

  getMusicEnabled(): boolean {
    return this.musicEnabledFlag;
  }

  /** Toggle music independently from SFX. Saved with the other sound prefs. */
  setMusicEnabled(on: boolean): void {
    this.musicEnabledFlag = !!on;
    this.savePrefs();
    if (this.musicEnabledFlag) this.maybeStartMusic();
    else this.stopMusic();
  }

  toggleMusic(): boolean {
    this.setMusicEnabled(!this.musicEnabledFlag);
    return this.musicEnabledFlag;
  }

  /**
   * Tell the music what is on screen. 'menu' plays the sparse menu mood;
   * 'match' plays Build and crossfades to Battle on combat heat;
   * 'build' forces Build; 'battle' forces Battle. Call on every screen change.
   */
  setMood(mood: SoundMood): void {
    if (mood !== 'menu' && mood !== 'match' && mood !== 'build' && mood !== 'battle') return;
    this.moodMode = mood;
    if (mood === 'menu') {
      this.heatTarget = 0;
      this.combatHeat = 0;
      this.battleHoldUntil = -1e9;
    } else if (mood === 'battle') {
      this.heatTarget = 1;
      this.lastCombatAt = performance.now();
      this.battleHoldUntil = this.lastCombatAt + BATTLE_HOLD_MS;
    } else if (mood === 'build') {
      this.heatTarget = 0;
      this.battleHoldUntil = -1e9;
    }
    this.updateMusicBusLevels();
  }

  /** Report combat intensity 0..1 (damage dealt/taken, engaged units, base alerts). */
  reportCombat(intensity = 0.7): void {
    const v = clamp(Number.isFinite(intensity) ? intensity : 0.7, 0, 1);
    if (v <= 0.001) return;
    const now = performance.now();
    this.lastCombatAt = now;
    this.heatTarget = Math.max(this.heatTarget, v);
    if (this.combatHeat > 0.65 || v > 0.65) this.battleHoldUntil = now + BATTLE_HOLD_MS;
  }

  /** Alias kept simple for callers that just want to bump the heat. */
  pulseCombat(intensity = 0.7): void {
    this.reportCombat(intensity);
  }

  getCombatHeat(): number {
    return this.combatHeat;
  }

  private musicAllowed(): boolean {
    return !!(this.ctx && this.musicGain && this.unlocked && this.musicEnabledFlag && !this.mutedFlag);
  }

  private maybeStartMusic(): void {
    if (this.musicTimer !== null) return;
    if (!this.musicAllowed()) return;
    const ctx = this.ctx as AudioContext;
    if (ctx.state !== 'running') return;
    this.lastHeatTick = performance.now();
    this.stepIndex = 0;
    this.barIndex = 0;
    this.combatHeat = this.moodMode === 'menu' ? 0 : this.combatHeat;
    this.nextStepTime = ctx.currentTime + 0.12;
    this.musicEverStarted = true;
    this.updateMusicBusLevels(true);
    this.musicTimer = window.setInterval(() => this.musicTick(), MUSIC_TICK_MS);
  }

  /** Stop the scheduler and every sounding music voice (mute / music off). */
  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    for (const v of this.musicVoices) {
      for (const node of v.nodes) {
        try {
          node.stop();
        } catch {
          // Already stopped.
        }
      }
    }
    this.musicVoices = [];
    this.menuLevel = 0;
    this.buildLevel = 0;
    this.battleLevel = 0;
    const ctx = this.ctx;
    if (ctx) {
      for (const bus of [this.menuBus, this.buildBus, this.battleBus]) {
        try {
          bus?.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        } catch {
          // Ignore automation errors.
        }
      }
    }
  }

  private pruneMusicVoices(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.musicVoices.length === 0) return;
    this.musicVoices = this.musicVoices.filter((v) => v.ends > now - 0.05);
  }

  private voiceBudget(): boolean {
    this.pruneMusicVoices();
    return this.musicVoices.length < MAX_MUSIC_VOICES;
  }

  private musicTick(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.musicAllowed()) {
      this.stopMusic();
      return;
    }
    if (ctx.state !== 'running') {
      // Tab hidden or audio suspended: keep the clock parked so we resume cleanly.
      this.nextStepTime = ctx.currentTime + 0.1;
      return;
    }
    this.updateHeat();
    this.updateMusicBusLevels();
    if (this.nextStepTime < ctx.currentTime - 0.6) this.nextStepTime = ctx.currentTime + 0.05;
    let guard = 0;
    while (this.nextStepTime < ctx.currentTime + MUSIC_LOOKAHEAD && guard++ < 8) {
      this.scheduleStep(this.stepIndex, this.barIndex, this.nextStepTime);
      this.nextStepTime += MUSIC_STEP;
      this.stepIndex++;
      if (this.stepIndex >= 16) {
        this.stepIndex = 0;
        this.barIndex++;
      }
    }
  }

  private updateHeat(): void {
    const now = performance.now();
    const dt = clamp((now - this.lastHeatTick) / 1000, 0, 1);
    this.lastHeatTick = now;
    if (this.moodMode === 'menu') {
      this.heatTarget = 0;
      this.combatHeat = 0;
      return;
    }
    if (this.moodMode === 'build') {
      this.heatTarget = 0;
    } else if (this.moodMode === 'battle') {
      this.heatTarget = 1;
    }
    if (this.combatHeat > 0.65 && this.moodMode === 'match') {
      this.battleHoldUntil = Math.max(this.battleHoldUntil, now + BATTLE_HOLD_MS);
    }
    if (this.moodMode === 'match') {
      if (now < this.battleHoldUntil) {
        // Hold the Battle layer through the cooldown so skirmishes do not flap.
        this.heatTarget = Math.max(this.heatTarget, 0.66);
      } else if (now - this.lastCombatAt > 1500) {
        this.heatTarget *= Math.exp(-dt / 1.6);
        if (this.heatTarget < 0.01) this.heatTarget = 0;
      }
    }
    // Smooth toward the target (about 1 s to settle; the crossfade zone spans ~2.5 s of heat change).
    this.combatHeat += (this.heatTarget - this.combatHeat) * clamp(dt / 0.9, 0, 1);
    this.combatHeat = clamp(this.combatHeat, 0, 1);
  }

  private updateMusicBusLevels(immediate = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.menuBus || !this.buildBus || !this.battleBus) return;
    let menu = 0;
    let build = 0;
    let battle = 0;
    if (this.moodMode === 'menu') {
      menu = 1;
    } else if (this.moodMode === 'build') {
      build = 1;
    } else if (this.moodMode === 'battle') {
      battle = 1;
    } else {
      const h = this.combatHeat;
      if (h <= 0.25) {
        build = 1;
      } else if (h >= 0.65) {
        battle = 1;
      } else {
        const t = (h - 0.25) / 0.4;
        build = Math.cos((t * Math.PI) / 2);
        battle = Math.sin((t * Math.PI) / 2);
      }
    }
    this.menuLevel = menu;
    this.buildLevel = build;
    this.battleLevel = battle;
    const now = ctx.currentTime;
    const apply = (bus: GainNode, target: number): void => {
      try {
        if (immediate) {
          bus.gain.cancelScheduledValues(now);
          bus.gain.setValueAtTime(target, now);
        } else {
          bus.gain.setTargetAtTime(target, now, target > bus.gain.value ? 0.5 : 0.9);
        }
      } catch {
        // Ignore automation errors.
      }
    };
    apply(this.menuBus, menu);
    apply(this.buildBus, build);
    apply(this.battleBus, battle);
  }

  private musicAudibleMood(): MusicAudibleMood {
    if (!this.musicAllowed() || this.musicTimer === null) return 'off';
    if (this.moodMode === 'menu') return 'menu';
    if (this.moodMode === 'build') return 'build';
    if (this.moodMode === 'battle') return 'battle';
    if (this.combatHeat > 0.65) return 'battle';
    if (this.combatHeat > 0.25) return 'crossfade';
    return 'build';
  }

  // --- Music voices (all routed through a bus -> musicGain -> master) ---

  private mOsc(
    bus: GainNode,
    type: OscillatorType,
    f0: number,
    f1: number | null,
    t0: number,
    dur: number,
    gain: number,
    attack = 0.01,
    cutoff?: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.voiceBudget()) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      const f = Math.max(20, f0);
      osc.frequency.setValueAtTime(f, t0);
      if (f1 != null && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain), t0 + Math.max(0.004, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      let tail: AudioNode = g;
      if (cutoff != null) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 0.7;
        lp.frequency.value = cutoff;
        g.connect(lp);
        tail = lp;
      }
      osc.connect(g);
      tail.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
      this.musicVoices.push({ nodes: [osc], ends: t0 + dur + 0.04 });
      this.musicNotesScheduled++;
    } catch {
      // Ignore scheduling failures.
    }
  }

  private mNoise(
    bus: GainNode,
    t0: number,
    dur: number,
    gain: number,
    type: BiquadFilterType,
    f0: number,
    q = 0.8,
  ): void {
    const ctx = this.ctx;
    const buf = this.noiseBuffer;
    if (!ctx || !buf || !this.voiceBudget()) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.value = Math.max(40, f0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(bus);
      src.start(t0, (this.musicNotesScheduled * 0.137) % 0.5);
      src.stop(t0 + dur + 0.03);
      this.musicVoices.push({ nodes: [src], ends: t0 + dur + 0.04 });
      this.musicNotesScheduled++;
    } catch {
      // Ignore scheduling failures.
    }
  }

  /** Bright FM crystal chime: carrier sine with a 2.76x modulator. */
  private mChime(bus: GainNode, f: number, t0: number, gain: number, dur = 1.1): void {
    const ctx = this.ctx;
    if (!ctx || this.musicVoices.length + 2 > MAX_MUSIC_VOICES) return;
    this.pruneMusicVoices();
    if (this.musicVoices.length + 2 > MAX_MUSIC_VOICES) return;
    try {
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.value = f;
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.value = f * 2.76;
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(f * 1.5, t0);
      modGain.gain.exponentialRampToValueAtTime(f * 0.05, t0 + dur * 0.6);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      carrier.connect(g);
      g.connect(bus);
      carrier.start(t0);
      mod.start(t0);
      carrier.stop(t0 + dur + 0.03);
      mod.stop(t0 + dur + 0.03);
      this.musicVoices.push({ nodes: [carrier, mod], ends: t0 + dur + 0.04 });
      this.musicNotesScheduled++;
    } catch {
      // Ignore scheduling failures.
    }
  }

  /** One bar (16 steps) of the selected moods, scheduled at an absolute ctx time. */
  private scheduleStep(step: number, bar: number, t: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // --- MENU: sparse, ancient, inviting ---
    if (this.menuLevel > 0.02 && this.menuBus) {
      const bus = this.menuBus;
      if (step === 0 && bar % 2 === 0) {
        this.mOsc(bus, 'triangle', NOTE.D2, null, t, 5.3, 0.05, 0.9, 400);
        this.mOsc(bus, 'triangle', NOTE.A2, null, t + 0.04, 5.2, 0.034, 1.1, 380);
      }
      const arpSteps: Record<number, number> = { 0: 0, 3: 1, 6: 2, 10: 3, 12: 4 };
      if (step in arpSteps) {
        const notes = [NOTE.D4, NOTE.A4, NOTE.F4, NOTE.C5, NOTE.G4, NOTE.D5, NOTE.A4, NOTE.F4];
        const f = notes[(bar * 2 + arpSteps[step]) % notes.length];
        this.mOsc(bus, 'triangle', f, null, t, 0.42, 0.05, 0.006, 2200);
      }
      if (step === 8 && bar % 4 === 3) {
        this.mChime(bus, bar % 8 === 3 ? NOTE.A5 : NOTE.D6, t, 0.03, 1.2);
      }
    }
    // --- BUILD: steady, focused, grounded ---
    if (this.buildLevel > 0.02 && this.buildBus) {
      const bus = this.buildBus;
      if (step === 0 && bar % 2 === 0) {
        this.mOsc(bus, 'triangle', NOTE.D2, null, t, 5.3, 0.038, 0.8, 380);
        this.mOsc(bus, 'triangle', NOTE.A2, null, t + 0.04, 5.2, 0.026, 1.0, 360);
      }
      if (step === 0 || step === 8) {
        // Frame drum: pitched sine drop + short brush.
        this.mOsc(bus, 'sine', 94, 44, t, 0.2, 0.15, 0.004);
        this.mNoise(bus, t, 0.07, 0.045, 'bandpass', 720, 0.9);
      }
      if (step % 2 === 0) {
        const ost = [NOTE.D3, NOTE.A3, NOTE.D4, NOTE.C4, NOTE.D3, NOTE.A3, NOTE.F4, NOTE.C4];
        this.mOsc(bus, 'triangle', ost[step / 2], null, t, 0.3, 0.052, 0.006, 2100);
      }
      if (bar % 8 === 7 && (step === 0 || step === 4 || step === 8 || step === 12)) {
        // Light recorder motif every 8 bars.
        const motif = [NOTE.A4, NOTE.C5, NOTE.D5, NOTE.C5];
        const f = motif[step / 4];
        this.mOsc(bus, 'triangle', f, null, t, 0.52, 0.042, 0.07, 1700);
        this.mOsc(bus, 'sine', f * 2, null, t, 0.36, 0.012, 0.09);
      }
    }
    // --- BATTLE: urgent, driving, readable ---
    if (this.battleLevel > 0.02 && this.battleBus) {
      const bus = this.battleBus;
      if (step === 0 || step === 8) {
        const low = bar % 2 === 0;
        this.mOsc(bus, 'sawtooth', low ? NOTE.D2 : NOTE.G2, null, t, 1.22, 0.045, 0.05, 560);
        this.mOsc(bus, 'sawtooth', low ? NOTE.A2 : NOTE.D3, null, t + 0.01, 1.2, 0.03, 0.06, 520);
      }
      if (step % 2 === 0) {
        // Double-time war-drum toms (8th notes), accented on phrase beats.
        const accent = step === 0 || step === 6 || step === 8 || step === 14;
        this.mOsc(bus, 'sine', accent ? 108 : 82, accent ? 52 : 44, t, 0.22, accent ? 0.16 : 0.1, 0.004);
        if (accent) this.mNoise(bus, t, 0.05, 0.04, 'bandpass', 1100, 1.0);
      }
      if (step % 2 === 0) {
        const ost = [NOTE.D4, NOTE.D4, NOTE.A4, NOTE.D4, NOTE.C5, NOTE.D4, NOTE.A4, NOTE.F4];
        this.mOsc(bus, 'triangle', ost[step / 2], null, t, 0.14, 0.04, 0.005, 2500);
      }
    }
  }

  /** Small debug snapshot used by automated checks. */
  getDebug(): {
    unlocked: boolean;
    contextState: string;
    muted: boolean;
    volume: number;
    musicEnabled: boolean;
    musicMood: MusicAudibleMood;
    combatHeat: number;
    musicVoices: number;
    musicStarted: boolean;
    musicSchedulerActive: boolean;
    musicNotes: number;
    totalPlayed: number;
    played: Record<string, number>;
  } {
    this.pruneMusicVoices();
    return {
      unlocked: this.unlocked,
      contextState: this.ctx ? this.ctx.state : 'none',
      muted: this.mutedFlag,
      volume: this.volumeValue,
      musicEnabled: this.musicEnabledFlag,
      musicMood: this.musicAudibleMood(),
      combatHeat: Math.round(this.combatHeat * 1000) / 1000,
      musicVoices: this.musicVoices.length,
      musicStarted: this.musicEverStarted,
      musicSchedulerActive: this.musicTimer !== null,
      musicNotes: this.musicNotesScheduled,
      totalPlayed: this.totalPlayed,
      played: { ...this.playedCounts },
    };
  }
}
