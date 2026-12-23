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

interface SoundPrefs {
  muted: boolean;
  volume: number;
}

const STORAGE_KEY = 'sunderfront.sound.v1';
const MAX_STARTS_PER_WINDOW = 12;
const RATE_WINDOW_MS = 220;
/** Default slider volume for a new player. Gentle enough for phone speakers. */
const DEFAULT_VOLUME = 0.6;
/** Scales the slider (0..1) down to a safe master gain. */
const MASTER_SCALE = 0.5;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private mutedFlag = false;
  private volumeValue = DEFAULT_VOLUME;
  private unlocked = false;
  private installCalled = false;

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
        master.connect(toneFilter);
        toneFilter.connect(limiter);
        limiter.connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
        this.noiseBuffer = this.makeNoise(ctx);
        ctx.addEventListener?.('statechange', () => {
          // If the browser suspends audio (tab switch, phone call), resume on next chance.
          if (this.ctx === ctx && ctx.state === 'suspended' && this.unlocked) {
            void ctx.resume().catch(() => {});
          }
        });
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    } catch {
      // Sound is optional: ignore unavailable or blocked audio hardware.
    }
  }

  setMuted(muted: boolean): void {
    this.mutedFlag = !!muted;
    this.applyGain();
    this.savePrefs();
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
    } catch {
      // Private mode or bad stored data: keep defaults.
    }
  }

  private savePrefs(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted: this.mutedFlag, volume: this.volumeValue }));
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

  /** Small debug snapshot used by automated checks. */
  getDebug(): {
    unlocked: boolean;
    contextState: string;
    muted: boolean;
    volume: number;
    totalPlayed: number;
    played: Record<string, number>;
  } {
    return {
      unlocked: this.unlocked,
      contextState: this.ctx ? this.ctx.state : 'none',
      muted: this.mutedFlag,
      volume: this.volumeValue,
      totalPlayed: this.totalPlayed,
      played: { ...this.playedCounts },
    };
  }
}
