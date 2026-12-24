import { Ticker } from 'pixi.js';
import { AIController } from './game/ai';
import {
  BUILDING_DEFS,
  BUILD_TABS,
  DIFFICULTY_META,
  DOCTRINE_BY_DIFFICULTY,
  ECONOMY,
  ELITES,
  TEAM_COLORS,
  UNIT_DEFS,
  UNIT_TABS,
  buildTabCards,
  buildTabFor,
  unitDef,
} from './game/defs';
import { SoundManager } from './audio/sound';
import { MAP_HEIGHT, MAP_WIDTH, isMapId, resolveMapId } from './game/map';
import { Simulation } from './game/sim';
import type {
  BuildingKind,
  Difficulty,
  MapId,
  PlacementResult,
  SimEvent,
  Team,
  Unit,
  UnitKind,
  Wreck,
} from './game/types';
import { Lockstep } from './net/lockstep';
import {
  GRACE_MS,
  MP_WS_URL,
  buildInviteLink,
  cleanName,
  clearRoomFromLocation,
  clearRoomToken,
  generateRoomCode,
  generateToken,
  inviteCodeFromLocation,
  loadPreferredName,
  loadRoomToken,
  normalizeRoomCode,
  savePreferredName,
  saveRoomToken,
  writeRoomToLocation,
  type ConnStatus,
  type OnlineBarState,
  type OnlineLobbyView,
  type OverInfo,
  type RoomView,
  type ServerMsg,
} from './net/protocol';
import { RoomClient } from './net/roomClient';
import { Renderer } from './render/renderer';
import { BUILDING_VISUAL_SIZE, UNIT_VISUAL_SIZE } from './render/textures';
import { Hud, type AppMode, type HudContext } from './ui/hud';

interface SoundExtras {
  setMusicEnabled?: (on: boolean) => void;
  getMusicEnabled?: () => boolean;
  setMood?: (mood: 'menu' | 'build' | 'battle') => void;
  pulseCombat?: (amount?: number) => void;
}

type Gesture =
  | { type: 'none' }
  | { type: 'touch'; id: number; startX: number; startY: number; moved: boolean }
  | { type: 'left'; id: number; startX: number; startY: number; moved: boolean; shift: boolean }
  | { type: 'right'; id: number; startX: number; startY: number; lastX: number; lastY: number; panning: boolean }
  | { type: 'middle'; id: number; lastX: number; lastY: number }
  | { type: 'pan'; id: number; lastX: number; lastY: number }
  | { type: 'box'; id: number; startX: number; startY: number; shift: boolean; fromTouch: boolean }
  | { type: 'place'; id: number }
  | { type: 'pinch' };

const PAN_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function isBuilding(e: Unit | { queue?: unknown }): boolean {
  return (e as { queue?: unknown }).queue !== undefined;
}

export class App {
  private sim!: Simulation;
  private ai!: AIController;
  private renderer!: Renderer;
  private hud!: Hud;
  private canvas!: HTMLCanvasElement;

  private mode: AppMode = 'briefing';
  private difficulty: Difficulty = 'normal';
  private selection: number[] = [];
  private placementKind: BuildingKind | null = null;
  private placementBuilderId: number | null = null;
  private placementResult: PlacementResult | null = null;
  private ghostPos: { x: number; y: number } | null = null;
  private attackMoveMode = false;
  private boxMode = false;
  private hoverId: number | null = null;
  private hoverWreckId: number | null = null;
  private buildTabId = 'econ';
  private unitTabId = 'assault';
  private selectedMapId: MapId = 'ashfall-basin';
  private sound = new SoundManager();
  private lastMouseWorld: { x: number; y: number } | null = null;

  private keys = new Set<string>();
  private activeTouches = new Map<number, { x: number; y: number }>();
  private gesture: Gesture = { type: 'none' };
  private pinch: { startDist: number; startZoom: number; lastMidX: number; lastMidY: number } | null = null;
  private suppressId: number | null = null;

  private uiTimer = 0;
  private lastClick = { id: -1, time: 0 };
  private lastInsetTop = -1;
  private lastInsetBottom = -1;

  // Online 1v1 state
  private localTeam: Team = 0;
  private online = false;
  private onlinePhase: 'none' | 'connecting' | 'lobby' | 'playing' | 'ended' = 'none';
  private roomClient: RoomClient | null = null;
  private lockstep: Lockstep | null = null;
  private onlineRoom: RoomView | null = null;
  private onlineRoomAt = 0;
  private onlineStatus: ConnStatus = 'offline';
  private onlineSeat: Team = 0;
  private onlineToken: string | null = null;
  private onlineCode: string | null = null;
  private onlineLink = '';
  private onlineNames: [string, string] = ['Vanguard', 'Challenger'];
  private lobbyOpen = false;
  private onlineMenuOpen = false;
  private creatingRoom = false;
  private createAttempts = 0;
  private serverOver: OverInfo | null = null;
  private onlineResultShown = false;
  private overFallbackTimer: number | null = null;

  async init(): Promise<void> {
    this.sound.installUnlock();
    this.sim = new Simulation();
    this.ai = new AIController();
    this.renderer = new Renderer();
    const stage = document.getElementById('stage');
    if (!stage) throw new Error('Missing #stage');
    await this.renderer.init(stage, this.sim);
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

    this.hud = new Hud({
      onStart: () => this.startBattle(),
      onResume: () => this.handleResume(),
      onRestart: () => this.restartBattle(),
      onTogglePause: () => this.togglePause(),
      onHelpFromGame: () => this.openHelpFromGame(),
      onHelpClosed: () => this.closeHelpToGame(),
      onCancelPlacement: () => this.cancelPlacement(),
      onFocusCommander: () => this.focusCommander(),
      onToggleBox: () => this.toggleBoxMode(),
      onMinimapJump: (wx, wy) => this.jumpFromMinimap(wx, wy),
      onCard: (kind, shift) => this.handleCard(kind, shift),
      onDeckAction: (action) => this.handleDeckAction(action),
      onDifficulty: (difficulty) => {
        this.difficulty = difficulty;
      },
      onBuildTab: (tabId) => this.setBuildTab(tabId),
      onUnitTab: (tabId) => this.setUnitTab(tabId),
      onCancelBlueprint: (blueprintId) => this.cancelBlueprint(blueprintId),
      onCancelFactoryItem: (index) => this.cancelFactoryItem(index),
      onPlayOnline: () => this.openOnlineHome(),
      onCreateMatch: (name) => this.handleCreateMatch(name),
      onJoinMatch: (codeOrLink, name) => this.handleJoinMatch(codeOrLink, name),
      onReadyToggle: () => this.handleReadyToggle(),
      onStartOnline: () => this.handleStartOnline(),
      onLeaveRoom: () => this.handleLeaveRoom(),
      onLeaveMatch: () => this.handleLeaveMatch(),
      onClaimWin: () => this.handleClaimWin(),
      onBackToMenu: () => this.handleBackToMenu(),
      onOnlineAgain: () => this.handleOnlineAgain(),
      onMapPick: (mapId) => this.handleMapPick(mapId),
      onToggleMute: () => this.handleToggleMute(),
      onToggleMusic: () => this.handleToggleMusic(),
      onVolumeChange: (volume) => this.handleVolumeChange(volume),
      onJumpToAttack: (wx, wy) => this.jumpToAttack(wx, wy),
    });
    this.syncSoundUi();
    this.setMusicMood('menu');
    this.hud.setMapInfo(this.selectedMapId);
    this.hud.setMinimap(this.renderer.bank.terrainCanvas);

    this.hud.updateLayoutVars();
    this.syncCameraInsets(true);
    this.setupInitialCamera();

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.bindCanvasEvents();

    const cmd = this.sim.getCommander(this.localTeam);
    if (cmd) this.selection = [cmd.id];

    this.mode = 'briefing';
    this.refreshUi();
    const inviteCode = inviteCodeFromLocation();
    if (inviteCode) {
      const token = loadRoomToken(inviteCode);
      if (token) {
        this.resumeOnline(inviteCode, token);
      } else {
        this.openJoinInvite(inviteCode);
      }
    } else {
      this.hud.showBriefing(this.difficulty, this.selectedMapId);
    }

    this.renderer.app!.ticker.add(this.frame);

    // Small debug hook for automated checks; not needed for play.
    (window as unknown as { __sunderfront?: App }).__sunderfront = this;
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  private setupInitialCamera(): void {
    const cam = this.renderer.camera;
    const app = this.renderer.app!;
    cam.setViewport(app.screen.width, app.screen.height);
    this.syncCameraInsets(true);
    const cmd = this.sim.getCommander(this.localTeam);
    const phone = window.innerWidth <= 760;
    cam.zoom = phone ? 0.7 : 0.88;
    if (cmd) {
      if (phone) cam.centerOn(cmd.x + 40, cmd.y - 25);
      else cam.centerOn(cmd.x + 150, cmd.y - 90);
    } else {
      cam.centerOn(MAP_WIDTH / 2, MAP_HEIGHT / 2);
    }
  }

  private handleMapPick(raw: string): void {
    if (!isMapId(raw)) return;
    this.selectedMapId = raw;
    if (this.onlinePhase === 'lobby') {
      if (this.onlineSeat === 0) this.roomClient?.send({ t: 'map', mapId: raw });
      return;
    }
    // Solo briefing or the online home backdrop: rebuild the visible backdrop for the picked map.
    if (this.mode === 'briefing') {
      this.sim = new Simulation(0, undefined, raw);
      this.ai = new AIController(this.difficulty);
      this.selection = [];
      this.clearTransientModes();
      this.renderer.localTeam = 0;
      this.renderer.fogEnabled = false;
      this.renderer.reset(this.sim);
      this.hud.setMinimap(this.renderer.bank.terrainCanvas);
      this.hud.setMapInfo(raw);
      this.setupInitialCamera();
      const cmd = this.sim.getCommander(0);
      if (cmd) this.selection = [cmd.id];
      this.refreshUi();
    }
  }

  private soundExtras(): SoundExtras {
    return this.sound as unknown as SoundExtras;
  }

  private syncSoundUi(): void {
    const music = this.soundExtras().getMusicEnabled?.() ?? true;
    this.hud.setSoundState(this.sound.muted, this.sound.volume, music);
  }

  private setMusicMood(mood: 'menu' | 'build' | 'battle'): void {
    this.soundExtras().setMood?.(mood);
  }

  private handleToggleMusic(): void {
    this.sound.unlock();
    const extras = this.soundExtras();
    const next = !(extras.getMusicEnabled?.() ?? true);
    extras.setMusicEnabled?.(next);
    this.syncSoundUi();
  }

  private handleToggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMuted();
    this.syncSoundUi();
  }

  private handleVolumeChange(volume: number): void {
    this.sound.unlock();
    this.sound.setVolume(volume);
    this.syncSoundUi();
  }

  private jumpToAttack(wx: number, wy: number): void {
    if (this.mode !== 'playing') return;
    this.renderer.camera.centerOn(wx, wy);
    if (this.placementKind) {
      this.ghostPos = null;
      this.updatePlacementPreview();
    }
  }

