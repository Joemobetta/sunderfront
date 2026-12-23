import type { GameCommand } from '../game/commands';
import type { MapId, Team } from '../game/types';

export const GRACE_MS = 30000;
export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;
export const TICK_DT = 1 / TICK_RATE;
export const INPUT_DELAY_TICKS = 3;
export const MP_MAP_ID: MapId = 'ashfall-basin';
export const MP_WS_URL = 'wss://mp.joemobetta.com/ws';

export type ConnStatus = 'offline' | 'connecting' | 'online' | 'reconnecting';
export type RoomPhase = 'lobby' | 'playing' | 'over';

export interface SeatPublic {
  seat: Team;
  name: string;
  ready: boolean;
  connected: boolean;
  left: boolean;
  disconnectedAt: number | null;
  claimAt: number | null;
}

export interface RoomView {
  code: string;
  phase: RoomPhase;
  seed: number;
  mapId: string;
  now: number;
  seats: [SeatPublic | null, SeatPublic | null];
  winner: Team | null;
  reason: string | null;
  finalTick: number | null;
  startedAt: number | null;
}

export interface LogEntry {
  tick: number;
  seat: Team;
  cmds: GameCommand[];
}

export interface OverInfo {
  winner: Team;
  reason: string;
  finalTick: number;
  simReason?: string;
}

export type ServerMsg =
  | { t: 'welcome'; seat: Team; room: RoomView; resumeTick: number; log: LogEntry[]; over: OverInfo | null }
  | { t: 'room'; room: RoomView }
  | { t: 'start'; room: RoomView; seed: number; mapId: string; startedAt: number }
  | { t: 'input'; seat: Team; tick: number; cmds: GameCommand[] }
  | { t: 'resync'; seat: Team; fromTick: number }
  | { t: 'over'; winner: Team; reason: string; finalTick: number; simReason?: string }
  | { t: 'error'; code: string; message: string; fatal?: boolean }
  | { t: 'pong' };

export type ClientMsg =
  | { t: 'ready'; ready: boolean }
  | { t: 'map'; mapId: MapId }
  | { t: 'start' }
  | { t: 'input'; tick: number; cmds: GameCommand[] }
  | { t: 'finish'; tick: number; winner: Team; simReason?: string }
  | { t: 'claim' }
  | { t: 'leave' }
  | { t: 'ping' };

export interface OnlineLobbyView {
  code: string;
  link: string;
  seat: Team;
  yourName: string;
  opponentName: string | null;
  opponentReady: boolean;
  yourReady: boolean;
  opponentConnected: boolean;
  opponentLeft: boolean;
  isHost: boolean;
  mapId: MapId;
  status: ConnStatus;
  error?: string;
}

export interface OnlineBarState {
  visible: boolean;
  localName: string;
  localColor: string;
  opponentColor: string;
  opponentName: string;
  connectionText: string;
  connectionTone: 'good' | 'warn' | 'bad';
  claimRemainingMs: number | null;
  canClaim: boolean;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeRoomCode(raw: string | null | undefined): string {
  if (!raw) return '';
  let s = String(raw).trim();
  if (/room=/i.test(s) || /^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s, 'https://sunderfront.invalid');
      const r = u.searchParams.get('room');
      if (r) s = r;
    } catch {
      // Keep the raw text and clean it below.
    }
  }
  s = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length >= 4 && s.length <= 10 ? s : '';
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ROOM_ALPHABET[b % ROOM_ALPHABET.length];
  return out;
}

export function generateToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function cleanName(raw: string | null | undefined, fallback: string): string {
  let s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  if (!s) s = fallback;
  return s;
}

export function buildInviteLink(code: string): string {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('room', code);
  return u.toString();
}

export function inviteCodeFromLocation(): string {
  try {
    return normalizeRoomCode(new URL(window.location.href).searchParams.get('room'));
  } catch {
    return '';
  }
}

export function clearRoomFromLocation(): void {
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete('room');
    const next = `${u.pathname}${u.search}${u.hash}`;
    window.history.replaceState(null, '', next);
  } catch {
    // Ignore history failures in restricted browsers.
  }
}

export function writeRoomToLocation(code: string): void {
  try {
    const u = new URL(window.location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('room', code);
    window.history.replaceState(null, '', u.toString());
  } catch {
    // Ignore history failures in restricted browsers.
  }
}

const tokenKey = (code: string): string => `sunderfront.mp.token.${code}`;
const nameKey = 'sunderfront.mp.name';

export function loadRoomToken(code: string): string | null {
  try {
    return window.sessionStorage.getItem(tokenKey(code));
  } catch {
    return null;
  }
}

export function saveRoomToken(code: string, token: string): void {
  try {
    window.sessionStorage.setItem(tokenKey(code), token);
  } catch {
    // Private mode can block session storage; the match still works until reload.
  }
}

export function clearRoomToken(code: string): void {
  try {
    window.sessionStorage.removeItem(tokenKey(code));
  } catch {
    // Ignore.
  }
}

export function loadPreferredName(): string {
  try {
    return cleanName(window.localStorage.getItem(nameKey), '');
  } catch {
    return '';
  }
}

export function savePreferredName(name: string): void {
  try {
    window.localStorage.setItem(nameKey, name);
  } catch {
    // Ignore.
  }
}