  private startBattle(): void {
    if (this.mode !== 'briefing') return;
    this.localTeam = 0;
    this.online = false;
    this.onlinePhase = 'none';
    this.lobbyOpen = false;
    this.renderer.localTeam = 0;
    this.renderer.fogEnabled = false;
    this.sim = new Simulation(0, undefined, this.selectedMapId);
    this.ai = new AIController(this.difficulty);
    this.hud.resetTransient();
    this.hud.showGloamInfo(this.sim.strain, DOCTRINE_BY_DIFFICULTY[this.difficulty]);
    this.setMusicMood('build');
    this.selection = [];
    this.placementKind = null;
    this.placementBuilderId = null;
    this.placementResult = null;
    this.ghostPos = null;
    this.hoverId = null;
    this.hoverWreckId = null;
    this.buildTabId = 'econ';
    this.unitTabId = 'assault';
    this.renderer.reset(this.sim);
    this.hud.setMinimap(this.renderer.bank.terrainCanvas);
    this.hud.setMapInfo(this.sim.mapId);
    this.renderer.hoverWreckId = null;
    this.setupInitialCamera();
    this.mode = 'playing';
    this.hud.hideOverlay();
    this.updateOnlineBarNow();
    const cmd = this.sim.getCommander(0);
    if (cmd) this.selection = [cmd.id];
    this.uiTimer = 0;
    this.refreshUi();
    this.hud.toast(`Commander online — ${DIFFICULTY_META[this.difficulty].name} difficulty.`, 'info', 3000);
  }

  private pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.clearTransientModes();
    this.mode = 'paused';
    this.keys.clear();
    this.gesture = { type: 'none' };
    this.hud.showSelectionBox(null);
    this.hud.showPause();
    this.refreshUi();
  }

  private resumeGame(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.hud.hideOverlay();
    this.uiTimer = 0;
    this.refreshUi();
  }

  private togglePause(): void {
    if (this.online && this.onlinePhase === 'playing') {
      this.toggleOnlineMenu();
      return;
    }
    if (this.mode === 'playing') this.pauseGame();
    else if (this.mode === 'paused' && this.hud.getOverlayType() === 'pause') this.resumeGame();
  }

  private openHelpFromGame(): void {
    if (this.mode !== 'playing') return;
    if (this.online) {
      this.clearTransientModes();
      this.keys.clear();
      this.gesture = { type: 'none' };
      this.onlineMenuOpen = true;
      this.hud.showOnlineMenu(
        this.currentOpponentName(),
        this.onlineStatus,
        TEAM_COLORS[this.localTeam].primary,
        TEAM_COLORS[(1 - this.localTeam) as Team].primary,
      );
      this.hud.showHelp('online');
      return;
    }
    this.clearTransientModes();
    this.mode = 'paused';
    this.keys.clear();
    this.gesture = { type: 'none' };
    this.hud.showSelectionBox(null);
    this.hud.showHelp('game');
    this.refreshUi();
  }

  private closeHelpToGame(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.hud.hideOverlay();
    this.uiTimer = 0;
    this.refreshUi();
  }

  private restartBattle(): void {
    this.selectedMapId = resolveMapId(this.sim.mapId);
    this.localTeam = 0;
    this.online = false;
    this.renderer.localTeam = 0;
    this.renderer.fogEnabled = false;
    this.sim = new Simulation(0, undefined, this.selectedMapId);
    this.ai = new AIController(this.difficulty);
    this.hud.showGloamInfo(this.sim.strain, DOCTRINE_BY_DIFFICULTY[this.difficulty]);
    this.setMusicMood('build');
    this.selection = [];
    this.placementKind = null;
    this.placementBuilderId = null;
    this.placementResult = null;
    this.ghostPos = null;
    this.attackMoveMode = false;
    this.boxMode = false;
    this.hoverId = null;
    this.hoverWreckId = null;
    this.buildTabId = 'econ';
    this.unitTabId = 'assault';
    this.lastMouseWorld = null;
    this.keys.clear();
    this.activeTouches.clear();
    this.gesture = { type: 'none' };
    this.pinch = null;
    this.suppressId = null;
    this.lastClick = { id: -1, time: 0 };
    this.uiTimer = 0;

    this.renderer.reset(this.sim);
    this.hud.setMinimap(this.renderer.bank.terrainCanvas);
    this.hud.setMapInfo(this.selectedMapId);
    this.renderer.hoverWreckId = null;
    this.hud.resetTransient();
    this.hud.showSelectionBox(null);
    this.hud.hideOverlay();
    this.setupInitialCamera();

    const cmd = this.sim.getCommander(0);
    if (cmd) this.selection = [cmd.id];
    this.mode = 'playing';
    this.refreshUi();
    this.hud.toast('New battle started. Good luck, Commander.', 'info', 2800);
  }

  private finishBattle(): void {
    if (this.online) return;
    if (!this.sim.result || this.mode === 'ended') return;
    this.setMusicMood('menu');
    const result = this.sim.result;
    this.clearTransientModes();
    this.mode = 'ended';
    this.keys.clear();
    this.gesture = { type: 'none' };
    this.hud.showSelectionBox(null);
    this.hoverId = null;
    this.refreshUi();
    this.sound.playOutcome(result.winner === this.localTeam);
    this.hud.showResult({
      result,
      time: this.sim.time,
      player: this.sim.players[this.localTeam],
      difficulty: this.difficulty,
    });
  }

  // ---------------------------------------------------------------------------
  // Online 1v1: lobby, room transport, lockstep session, reconnect, results
  // ---------------------------------------------------------------------------

  private defaultHostName(): string {
    return cleanName(loadPreferredName(), 'Vanguard');
  }

  private defaultJoinName(): string {
    return loadPreferredName() || 'Challenger';
  }

  private currentLocalName(): string {
    if (!this.online) return 'Vanguard';
    if (this.onlineRoom) {
      const mine = this.onlineRoom.seats[this.localTeam];
      if (mine?.name) return mine.name;
    }
    return this.localTeam === 0 ? this.onlineNames[0] : this.onlineNames[1];
  }

  private currentOpponentName(): string {
    if (!this.online) return 'Gloam AI';
    if (this.onlineRoom) {
      const opp = this.onlineRoom.seats[(1 - this.localTeam) as Team];
      if (opp?.name) return opp.name;
    }
    return this.onlineNames[(1 - this.localTeam) as Team] || 'Opponent';
  }

  private cleanupOnlineState(clearUrl = true): void {
    this.teardownRoomClient();
    if (this.lockstep) {
      this.lockstep.halt();
      this.lockstep = null;
    }
    if (this.overFallbackTimer !== null) {
      window.clearTimeout(this.overFallbackTimer);
      this.overFallbackTimer = null;
    }
    if (this.onlineCode) clearRoomToken(this.onlineCode);
    if (clearUrl) clearRoomFromLocation();
    this.localTeam = 0;
    this.online = false;
    this.onlinePhase = 'none';
    this.onlineRoom = null;
    this.onlineToken = null;
    this.onlineCode = null;
    this.onlineLink = '';
    this.lobbyOpen = false;
    this.onlineMenuOpen = false;
    this.creatingRoom = false;
    this.createAttempts = 0;
    this.serverOver = null;
    this.onlineResultShown = false;
    this.onlineStatus = 'offline';
    this.renderer.localTeam = 0;
    this.renderer.fogEnabled = false;
    this.updateOnlineBarNow();
  }

  /** Return to the main briefing with a fresh solo backdrop and no room state. */
  private resetToBriefingMenu(): void {
    this.cleanupOnlineState();
    this.sim = new Simulation(0, undefined, this.selectedMapId);
    this.ai = new AIController(this.difficulty);
    this.clearTransientModes();
    this.selection = [];
    this.placementKind = null;
    this.placementBuilderId = null;
    this.placementResult = null;
    this.ghostPos = null;
    this.hoverId = null;
    this.hoverWreckId = null;
    this.buildTabId = 'econ';
    this.unitTabId = 'assault';
    this.lastMouseWorld = null;
    this.keys.clear();
    this.activeTouches.clear();
    this.gesture = { type: 'none' };
    this.pinch = null;
    this.suppressId = null;
    this.lastClick = { id: -1, time: 0 };
    this.uiTimer = 0;
    this.renderer.reset(this.sim);
    this.hud.setMinimap(this.renderer.bank.terrainCanvas);
    this.hud.setMapInfo(this.selectedMapId);
    this.renderer.hoverWreckId = null;
    this.hud.resetTransient();
    this.hud.showSelectionBox(null);
    this.hud.hideOverlay();
    this.setupInitialCamera();
    const cmd = this.sim.getCommander(0);
    if (cmd) this.selection = [cmd.id];
    this.mode = 'briefing';
    this.refreshUi();
    this.updateOnlineBarNow();
    this.setMusicMood('menu');
    this.hud.showBriefing(this.difficulty, this.selectedMapId);
  }

  private openOnlineHome(): void {
    if (this.online && this.onlinePhase === 'playing' && !this.onlineResultShown) return;
    this.cleanupOnlineState();
    this.mode = 'briefing';
    this.lobbyOpen = true;
    this.setMusicMood('menu');
    this.hud.showOnlineHome(this.defaultHostName(), '', this.selectedMapId);
  }

  private openJoinInvite(code: string): void {
    this.cleanupOnlineState();
    const norm = normalizeRoomCode(code) || code;
    this.mode = 'briefing';
    this.lobbyOpen = true;
    this.onlineCode = norm;
    this.onlineLink = buildInviteLink(norm);
    this.hud.showOnlineJoin(norm, this.defaultJoinName(), '');
  }

  private handleCreateMatch(rawName: string): void {
    if (this.online && this.onlinePhase === 'playing') return;
    const name = cleanName(rawName, 'Vanguard');
    savePreferredName(name);
    this.creatingRoom = true;
    this.createAttempts = 0;
    this.startCreateRoom(name);
  }

  private startCreateRoom(name: string): void {
    this.teardownRoomClient();
    const code = generateRoomCode();
    const token = generateToken();
    saveRoomToken(code, token);
    this.onlineCode = code;
    this.onlineToken = token;
    this.onlineLink = buildInviteLink(code);
    this.creatingRoom = true;
    this.lobbyOpen = true;
    this.onlinePhase = 'connecting';
    this.onlineRoom = null;
    this.onlineStatus = 'connecting';
    this.onlineSeat = 0;
    this.mode = 'briefing';
    writeRoomToLocation(code);
    this.hud.showOnlineConnecting(code, 'Creating your room…');
    this.openRoomSocket(code, token, name, true, this.selectedMapId);
  }

  private handleJoinMatch(codeOrLink: string, rawName: string): void {
    if (this.online && this.onlinePhase === 'playing') return;
    const code = normalizeRoomCode(codeOrLink);
    const name = cleanName(rawName, 'Challenger');
    if (!code) {
      const msg = 'Enter a valid invite link or 6-character room code.';
      if (this.onlinePhase === 'none' && this.onlineCode === null) {
        this.hud.showOnlineHome(cleanName(rawName, 'Vanguard'), msg, this.selectedMapId);
      } else {
        this.hud.showOnlineJoin(this.onlineCode ?? '', name, msg);
      }
      return;
    }
    savePreferredName(name);
    const existing = loadRoomToken(code);
    const token = existing ?? generateToken();
    if (!existing) saveRoomToken(code, token);
    this.teardownRoomClient();
    this.creatingRoom = false;
    this.onlineCode = code;
    this.onlineToken = token;
    this.onlineLink = buildInviteLink(code);
    this.onlinePhase = 'connecting';
    this.lobbyOpen = true;
    this.onlineRoom = null;
    this.onlineStatus = 'connecting';
    this.onlineSeat = 0;
    this.mode = 'briefing';
    writeRoomToLocation(code);
    this.hud.showOnlineConnecting(code, existing ? 'Rejoining your room…' : 'Joining the lobby…');
    this.openRoomSocket(code, token, name, false);
  }

  private resumeOnline(code: string, token: string): void {
    this.teardownRoomClient();
    this.creatingRoom = false;
    this.onlineCode = code;
    this.onlineToken = token;
    this.onlineLink = buildInviteLink(code);
    this.onlinePhase = 'connecting';
    this.lobbyOpen = true;
    this.onlineRoom = null;
    this.onlineStatus = 'connecting';
    this.onlineSeat = 0;
    this.mode = 'briefing';
    writeRoomToLocation(code);
    this.hud.showOnlineConnecting(code, 'Reconnecting to your match…');
    this.openRoomSocket(code, token, loadPreferredName() || 'Vanguard', false);
  }

  private teardownRoomClient(): void {
    if (this.roomClient) {
      this.roomClient.close();
      this.roomClient = null;
    }
  }

  private openRoomSocket(room: string, token: string, name: string, create: boolean, mapId?: MapId): void {
    this.teardownRoomClient();
    this.onlineStatus = 'connecting';
    const client = new RoomClient({
      url: MP_WS_URL,
      room,
      token,
      name,
      create,
      mapId: create ? mapId : undefined,
      handlers: {
        onMessage: (msg: ServerMsg) => {
          if (this.roomClient === client) this.handleServerMessage(msg);
        },
        onStatus: (status: ConnStatus) => {
          if (this.roomClient === client) this.handleConnStatus(status);
        },
        onFatal: (code: string, message: string) => {
          if (this.roomClient === client) this.handleRoomFatal(code, message);
        },
      },
    });
    this.roomClient = client;
    client.connect();
  }

  private handleConnStatus(status: ConnStatus): void {
    this.onlineStatus = status;
    if (this.onlinePhase === 'connecting' && this.lobbyOpen && this.onlineCode) {
      if (status === 'reconnecting') this.hud.showOnlineConnecting(this.onlineCode, 'Reconnecting to the room…');
    } else if (this.lobbyOpen && this.onlinePhase === 'lobby' && this.onlineRoom) {
      this.renderLobby();
    }
    this.updateOnlineBarNow();
  }

  private handleRoomFatal(code: string, message: string): void {
    const roomCode = this.onlineCode;
    if (code === 'room_exists' && this.creatingRoom && this.createAttempts < 3) {
      this.createAttempts++;
      if (roomCode) clearRoomToken(roomCode);
      this.startCreateRoom(cleanName(loadPreferredName(), 'Vanguard'));
      return;
    }
    this.teardownRoomClient();
    if (roomCode) clearRoomToken(roomCode);
    clearRoomFromLocation();
    if (this.overFallbackTimer !== null) {
      window.clearTimeout(this.overFallbackTimer);
      this.overFallbackTimer = null;
    }
    if (this.onlinePhase === 'playing' || this.onlinePhase === 'ended') {
      this.hud.toast(message, 'warn', 3200);
      this.resetToBriefingMenu();
      return;
    }
    // Lobby join / resume failed: show the error on the join panel so the player can retry or go back.
    const shownCode = roomCode ?? '';
    this.creatingRoom = false;
    this.onlinePhase = 'none';
    this.onlineRoom = null;
    this.onlineToken = null;
    this.onlineStatus = 'offline';
    this.lobbyOpen = true;
    this.mode = 'briefing';
    if (shownCode) {
      this.onlineCode = shownCode;
      this.onlineLink = buildInviteLink(shownCode);
      this.hud.showOnlineJoin(shownCode, this.defaultJoinName(), message);
    } else {
      this.openOnlineHome();
      this.hud.showOnlineHome(this.defaultHostName(), message, this.selectedMapId);
    }
  }

  private renderLobby(): void {
    if (!this.lobbyOpen || this.onlinePhase !== 'lobby') return;
    const room = this.onlineRoom;
    if (!room || !this.onlineToken) return;
    const seat = this.onlineSeat;
    const mine = room.seats[seat];
    const opp = room.seats[(1 - seat) as Team];
    const view: OnlineLobbyView = {
      code: room.code,
      link: this.onlineLink || buildInviteLink(room.code),
      seat,
      yourName: mine?.name ?? 'You',
      yourReady: !!mine?.ready,
      opponentName: opp?.name ?? null,
      opponentReady: !!opp?.ready,
      opponentConnected: !!opp && opp.connected && !opp.left,
      opponentLeft: !!opp?.left,
      isHost: seat === 0,
      mapId: resolveMapId(room.mapId),
      status: this.onlineStatus,
      error: undefined,
    };
    this.hud.showOnlineRoom(view);
  }

  private handleServerMessage(msg: ServerMsg): void {
    switch (msg.t) {
      case 'welcome': {
        this.onlineSeat = msg.seat;
        this.onlineRoom = msg.room;
        this.onlineRoomAt = performance.now();
        this.onlineStatus = 'online';
        this.onlineCode = msg.room.code;
        this.onlineLink = buildInviteLink(msg.room.code);
        this.onlineNames = [msg.room.seats[0]?.name ?? 'Vanguard', msg.room.seats[1]?.name ?? 'Challenger'];
        if (msg.room.phase === 'lobby') {
          this.creatingRoom = false;
          this.onlinePhase = 'lobby';
          this.lobbyOpen = true;
          this.mode = 'briefing';
          this.selectedMapId = resolveMapId(msg.room.mapId);
          this.renderLobby();
          return;
        }
        const reconstructed: OverInfo | null =
          msg.over ??
          (msg.room.phase === 'over' && msg.room.winner !== null && msg.room.reason
            ? { winner: msg.room.winner, reason: msg.room.reason, finalTick: msg.room.finalTick ?? 0 }
            : null);
        this.beginOnlineSession(
          msg.room.seed,
          this.onlineNames,
          msg.seat,
          msg.resumeTick ?? 0,
          msg.log ?? [],
          msg.room,
          reconstructed,
        );
        return;
      }
      case 'room': {
        const prev = this.onlineRoom;
        this.onlineRoom = msg.room;
        this.onlineRoomAt = performance.now();
        if (this.onlinePhase === 'lobby' && this.lobbyOpen) {
          if (msg.room.phase === 'lobby') {
            this.selectedMapId = resolveMapId(msg.room.mapId);
            this.renderLobby();
          }
          return;
        }
        if (this.online && this.onlinePhase === 'playing' && prev) {
          const oppSeat = (1 - this.localTeam) as Team;
          const was = prev.seats[oppSeat];
          const now = msg.room.seats[oppSeat];
          if (was && now && was.name) {
            if (was.connected && !now.connected && !now.left) {
              this.hud.toast(`${now.name} lost connection. 30s to reconnect.`, 'warn', 3200);
            } else if (!was.connected && now.connected && !was.left) {
              this.hud.toast(`${now.name} reconnected.`, 'good', 2400);
            } else if (!was.left && now.left) {
              this.hud.toast(`${now.name} left the match. You can claim the win.`, 'good', 3200);
            } else if (was.left && !now.left && now.connected) {
              this.hud.toast(`${now.name} reconnected.`, 'good', 2400);
            }
          }
          this.updateOnlineBarNow();
        }
        return;
      }
      case 'start': {
        this.selectedMapId = resolveMapId(msg.mapId || msg.room.mapId);
        const names: [string, string] = [msg.room.seats[0]?.name ?? 'Vanguard', msg.room.seats[1]?.name ?? 'Challenger'];
        this.beginOnlineSession(msg.seed, names, this.onlineSeat, 0, [], msg.room, null);
        return;
      }
      case 'input': {
        if (this.onlinePhase === 'playing' && msg.seat !== this.localTeam) {
          this.lockstep?.receiveRemote(msg.seat, msg.tick, msg.cmds);
        }
        return;
      }
      case 'resync': {
        if (this.onlinePhase === 'playing') this.lockstep?.onResync(msg.seat, msg.fromTick);
        return;
      }
      case 'over': {
        this.handleServerOver({ winner: msg.winner, reason: msg.reason, finalTick: msg.finalTick, simReason: msg.simReason });
        return;
      }
      case 'error': {
        if (msg.fatal) {
          this.handleRoomFatal(msg.code, msg.message);
        } else {
          this.hud.toast(msg.message, 'warn', 2400);
        }
        return;
      }
      case 'pong':
        return;
    }
  }

  private beginOnlineSession(
    seed: number,
    names: [string, string],
    seat: Team,
    resumeTick: number,
    log: import('./net/protocol').LogEntry[],
    room: RoomView,
    over: OverInfo | null,
  ): void {
    if (this.overFallbackTimer !== null) {
      window.clearTimeout(this.overFallbackTimer);
      this.overFallbackTimer = null;
    }
    const wasInMatch = this.online && this.onlinePhase === 'playing' && this.lockstep !== null;
    const mapId = resolveMapId(room.mapId);
    this.selectedMapId = mapId;
    this.online = true;
    this.onlinePhase = 'playing';
    this.localTeam = seat;
    this.onlineSeat = seat;
    this.onlineRoom = room;
    this.onlineRoomAt = performance.now();
    this.onlineNames = names;
    this.serverOver = over;
    this.onlineResultShown = false;
    this.onlineMenuOpen = false;
    this.lobbyOpen = false;
    this.creatingRoom = false;
    this.mode = 'playing';
    this.keys.clear();
    this.activeTouches.clear();
    this.gesture = { type: 'none' };
    this.pinch = null;
    this.suppressId = null;
    this.lastClick = { id: -1, time: 0 };
    this.lastMouseWorld = null;
    this.uiTimer = 0;
    this.clearTransientModes();
    this.hoverId = null;
    this.renderer.localTeam = seat;
    this.renderer.fogEnabled = true;
    this.hud.resetTransient();
    this.hud.showSelectionBox(null);
    this.hud.hideOverlay();
    const lock = new Lockstep({
      seed,
      names,
      localTeam: seat,
      mapId,
      resumeTick,
      log,
      sendInput: (tick, cmds) => this.roomClient?.send({ t: 'input', tick, cmds }) ?? false,
      onLocalFinish: (tick, result) => {
        this.roomClient?.send({ t: 'finish', tick, winner: result.winner, simReason: result.reason });
        this.finalizeOnlineResultIfReady();
      },
    });
    this.lockstep = lock;
    this.sim = lock.sim;
    this.ai = new AIController(this.difficulty);
    this.hud.showGloamInfo(this.sim.strain, null, 7000);
    this.setMusicMood('build');
    this.renderer.reset(this.sim);
    this.hud.setMinimap(this.renderer.bank.terrainCanvas);
    this.hud.setMapInfo(mapId);
    this.renderer.hoverWreckId = null;
    this.renderer.localTeam = seat;
    this.renderer.fogEnabled = true;
    this.selection = [];
    const cmd = this.sim.getCommander(seat);
    if (cmd) this.selection = [cmd.id];
    this.setupInitialCamera();
    this.refreshUi();
    this.updateOnlineBarNow();
    if (over) {
      this.finalizeOnlineResult(over);
      return;
    }
    if (resumeTick > 0 && wasInMatch) {
      this.hud.toast(`Reconnected — match resumed vs ${this.currentOpponentName()}.`, 'good', 2600);
    } else if (resumeTick > 0) {
      this.hud.toast(`Rejoined the match vs ${this.currentOpponentName()}.`, 'good', 2600);
    } else {
      this.hud.toast(`Match started vs ${this.currentOpponentName()}.`, 'info', 2600);
    }
  }

  private handleReadyToggle(): void {
    if (this.onlinePhase !== 'lobby' || !this.roomClient || !this.onlineRoom) return;
    const mine = this.onlineRoom.seats[this.onlineSeat];
    this.roomClient.send({ t: 'ready', ready: !mine?.ready });
  }

  private handleStartOnline(): void {
    if (this.onlinePhase !== 'lobby' || this.onlineSeat !== 0 || !this.roomClient || !this.onlineRoom) return;
    const opp = this.onlineRoom.seats[1];
    const mine = this.onlineRoom.seats[0];
    if (!opp || !mine || !mine.ready || !opp.ready || !opp.connected || opp.left) return;
    this.roomClient.send({ t: 'start' });
  }

  private handleLeaveRoom(): void {
    if (this.onlinePhase === 'playing' && !this.onlineResultShown) {
      this.handleLeaveMatch();
      return;
    }
    if (this.roomClient && this.onlinePhase === 'lobby') this.roomClient.leave();
    this.resetToBriefingMenu();
  }

  private handleLeaveMatch(): void {
    this.roomClient?.leave();
    this.teardownRoomClient();
    this.hud.toast('You left the match.', 'info', 2200);
    this.resetToBriefingMenu();
  }

  private handleBackToMenu(): void {
    if (this.online && this.onlinePhase === 'playing' && !this.onlineResultShown) {
      this.handleLeaveMatch();
      return;
    }
    this.resetToBriefingMenu();
  }

  private handleOnlineAgain(): void {
    this.resetToBriefingMenu();
    this.openOnlineHome();
  }

  private handleClaimWin(): void {
    if (!this.online || this.onlinePhase !== 'playing' || !this.roomClient) return;
    const opp = this.onlineRoom?.seats[(1 - this.localTeam) as Team];
    if (!opp) return;
    this.roomClient.send({ t: 'claim' });
  }

  private toggleOnlineMenu(): void {
    if (!this.online || this.onlinePhase !== 'playing') return;
    if (this.onlineMenuOpen) {
      this.closeOnlineMenu();
      return;
    }
    this.clearTransientModes();
    this.keys.clear();
    this.gesture = { type: 'none' };
    this.hud.showSelectionBox(null);
    this.onlineMenuOpen = true;
    this.hud.showOnlineMenu(
      this.currentOpponentName(),
      this.onlineStatus,
      TEAM_COLORS[this.localTeam].primary,
      TEAM_COLORS[(1 - this.localTeam) as Team].primary,
    );
  }

  private handleResume(): void {
    if (this.onlineMenuOpen) {
      this.closeOnlineMenu();
      return;
    }
    this.resumeGame();
  }

  private closeOnlineMenu(): void {
    if (!this.onlineMenuOpen) return;
    this.onlineMenuOpen = false;
    this.hud.hideOverlay();
    this.uiTimer = 0;
    this.refreshUi();
  }

  private finalizeOnlineResultIfReady(): void {
    if (!this.online || this.onlinePhase !== 'playing' || this.onlineResultShown) return;
    const local = this.sim.result;
    const so = this.serverOver;
    if (!local && !so) return;
    const winner = so?.winner ?? local!.winner;
    const reason = so && so.reason !== 'commander' ? so.reason : 'commander';
    this.finalizeOnlineResult({ winner, reason, finalTick: so?.finalTick ?? this.lockstep?.nextTick ?? 0 });
  }

  private handleServerOver(over: OverInfo): void {
    this.serverOver = over;
    if (this.onlineRoom) {
      this.onlineRoom = {
        ...this.onlineRoom,
        phase: 'over',
        winner: over.winner,
        reason: over.reason,
        finalTick: over.finalTick,
      };
      this.onlineRoomAt = performance.now();
    }
    if (!this.online || this.onlinePhase !== 'playing' || this.onlineResultShown) return;
    if (over.reason === 'commander') {
      if (this.sim.result) {
        this.finalizeOnlineResult(over);
        return;
      }
      // The server already knows the winner; give the lockstep a moment to finish the last ticks.
      if (this.overFallbackTimer !== null) window.clearTimeout(this.overFallbackTimer);
      this.overFallbackTimer = window.setTimeout(() => {
        this.overFallbackTimer = null;
        if (this.online && this.onlinePhase === 'playing' && !this.onlineResultShown) {
          this.lockstep?.halt();
          this.finalizeOnlineResult(over);
        }
      }, 1200);
    } else {
      this.lockstep?.halt();
      this.finalizeOnlineResult(over);
    }
  }

  private finalizeOnlineResult(over: OverInfo): void {
    if (!this.online || this.onlineResultShown) return;
    this.onlineResultShown = true;
    if (this.overFallbackTimer !== null) {
      window.clearTimeout(this.overFallbackTimer);
      this.overFallbackTimer = null;
    }
    this.lockstep?.halt();
    this.onlinePhase = 'ended';
    this.mode = 'ended';
    this.onlineMenuOpen = false;
    this.clearTransientModes();
    this.keys.clear();
    this.activeTouches.clear();
    this.gesture = { type: 'none' };
    this.hud.showSelectionBox(null);
    this.hoverId = null;
    this.updateOnlineBarNow();
    this.refreshUi();
    this.sound.playOutcome(over.winner === this.localTeam);
    this.hud.showResult({
      result: { winner: over.winner, reason: over.reason },
      time: this.sim.time,
      player: this.sim.players[this.localTeam],
      difficulty: this.difficulty,
      online: {
        localTeam: this.localTeam,
        localName: this.currentLocalName(),
        opponentName: this.currentOpponentName(),
        reason: over.reason,
      },
    });
  }

  private updateOnlineBarNow(): void {
    if (!this.online || this.onlinePhase !== 'playing') {
      const hidden: OnlineBarState = {
        visible: false,
        localName: '',
        localColor: TEAM_COLORS[0].primary,
        opponentColor: TEAM_COLORS[1].primary,
        opponentName: '',
        connectionText: '',
        connectionTone: 'good',
        claimRemainingMs: null,
        canClaim: false,
      };
      this.hud?.updateOnlineBar(hidden);
      return;
    }
    const room = this.onlineRoom;
    const oppSeat = (1 - this.localTeam) as Team;
    const opp = room?.seats[oppSeat];
    const nowServer = room ? room.now + (performance.now() - this.onlineRoomAt) : 0;
    let connectionText = 'In sync';
    let connectionTone: 'good' | 'warn' | 'bad' = 'good';
    let claimRemainingMs: number | null = null;
    let canClaim = false;
    if (this.onlineStatus !== 'online') {
      connectionText =
        this.onlineStatus === 'reconnecting' ? 'Reconnecting…' : this.onlineStatus === 'connecting' ? 'Connecting…' : 'Offline';
      connectionTone = this.onlineStatus === 'offline' ? 'bad' : 'warn';
    } else if (opp?.left) {
      connectionText = 'Opponent left';
      connectionTone = 'bad';
      claimRemainingMs = 0;
      canClaim = true;
    } else if (opp && !opp.connected) {
      const claimAt = opp.claimAt ?? (opp.disconnectedAt !== null ? opp.disconnectedAt + GRACE_MS : nowServer);
      // Small margin so a click never lands just before the server's 30s gate.
      claimRemainingMs = Math.max(0, claimAt + 250 - nowServer);
      canClaim = claimRemainingMs <= 0;
      connectionText = canClaim
        ? 'Opponent offline · claim ready'
        : `Opponent offline · ${Math.max(1, Math.ceil(claimRemainingMs / 1000))}s`;
      connectionTone = 'warn';
    } else if (this.lockstep?.waitingForRemote) {
      connectionText = 'Syncing…';
      connectionTone = 'warn';
    }
    this.hud.updateOnlineBar({
      visible: true,
      localName: this.currentLocalName(),
      localColor: TEAM_COLORS[this.localTeam].primary,
      opponentColor: TEAM_COLORS[oppSeat].primary,
      opponentName: opp?.name ?? 'Opponent',
      connectionText,
      connectionTone,
      claimRemainingMs,
      canClaim: canClaim && this.onlineStatus === 'online',
    });
  }

  private clearTransientModes(): void {
    this.placementKind = null;
    this.placementBuilderId = null;
    this.placementResult = null;
    this.ghostPos = null;
    this.attackMoveMode = false;
    this.boxMode = false;
    this.hoverWreckId = null;
    this.renderer.placement = null;
    this.renderer.attackCursor = null;
    this.renderer.hoverWreckId = null;
    this.hud.showSelectionBox(null);
  }

  private onVisibilityChange = (): void => {
    // Online matches keep running while the tab is hidden; a reload rejoins the same room.
    if (document.hidden && this.mode === 'playing' && !this.online) this.pauseGame();
  };

  private onBlur = (): void => {
    this.keys.clear();
  };

  private onResize = (): void => {
    window.requestAnimationFrame(() => {
      this.hud.updateLayoutVars();
      this.syncCameraInsets(true);
      if (this.placementKind) this.updatePlacementPreview();
    });
  };

  /** Keep the camera's playable area between the top bar and the bottom deck. */
  private syncCameraInsets(force = false): void {
    const topbar = document.getElementById('topbar');
    const deck = document.getElementById('deck');
    const cam = this.renderer?.camera;
    if (!topbar || !deck || !cam) return;
    const maxBottom = Math.max(0, window.innerHeight - 200);
    let top = Math.max(0, Math.round(topbar.getBoundingClientRect().bottom));
    const ob = document.getElementById('online-bar');
    if (ob && !ob.classList.contains('hidden')) {
      top = Math.max(top, Math.round(ob.getBoundingClientRect().bottom));
    }
    const bottom = Math.min(maxBottom, Math.max(0, Math.round(window.innerHeight - deck.getBoundingClientRect().top)));
    if (!force && top === this.lastInsetTop && bottom === this.lastInsetBottom) return;
    this.lastInsetTop = top;
    this.lastInsetBottom = bottom;
    this.hud.updateLayoutVars();
    if (cam.insetTop !== top || cam.insetBottom !== bottom) {
      cam.setInsets(top, bottom);
      if (this.placementKind) this.updatePlacementPreview();
    }
  }

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------

  private frame = (ticker: Ticker): void => {
    const dt = Math.min(0.25, Math.max(0.001, ticker.deltaMS / 1000));
    const app = this.renderer.app!;
    const cam = this.renderer.camera;
    if (app.screen.width !== cam.viewW || app.screen.height !== cam.viewH) {
      cam.setViewport(app.screen.width, app.screen.height);
      this.hud.updateLayoutVars();
      this.syncCameraInsets(true);
    }

    if (this.mode === 'playing') {
      if (this.online) {
        // Online: fixed 20 Hz lockstep. Only player commands travel over the WebSocket.
        this.handleKeyboardPan(dt);
        const lock = this.lockstep;
        if (lock) {
          lock.advance(dt);
          const events = lock.takeEvents();
          if (events.length > 0) this.processEvents(events);
        }
      } else {
        // Run the simulation in fixed-size substeps so low frame rates keep real-time speed.
        let remaining = Math.min(0.25, dt);
        while (remaining > 0.00001) {
          const step = Math.min(0.05, remaining);
          remaining -= step;
          this.handleKeyboardPan(step);
          this.ai.update(this.sim, step);
          this.sim.update(step);
          if (this.sim.result) break;
        }
        const events = this.sim.events;
        if (events.length > 0) {
          this.processEvents(events);
          this.sim.events.length = 0;
        }
        if (this.sim.result) this.finishBattle();
      }

      this.uiTimer -= dt;
      if (this.uiTimer <= 0) {
        this.uiTimer = 0.1;
        this.tickUi();
      }
    }

    // Target previews that track the camera or mouse.
    if (this.mode === 'playing' && this.attackMoveMode) {
      const target = this.lastMouseWorld ?? this.getVisibleCenterWorld();
      this.renderer.attackCursor = { x: target.x, y: target.y };
    } else {
      this.renderer.attackCursor = null;
    }
    this.renderer.hoverId = this.hoverId;

    this.renderer.render(dt, this.sim);
  };

  private processEvents(events: SimEvent[]): void {
    const visible: SimEvent[] = [];
    for (const e of events) {
      if (e.type === 'underAttack') {
        // Each client only reacts to alerts for its own team.
        if (e.team !== this.localTeam) continue;
        visible.push(e);
        this.sound.playAlert();
        this.soundExtras().pulseCombat?.(1);
        this.hud.triggerAttackAlert(e.x, e.y);
        continue;
      }
      let show = true;
      if (this.online) {
        if (e.type === 'notice') {
          show = e.team === this.localTeam;
        } else if (
          e.type === 'fire' ||
          e.type === 'tracer' ||
          e.type === 'explosion' ||
          e.type === 'moveMarker' ||
          e.type === 'reclaimed'
        ) {
          if (e.team !== this.localTeam) {
            const px = e.type === 'tracer' ? e.x1 : e.x;
            const py = e.type === 'tracer' ? e.y1 : e.y;
            show = this.sim.isPositionVisibleTo(this.localTeam, px, py, 0);
          }
        }
      }
      if (!show) continue;
      visible.push(e);
      if (e.type === 'fire') {
        this.sound.playFire(e.kind, e.source, e.team === this.localTeam ? 1 : 0.55);
        this.soundExtras().pulseCombat?.(e.heavy ? 0.6 : 0.25);
      } else if (e.type === 'explosion') {
        this.soundExtras().pulseCombat?.(e.big ? 1 : 0.7);
      } else if (e.type === 'buildPlaced') {
        if (e.team === this.localTeam) this.sound.playBuildPlaced();
      } else if (e.type === 'buildComplete') {
        if (e.team === this.localTeam) {
          this.sound.playBuildComplete();
          const def = BUILDING_DEFS[e.kind];
          if (e.kind === 'factory') this.hud.toast('Land Factory online — select it to queue units.', 'good', 3200);
          else if (e.kind === 'extractor') this.hud.toast('Iron Extractor online. Iron income up.', 'good', 2400);
          else if (e.kind === 'extractor2') this.hud.toast('Deep Extractor online. +15 iron/s!', 'good', 2600);
          else if (e.kind === 'generator') this.hud.toast('Ley Generator online. Ley income up.', 'good', 2400);
          else if (e.kind === 'energyStorage') this.hud.toast('Ley Bank online. Ley cap +600.', 'good', 2400);
          else if (e.kind === 'massStorage') this.hud.toast('Iron Vault online. Iron cap +400.', 'good', 2400);
          else if (e.kind === 'radar') this.hud.toast('Radar Array online. Enemy blips now show on the minimap.', 'good', 2800);
          else if (e.kind === 'repair') this.hud.toast('Repair Bay online. Nearby forces now repair.', 'good', 2600);
          else if (e.kind === 'pdd') this.hud.toast('Pulse Point-Defence online. Fast defense ready.', 'good', 2400);
          else this.hud.toast(`${def.name} online.`, 'good', 2200);
        }
      } else if (e.type === 'unitSpawned') {
        if (e.team === this.localTeam) this.sound.playUnitReady();
      } else if (e.type === 'reclaimed') {
        if (e.team === this.localTeam) this.sound.playReclaim();
      } else if (e.type === 'notice') {
        if (e.team === this.localTeam) this.hud.toast(e.text, e.tone);
      } else if (e.type === 'commanderDown') {
        if (e.team !== this.localTeam) this.hud.toast('Enemy Commander destroyed!', 'good', 2600);
        else this.hud.toast('Your Commander is down!', 'warn', 2600);
      } else if (e.type === 'eliteSpawn') {
        if (e.team !== this.localTeam) this.hud.toast(`Gloam elite: ${ELITES[e.elite].name}`, 'warn', 2600);
      } else if (e.type === 'bossSpawn') {
        if (e.team !== this.localTeam) this.hud.toast(`${e.name} rises from the rift!`, 'warn', 3600);
      } else if (e.type === 'bossPhase') {
        if (e.team !== this.localTeam) this.hud.toast(`${e.name} — phase ${e.phase}!`, 'warn', 2600);
      } else if (e.type === 'bossDown') {
        if (e.team !== this.localTeam) this.hud.toast(`${e.name} is destroyed!`, 'good', 3200);
      } else if (e.type === 'blightPatch') {
        if (e.team !== this.localTeam) this.hud.toast('Blight patch: units in it burn and heal slower.', 'warn', 2400);
      }
    }
    this.renderer.handleEvents(visible);
  }

  private handleKeyboardPan(dt: number): void {
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (dx === 0 && dy === 0) return;
    const len = Math.hypot(dx, dy) || 1;
    const speed = 760 / this.renderer.camera.zoom;
    this.renderer.camera.panByWorld((dx / len) * speed * dt, (dy / len) * speed * dt);
  }

  // ---------------------------------------------------------------------------
  // UI state sync
  // ---------------------------------------------------------------------------

  private buildHudContext(): HudContext {
    return {
      mode: this.mode,
      sim: this.sim,
      camera: this.renderer.camera,
      selection: this.selection,
      placementKind: this.placementKind,
      placementBuilderId: this.placementBuilderId,
      placementResult: this.placementResult,
      attackMoveMode: this.attackMoveMode,
      boxMode: this.boxMode,
      difficulty: this.difficulty,
      buildTabId: this.buildTabId,
      unitTabId: this.unitTabId,
      localTeam: this.localTeam,
      online: this.online,
      localName: this.currentLocalName(),
      opponentName: this.currentOpponentName(),
    };
  }

  private tickUi(): void {
    this.pruneSelection();
    if (this.attackMoveMode && this.getSelectedOwnUnits().length === 0) this.attackMoveMode = false;
    if (this.placementKind) this.updatePlacementPreview();
    this.renderer.selection = new Set(this.selection);
    this.renderer.hoverId = this.hoverId;
    this.renderer.hoverWreckId = this.hoverWreckId;
    this.hud.update(this.buildHudContext());
    this.syncCameraInsets();
    if (this.online) this.updateOnlineBarNow();
    if (this.sim.players[this.localTeam].stalled) this.hud.warnStallOnce(this.sim.time);
  }

  private refreshUi(): void {
    this.pruneSelection();
    if (this.attackMoveMode && this.getSelectedOwnUnits().length === 0) this.attackMoveMode = false;
    if (this.placementKind) this.updatePlacementPreview();
    else {
      this.placementResult = null;
      this.renderer.placement = null;
    }
    this.renderer.selection = new Set(this.selection);
    this.renderer.hoverId = this.hoverId;
    this.renderer.hoverWreckId = this.hoverWreckId;
    this.hud.update(this.buildHudContext());
    this.syncCameraInsets();
  }

  private pruneSelection(): void {
    const next = this.selection.filter((id) => {
      const e = this.sim.getEntity(id);
      if (!e || e.dead) return false;
      if (this.online && e.team !== this.localTeam && !this.sim.isVisibleTo(this.localTeam, e)) return false;
      return true;
    });
    if (next.length !== this.selection.length) this.selection = next;
    this.ensurePlacementWorker();
  }

  /** Drop a pending placement when its Commander or Sapper is no longer selected or alive. */
  private ensurePlacementWorker(): void {
    if (!this.placementKind) return;
    let ok: boolean;
    if (this.placementBuilderId !== null) {
      const b = this.sim.getUnit(this.placementBuilderId);
      ok = !!b && !b.dead && b.team === this.localTeam && b.kind === 'builder' && this.selection.includes(b.id);
    } else {
      ok = this.selectionHasCommander();
    }
    if (!ok) {
      this.placementKind = null;
      this.placementBuilderId = null;
      this.placementResult = null;
      this.ghostPos = null;
      this.renderer.placement = null;
    }
  }

  private getVisibleCenterWorld(): { x: number; y: number } {
    const rootStyle = getComputedStyle(document.documentElement);
    const topH = parseFloat(rootStyle.getPropertyValue('--top-h')) || 64;
    const deckH = parseFloat(rootStyle.getPropertyValue('--deck-h')) || 158;
    const sx = window.innerWidth / 2;
    const sy = topH + Math.max(80, window.innerHeight - topH - deckH) / 2;
    return this.renderer.camera.screenToWorld(sx, sy);
  }

  private screenToWorld(x: number, y: number): { x: number; y: number } {
    const canvasRect = this.canvas.getBoundingClientRect();
    return this.renderer.camera.screenToWorld(x - canvasRect.left, y - canvasRect.top);
  }

  private entityHitRadius(e: Unit | { kind: string; queue?: unknown }): number {
    if (isBuilding(e)) return BUILDING_VISUAL_SIZE[e.kind as BuildingKind] * 0.43;
    return UNIT_VISUAL_SIZE[e.kind as UnitKind] * 0.4;
  }

  private hitTest(wx: number, wy: number): Unit | ReturnType<Simulation['getBuilding']> {
    const cam = this.renderer.camera;
    const pad = 5 / cam.zoom;
    let best: Unit | ReturnType<Simulation['getBuilding']> = null;
    let bestScore = Infinity;
    const test = (e: Unit | NonNullable<ReturnType<Simulation['getBuilding']>>) => {
      if (e.dead) return;
      if (this.online && e.team !== this.localTeam && !this.sim.isVisibleTo(this.localTeam, e)) return;
      const rr = this.entityHitRadius(e) + pad;
      const d = Math.hypot(e.x - wx, e.y - wy);
      if (d <= rr) {
        const score = d / rr;
        if (score < bestScore) {
          bestScore = score;
          best = e;
        }
      }
    };
    for (const b of this.sim.buildings) test(b);
    for (const u of this.sim.units) test(u);
    return best;
  }

  private updateHover(w: { x: number; y: number }): void {
    let id: number | null = null;
    let wreckId: number | null = null;
    const hit = this.hitTest(w.x, w.y);
    if (hit) {
      id = hit.id;
    } else {
      const wreck = this.findWreckAt(w.x, w.y);
      wreckId = wreck ? wreck.id : null;
    }
    if (id !== this.hoverId) {
      this.hoverId = id;
      this.renderer.hoverId = id;
    }
    if (wreckId !== this.hoverWreckId) {
      this.hoverWreckId = wreckId;
      this.renderer.hoverWreckId = wreckId;
    }
  }

  private select(ids: number[]): void {
    const seen = new Set<number>();
    const next: number[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      const e = this.sim.getEntity(id);
      if (!e || e.dead) continue;
      seen.add(id);
      next.push(id);
    }
    this.selection = next;
    if (this.placementKind && !this.placementWorkerSelected()) this.cancelPlacement();
    if (this.attackMoveMode && this.getSelectedOwnUnits().length === 0) this.attackMoveMode = false;
    this.refreshUi();
  }

  private placementWorkerSelected(): boolean {
    if (this.placementBuilderId === null) return this.selectionHasCommander();
    const b = this.sim.getUnit(this.placementBuilderId);
    return !!b && !b.dead && b.team === this.localTeam && b.kind === 'builder' && this.selection.includes(b.id);
  }

  private selectionHasCommander(): boolean {
    for (const id of this.selection) {
      const u = this.sim.getUnit(id);
      if (u && !u.dead && u.team === this.localTeam && u.kind === 'commander') return true;
    }
    return false;
  }

  private getSelectedOwnUnits(): Unit[] {
    const out: Unit[] = [];
    for (const id of this.selection) {
      const u = this.sim.getUnit(id);
      if (u && !u.dead && u.team === this.localTeam) out.push(u);
    }
    return out;
  }

  /** The Sapper Engineer used for build orders: only when no Commander is selected. */
  private getSelectedBuilder(): Unit | null {
    if (this.selectionHasCommander()) return null;
    const units = this.getSelectedOwnUnits();
    if (units.length === 0) return null;
    return units[0].kind === 'builder' ? units[0] : null;
  }

  private getSelectedFactory() {
    if (this.selection.length !== 1) return null;
    const b = this.sim.getBuilding(this.selection[0]);
    if (b && !b.dead && b.team === this.localTeam && b.kind === 'factory') return b;
    return null;
  }

  private findWreckAt(wx: number, wy: number): Wreck | null {
    let best: Wreck | null = null;
    let bestScore = Infinity;
    const pad = 9 / this.renderer.camera.zoom;
    for (const w of this.sim.wrecks) {
      if (this.online && !this.sim.isPositionVisibleTo(this.localTeam, w.x, w.y, w.radius)) continue;
      const frac = Math.max(0, Math.min(1, w.mass / Math.max(0.01, w.maxMass)));
      const rr = w.radius + Math.max(14, 22 - frac * 4) + pad;
      const d = Math.hypot(w.x - wx, w.y - wy);
      if (d <= rr && d / rr < bestScore) {
        bestScore = d / rr;
        best = w;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Gameplay actions
  // ---------------------------------------------------------------------------

  private issueMove(ids: number[], x: number, y: number, attackMove: boolean): void {
    if (ids.length === 0) return;
    if (this.online) {
      this.lockstep?.enqueue({ op: 'move', ids, x, y, attackMove });
      return;
    }
    this.sim.commandUnits(this.localTeam, ids, attackMove ? 'attackMove' : 'move', x, y);
  }

  private issueAttack(ids: number[], targetId: number): void {
    if (ids.length === 0) return;
    if (this.online) {
      this.lockstep?.enqueue({ op: 'attack', ids, targetId });
      return;
    }
    this.sim.commandAttack(this.localTeam, ids, targetId);
  }

  private issueStop(ids: number[]): void {
    if (ids.length === 0) return;
    if (this.online) {
      this.lockstep?.enqueue({ op: 'stop', ids });
      return;
    }
    this.sim.commandStop(this.localTeam, ids);
  }

  private issueReclaim(ids: number[], wreckId: number): boolean {
    if (ids.length === 0) return false;
    if (this.online) {
      if (!this.lockstep || this.lockstep.finished || this.lockstep.halted) return false;
      this.lockstep.enqueue({ op: 'reclaim', ids, wreckId });
      return true;
    }
    return this.sim.commandReclaim(this.localTeam, ids, wreckId) > 0;
  }

  private issueRally(factoryId: number, x: number, y: number): void {
    if (this.online) {
      this.lockstep?.enqueue({ op: 'rally', buildingId: factoryId, x, y });
      return;
    }
    this.sim.setRally(this.localTeam, factoryId, x, y);
  }

  private handleDeckAction(action: string): void {
    if (this.mode !== 'playing') return;
    if (action === 'select-commander') this.focusCommander();
    else if (action === 'attack-move') this.toggleAttackMove();
    else if (action === 'stop') this.stopSelected();
  }

  private focusCommander(): void {
    const cmd = this.sim.getCommander(this.localTeam);
    if (!cmd || this.mode !== 'playing') return;
    this.select([cmd.id]);
    this.renderer.camera.centerOn(cmd.x, cmd.y);
    if (this.placementKind) {
      this.ghostPos = null;
      this.refreshUi();
    }
  }

  private handleCard(kindRaw: string, shiftKey: boolean): void {
    if (this.mode !== 'playing') return;
    const hasCommander = this.selectionHasCommander();
    const builder = this.getSelectedBuilder();
    const factory = this.getSelectedFactory();

    if (Object.prototype.hasOwnProperty.call(BUILDING_DEFS, kindRaw)) {
      const kind = kindRaw as BuildingKind;
      if (hasCommander) {
        if (this.placementKind === kind && this.placementBuilderId === null) this.cancelPlacement();
        else this.startPlacement(kind, null);
        return;
      }
      if (builder) {
        if (!(builder.def.canBuild ?? []).includes(kind)) {
          this.hud.toast('A Sapper Engineer cannot build a Land Factory', 'warn', 1900);
          return;
        }
        if (this.placementKind === kind && this.placementBuilderId === builder.id) this.cancelPlacement();
        else this.startPlacement(kind, builder.id);
        return;
      }
    }
    if (factory && Object.prototype.hasOwnProperty.call(UNIT_DEFS, kindRaw)) {
      const kind = kindRaw as Exclude<UnitKind, 'commander'>;
      const wanted = shiftKey ? 5 : 1;
      const remainingCap = Math.max(
        0,
        ECONOMY.unitCap - this.sim.getArmyCount(this.localTeam) - this.sim.getQueuedCount(this.localTeam),
      );
      if (remainingCap <= 0) {
        this.hud.toast(`Army cap reached (${ECONOMY.unitCap} units max)`, 'warn', 1900);
        return;
      }
      if (this.online) {
        if (!this.lockstep) return;
        const space = Math.max(0, ECONOMY.queueLimit - factory.queue.length);
        if (space <= 0) {
          this.hud.toast('Queue is full (5 max)', 'warn', 1800);
          return;
        }
        const count = Math.min(wanted, space, remainingCap);
        this.lockstep.enqueue({ op: 'queue', buildingId: factory.id, kind, count });
        if (shiftKey && count > 1) this.hud.toast(`Queued ${count} × ${unitDef(kind).name}`, 'info', 1700);
        this.refreshUi();
        return;
      }
      let queued = 0;
      let hitCap = false;
      for (let i = 0; i < wanted; i++) {
        if (this.sim.getArmyCount(this.localTeam) + this.sim.getQueuedCount(this.localTeam) >= ECONOMY.unitCap) {
          hitCap = true;
          break;
        }
        if (!this.sim.queueUnit(this.localTeam, factory.id, kind)) {
          this.hud.toast('Queue is full (5 max)', 'warn', 1800);
          break;
        }
        queued++;
      }
      if (hitCap) this.hud.toast(`Army cap reached (${ECONOMY.unitCap} units max)`, 'warn', 1900);
      if (queued > 0 && shiftKey) {
        this.hud.toast(`Queued ${queued} × ${unitDef(kind).name}`, 'info', 1700);
      }
      this.refreshUi();
    }
  }

  private setBuildTab(tabId: string): void {
    if (this.mode !== 'playing') return;
    if (!BUILD_TABS.some((t) => t.id === tabId) || tabId === this.buildTabId) return;
    this.buildTabId = tabId;
    if (this.placementKind && !buildTabCards(tabId, this.placementBuilderId !== null).includes(this.placementKind)) {
      this.cancelPlacement();
    } else {
      this.refreshUi();
    }
  }

  private setUnitTab(tabId: string): void {
    if (this.mode !== 'playing') return;
    if (!UNIT_TABS.some((t) => t.id === tabId) || tabId === this.unitTabId) return;
    this.unitTabId = tabId;
    this.refreshUi();
  }

  private cancelBlueprint(blueprintId: number): void {
    if (this.mode !== 'playing') return;
    if (this.online) {
      this.lockstep?.enqueue({ op: 'cancelBuild', id: blueprintId });
      this.refreshUi();
      return;
    }
    // The simulation posts a notice event; processEvents shows the refund toast.
    this.sim.cancelBlueprint(this.localTeam, blueprintId);
    this.refreshUi();
  }

  private cancelFactoryItem(index: number): void {
    if (this.mode !== 'playing') return;
    const factory = this.getSelectedFactory();
    if (!factory) return;
    if (this.online) {
      this.lockstep?.enqueue({ op: 'cancelUnit', buildingId: factory.id, index });
      this.refreshUi();
      return;
    }
    this.sim.cancelFactoryItem(this.localTeam, factory.id, index);
    this.refreshUi();
  }

  private startPlacement(kind: BuildingKind, builderId: number | null = null): void {
    const worker = builderId !== null ? this.sim.getUnit(builderId) : this.sim.getCommander(this.localTeam);
    if (!worker) return;
    this.placementKind = kind;
    this.placementBuilderId = builderId;
    this.placementResult = null;
    this.ghostPos = null;
    this.attackMoveMode = false;
    this.boxMode = false;
    const tab = buildTabFor(kind);
    if (buildTabCards(tab, builderId !== null).includes(kind)) this.buildTabId = tab;
    this.updatePlacementPreview();
    this.refreshUi();
  }

  private cancelPlacement(): void {
    if (!this.placementKind) return;
    this.placementKind = null;
    this.placementBuilderId = null;
    this.placementResult = null;
    this.ghostPos = null;
    this.renderer.placement = null;
    this.refreshUi();
  }

  private updatePlacementPreview(): void {
    if (!this.placementKind) {
      this.placementResult = null;
      this.renderer.placement = null;
      return;
    }
    if (!this.placementWorkerSelected()) {
      this.cancelPlacement();
      return;
    }
    const pos = this.ghostPos ?? this.getVisibleCenterWorld();
    const res = this.sim.canPlace(this.localTeam, this.placementKind, pos.x, pos.y, false, this.placementBuilderId);
    this.placementResult = res;
    this.renderer.placement = {
      team: this.localTeam,
      kind: this.placementKind,
      result: res,
      builderId: this.placementBuilderId,
    };
  }

  private tryPlaceAt(w: { x: number; y: number }, keepActive: boolean): void {
    if (!this.placementKind) return;
    const kind = this.placementKind;
    const builderId = this.placementBuilderId;
    const res = this.sim.canPlace(this.localTeam, kind, w.x, w.y, false, builderId);
    this.placementResult = res;
    if (!res.valid) {
      this.hud.toast(res.reason || 'Cannot build here', 'warn', 1900);
      this.updatePlacementPreview();
      this.refreshUi();
      return;
    }
    if (this.online) {
      if (!this.lockstep || this.lockstep.finished || this.lockstep.halted) return;
      // Commands apply when the shared tick runs on both clients, so use the snapped position now.
      this.lockstep.enqueue({ op: 'place', kind, x: res.x, y: res.y, builderId });
    } else {
      const outcome = this.sim.placeBlueprint(this.localTeam, kind, w.x, w.y, false, builderId);
      if (!outcome.blueprint) {
        this.hud.toast(outcome.reason || 'Cannot build here', 'warn', 1900);
        this.updatePlacementPreview();
        this.refreshUi();
        return;
      }
    }
    const def = BUILDING_DEFS[kind];
    let bonusText = '';
    if (res.snapped && kind === 'extractor') bonusText = res.boosted ? ' on a rich deposit' : ' on a deposit';
    else if (res.snapped && kind === 'extractor2') bonusText = ' on a rich deposit';
    else if (res.snapped && kind === 'generator') bonusText = ' on a vent';
    this.hud.toast(`${def.name} queued${bonusText}`, 'good', 2100);
    const worker = builderId !== null ? this.sim.getUnit(builderId) : this.sim.getCommander(this.localTeam);
    const range = worker?.def.buildRange ?? (builderId !== null ? 300 : 470);
    if (worker && Math.hypot(worker.x - res.x, worker.y - res.y) > range - 10) {
      this.hud.toast(builderId !== null ? 'Sapper is moving to build' : 'Commander is moving to build', 'info', 1800);
    }
    if (keepActive) {
      this.ghostPos = w;
    } else {
      this.placementKind = null;
      this.placementBuilderId = null;
      this.placementResult = null;
      this.ghostPos = null;
    }
    this.updatePlacementPreview();
    this.refreshUi();
  }

  private toggleAttackMove(): void {
    const units = this.getSelectedOwnUnits();
    if (units.length === 0 || this.mode !== 'playing') return;
    if (this.attackMoveMode) {
      this.attackMoveMode = false;
    } else {
      if (this.placementKind) this.cancelPlacement();
      this.attackMoveMode = true;
      this.boxMode = false;
      this.hud.toast('Attack-move: click or tap a target area', 'info', 1800);
    }
    this.refreshUi();
  }

  private handleAttackMoveClick(x: number, y: number): void {
    const w = this.screenToWorld(x, y);
    const units = this.getSelectedOwnUnits();
    this.attackMoveMode = false;
    this.boxMode = false;
    if (units.length > 0) {
      this.issueMove(units.map((u) => u.id), w.x, w.y, true);
    }
    this.refreshUi();
  }

  private stopSelected(): void {
    const units = this.getSelectedOwnUnits();
    if (units.length === 0) return;
    this.attackMoveMode = false;
    this.issueStop(units.map((u) => u.id));
    this.refreshUi();
  }

  private toggleBoxMode(): void {
    if (this.mode !== 'playing') return;
    if (this.attackMoveMode || this.placementKind) {
      this.attackMoveMode = false;
      if (this.placementKind) this.cancelPlacement();
    }
    this.boxMode = !this.boxMode;
    if (this.boxMode) this.hud.toast('Box select: drag a box around your units', 'info', 1900);
    this.refreshUi();
  }

  private jumpFromMinimap(wx: number, wy: number): void {
    if (this.mode !== 'playing') return;
    this.renderer.camera.centerOn(wx, wy);
    if (this.placementKind) {
      this.ghostPos = null;
      this.updatePlacementPreview();
    }
  }

  private handleEscapePlaying(): void {
    if (this.placementKind) {
      this.cancelPlacement();
      return;
    }
    if (this.attackMoveMode) {
      this.attackMoveMode = false;
      this.refreshUi();
      return;
    }
    if (this.boxMode) {
      this.boxMode = false;
      this.refreshUi();
      return;
    }
    if (this.selection.length > 0) this.select([]);
    else if (this.online) this.toggleOnlineMenu();
  }

  // ---------------------------------------------------------------------------
  // Pointer input
  // ---------------------------------------------------------------------------

  private bindCanvasEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing') return;
    e.preventDefault();
    const cam = this.renderer.camera;
    const canvasRect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - canvasRect.left;
    const sy = e.clientY - canvasRect.top;
    const factor = Math.exp(-e.deltaY * 0.0011);
    cam.zoomAt(sx, sy, cam.zoom * factor);
    const w = cam.screenToWorld(sx, sy);
    this.lastMouseWorld = w;
    if (this.placementKind) {
      this.ghostPos = w;
      this.updatePlacementPreview();
    } else if (this.gesture.type === 'none') {
      this.updateHover(w);
    }
  };

  private capturePointer(id: number): void {
    try {
      this.canvas.setPointerCapture(id);
    } catch {
      // ignore
    }
  }

  private releasePointer(id: number): void {
    try {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    } catch {
      // ignore
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    const x = e.clientX;
    const y = e.clientY;

    if (e.pointerType === 'touch') {
      e.preventDefault();
      this.activeTouches.set(e.pointerId, { x, y });
      if (this.activeTouches.size === 2) {
        this.beginPinch();
        return;
      }
      if (this.activeTouches.size > 2) return;
      if (this.suppressId === e.pointerId) return;
      if (this.gesture.type === 'pinch') return;
    } else if (e.pointerType === 'mouse') {
      e.preventDefault();
      if (e.button === 1) {
        this.gesture = { type: 'middle', id: e.pointerId, lastX: x, lastY: y };
        this.capturePointer(e.pointerId);
        return;
      }
      if (e.button === 2) {
        if (this.placementKind) {
          this.cancelPlacement();
          return;
        }
        this.gesture = {
          type: 'right',
          id: e.pointerId,
          startX: x,
          startY: y,
          lastX: x,
          lastY: y,
          panning: false,
        };
        this.capturePointer(e.pointerId);
        return;
      }
      if (e.button !== 0) return;
    }

    const isTouch = e.pointerType === 'touch';

    if (this.placementKind) {
      const w = this.screenToWorld(x, y);
      this.ghostPos = w;
      this.updatePlacementPreview();
      if (!isTouch) {
        this.tryPlaceAt(w, e.shiftKey);
        return;
      }
      this.gesture = { type: 'place', id: e.pointerId };
      this.capturePointer(e.pointerId);
      return;
    }

    if (isTouch) {
      if (this.attackMoveMode) {
        this.gesture = { type: 'touch', id: e.pointerId, startX: x, startY: y, moved: false };
      } else if (this.boxMode) {
        this.gesture = { type: 'box', id: e.pointerId, startX: x, startY: y, shift: false, fromTouch: true };
        this.hud.showSelectionBox({ x, y, w: 0, h: 0 });
      } else {
        this.gesture = { type: 'touch', id: e.pointerId, startX: x, startY: y, moved: false };
      }
      this.capturePointer(e.pointerId);
      return;
    }

    // Mouse left button
    this.gesture = { type: 'left', id: e.pointerId, startX: x, startY: y, moved: false, shift: e.shiftKey };
    this.capturePointer(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    const x = e.clientX;
    const y = e.clientY;

    if (e.pointerType === 'touch') {
      if (this.activeTouches.has(e.pointerId)) {
        this.activeTouches.set(e.pointerId, { x, y });
      }
      if (this.gesture.type === 'pinch') {
        this.updatePinch();
        return;
      }
      if (this.suppressId === e.pointerId) return;
    } else if (e.pointerType === 'mouse' && this.mode === 'playing') {
      const w = this.screenToWorld(x, y);
      this.lastMouseWorld = w;
      if (this.gesture.type === 'none') {
        if (this.placementKind) {
          this.ghostPos = w;
          this.updatePlacementPreview();
          return;
        }
        this.updateHover(w);
        return;
      }
    }

    const g = this.gesture;
    switch (g.type) {
      case 'touch': {
        if (g.id !== e.pointerId) return;
        const dx = x - g.startX;
        const dy = y - g.startY;
        if (!g.moved && Math.hypot(dx, dy) > 9) {
          g.moved = true;
          this.gesture = { type: 'pan', id: e.pointerId, lastX: x, lastY: y };
          this.renderer.camera.panByScreen(dx, dy);
        }
        break;
      }
      case 'pan': {
        if (g.id !== e.pointerId) return;
        this.renderer.camera.panByScreen(x - g.lastX, y - g.lastY);
        g.lastX = x;
        g.lastY = y;
        break;
      }
      case 'left': {
        if (g.id !== e.pointerId) return;
        if (this.attackMoveMode) break;
        if (!g.moved && Math.hypot(x - g.startX, y - g.startY) > 7) {
          g.moved = true;
          this.gesture = {
            type: 'box',
            id: e.pointerId,
            startX: g.startX,
            startY: g.startY,
            shift: g.shift,
            fromTouch: false,
          };
          this.hud.showSelectionBox(this.boxRect(g.startX, g.startY, x, y));
        }
        break;
      }
      case 'box': {
        if (g.id !== e.pointerId) return;
        this.hud.showSelectionBox(this.boxRect(g.startX, g.startY, x, y));
        break;
      }
      case 'right': {
        if (g.id !== e.pointerId) return;
        if (!g.panning && Math.hypot(x - g.startX, y - g.startY) > 7) g.panning = true;
        if (g.panning) {
          this.renderer.camera.panByScreen(x - g.lastX, y - g.lastY);
          g.lastX = x;
          g.lastY = y;
        }
        break;
      }
      case 'middle': {
        if (g.id !== e.pointerId) return;
        this.renderer.camera.panByScreen(x - g.lastX, y - g.lastY);
        g.lastX = x;
        g.lastY = y;
        break;
      }
      case 'place': {
        if (g.id !== e.pointerId) return;
        const w = this.screenToWorld(x, y);
        this.ghostPos = w;
        this.updatePlacementPreview();
        break;
      }
      default:
        break;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const x = e.clientX;
    const y = e.clientY;

    if (e.pointerType === 'touch') {
      this.activeTouches.delete(e.pointerId);
      if (this.gesture.type === 'pinch') {
        if (this.activeTouches.size < 2) {
          this.pinch = null;
          this.gesture = { type: 'none' };
          const remaining = this.activeTouches.keys().next().value as number | undefined;
          this.suppressId = remaining !== undefined ? remaining : null;
        }
        return;
      }
      if (this.suppressId === e.pointerId) {
        this.suppressId = null;
        return;
      }
    }

    const g = this.gesture;
    if (g.type === 'none' || g.type === 'pinch') return;
    if ('id' in g && g.id !== e.pointerId) return;

    switch (g.type) {
      case 'touch': {
        this.releasePointer(e.pointerId);
        if (this.mode === 'playing' && !g.moved) {
          if (this.attackMoveMode) this.handleAttackMoveClick(x, y);
          else this.handleTap(x, y);
        }
        break;
      }
      case 'pan': {
        this.releasePointer(e.pointerId);
        break;
      }
      case 'left': {
        this.releasePointer(e.pointerId);
        if (!g.moved && this.mode === 'playing') {
          if (this.attackMoveMode) this.handleAttackMoveClick(x, y);
          else this.handleLeftClick(x, y, g.shift);
        }
        break;
      }
      case 'right': {
        this.releasePointer(e.pointerId);
        if (!g.panning && this.mode === 'playing') this.handleRightClick(x, y);
        break;
      }
      case 'middle': {
        this.releasePointer(e.pointerId);
        break;
      }
      case 'box': {
        this.releasePointer(e.pointerId);
        this.hud.showSelectionBox(null);
        if (this.mode === 'playing') this.finishBoxSelect(g, x, y);
        break;
      }
      case 'place': {
        this.releasePointer(e.pointerId);
        if (this.mode === 'playing' && this.placementKind) {
          const w = this.screenToWorld(x, y);
          this.ghostPos = w;
          this.updatePlacementPreview();
          this.tryPlaceAt(w, false);
        }
        break;
      }
      default:
        break;
    }

    this.gesture = { type: 'none' };
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      this.activeTouches.delete(e.pointerId);
      if (this.pinch) {
        this.pinch = null;
        this.gesture = { type: 'none' };
        this.suppressId = null;
        this.hud.showSelectionBox(null);
        return;
      }
      if (this.suppressId === e.pointerId) {
        this.suppressId = null;
        return;
      }
    }
    const g = this.gesture;
    if (g.type !== 'none' && 'id' in g && g.id === e.pointerId) {
      this.releasePointer(e.pointerId);
      this.gesture = { type: 'none' };
      this.hud.showSelectionBox(null);
    }
  };

  private onPointerLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    if (this.gesture.type === 'none' && this.hoverId !== null) {
      this.hoverId = null;
      this.renderer.hoverId = null;
    }
    if (this.gesture.type === 'none' && this.hoverWreckId !== null) {
      this.hoverWreckId = null;
      this.renderer.hoverWreckId = null;
    }
    this.lastMouseWorld = null;
  };

  private boxRect(x1: number, y1: number, x2: number, y2: number): { x: number; y: number; w: number; h: number } {
    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w: Math.abs(x2 - x1),
      h: Math.abs(y2 - y1),
    };
  }

  private beginPinch(): void {
    if (this.gesture.type !== 'none' && 'id' in this.gesture) {
      this.releasePointer(this.gesture.id);
    }
    this.gesture = { type: 'pinch' };
    this.hud.showSelectionBox(null);
    if (this.placementKind) this.ghostPos = null;
    const pts = Array.from(this.activeTouches.values());
    if (pts.length < 2) return;
    const dist = Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    this.pinch = {
      startDist: dist,
      startZoom: this.renderer.camera.zoom,
      lastMidX: (pts[0].x + pts[1].x) / 2,
      lastMidY: (pts[0].y + pts[1].y) / 2,
    };
  }

  private updatePinch(): void {
    if (!this.pinch) return;
    const pts = Array.from(this.activeTouches.values());
    if (pts.length < 2) return;
    const dist = Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    const midX = (pts[0].x + pts[1].x) / 2;
    const midY = (pts[0].y + pts[1].y) / 2;
    const cam = this.renderer.camera;
    const nextZoom = clamp(this.pinch.startZoom * (dist / this.pinch.startDist), cam.minZoom, cam.maxZoom);
    cam.zoomAt(midX, midY, nextZoom);
    cam.panByScreen(midX - this.pinch.lastMidX, midY - this.pinch.lastMidY);
    this.pinch.lastMidX = midX;
    this.pinch.lastMidY = midY;
  }

  // ---------------------------------------------------------------------------
  // Tap / click orders
  // ---------------------------------------------------------------------------

  /** Order selected Commanders / Sappers to reclaim a wreck under the pointer. */
  private tryReclaimAt(wx: number, wy: number): boolean {
    const wreck = this.findWreckAt(wx, wy);
    if (!wreck) return false;
    const reclaimers = this.getSelectedOwnUnits().filter((u) => u.def.canReclaim);
    if (reclaimers.length === 0) return false;
    if (!this.issueReclaim(reclaimers.map((u) => u.id), wreck.id)) return false;
    this.hud.toast('Reclaiming wreck for Iron', 'info', 1600);
    return true;
  }

  private handleTap(x: number, y: number): void {
    const w = this.screenToWorld(x, y);
    const hit = this.hitTest(w.x, w.y);
    const ownUnits = this.getSelectedOwnUnits();

    if (hit) {
      if (hit.team !== this.localTeam && ownUnits.length > 0) {
        this.issueAttack(ownUnits.map((u) => u.id), hit.id);
        return;
      }
      if (hit.team === this.localTeam) {
        if (!isBuilding(hit) && this.selection.includes(hit.id) && ownUnits.length > 1) {
          // Keep a multi-unit selection when one of its units is tapped again.
          return;
        }
        this.select([hit.id]);
        return;
      }
      this.select([hit.id]);
      return;
    }

    if (this.tryReclaimAt(w.x, w.y)) return;

    if (ownUnits.length > 0) {
      this.issueMove(ownUnits.map((u) => u.id), w.x, w.y, false);
      return;
    }
    const factory = this.getSelectedFactory();
    if (factory) {
      this.issueRally(factory.id, w.x, w.y);
      return;
    }
    if (this.selection.length > 0) this.select([]);
  }

  private handleLeftClick(x: number, y: number, shift: boolean): void {
    const w = this.screenToWorld(x, y);
    const hit = this.hitTest(w.x, w.y);

    if (shift && hit && hit.team === this.localTeam && !isBuilding(hit)) {
      const current = this.getSelectedOwnUnits().map((u) => u.id);
      if (current.includes(hit.id)) this.select(current.filter((id) => id !== hit.id));
      else this.select([...current, hit.id]);
      return;
    }

    if (hit) {
      if (hit.team === this.localTeam && !isBuilding(hit)) {
        const now = performance.now();
        if (this.lastClick.id === hit.id && now - this.lastClick.time < 330) {
          const kind = (hit as Unit).kind;
          const ids = this.sim.units
            .filter((u) => u.team === this.localTeam && u.kind === kind && !u.dead)
            .map((u) => u.id);
          this.lastClick = { id: -1, time: 0 };
          this.select(ids);
          return;
        }
        this.lastClick = { id: hit.id, time: now };
      }
      this.select([hit.id]);
    } else if (!this.tryReclaimAt(w.x, w.y)) {
      this.select([]);
    }
  }

  private handleRightClick(x: number, y: number): void {
    const w = this.screenToWorld(x, y);
    const hit = this.hitTest(w.x, w.y);
    const ownUnits = this.getSelectedOwnUnits();
    if (ownUnits.length > 0) {
      if (hit && hit.team !== this.localTeam) {
        this.issueAttack(ownUnits.map((u) => u.id), hit.id);
      } else if (!hit && this.tryReclaimAt(w.x, w.y)) {
        // Reclaim order issued by tryReclaimAt.
      } else {
        this.issueMove(ownUnits.map((u) => u.id), w.x, w.y, false);
      }
      return;
    }
    const factory = this.getSelectedFactory();
    if (factory) {
      this.issueRally(factory.id, w.x, w.y);
    }
  }

  private finishBoxSelect(
    g: Extract<Gesture, { type: 'box' }>,
    x: number,
    y: number,
  ): void {
    const wpx = Math.abs(x - g.startX);
    const hpx = Math.abs(y - g.startY);
    if (wpx < 7 && hpx < 7) {
      if (g.fromTouch) {
        this.boxMode = false;
        this.handleTap(x, y);
      }
      return;
    }
    const rect = this.boxRect(g.startX, g.startY, x, y);
    const a = this.screenToWorld(rect.x, rect.y);
    const b = this.screenToWorld(rect.x + rect.w, rect.y + rect.h);
    const found: number[] = [];
    for (const u of this.sim.units) {
      if (u.dead || u.team !== this.localTeam) continue;
      if (u.x >= a.x && u.x <= b.x && u.y >= a.y && u.y <= b.y) found.push(u.id);
    }
    if (g.shift && !g.fromTouch) {
      const merged = new Set<number>([...this.getSelectedOwnUnits().map((u) => u.id), ...found]);
      this.selection = Array.from(merged);
      this.refreshUi();
    } else {
      this.select(found);
    }
    if (g.fromTouch) {
      this.boxMode = false;
      this.refreshUi();
    }
  }

  // ---------------------------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------------------------

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.repeat) {
      if (PAN_KEYS.has(e.code) && this.mode === 'playing') this.keys.add(e.code);
      return;
    }

    if (this.mode === 'briefing') {
      if (this.lobbyOpen) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startBattle();
      }
      return;
    }

    if (this.mode === 'paused' || this.mode === 'ended') {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.hud.handleEscape();
      } else if (e.code === 'KeyP' && this.mode === 'paused' && this.hud.getOverlayType() === 'pause') {
        e.preventDefault();
        this.resumeGame();
      }
      return;
    }

    // Playing
    if (this.online && this.onlineMenuOpen) {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        this.closeOnlineMenu();
      }
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      this.handleEscapePlaying();
      return;
    }
    if (e.code === 'KeyP') {
      e.preventDefault();
      this.togglePause();
      return;
    }
    if (e.code === 'KeyF') {
      e.preventDefault();
      this.focusCommander();
      return;
    }
    if (e.code === 'KeyQ') {
      e.preventDefault();
      this.toggleAttackMove();
      return;
    }
    if (e.code === 'KeyX') {
      e.preventDefault();
      this.stopSelected();
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      return;
    }
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      const cam = this.renderer.camera;
      const factor = e.code === 'Equal' || e.code === 'NumpadAdd' ? 1.13 : 0.885;
      cam.zoomAt(window.innerWidth / 2, window.innerHeight / 2, cam.zoom * factor);
      if (this.placementKind) this.updatePlacementPreview();
      return;
    }
    if (e.code.startsWith('Digit')) {
      const n = parseInt(e.code.slice(5), 10);
      if (n >= 1 && n <= 5) {
        let card: string | undefined;
        if (this.selectionHasCommander()) {
          card = buildTabCards(this.buildTabId, false)[n - 1];
        } else if (this.getSelectedBuilder()) {
          card = buildTabCards(this.buildTabId, true)[n - 1];
        } else if (this.getSelectedFactory()) {
          const tab = UNIT_TABS.find((t) => t.id === this.unitTabId) ?? UNIT_TABS[0];
          card = tab.cards[n - 1];
        }
        if (card) {
          e.preventDefault();
          this.handleCard(card, e.shiftKey);
          return;
        }
      }
    }
    if (PAN_KEYS.has(e.code)) {
      this.keys.add(e.code);
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };
}
