import {
  BUILDING_DEFS,
  BUILD_TABS,
  DIFFICULTY_META,
  DIFFICULTY_ORDER,
  DOCTRINES,
  ECONOMY,
  PDD_STATS,
  RECLAIM,
  REPAIR_STATS,
  STRAINS,
  TEAM_COLORS,
  TURRET_STATS,
  UNIT_DEFS,
  UNIT_ORDER,
  UNIT_TABS,
  buildTabCards,
  formatRate,
  unitDef,
} from '../game/defs';
import { MAP_HEIGHT, MAP_LIST, MAP_WIDTH, isMapId, mapInfo, resolveMapId } from '../game/map';
import type { Simulation } from '../game/sim';
import type {
  Blueprint,
  Building,
  BuildingKind,
  Difficulty,
  DoctrineId,
  MapId,
  PlacementResult,
  PlayerState,
  Strain,
  Team,
  Unit,
  UnitKind,
} from '../game/types';
import type { Camera } from '../render/camera';
import type { ConnStatus, OnlineBarState, OnlineLobbyView } from '../net/protocol';
import { BRAND_MARK, iconSvg } from './icons';
import { doctrineIconSvg, strainIconSvg, type DoctrineId as BannerDoctrineId, type StrainId as BannerStrainId } from '../render/strain-art';

export type AppMode = 'briefing' | 'playing' | 'paused' | 'ended';

export interface HudContext {
  mode: AppMode;
  sim: Simulation;
  camera: Camera;
  selection: number[];
  placementKind: BuildingKind | null;
  placementBuilderId: number | null;
  placementResult: PlacementResult | null;
  attackMoveMode: boolean;
  boxMode: boolean;
  difficulty: Difficulty;
  buildTabId: string;
  unitTabId: string;
  localTeam: Team;
  online: boolean;
  localName: string;
  opponentName: string;
}

export interface HudCallbacks {
  onStart(): void;
  onResume(): void;
  onRestart(): void;
  onTogglePause(): void;
  onHelpFromGame(): void;
  onHelpClosed(): void;
  onCancelPlacement(): void;
  onFocusCommander(): void;
  onToggleBox(): void;
  onMinimapJump(wx: number, wy: number): void;
  onCard(kind: string, shiftKey: boolean): void;
  onDeckAction(action: string): void;
  onDifficulty(difficulty: Difficulty): void;
  onBuildTab(tabId: string): void;
  onUnitTab(tabId: string): void;
  onCancelBlueprint(blueprintId: number): void;
  onCancelFactoryItem(index: number): void;
  onPlayOnline(): void;
  onCreateMatch(name: string): void;
  onJoinMatch(codeOrLink: string, name: string): void;
  onReadyToggle(): void;
  onStartOnline(): void;
  onLeaveRoom(): void;
  onLeaveMatch(): void;
  onClaimWin(): void;
  onBackToMenu(): void;
  onOnlineAgain(): void;
  onMapPick(mapId: MapId): void;
  onToggleMute(): void;
  onToggleMusic(): void;
  onVolumeChange(volume: number): void;
  onJumpToAttack(wx: number, wy: number): void;
}

interface SelectionInfo {
  context: 'empty' | 'commander' | 'factory' | 'builder' | 'units' | 'building' | 'enemy';
  commander: Unit | null;
  ownBuilder: Unit | null;
  ownUnits: Unit[];
  ownFactory: Building | null;
  ownBuildings: Building[];
  enemies: (Unit | Building)[];
  selected: (Unit | Building)[];
}

const BUILD_META: Record<BuildingKind, { short: string; role: string }> = {
  extractor: { short: 'Extractor', role: 'IRON +4/S' },
  extractor2: { short: 'Deep Rig', role: 'RICH +15/S' },
  generator: { short: 'Generator', role: 'LEY +9/S' },
  energyStorage: { short: 'Ley Bank', role: 'CAP +600 L' },
  massStorage: { short: 'Iron Vault', role: 'CAP +400 I' },
  factory: { short: 'Factory', role: 'BUILDS UNITS' },
  radar: { short: 'Radar', role: 'SENSOR 900' },
  repair: { short: 'Repair Bay', role: 'HEALS AREA' },
  turret: { short: 'Turret', role: 'DEFENSE' },
  pdd: { short: 'Pulse PD', role: 'FAST DEFENSE' },
};

const UNIT_META: Record<Exclude<UnitKind, 'commander'>, { short: string; role: string }> = {
  scout: { short: 'Dart', role: 'FAST SCOUT' },
  raider: { short: 'Wasp', role: 'FAST RAIDER' },
  tank: { short: 'Striker', role: 'LINE TANK' },
  rocket: { short: 'Hail', role: 'SIEGE ROCKETS' },
  heavy: { short: 'Bastion', role: 'HEAVY ARMOR' },
  artillery: { short: 'Longbow', role: 'LONG RANGE' },
  builder: { short: 'Sapper', role: 'BUILD · RECLAIM' },
  airscout: { short: 'Zephyr', role: 'AIR SCOUT' },
  swarm: { short: 'Gnat', role: 'CHEAP SWARM' },
  missile: { short: 'Lancer', role: 'LONG-RANGE MISSILE' },
  siege: { short: 'Titan', role: 'HEAVY SIEGE' },
};

function fmtCap(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}k`;
}

function isBuilding(e: Unit | Building): e is Building {
  return (e as Building).queue !== undefined;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export class Hud {
  private readonly cb: HudCallbacks;
  private overlayRoot: HTMLElement;
  private stageEl: HTMLElement;
  private topbar: HTMLElement;
  private deck: HTMLElement;
  private deckInfo: HTMLElement;
  private deckCenter: HTMLElement;
  private toastStack: HTMLElement;
  private selectionBox: HTMLElement;
  private placementBanner: HTMLElement;
  private placementIcon: HTMLElement;
  private placementTitle: HTMLElement;
  private placementHint: HTMLElement;
  private btnBox: HTMLButtonElement;
  private btnCommander: HTMLButtonElement;
  private minimap: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D | null;
  private minimapTerrain: HTMLCanvasElement | null = null;
  private minimapDragging = false;

  private overlayType: 'briefing' | 'pause' | 'help' | 'result' | 'online' | 'online-menu' | 'online-connecting' | null = null;
  private helpReturn: 'game' | 'pause' | 'online' = 'game';
  private joinCode: string | null = null;
  private lastOnlineMenu: { opponentName: string; status: ConnStatus } = { opponentName: 'Opponent', status: 'online' };
  private difficulty: Difficulty = 'normal';
  private infoSig = '';
  private centerSig = '';
  private activeToasts: HTMLElement[] = [];
  private lastStallWarn = -100;

  // Cached resource DOM
  private elMassValue: HTMLElement;
  private elMassCap: HTMLElement;
  private elMassRate: HTMLElement;
  private elMassFill: HTMLElement;
  private elPodMass: HTMLElement;
  private elEnergyValue: HTMLElement;
  private elEnergyCap: HTMLElement;
  private elEnergyRate: HTMLElement;
  private elEnergyFill: HTMLElement;
  private elPodEnergy: HTMLElement;
  private elTimer: HTMLElement;
  private elArmyCount: HTMLElement;
  private elBrandSub: HTMLElement | null;
  private elMinimapTag: HTMLElement | null;
  private elTooltip: HTMLElement;
  private elTtName: HTMLElement;
  private elTtHp: HTMLElement;
  private elTtStatus: HTMLElement;
  private btnSound: HTMLButtonElement;
  private btnMute: HTMLButtonElement;
  private btnMusic: HTMLButtonElement;
  private soundPanel: HTMLElement;
  private volumeSlider: HTMLInputElement;
  private volumeLabel: HTMLElement;
  private deckMinimap: HTMLElement;
  private btnMinimapToggle: HTMLButtonElement;
  private elGloamBanner: HTMLElement;
  private elBossBar: HTMLElement;
  private elBossName: HTMLElement;
  private elBossPhase: HTMLElement;
  private elBossFill: HTMLElement;
  private elBossCore: HTMLElement;
  private gloamBannerTimer: number | null = null;
  private lastGloam: { strain: Strain; doctrine: DoctrineId | null } | null = null;
  private currentMapName = mapInfo('ashfall-basin').name;
  private briefMapId: MapId = 'ashfall-basin';
  private homeMapId: MapId = 'ashfall-basin';
  private attackPing: { x: number; y: number; until: number } | null = null;
  private attackAlertEl: HTMLButtonElement | null = null;
  private attackAlertTimer: number | null = null;
  private elEnemyCmdFill: HTMLElement;
  private elEnemyCmdLabel: HTMLElement | null;
  // Online match strip (below the top bar)
  private elOnlineBar: HTMLElement;
  private elObYouName: HTMLElement;
  private elObYouDot: HTMLElement;
  private elObOppName: HTMLElement;
  private elObOppDot: HTMLElement;
  private elObConn: HTMLElement;
  private elObConnText: HTMLElement;
  private elObClaim: HTMLButtonElement;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    const $ = <T extends HTMLElement>(id: string): T => {
      const el = document.getElementById(id);
      if (!el) throw new Error(`Missing element #${id}`);
      return el as T;
    };

    this.overlayRoot = $('overlay-root');
    this.stageEl = $('stage');
    this.topbar = $('topbar');
    this.deck = $('deck');
    this.deckInfo = $('deck-info');
    this.deckCenter = $('deck-center');
    this.toastStack = $('toast-stack');
    this.selectionBox = $('selection-box');
    this.placementBanner = $('placement-banner');
    this.placementIcon = $('placement-icon');
    this.placementTitle = $('placement-title');
    this.placementHint = $('placement-hint');
    this.btnBox = $<HTMLButtonElement>('btn-box');
    this.btnCommander = $<HTMLButtonElement>('btn-commander');
    this.minimap = $<HTMLCanvasElement>('minimap');
    this.minimapCtx = this.minimap.getContext('2d');

    this.elMassValue = $('mass-value');
    this.elMassCap = $('mass-cap');
    this.elMassRate = $('mass-rate');
    this.elMassFill = $('mass-fill');
    this.elPodMass = $('pod-mass');
    this.elEnergyValue = $('energy-value');
    this.elEnergyCap = $('energy-cap');
    this.elEnergyRate = $('energy-rate');
    this.elEnergyFill = $('energy-fill');
    this.elPodEnergy = $('pod-energy');
    this.elTimer = $('timer');
    this.elArmyCount = $('army-count');
    this.elBrandSub = document.getElementById('brand-sub');
    this.elMinimapTag = document.getElementById('minimap-tag');
    this.elTooltip = $('unit-tooltip');
    this.elTtName = $('tt-name');
    this.elTtHp = $('tt-hp');
    this.elTtStatus = $('tt-status');
    this.btnSound = $<HTMLButtonElement>('btn-sound');
    this.btnMute = $<HTMLButtonElement>('btn-mute');
    this.btnMusic = $<HTMLButtonElement>('btn-music');
    this.soundPanel = $('sound-panel');
    this.volumeSlider = $<HTMLInputElement>('volume-slider');
    this.volumeLabel = $('volume-label');
    this.deckMinimap = $('deck-minimap');
    this.btnMinimapToggle = $<HTMLButtonElement>('btn-minimap-toggle');
    this.elGloamBanner = $('gloam-banner');
    this.elBossBar = $('boss-bar');
    this.elBossName = $('boss-name');
    this.elBossPhase = $('boss-phase');
    this.elBossFill = $('boss-fill');
    this.elBossCore = $('boss-core');
    if (window.innerWidth <= 760) this.setMinimapCollapsed(true);
    this.elEnemyCmdFill = $('enemy-cmd-fill');
    this.elEnemyCmdLabel = document.querySelector<HTMLElement>('#enemy-cmd .ec-label');
    this.elOnlineBar = $('online-bar');
    this.elObYouName = $('ob-you-name');
    this.elObYouDot = $('ob-you-dot');
    this.elObOppName = $('ob-opp-name');
    this.elObOppDot = $('ob-opp-dot');
    this.elObConn = $('ob-conn');
    this.elObConnText = $('ob-conn-text');
    this.elObClaim = $<HTMLButtonElement>('ob-claim');
    this.elObClaim.addEventListener('click', () => this.cb.onClaimWin());

    $('brand-mark').innerHTML = BRAND_MARK;
    $('icon-mass').innerHTML = iconSvg('mass');
    $('icon-energy').innerHTML = iconSvg('energy');
    $('btn-help').innerHTML = iconSvg('help');
    $('btn-pause').innerHTML = iconSvg('pause');
    this.btnSound.innerHTML = iconSvg('sound');
    this.btnSound.setAttribute('aria-expanded', 'false');
    this.soundPanel.classList.add('hidden');
    $('btn-box-icon').innerHTML = iconSvg('select');
    $('btn-commander-icon').innerHTML = iconSvg('command');

    this.bindEvents();
  }

  setMinimap(terrain: HTMLCanvasElement): void {
    this.minimapTerrain = terrain;
  }

  /** Update map labels in the top bar, minimap tag and browser title. */
  setMapInfo(mapId: MapId): void {
    const id = resolveMapId(mapId);
    const info = mapInfo(id);
    this.currentMapName = info.name;
    if (this.overlayType === 'briefing') this.briefMapId = id;
    if (this.elBrandSub) this.elBrandSub.textContent = info.name.toUpperCase();
    if (this.elMinimapTag) this.elMinimapTag.textContent = info.name.toUpperCase();
    document.title = `Sunderfront — ${info.name}`;
  }

  private toggleSoundPanel(force?: boolean): void {
    const show = force ?? this.soundPanel.classList.contains('hidden');
    this.soundPanel.classList.toggle('hidden', !show);
    this.btnSound.setAttribute('aria-expanded', show ? 'true' : 'false');
  }

  setMinimapCollapsed(collapsed: boolean): void {
    this.deckMinimap.classList.toggle('collapsed', collapsed);
    this.btnMinimapToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    this.btnMinimapToggle.textContent = collapsed ? 'MAP' : 'HIDE';
  }

  private toggleMinimap(): void {
    this.setMinimapCollapsed(!this.deckMinimap.classList.contains('collapsed'));
  }

  /** Show the Gloam strain + enemy doctrine banner at match start (and on tap of the enemy pod). */
  showGloamInfo(strain: Strain, doctrine: DoctrineId | null = null, duration = 9000): void {
    this.lastGloam = { strain, doctrine };
    const sd = STRAINS[strain];
    const strainArt: BannerStrainId = strain === 'husk' ? 'hollow' : strain === 'thornback' ? 'thornback' : 'emberEye';
    const dd = doctrine ? DOCTRINES[doctrine] : null;
    const docArt: BannerDoctrineId | null =
      doctrine === 'bulwark' ? 'turtle' : doctrine === 'reaver' ? 'aggressor' : doctrine === 'steward' ? 'swarm' : null;
    const docHtml =
      dd && docArt
        ? `<span class="gb-doc"><span class="gb-doc-icon">${doctrineIconSvg(docArt)}</span><span class="gb-doc-copy"><small>ENEMY DOCTRINE</small><b>${esc(dd.name)}</b><em>${esc(dd.tag)}</em></span></span>`
        : '';
    this.elGloamBanner.innerHTML = `<span class="gb-icon" aria-hidden="true">${strainIconSvg(strainArt)}</span>
      <span class="gb-copy"><span class="gb-kicker">GLOAM STRAIN · ${esc(sd.role)}</span><strong>${esc(sd.name)}</strong><em>${esc(sd.desc)}</em></span>
      ${docHtml}`;
    this.elGloamBanner.classList.remove('hidden');
    if (this.gloamBannerTimer !== null) window.clearTimeout(this.gloamBannerTimer);
    this.gloamBannerTimer = window.setTimeout(() => this.hideGloamBanner(), duration);
  }

  hideGloamBanner(): void {
    if (this.gloamBannerTimer !== null) {
      window.clearTimeout(this.gloamBannerTimer);
      this.gloamBannerTimer = null;
    }
    this.elGloamBanner.classList.add('hidden');
  }

  setSoundState(muted: boolean, volume: number, musicEnabled = true): void {
    const v = Math.max(0, Math.min(1, volume));
    const pct = Math.round(v * 100);
    const silent = muted || v <= 0.001;
    this.btnMusic.textContent = musicEnabled ? 'On' : 'Off';
    this.btnMusic.setAttribute('aria-pressed', musicEnabled ? 'true' : 'false');
    this.btnMusic.classList.toggle('muted', !musicEnabled);
    this.btnMusic.title = musicEnabled ? 'Music on — tap to turn off' : 'Music off — tap to turn on';
    this.btnMusic.setAttribute('aria-label', this.btnMusic.title);
    this.btnSound.innerHTML = iconSvg(silent ? 'soundMute' : 'sound');
    this.btnSound.classList.toggle('muted', muted);
    const title = muted ? 'Sound muted — sound settings' : `Sound ${pct}% — sound settings`;
    this.btnSound.title = title;
    this.btnSound.setAttribute('aria-label', title);
    this.btnMute.textContent = muted ? 'Unmute' : 'Mute';
    this.btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.btnMute.classList.toggle('muted', muted);
    this.volumeSlider.value = String(pct);
    this.volumeLabel.textContent = `${pct}%`;
  }

  private mapPickerHtml(activeId: MapId, opts: { disabled?: boolean; note?: string } = {}): string {
    const active = resolveMapId(activeId);
    const cards = MAP_LIST.map((m) => {
      const on = m.id === active;
      return `<button class="map-pick${on ? ' active' : ''}" type="button" data-map-pick="${m.id}" aria-pressed="${on ? 'true' : 'false'}"${opts.disabled ? ' disabled aria-disabled="true"' : ''}>
        <span class="map-pick-glyph ${m.id}" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="map-pick-copy"><strong>${esc(m.name)}</strong><small>${esc(m.landscape)}</small><em>${esc(m.desc)}</em></span>
      </button>`;
    }).join('');
    const hint = opts.disabled ? 'HOST PICKS' : opts.note ?? 'TAP TO SELECT';
    return `<div class="map-pick-wrap${opts.disabled ? ' locked' : ''}">
      <div class="map-pick-head"><span>CHOOSE MAP</span><span>${hint}</span></div>
      <div class="map-pick-row" role="group" aria-label="Choose map">${cards}</div>
    </div>`;
  }

  // ---------------------------------------------------------------------------
  // Event wiring
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    document.getElementById('btn-help')?.addEventListener('click', () => this.cb.onHelpFromGame());
    document.getElementById('btn-pause')?.addEventListener('click', () => this.cb.onTogglePause());
    this.btnSound.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.toggleSoundPanel();
    });
    this.btnMute.addEventListener('click', () => this.cb.onToggleMute());
    this.btnMusic.addEventListener('click', () => this.cb.onToggleMusic());
    this.btnMinimapToggle.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.toggleMinimap();
    });
    this.elGloamBanner.addEventListener('click', () => this.hideGloamBanner());
    document.getElementById('enemy-cmd')?.addEventListener('click', () => {
      if (this.lastGloam && this.overlayType === null) this.showGloamInfo(this.lastGloam.strain, this.lastGloam.doctrine, 6000);
    });
    this.volumeSlider.addEventListener('input', () => {
      this.cb.onVolumeChange(Number(this.volumeSlider.value) / 100);
    });
    document.addEventListener('pointerdown', (ev) => {
      if (this.soundPanel.classList.contains('hidden')) return;
      const target = ev.target as HTMLElement | null;
      if (!target || !target.closest('#sound-wrap')) this.toggleSoundPanel(false);
    });
    document.getElementById('btn-cancel-place')?.addEventListener('click', () => this.cb.onCancelPlacement());
    this.btnCommander.addEventListener('click', () => this.cb.onFocusCommander());
    this.btnBox.addEventListener('click', () => this.cb.onToggleBox());

    this.deck.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const bpCancel = target.closest<HTMLElement>('[data-cancel-bp]');
      if (bpCancel) {
        this.cb.onCancelBlueprint(Number(bpCancel.dataset.cancelBp));
        return;
      }
      const unitCancel = target.closest<HTMLElement>('[data-cancel-unit]');
      if (unitCancel) {
        this.cb.onCancelFactoryItem(Number(unitCancel.dataset.cancelUnit));
        return;
      }
      const buildTab = target.closest<HTMLElement>('[data-build-tab]');
      if (buildTab) {
        this.cb.onBuildTab(buildTab.dataset.buildTab ?? '');
        return;
      }
      const unitTab = target.closest<HTMLElement>('[data-unit-tab]');
      if (unitTab) {
        this.cb.onUnitTab(unitTab.dataset.unitTab ?? '');
        return;
      }
      const card = target.closest<HTMLElement>('[data-card]');
      if (card) {
        this.cb.onCard(card.dataset.card ?? '', (ev as MouseEvent).shiftKey);
        return;
      }
      const action = target.closest<HTMLElement>('[data-action]');
      if (action) this.cb.onDeckAction(action.dataset.action ?? '');
    });

    this.overlayRoot.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const mapBtn = target.closest<HTMLElement>('[data-map-pick]');
      if (mapBtn) {
        if (mapBtn.hasAttribute('disabled') || mapBtn.getAttribute('aria-disabled') === 'true') return;
        const raw = mapBtn.dataset.mapPick ?? '';
        if (!isMapId(raw)) return;
        if (this.overlayType === 'briefing') {
          this.briefMapId = raw;
          const nameEl = this.overlayRoot.querySelector<HTMLElement>('[data-brief-map-name]');
          if (nameEl) nameEl.textContent = mapInfo(raw).name.toUpperCase();
        } else if (this.overlayType === 'online') {
          this.homeMapId = raw;
        }
        this.cb.onMapPick(raw);
        for (const el of Array.from(this.overlayRoot.querySelectorAll<HTMLElement>('[data-map-pick]'))) {
          const on = el.dataset.mapPick === raw;
          el.classList.toggle('active', on);
          el.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
        return;
      }
      const diffBtn = target.closest<HTMLElement>('[data-diff]');
      if (diffBtn) {
        const d = diffBtn.dataset.diff as Difficulty;
        if (DIFFICULTY_ORDER.includes(d)) {
          this.difficulty = d;
          this.cb.onDifficulty(d);
          for (const el of Array.from(this.overlayRoot.querySelectorAll<HTMLElement>('[data-diff]'))) {
            const on = el.dataset.diff === d;
            el.classList.toggle('active', on);
            el.setAttribute('aria-checked', on ? 'true' : 'false');
          }
          const desc = document.getElementById('diff-desc');
          if (desc) desc.textContent = DIFFICULTY_META[d].desc;
          const pick = document.getElementById('diff-pick');
          if (pick) pick.textContent = DIFFICULTY_META[d].name;
        }
        return;
      }
      const btn = target.closest<HTMLElement>('[data-ov]');
      if (!btn) return;
      const action = btn.dataset.ov;
      if (action === 'online') this.cb.onPlayOnline();
      else if (action === 'create') this.cb.onCreateMatch(this.readInput('mp-name'));
      else if (action === 'join') this.cb.onJoinMatch(this.readInput('mp-code'), this.readInput('mp-name'));
      else if (action === 'join-room') this.cb.onJoinMatch(this.joinCode ?? this.readInput('mp-code'), this.readInput('mp-name'));
      else if (action === 'copy') this.copyInviteLink();
      else if (action === 'ready') this.cb.onReadyToggle();
      else if (action === 'start-online') this.cb.onStartOnline();
      else if (action === 'leave-room') this.cb.onLeaveRoom();
      else if (action === 'leave-match') this.cb.onLeaveMatch();
      else if (action === 'menu') this.cb.onBackToMenu();
      else if (action === 'online-again') this.cb.onOnlineAgain();
      else if (action === 'resume-online') this.cb.onResume();
      else if (action === 'help-from-online') this.showHelp('online');
      else if (action === 'start') this.cb.onStart();
      else if (action === 'resume') this.cb.onResume();
      else if (action === 'restart') this.cb.onRestart();
      else if (action === 'help-from-pause') this.showHelp('pause');
      else if (action === 'help-close') this.handleHelpClose();
    });

    this.minimap.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.minimapDragging = true;
      try {
        this.minimap.setPointerCapture(ev.pointerId);
      } catch {
        // pointer capture can fail on some touch browsers; ignoring is safe.
      }
      this.jumpFromMinimap(ev);
    });
    this.minimap.addEventListener('pointermove', (ev) => {
      if (!this.minimapDragging) return;
      ev.preventDefault();
      this.jumpFromMinimap(ev);
    });
    const endDrag = (ev: PointerEvent) => {
      this.minimapDragging = false;
      try {
        this.minimap.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
    };
    this.minimap.addEventListener('pointerup', endDrag);
    this.minimap.addEventListener('pointercancel', endDrag);
  }

  private jumpFromMinimap(ev: PointerEvent): void {
    const rect = this.minimap.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const fx = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
    const fy = Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height));
    this.cb.onMinimapJump(fx * MAP_WIDTH, fy * MAP_HEIGHT);
  }

  private isTouchUi(): boolean {
    return window.innerWidth <= 760 || window.matchMedia('(pointer: coarse)').matches;
  }

  // ---------------------------------------------------------------------------
  // Overlays
  // ---------------------------------------------------------------------------

  private controlsHtml(touch: boolean): string {
    const items: string[][] = touch
      ? [
          ['Drag empty map', 'pan camera'],
          ['Pinch', 'zoom in / out'],
          ['Tap unit or building', 'select'],
          ['Tap ground or enemy', 'move / attack'],
          ['Tap wreck', 'reclaim Iron with CMD / Sapper'],
          ['BOX + drag', 'select many units'],
          ['CMD', 'jump to Commander'],
        ]
      : [
          ['W A S D / Arrows', 'pan camera'],
          ['Mouse wheel', 'zoom'],
          ['Left drag', 'box select'],
          ['Right-click', 'move / attack / rally'],
          ['1 – 5', 'card in the open tab'],
          ['Q', 'attack-move ·', 'X', 'stop ·', 'F', 'Commander'],
        ];
    return items
      .map((row) => {
        const [key, ...rest] = row;
        if (!touch && key === 'Q') {
          return `<div class="control-item"><kbd>Q</kbd><span>attack-move</span><span class="sep">·</span><kbd>X</kbd><span>stop</span><span class="sep">·</span><kbd>F</kbd><span>Commander</span></div>`;
        }
        return `<div class="control-item"><kbd>${esc(key)}</kbd><span>${esc(rest.join(' '))}</span></div>`;
      })
      .join('');
  }

  showBriefing(selectedDifficulty: Difficulty = this.difficulty, mapId: MapId = this.briefMapId): void {
    this.overlayType = 'briefing';
    this.difficulty = selectedDifficulty;
    this.briefMapId = resolveMapId(mapId);
    const activeMap = mapInfo(this.briefMapId);
    const touch = this.isTouchUi();
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card" role="dialog" aria-modal="true" aria-label="Mission briefing">
          <div class="ov-eyebrow"><span class="dot"></span> SKIRMISH 01 · <span data-brief-map-name>${esc(activeMap.name.toUpperCase())}</span> · 1V1</div>
          <h1 class="ov-title">SUNDER<span class="accent">FRONT</span></h1>
          <p class="ov-sub">A fast real-time strategy battle. Build your economy, grow an army, and destroy the enemy Commander before it destroys yours.</p>
          <div class="mode-row" role="group" aria-label="Choose play mode">
            <div class="mode-btn active" aria-current="true">
              <span class="mode-kicker">SOLO · VS AI</span>
              <strong>Skirmish</strong>
              <span class="mode-desc">Pick difficulty below</span>
            </div>
            <button class="mode-btn online" type="button" data-ov="online" aria-label="Play Online 1v1 with a share link">
              <span class="mode-kicker">ONLINE · 1v1</span>
              <strong>Play Online 1v1</strong>
              <span class="mode-desc">Share a link · No account</span>
            </button>
          </div>
          ${this.mapPickerHtml(this.briefMapId, { note: 'SOLO MAP' })}
          <div class="ov-vs">
            <div class="vs-side">
              <span class="vs-icon">${iconSvg('commander')}</span>
              <div><div class="vs-name">VANGUARD</div><div class="vs-role">YOUR FORCES · VALE GREEN</div></div>
            </div>
            <div class="vs-vs">VS</div>
            <div class="vs-side enemy">
              <span class="vs-icon">${iconSvg('enemy')}</span>
              <div><div class="vs-name">GLOAM AI</div><div class="vs-role">ENEMY · EMBER</div></div>
            </div>
          </div>
          <div class="brief-steps">
            <div class="brief-step"><span class="step-num">1</span><span><strong>Grow your economy.</strong> Build Iron Extractors on iron deposits and Ley Generators on ley vents.</span></div>
            <div class="brief-step"><span class="step-num">2</span><span><strong>Build a Land Factory</strong> and queue up to 5 units. Try Gnats, Lancers, Titans, Longbows, Bastions and more. The army cap is ${ECONOMY.unitCap} units.</span></div>
            <div class="brief-step"><span class="step-num">3</span><span><strong>Destroy the Gloam Commander.</strong> Reclaim wrecks for Iron, and pick the AI level that suits you. Each Gloam battle has one strain and one doctrine.</span></div>
          </div>
          <div class="brief-diff">
            <div class="brief-diff-head"><span>CHOOSE DIFFICULTY</span><span class="brief-diff-pick" id="diff-pick">${DIFFICULTY_META[selectedDifficulty].name}</span></div>
            <div class="diff-row" role="radiogroup" aria-label="AI difficulty">
              ${DIFFICULTY_ORDER.map(
                (d) => `<button class="diff-btn${d === selectedDifficulty ? ' active' : ''}" type="button" role="radio" aria-checked="${d === selectedDifficulty ? 'true' : 'false'}" data-diff="${d}">
                  <span class="diff-name">${DIFFICULTY_META[d].name}</span>
                  <span class="diff-tag">${DIFFICULTY_META[d].tag}</span>
                </button>`,
              ).join('')}
            </div>
            <p class="diff-desc" id="diff-desc">${DIFFICULTY_META[selectedDifficulty].desc}</p>
          </div>
          <div class="controls-box">
            <div class="controls-title">${iconSvg(touch ? 'select' : 'command')} Controls · ${touch ? 'Touch' : 'Mouse + keyboard'}</div>
            <div class="controls-grid">${this.controlsHtml(touch)}</div>
          </div>
          <div class="ov-actions">
            <button class="btn-primary" data-ov="start" type="button">Start Battle ${iconSvg('arrowRight')}</button>
          </div>
          <div class="brief-foot">
            <span>No download <span class="sep">·</span> No account</span>
            <span>Lose your Commander and the battle ends.</span>
          </div>
        </section>
      </div>`;
  }

  private readInput(id: string): string {
    const el = this.overlayRoot.querySelector<HTMLInputElement>(`#${id}`);
    return el ? el.value : '';
  }

  private legacyCopy(input: HTMLInputElement): void {
    try {
      input.focus();
      input.select();
      document.execCommand('copy');
    } catch {
      // Clipboard fallback is best effort.
    }
  }

  private copyInviteLink(): void {
    const input = document.getElementById('mp-link') as HTMLInputElement | null;
    if (!input) return;
    const link = input.value;
    input.focus();
    input.select();
    const done = () => {
      const btn = this.overlayRoot.querySelector<HTMLElement>('[data-ov="copy"]');
      if (btn) btn.textContent = 'Copied!';
      this.toast('Invite link copied', 'good', 1800);
    };
    try {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(link)
          .then(done)
          .catch(() => {
            this.legacyCopy(input);
            done();
          });
        return;
      }
    } catch {
      // Fall back to execCommand below.
    }
    this.legacyCopy(input);
    done();
  }

  showOnlineHome(prefillName = '', error = '', mapId: MapId = this.homeMapId): void {
    this.overlayType = 'online';
    this.homeMapId = resolveMapId(mapId);
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card lobby" role="dialog" aria-modal="true" aria-label="Play online 1v1">
          <div class="ov-eyebrow"><span class="dot"></span> ONLINE 1V1 · CHOOSE MAP &amp; ROOM</div>
          <h1 class="ov-title lobby-title">PLAY <span class="accent">ONLINE</span></h1>
          <p class="ov-sub">Start a match and send the link to a friend. No account and no login. Only player commands travel over the net, so both clients run the same battle.</p>
          <label class="mp-label" for="mp-name">YOUR NAME</label>
          <input id="mp-name" class="mp-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Vanguard" value="${esc(prefillName)}" />
          ${error ? `<p class="mp-error" role="alert">${esc(error)}</p>` : ''}
          ${this.mapPickerHtml(this.homeMapId, { note: 'HOST PICKS' })}
          <div class="mp-two mp-two-after-map">
            <button class="btn-primary" type="button" data-ov="create">Create Match ${iconSvg('arrowRight')}</button>
            <button class="btn-secondary mp-back" type="button" data-ov="menu">Back</button>
          </div>
          <div class="mp-join-box">
            <div class="mp-join-head">JOIN A FRIEND'S MATCH</div>
            <div class="mp-join-row">
              <input id="mp-code" class="mp-input" type="text" maxlength="120" autocomplete="off" spellcheck="false" placeholder="Paste invite link or room code" aria-label="Invite link or room code" />
              <button class="btn-secondary mp-join-btn" type="button" data-ov="join">Join</button>
            </div>
            <p class="mp-note">Your friend can tap Copy Link in their waiting room.</p>
          </div>
          <div class="mp-steps">
            <span><b>1</b> Create a room</span>
            <span><b>2</b> Send the link</span>
            <span><b>3</b> Both ready, host starts</span>
          </div>
          <div class="brief-foot"><span>No download <span class="sep">·</span> No account</span><span>Opponent gets 30 seconds to reconnect.</span></div>
        </section>
      </div>`;
  }

  showOnlineJoin(code: string, prefillName = '', error = ''): void {
    this.overlayType = 'online';
    this.joinCode = code;
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card lobby" role="dialog" aria-modal="true" aria-label="Join online match">
          <div class="ov-eyebrow"><span class="dot"></span> ONLINE 1v1 · ROOM <span id="mp-room-code">${esc(code)}</span></div>
          <h1 class="ov-title lobby-title">JOIN <span class="accent">MATCH</span></h1>
          <p class="ov-sub">You are invited to a 1v1 match. Pick your name and join the lobby. The host picks the map. No account and no login.</p>
          <label class="mp-label" for="mp-name">YOUR NAME</label>
          <input id="mp-name" class="mp-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Challenger" value="${esc(prefillName)}" />
          ${error ? `<p class="mp-error" role="alert">${esc(error)}</p>` : ''}
          <div class="mp-two">
            <button class="btn-primary" type="button" data-ov="join-room">Join Match ${iconSvg('arrowRight')}</button>
            <button class="btn-secondary mp-back" type="button" data-ov="menu">Back</button>
          </div>
          <div class="mp-join-box">
            <div class="mp-join-head">ROOM CODE</div>
            <div class="mp-roomcode"><strong>${esc(code)}</strong><span>You join the coral side. The host commands the teal side.</span></div>
          </div>
          <div class="brief-foot"><span>No download <span class="sep">·</span> No account</span><span>Both players ready up, then the host starts.</span></div>
        </section>
      </div>`;
  }

  showOnlineConnecting(code: string, text = 'Connecting to the room…'): void {
    this.overlayType = 'online-connecting';
    this.joinCode = code;
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card compact lobby" role="dialog" aria-modal="true" aria-label="Connecting to match">
          <div class="ov-eyebrow"><span class="dot"></span> ONLINE 1v1 · ROOM <span id="mp-room-code">${esc(code)}</span></div>
          <h1 class="ov-title lobby-title">${text.startsWith('Reconnecting') ? 'RECONNECTING' : 'CONNECTING'}</h1>
          <p class="ov-sub" id="mp-connect-text">${esc(text)}</p>
          <div class="mp-connecting-row"><span class="mp-spinner" aria-hidden="true"></span><span>Lockstep room handshake</span></div>
          <div class="ov-actions"><button class="btn-secondary mp-back" type="button" data-ov="leave-room">Cancel</button></div>
        </section>
      </div>`;
  }

  showOnlineRoom(view: OnlineLobbyView): void {
    this.overlayType = 'online';
    this.joinCode = view.code;
    const youColor = TEAM_COLORS[view.seat].primary;
    const otherSeat: Team = view.seat === 0 ? 1 : 0;
    const oppColor = TEAM_COLORS[otherSeat].primary;
    const statusText =
      view.status === 'online'
        ? 'Connected'
        : view.status === 'reconnecting'
          ? 'Reconnecting…'
          : view.status === 'connecting'
            ? 'Connecting…'
            : 'Offline';
    const statusTone = view.status === 'online' ? 'good' : view.status === 'offline' ? 'bad' : 'warn';
    const hasOpp = !!view.opponentName;
    const bothReady = hasOpp && view.yourReady && view.opponentReady;
    const canStart = view.isHost && bothReady && view.opponentConnected && view.status === 'online';
    const youTag = view.isHost ? 'HOST' : 'GUEST';
    const oppTag = view.isHost ? 'GUEST' : 'HOST';
    let oppHtml: string;
    if (hasOpp) {
      const oppStatus = view.opponentLeft ? 'Left room' : view.opponentConnected ? 'Connected' : 'Offline';
      const oppTone = view.opponentLeft || !view.opponentConnected ? 'bad' : 'good';
      oppHtml = `<div class="mp-player" data-mp-opponent>
        <span class="mp-swatch" style="background:${oppColor};box-shadow:0 0 12px ${oppColor}66"></span>
        <div class="mp-player-info">
          <div class="mp-player-name"><span id="mp-opp-name">${esc(view.opponentName ?? '')}</span><em>${oppTag}</em></div>
          <div class="mp-player-sub"><span class="mp-dot ${oppTone}"></span>${oppStatus}</div>
        </div>
        <span class="mp-badge ${view.opponentReady ? 'ready' : ''}" data-mp-opp-ready>${view.opponentReady ? 'READY' : 'NOT READY'}</span>
      </div>`;
    } else {
      oppHtml = `<div class="mp-player waiting" id="mp-waiting">
        <span class="mp-swatch empty"></span>
        <div class="mp-player-info">
          <div class="mp-player-name"><span>Waiting for player…</span></div>
          <div class="mp-player-sub"><span class="mp-spinner small" aria-hidden="true"></span>Share the link to invite a friend</div>
        </div>
      </div>`;
    }
    let controls: string;
    if (view.isHost) {
      const label = !hasOpp
        ? 'Waiting for player…'
        : !view.opponentConnected
          ? 'Opponent offline'
          : !bothReady
            ? 'Waiting for both ready…'
            : 'Start Match';
      controls = `<button class="btn-primary mp-start" type="button" data-ov="start-online" ${canStart ? '' : 'disabled'} aria-disabled="${canStart ? 'false' : 'true'}">${label}${canStart ? ` ${iconSvg('arrowRight')}` : ''}</button>`;
    } else {
      const waitText = !hasOpp
        ? 'Waiting for the host to start…'
        : !view.opponentReady
          ? 'Ready. Waiting for the host to ready up.'
          : 'Both ready. Waiting for the host to start…';
      controls = view.yourReady ? `<div class="mp-wait-host" id="mp-host-wait">${waitText}</div>` : '';
    }
    const hint =
      bothReady && view.isHost && view.opponentConnected
        ? `<p class="mp-note mp-go">Both players ready. Start the match!</p>`
        : `<p class="mp-note">${
            hasOpp
              ? bothReady
                ? view.isHost
                  ? 'Start the match when you are ready.'
                  : 'Waiting for the host to start.'
                : view.isHost
                  ? 'Both players must press Ready.'
                  : 'Press Ready. The host starts when both players are ready.'
              : 'This is your waiting room. Copy the link and send it to your friend.'
          }</p>`;
    const title = hasOpp ? 'MATCH LOBBY' : 'WAITING FOR PLAYER';
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card lobby" role="dialog" aria-modal="true" aria-label="Online lobby">
          <div class="ov-eyebrow"><span class="dot"></span> ONLINE 1v1 · ROOM <span id="mp-room-code">${esc(view.code)}</span></div>
          <h1 class="ov-title lobby-title">${title}</h1>
          <div class="mp-conn-chip ${statusTone}" id="mp-conn-state" role="status"><span class="mp-dot ${statusTone}"></span>${statusText}</div>
          <div class="mp-link-box">
            <div class="mp-join-head">SHARE LINK</div>
            <div class="mp-link-row">
              <input id="mp-link" class="mp-input mp-link-input" type="text" readonly value="${esc(view.link)}" aria-label="Invite link" />
              <button class="btn-secondary mp-copy" type="button" data-ov="copy">Copy Link</button>
            </div>
          </div>
          ${this.mapPickerHtml(resolveMapId(view.mapId), { disabled: !view.isHost, note: view.isHost ? 'YOU ARE HOST' : undefined })}
          <div class="mp-players">
            <div class="mp-player you" data-mp-you>
              <span class="mp-swatch" style="background:${youColor};box-shadow:0 0 12px ${youColor}66"></span>
              <div class="mp-player-info">
                <div class="mp-player-name"><span>${esc(view.yourName)}</span><em>YOU · ${youTag}</em></div>
                <div class="mp-player-sub"><span class="mp-dot ${statusTone}"></span>${view.isHost ? 'Teal side' : 'Coral side'}</div>
              </div>
              <span class="mp-badge ${view.yourReady ? 'ready' : ''}" id="mp-you-ready" data-mp-you-ready>${view.yourReady ? 'READY' : 'NOT READY'}</span>
            </div>
            ${oppHtml}
          </div>
          ${view.error ? `<p class="mp-error" role="alert">${esc(view.error)}</p>` : ''}
          <div class="mp-controls">
            <button class="btn-secondary mp-ready${view.yourReady ? ' on' : ''}" type="button" data-ov="ready" aria-pressed="${view.yourReady ? 'true' : 'false'}">${view.yourReady ? '✓ Ready — tap to cancel' : 'Ready'}</button>
            ${controls}
          </div>
          ${hint}
          <div class="mp-foot-row">
            <span class="mp-note">No account. Fog of war is per player. Opponent gets 30 seconds to reconnect.</span>
            <button class="btn-secondary mp-leave" type="button" data-ov="leave-room">Leave Room</button>
          </div>
        </section>
      </div>`;
  }

  showOnlineMenu(
    opponentName = 'Opponent',
    status: ConnStatus = 'online',
    localColor: string = TEAM_COLORS[0].primary,
    opponentColor: string = TEAM_COLORS[1].primary,
  ): void {
    this.overlayType = 'online-menu';
    this.lastOnlineMenu = { opponentName, status };
    const statusText =
      status === 'online' ? 'Connected' : status === 'reconnecting' ? 'Reconnecting…' : status === 'connecting' ? 'Connecting…' : 'Offline';
    const tone = status === 'online' ? 'good' : status === 'offline' ? 'bad' : 'warn';
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card compact" role="dialog" aria-modal="true" aria-label="Match menu">
          <div class="ov-eyebrow"><span class="dot"></span> ONLINE 1v1 · MATCH MENU</div>
          <h1 class="ov-title">MENU</h1>
          <div class="mp-menu-vs">
            <span class="mp-swatch" style="background:${localColor}"></span><span>You</span>
            <span class="mp-vs">VS</span>
            <span class="mp-swatch" style="background:${opponentColor}"></span><span>${esc(opponentName)}</span>
          </div>
          <div class="mp-conn-chip ${tone}"><span class="mp-dot ${tone}"></span>${statusText}</div>
          <p class="ov-sub">The match keeps running while this menu is open.</p>
          <div class="pause-grid">
            <button class="btn-primary" data-ov="resume-online" type="button">Back to Battle</button>
            <button class="btn-secondary" data-ov="help-from-online" type="button">${iconSvg('help')} Field Manual</button>
            <button class="btn-secondary mp-danger" data-ov="leave-match" type="button">Leave Match</button>
          </div>
          <div class="brief-foot" style="justify-content:center"><span>Leaving lets your opponent claim the win.</span></div>
        </section>
      </div>`;
  }

  showPause(): void {
    this.overlayType = 'pause';
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card compact" role="dialog" aria-modal="true" aria-label="Battle paused">
          <div class="ov-eyebrow"><span class="dot"></span> SIMULATION PAUSED</div>
          <h1 class="ov-title">PAUSED</h1>
          <p class="ov-sub">The battle is frozen. Take a breath, Commander.</p>
          <div class="pause-grid">
            <button class="btn-primary" data-ov="resume" type="button">Resume Battle</button>
            <button class="btn-secondary" data-ov="help-from-pause" type="button">${iconSvg('help')} Field Manual</button>
            <button class="btn-secondary" data-ov="restart" type="button">${iconSvg('queue')} Restart Battle</button>
          </div>
          <div class="brief-foot" style="justify-content:center">
            <span><kbd class="key">P</kbd> pause / resume</span>
            <span><kbd class="key">Esc</kbd> back</span>
          </div>
        </section>
      </div>`;
  }

  showHelp(returnTo: 'game' | 'pause' | 'online'): void {
    this.overlayType = 'help';
    this.helpReturn = returnTo;
    const touch = this.isTouchUi();
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card manual" role="dialog" aria-modal="true" aria-label="Field manual">
          <div class="ov-eyebrow"><span class="dot"></span> FIELD MANUAL · ${esc(this.currentMapName.toUpperCase())}</div>
          <h1 class="ov-title" style="font-size:clamp(32px,7vw,44px)">HOW TO WIN</h1>
          <div class="manual-section">
            <h3><span class="num">01</span> The Goal</h3>
            <p>Destroy the <strong>enemy Commander</strong>. In solo that is the Gloam AI; online it is your opponent. If your own Commander dies, you lose at once. Commanders are strong, auto-fire on nearby enemies, and explode when destroyed.</p>
          </div>
          <div class="manual-section">
            <h3><span class="num">02</span> Flowing Economy</h3>
            <p>You have two resources: <strong style="color:var(--iron)">Iron</strong> and <strong style="color:var(--ley)">Ley</strong>, plus Craft for building work. Iron and Ley tick up over time and drain while you build.</p>
            <ul>
              <li><strong>Iron Extractor</strong> — on an iron deposit: +4 iron/s, or +6 on a rich deposit.</li>
              <li><strong>Deep Extractor</strong> (tier 2) — only on a free rich deposit: +15 iron/s.</li>
              <li><strong>Ley Generator</strong> — +9 ley/s anywhere, or +18 ley/s on a ley vent.</li>
              <li><strong>Ley Bank</strong> adds +600 ley cap. <strong>Iron Vault</strong> adds +400 iron cap. Base caps are 600 iron and 1000 ley.</li>
              <li>If income cannot cover spending, all building and queuing slows down. The resource pod shows <strong>SLOW</strong>.</li>
            </ul>
          </div>
          <div class="manual-section">
            <h3><span class="num">03</span> Build Tabs, Queues &amp; Sappers</h3>
            <ul>
              <li>Select your <strong>Commander</strong> (tap it, or press <strong>F</strong>). Build cards sit in three tabs: <strong>Economy</strong>, <strong>Base</strong> and <strong>Defense</strong>.</li>
              <li>Pick a card, then tap or click a valid spot. The Commander walks over. Use the queue strip to see progress for up to <strong>5 structures</strong>; tap <strong>×</strong> to cancel one and get <strong>half its cost back</strong>.</li>
              <li>Select a <strong>Land Factory</strong> to queue up to <strong>5 units</strong>. Tap <strong>×</strong> on a queued unit to cancel it for a half refund. Tap or right-click ground to set the rally point.</li>
              <li>A <strong>Sapper Engineer</strong> builds every structure except a Land Factory, up to 300 range away. Select the Sapper to see its own build tabs and queue.</li>
            </ul>
          </div>
          <div class="manual-section">
            <h3><span class="num">04</span> Army Guide</h3>
            <ul>
              <li><strong>Dart</strong> — fast, cheap scout. <strong>Wasp Raider</strong> — very fast raider with short-range guns.</li>
              <li><strong>Striker</strong> — sturdy all-round tank. <strong>Bastion</strong> — slow heavy tank with splash shells.</li>
              <li><strong>Hail</strong> — homing rockets, long range, 1.6× damage to buildings.</li>
              <li><strong>Longbow</strong> — artillery with 500 range and heavy splash shells, but slow and slow to reload.</li>
              <li><strong>Sapper</strong> — field builder and wreck reclaimer. <strong>Zephyr</strong> — flying scout: fast, 560 vision, flies over rocks, water and buildings.</li>
              <li><strong>Gnat Swarm</strong> — very cheap, very fast buggy. Weak alone; a pack shreds slow targets.</li>
              <li><strong>Lancer Missile Rig</strong> — long-range homing missile truck (range 410). Deals 1.45× damage to structures.</li>
              <li><strong>Titan Mortar</strong> — slow heavy siege mortar with huge splash and 1.35× damage to structures. Short range, so escort it.</li>
            </ul>
          </div>
          <div class="manual-section">
            <h3><span class="num">05</span> Defense, Sensor &amp; Reclaim</h3>
            <ul>
              <li><strong>Radar Array</strong> — shows enemy units and structures inside a wide sensor circle (radius 900) on the minimap.</li>
              <li><strong>Repair Bay</strong> — repairs friendly units (${REPAIR_STATS.unitHpPerSecond} HP/s) and structures (${REPAIR_STATS.buildingHpPerSecond} HP/s) inside its circle.</li>
              <li><strong>Sentry Turret</strong> — long-range gun (range ${TURRET_STATS.range}). <strong>Pulse Point-Defence</strong> — short range (${PDD_STATS.range}), very fast fire (${PDD_STATS.damage} damage every ${PDD_STATS.cooldown}s).</li>
              <li><strong>Wrecks</strong> stay where units and buildings die. Select your Commander or a Sapper and tap a wreck to reclaim Iron (${RECLAIM.commanderRate} or ${RECLAIM.builderRate} iron/s).</li>
              <li><strong>${esc(mapInfo('rift-narrows').name)}</strong> — a lake split by a violet ley rift. Ground units funnel through the brass tide-gates at the central crossing or the side lanes; Zephyrs fly over water and cliffs. <strong>Army cap:</strong> ${ECONOMY.unitCap} field units per player.</li>
            </ul>
          </div>
          <div class="manual-section">
            <h3><span class="num">06</span> Orders &amp; Controls</h3>
            <div class="controls-box" style="margin-bottom:8px">
              <div class="controls-title">${iconSvg(touch ? 'select' : 'command')} ${touch ? 'Touch controls' : 'Mouse + keyboard'}</div>
              <div class="controls-grid">${this.controlsHtml(touch)}</div>
            </div>
            <p>${touch ? 'On desktop: WASD pans, wheel zooms, left-drag selects, right-click gives orders.' : 'On a phone: drag empty ground to pan, pinch to zoom, tap to select, tap ground or enemy to order, and use the BOX button to drag-select.'}</p>
            <p><strong>Tap / right-click:</strong> own units → move on ground, attack an enemy. <strong>Attack-Move:</strong> fight everything on the way to a point. <strong>Stop:</strong> cancel orders. Units also auto-target nearby enemies when idle. You can box-select or drag-select your own units at any time.</p>
            <p><strong>Online 1v1:</strong> both clients run the same fixed-step battle and only commands travel over the net. Fog of war stays per player. Reload the page during a match to rejoin the same room. If a player leaves, or is offline for 30 seconds, the other can claim the win.</p>
          </div>
          <div class="manual-callout"><strong>First build order:</strong> Land Factory → Iron Extractor → Ley Generator on a vent. Keep the Factory busy, add a Turret or Pulse Point-Defence, raise storage when resources hit the cap, and push out before the Gloam waves grow too large. <strong>Easy</strong> is calm; <strong>Normal</strong> fights fair; <strong>Hard</strong> raids early and often.</div>
          <div class="manual-actions">
            <button class="btn-secondary" data-ov="help-close" type="button">Close Manual</button>
          </div>
        </section>
      </div>`;
  }

  showResult(data: {
    result: { winner: Team; reason: string };
    time: number;
    player: PlayerState;
    difficulty: Difficulty;
    online?: {
      localTeam: Team;
      localName: string;
      opponentName: string;
      reason: string;
    };
  }): void {
    this.overlayType = 'result';
    const online = data.online;
    const won = online ? data.result.winner === online.localTeam : data.result.winner === 0;
    const p = data.player;
    const mapName = esc(this.currentMapName);
    let kicker: string;
    let sub: string;
    if (online) {
      kicker = won ? 'MATCH WON' : 'MATCH LOST';
      if (data.result.reason === 'left') {
        sub = won ? `${online.opponentName} left the match. ${mapName} is yours.` : 'You left the match.';
      } else if (data.result.reason === 'disconnected') {
        sub = won
          ? `${online.opponentName} was offline for 30 seconds. You claim the win.`
          : 'You were offline for 30 seconds.';
      } else {
        sub = won
          ? `${online.opponentName}'s Commander is destroyed. ${mapName} is yours, ${online.localName}.`
          : `Your Commander has fallen. ${online.opponentName} holds ${mapName}.`;
      }
    } else {
      kicker = won ? 'MISSION COMPLETE' : 'COMMANDER LOST';
      sub = won
        ? `The Gloam Commander is destroyed. ${mapName} is yours, Commander.`
        : `Your Commander has fallen. The Gloam AI holds ${mapName}.`;
    }
    const thirdLabel = online ? 'Opponent' : 'Difficulty';
    const thirdValue = online ? esc(online.opponentName) : DIFFICULTY_META[data.difficulty].name;
    const thirdClass = online ? 'stat-value name-value' : 'stat-value';
    const actions = online
      ? `<div class="ov-actions">
            <button class="btn-primary ${won ? '' : 'danger'}" data-ov="menu" type="button">Back to Menu</button>
            <button class="btn-secondary" data-ov="online-again" type="button">Play Online Again</button>
          </div>
          <div class="result-hint">Online 1v1 · ${mapName}</div>`
      : `<div class="ov-actions">
            <button class="btn-primary ${won ? '' : 'danger'}" data-ov="restart" type="button">Play Again ${iconSvg('arrowRight')}</button>
          </div>
          <div class="result-hint">Play Again resets the map, both bases, and every unit.</div>`;
    this.overlayRoot.innerHTML = `
      <div class="overlay-backdrop">
        <section class="overlay-card result" role="dialog" aria-modal="true" aria-label="${won ? 'Victory' : 'Defeat'}">
          <div class="ov-eyebrow" style="justify-content:center"><span class="dot"></span> ${kicker}</div>
          <div class="result-badge ${won ? '' : 'defeat'}">${iconSvg(won ? 'crown' : 'skull')}</div>
          <h1 class="result-title ${won ? 'victory' : 'defeat'}">${won ? 'VICTORY' : 'DEFEAT'}</h1>
          <p class="result-sub">${esc(sub)}</p>
          <div class="stats-grid">
            <div class="stat"><div class="stat-label">Battle Time</div><div class="stat-value">${fmtTime(data.time)}</div></div>
            <div class="stat"><div class="stat-label">${thirdLabel}</div><div class="${thirdClass}">${thirdValue}</div></div>
            <div class="stat"><div class="stat-label">Units Built</div><div class="stat-value">${p.builtUnits}</div></div>
            <div class="stat"><div class="stat-label">Enemies Destroyed</div><div class="stat-value">${p.destroyedEnemyUnits}</div></div>
            <div class="stat"><div class="stat-label">Structures Built</div><div class="stat-value">${p.builtBuildings}</div></div>
            <div class="stat"><div class="stat-label">Units Lost</div><div class="stat-value">${p.lostUnits}</div></div>
            <div class="stat"><div class="stat-label">Enemy Structures</div><div class="stat-value">${p.destroyedEnemyBuildings}</div></div>
            <div class="stat"><div class="stat-label">Iron Reclaimed</div><div class="stat-value">${Math.round(p.reclaimedMass)}</div></div>
          </div>
          ${actions}
        </section>
      </div>`;
  }

  /** Update the thin online strip below the top bar (opponent name, link state, Claim Win). */
  updateOnlineBar(state: OnlineBarState): void {
    const visible = state.visible;
    this.elOnlineBar.classList.toggle('hidden', !visible);
    document.getElementById('hud')?.classList.toggle('online-match', visible);
    if (!visible) return;
    this.elObYouDot.style.background = state.localColor;
    this.elObYouDot.style.boxShadow = `0 0 8px ${state.localColor}`;
    this.elObYouName.textContent = state.localName;
    this.elObOppDot.style.background = state.opponentColor;
    this.elObOppDot.style.boxShadow = `0 0 8px ${state.opponentColor}`;
    this.elObOppName.textContent = state.opponentName;
    this.elObConnText.textContent = state.connectionText;
    this.elObConn.classList.remove('good', 'warn', 'bad');
    this.elObConn.classList.add(state.connectionTone);
    const claim = this.elObClaim;
    claim.classList.toggle('hidden', state.claimRemainingMs === null && !state.canClaim);
    if (state.canClaim) {
      claim.disabled = false;
      claim.textContent = 'Claim Win';
      claim.classList.add('ready');
    } else {
      claim.disabled = true;
      claim.classList.remove('ready');
      const secs = Math.max(1, Math.ceil((state.claimRemainingMs ?? 0) / 1000));
      claim.textContent = `Claim Win (${secs}s)`;
    }
  }

  hideOverlay(): void {
    this.overlayType = null;
    this.overlayRoot.innerHTML = '';
  }

  getOverlayType(): string | null {
    return this.overlayType;
  }

  handleEscape(): boolean {
    if (this.overlayType === 'help') {
      this.handleHelpClose();
      return true;
    }
    if (this.overlayType === 'pause' || this.overlayType === 'online-menu') {
      this.cb.onResume();
      return true;
    }
    return this.overlayType !== null;
  }

  private handleHelpClose(): void {
    if (this.helpReturn === 'pause') {
      this.showPause();
    } else if (this.helpReturn === 'online') {
      this.showOnlineMenu(this.lastOnlineMenu.opponentName, this.lastOnlineMenu.status);
    } else {
      this.cb.onHelpClosed();
    }
  }

  // ---------------------------------------------------------------------------
  // Toasts, selection box, layout
  // ---------------------------------------------------------------------------

  toast(text: string, tone: 'info' | 'good' | 'warn' = 'info', duration = 3200): void {
    // Remove the oldest toast if there are already three.
    while (this.activeToasts.length >= 3) {
      const old = this.activeToasts.shift();
      old?.remove();
    }
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.textContent = text;
    this.toastStack.appendChild(el);
    this.activeToasts.push(el);
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => {
        el.remove();
        this.activeToasts = this.activeToasts.filter((t) => t !== el);
      }, 300);
    }, duration);
  }

  warnStallOnce(time: number): void {
    if (time - this.lastStallWarn < 24) return;
    this.lastStallWarn = time;
    this.toast('Low resources: construction slowed', 'warn');
  }

  resetTransient(): void {
    this.toastStack.innerHTML = '';
    this.activeToasts = [];
    this.lastStallWarn = -100;
    this.infoSig = '';
    this.centerSig = '';
    this.lastGloam = null;
    this.hideGloamBanner();
    this.elBossBar.classList.add('hidden');
    if (this.attackAlertTimer !== null) {
      window.clearTimeout(this.attackAlertTimer);
      this.attackAlertTimer = null;
    }
    this.attackAlertEl = null;
    this.attackPing = null;
    this.elTooltip.classList.add('hidden');
  }

  showSelectionBox(rect: { x: number; y: number; w: number; h: number } | null): void {
    if (!rect) {
      this.selectionBox.style.display = 'none';
      return;
    }
    this.selectionBox.style.display = 'block';
    this.selectionBox.style.left = `${rect.x}px`;
    this.selectionBox.style.top = `${rect.y}px`;
    this.selectionBox.style.width = `${rect.w}px`;
    this.selectionBox.style.height = `${rect.h}px`;
  }

  updateLayoutVars(): void {
    const root = document.documentElement;
    root.style.setProperty('--top-h', `${Math.round(this.topbar.offsetHeight)}px`);
    root.style.setProperty('--deck-h', `${Math.round(this.deck.offsetHeight)}px`);
  }

  // ---------------------------------------------------------------------------
  // Per-tick update
  // ---------------------------------------------------------------------------

  update(ctx: HudContext): void {
    const { sim } = ctx;
    const player = sim.players[ctx.localTeam];

    // Top resources
    const mass = Math.floor(player.mass);
    const energy = Math.floor(player.energy);
    this.elMassValue.textContent = String(mass);
    this.elMassCap.textContent = `/ ${fmtCap(player.massCap)}`;
    this.elMassRate.textContent = `+${formatRate(player.incomeMass)}`;
    this.elMassFill.style.width = `${Math.min(100, (player.mass / player.massCap) * 100)}%`;
    this.elPodMass.classList.toggle('stalled', player.stalled && player.mass / player.massCap < 0.5);
    this.elEnergyValue.textContent = String(energy);
    this.elEnergyCap.textContent = `/ ${fmtCap(player.energyCap)}`;
    this.elEnergyRate.textContent = `+${formatRate(player.incomeEnergy)}`;
    this.elEnergyFill.style.width = `${Math.min(100, (player.energy / player.energyCap) * 100)}%`;
    this.elPodEnergy.classList.toggle('stalled', player.stalled && player.energy / player.energyCap < 0.5);

    this.elTimer.textContent = fmtTime(sim.time);
    const aliveArmy = sim.getArmyCount(ctx.localTeam);
    const queuedArmy = sim.getQueuedCount(ctx.localTeam);
    this.elArmyCount.textContent = `ARMY ${aliveArmy}/${ECONOMY.unitCap}`;
    const timerPill = this.elTimer.parentElement;
    if (timerPill) {
      timerPill.title = `Battle time ${fmtTime(sim.time)} · Army ${aliveArmy} alive, ${queuedArmy} in production (cap ${ECONOMY.unitCap})`;
    }

    const enemyTeam: Team = ctx.localTeam === 0 ? 1 : 0;
    const enemyCmd = sim.getCommander(enemyTeam);
    const enemyPct = enemyCmd ? Math.max(0, Math.min(1, enemyCmd.hp / enemyCmd.maxHp)) : 0;
    this.elEnemyCmdFill.style.width = `${enemyPct * 100}%`;
    if (this.elEnemyCmdLabel) this.elEnemyCmdLabel.textContent = ctx.online ? 'OPP CMD' : 'ENEMY CMD';
    const enemyPod = document.getElementById('enemy-cmd');
    if (enemyPod) enemyPod.title = ctx.online ? `${ctx.opponentName} Commander health` : 'Enemy Commander health';

    this.stageEl.classList.toggle('mode-place', ctx.placementKind !== null);
    this.stageEl.classList.toggle('mode-attack', ctx.attackMoveMode && ctx.placementKind === null);

    this.btnBox.classList.toggle('active', ctx.boxMode);
    this.btnCommander.classList.toggle('active', ctx.selection.length > 0 && ctx.selection.length === 1 && ctx.selection[0] === (sim.getCommander(ctx.localTeam)?.id ?? -1));

    this.updatePlacementBanner(ctx);
    this.updateTooltip(ctx);
    this.updateBossBar(ctx);
    this.renderDeck(ctx);
    this.drawMinimap(ctx);
  }

  /** Tide Leviathan boss bar (solo matches). Hidden when no boss is active. */
  private updateBossBar(ctx: HudContext): void {
    const boss = ctx.sim.boss;
    if (!boss || !boss.active) {
      if (!this.elBossBar.classList.contains('hidden')) this.elBossBar.classList.add('hidden');
      return;
    }
    this.elBossBar.classList.remove('hidden');
    this.elBossName.textContent = (boss.name || 'Tide Leviathan').toUpperCase();
    this.elBossPhase.textContent = `PHASE ${boss.phase}${boss.coreOpen ? ' · WEAK' : ''}`;
    const pct = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    this.elBossFill.style.width = `${pct * 100}%`;
    this.elBossFill.classList.toggle('low', pct <= 0.33);
    this.elBossCore.classList.toggle('hidden', !boss.coreOpen);
    this.elBossBar.classList.toggle('core-open', !!boss.coreOpen);
  }

  /** Plain-word readout of what a unit or building is doing right now. */
  private plainUnitState(u: Unit, sim: Simulation): string {
    if (u.order.type === 'reclaim') {
      const w = sim.getWreck(u.order.wreckId);
      if (!w) return 'Holding position';
      const reach = w.radius + u.radius + 34;
      return Math.hypot(w.x - u.x, w.y - u.y) <= reach
        ? 'Reclaiming wreck for Iron'
        : 'Moving to a wreck to reclaim Iron';
    }
    const target = u.targetId !== null ? sim.getEntity(u.targetId) : null;
    const targetName = target && !target.dead ? target.def.name : null;
    if (u.order.type === 'attack') return targetName ? `Attacking ${targetName}` : 'Moving to attack';
    if (targetName) {
      if (u.order.type === 'attackMove') return `Fighting ${targetName} while advancing`;
      if (u.order.type === 'move') return `Firing on ${targetName} while moving`;
      return `On guard — firing on ${targetName}`;
    }
    if (u.order.type === 'move') return 'Moving to a new position';
    if (u.order.type === 'attackMove') return 'Attack-moving to the target point';
    const bp = sim.blueprints.find(
      (b) =>
        b.team === u.team &&
        ((u.kind === 'commander' && b.builderId === null) || (u.kind === 'builder' && b.builderId === u.id)),
    );
    if (bp) {
      if (sim.isBlueprintActive(bp)) return `Building ${bp.def.name} (${Math.round(bp.progress * 100)}%)`;
      return `Moving to build ${bp.def.name}`;
    }
    if (u.kind === 'builder') return 'Holding position — ready to build or reclaim';
    return 'Holding position';
  }

  private plainBuildingState(b: Building, sim: Simulation): string {
    if (b.kind === 'factory') {
      if (b.queue.length > 0) {
        const kind = b.queue[0];
        return `Building ${unitDef(kind).name} (${Math.round(b.progress * 100)}%)`;
      }
      return 'Idle — ready to build units';
    }
    if (b.def.defense) {
      const target = b.targetId !== null ? sim.getEntity(b.targetId) : null;
      if (target && !target.dead) return `Firing on ${target.def.name}`;
      return 'On guard — no target in range';
    }
    switch (b.kind) {
      case 'extractor':
        return 'Pumping Iron from the deposit';
      case 'extractor2':
        return 'Pumping rich Iron';
      case 'generator':
        return b.boosted ? 'Making bonus Ley from the vent' : 'Making Ley';
      case 'energyStorage':
        return 'Storing Ley';
      case 'massStorage':
        return 'Storing Iron';
      case 'radar':
        return 'Scanning for enemy forces';
      case 'repair':
        return 'Repairing nearby forces';
      default:
        return 'Operating';
    }
  }

  private updateTooltip(ctx: HudContext): void {
    const el = this.elTooltip;
    if (ctx.mode !== 'playing' || ctx.placementKind !== null) {
      el.classList.add('hidden');
      return;
    }
    const sim = ctx.sim;
    const selected: (Unit | Building)[] = [];
    for (const id of ctx.selection) {
      const e = sim.getEntity(id);
      if (e && !e.dead) selected.push(e);
    }
    if (selected.length === 0) {
      el.classList.add('hidden');
      return;
    }
    const mine = selected.filter((e) => e.team === ctx.localTeam);
    const pool = mine.length > 0 ? mine : selected;
    const enemy = mine.length === 0;
    const first = pool[0];
    let name: string;
    let hp: number;
    let maxHp: number;
    let status: string;
    if (pool.length === 1) {
      name = first.def.name;
      hp = Math.ceil(first.hp);
      maxHp = first.maxHp;
      if (isBuilding(first)) {
        status = this.plainBuildingState(first, sim);
      } else {
        status = this.plainUnitState(first, sim);
        if (enemy && first.kind === 'commander') {
          name = 'Enemy Commander';
          status = 'Destroy it to win the battle';
        }
      }
    } else if (pool.every((e) => !isBuilding(e))) {
      const units = pool as Unit[];
      const counts = new Map<UnitKind, number>();
      let hpSum = 0;
      let maxSum = 0;
      for (const u of units) {
        hpSum += u.hp;
        maxSum += u.maxHp;
        counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
      }
      const top = UNIT_ORDER.filter((k) => counts.has(k))
        .slice(0, 2)
        .map((k) => `${counts.get(k)}× ${UNIT_DEFS[k].name}`);
      name = `${units.length} units · ${top.join(', ')}`;
      hp = Math.ceil(hpSum);
      maxHp = maxSum;
      const states = new Set(units.map((u) => this.plainUnitState(u, sim)));
      status = states.size === 1 ? (Array.from(states)[0] as string) : 'Carrying out orders';
    } else {
      const b = first as Building;
      name = pool.length > 1 ? `${pool.length} buildings · ${b.def.name}` : b.def.name;
      hp = Math.ceil(pool.reduce((s, e) => s + e.hp, 0));
      maxHp = pool.reduce((s, e) => s + e.maxHp, 0);
      status = this.plainBuildingState(b, sim);
    }
    el.classList.remove('hidden');
    el.classList.toggle('enemy', enemy);
    el.classList.toggle('low', hp / Math.max(1, maxHp) <= 0.3);
    this.elTtName.textContent = name;
    this.elTtHp.textContent = `${hp} / ${maxHp} HP`;
    this.elTtStatus.textContent = status;
  }

  /** Red alert chip in the toast column plus a pulsing minimap marker at the attack point. */
  triggerAttackAlert(x: number, y: number): void {
    this.attackPing = { x, y, until: performance.now() + 3200 };
    if (this.attackAlertTimer !== null) {
      window.clearTimeout(this.attackAlertTimer);
      this.attackAlertTimer = null;
    }
    this.attackAlertEl?.remove();
    const btn = document.createElement('button');
    btn.id = 'attack-alert';
    btn.type = 'button';
    btn.className = 'attack-alert';
    btn.innerHTML = `<span class="aa-icon">${iconSvg('alert')}</span><span class="aa-text">UNDER ATTACK</span><span class="aa-go">View ›</span>`;
    btn.addEventListener('click', () => {
      this.cb.onJumpToAttack(x, y);
      btn.remove();
      if (this.attackAlertEl === btn) this.attackAlertEl = null;
    });
    this.toastStack.prepend(btn);
    this.attackAlertEl = btn;
    this.attackAlertTimer = window.setTimeout(() => {
      btn.classList.add('out');
      window.setTimeout(() => {
        btn.remove();
        if (this.attackAlertEl === btn) this.attackAlertEl = null;
      }, 260);
      this.attackAlertTimer = null;
    }, 3200);
  }

  private updatePlacementBanner(ctx: HudContext): void {
    if (!ctx.placementKind) {
      this.placementBanner.classList.add('hidden');
      return;
    }
    const def = BUILDING_DEFS[ctx.placementKind];
    this.placementBanner.classList.remove('hidden');
    this.placementIcon.innerHTML = iconSvg(ctx.placementKind);
    this.placementTitle.textContent = `Place ${def.name}`;
    const hint = this.placementHint;
    const res = ctx.placementResult;
    hint.classList.remove('good', 'invalid');
    if (!res) {
      hint.textContent = 'Move over the map, then click or tap to build.';
      return;
    }
    if (res.valid) {
      let text = 'Click or tap to start building';
      if (ctx.placementKind === 'extractor') {
        text = res.boosted ? 'Rich deposit — +6 iron/s. Click or tap to build.' : 'Iron deposit — +4 iron/s. Click or tap to build.';
      } else if (ctx.placementKind === 'extractor2') {
        text = 'Rich deposit — +15 mass/s. Click or tap to build.';
      } else if (ctx.placementKind === 'generator') {
        text = res.snapped ? 'Blue vent — +18 energy/s. Click or tap to build.' : 'Open ground — +9 energy/s. Click or tap to build.';
      } else if (ctx.placementKind === 'energyStorage') {
        text = 'Ley Bank — +600 ley cap.';
      } else if (ctx.placementKind === 'massStorage') {
        text = 'Iron Vault — +400 iron cap.';
      } else if (ctx.placementKind === 'factory') {
        text = 'Land Factory — queue up to 5 units from it once built.';
      } else if (ctx.placementKind === 'radar') {
        text = 'Radar Array — reveals enemies in a wide circle on the minimap.';
      } else if (ctx.placementKind === 'repair') {
        text = 'Repair Bay — heals nearby units and structures.';
      } else if (ctx.placementKind === 'turret') {
        text = 'Sentry Turret — automatic long-range defense.';
      } else if (ctx.placementKind === 'pdd') {
        text = 'Pulse Point-Defence — fast short-range defense.';
      }
      if (ctx.placementBuilderId !== null) text = `Sapper build: ${text}`;
      hint.textContent = text;
      hint.classList.add('good');
    } else {
      hint.textContent = `${res.reason}. Pick another spot.`;
      hint.classList.add('invalid');
    }
  }

  // ---------------------------------------------------------------------------
  // Deck
  // ---------------------------------------------------------------------------

  private categorize(ctx: HudContext): SelectionInfo {
    const sim = ctx.sim;
    const selected: (Unit | Building)[] = [];
    for (const id of ctx.selection) {
      const e = sim.getEntity(id);
      if (e && !e.dead) selected.push(e);
    }
    const ownUnits: Unit[] = [];
    const ownBuildings: Building[] = [];
    const enemies: (Unit | Building)[] = [];
    for (const e of selected) {
      if (isBuilding(e)) {
        if (e.team === ctx.localTeam) ownBuildings.push(e);
        else enemies.push(e);
      } else {
        if (e.team === ctx.localTeam) ownUnits.push(e);
        else enemies.push(e);
      }
    }
    const commander = ownUnits.find((u) => u.kind === 'commander') ?? null;
    const ownBuilder =
      !commander && ownUnits.length > 0 && ownUnits.every((u) => u.kind === 'builder') ? ownUnits[0] : null;
    const ownFactory =
      ownBuildings.length === 1 && ownBuildings[0].kind === 'factory' && ownUnits.length === 0
        ? ownBuildings[0]
        : null;
    let context: SelectionInfo['context'] = 'empty';
    if (ownUnits.length > 0) {
      context = commander ? 'commander' : ownBuilder ? 'builder' : 'units';
    } else if (ownFactory) {
      context = 'factory';
    } else if (ownBuildings.length > 0) {
      context = 'building';
    } else if (enemies.length > 0) {
      context = 'enemy';
    }
    return { context, commander, ownBuilder, ownUnits, ownFactory, ownBuildings, enemies, selected };
  }

  private renderDeck(ctx: HudContext): void {
    const info = this.categorize(ctx);
    const localLabel = esc(ctx.localName.toUpperCase());
    const enemyLabel = esc(ctx.opponentName.toUpperCase());

    // ---- Info column ------------------------------------------------------
    let infoHtml = '';
    let hp: { hp: number; maxHp: number; team: Team } | null = null;
    const hpBlock = (enemy = false): string =>
      `<div class="di-hpblock"><div class="di-hpbar"><div class="di-hpfill${enemy ? ' enemy' : ''}" id="deck-hp-fill"></div></div><span class="di-hpnum" id="deck-hp-num"></span></div>`;

    if (info.context === 'empty') {
      infoHtml = `
        <span class="di-icon">${iconSvg('command')}</span>
        <div class="di-text">
          <div class="di-kicker">${localLabel} COMMAND</div>
          <div class="di-title">No selection</div>
          <div class="di-sub">Tap a unit or building to select it. Drag a box to pick an army.</div>
        </div>`;
    } else if (info.context === 'commander' && info.commander) {
      const c = info.commander;
      hp = { hp: c.hp, maxHp: c.maxHp, team: 0 };
      const extra = info.ownUnits.length - 1;
      infoHtml = `
        <span class="di-icon">${iconSvg('commander')}</span>
        <div class="di-text">
          <div class="di-kicker">${localLabel} · ${extra > 0 ? 'BATTLE GROUP' : 'COMMANDER'}</div>
          <div class="di-title">Commander</div>
          <div class="di-sub">${extra > 0 ? `Commander + ${extra} unit${extra === 1 ? '' : 's'} selected. Build cards order the Commander.` : esc(c.def.desc)}</div>
          ${hpBlock()}
        </div>`;
    } else if (info.context === 'builder' && info.ownBuilder) {
      const u = info.ownBuilder;
      hp = { hp: u.hp, maxHp: u.maxHp, team: 0 };
      const extra = info.ownUnits.length - 1;
      infoHtml = `
        <span class="di-icon">${iconSvg('builder')}</span>
        <div class="di-text">
          <div class="di-kicker">${localLabel} · FIELD BUILDER${extra > 0 ? ` ×${info.ownUnits.length}` : ''}</div>
          <div class="di-title">${extra > 0 ? `${info.ownUnits.length} Sapper Engineers` : 'Sapper Engineer'}</div>
          <div class="di-sub">Builds away from the Commander. Tap a wreck to reclaim Iron. ${esc(u.def.desc)}</div>
          ${hpBlock()}
        </div>`;
    } else if (info.context === 'factory' && info.ownFactory) {
      const f = info.ownFactory;
      hp = { hp: f.hp, maxHp: f.maxHp, team: 0 };
      infoHtml = `
        <span class="di-icon">${iconSvg('factory')}</span>
        <div class="di-text">
          <div class="di-kicker">${localLabel} · PRODUCTION</div>
          <div class="di-title">Land Factory</div>
          <div class="di-sub">${f.queue.length}/${ECONOMY.queueLimit} in queue · Tap ground to set a rally point.</div>
          ${hpBlock()}
        </div>`;
    } else if (info.context === 'units' && info.ownUnits.length > 0) {
      const units = info.ownUnits;
      if (units.length === 1) {
        const u = units[0];
        hp = { hp: u.hp, maxHp: u.maxHp, team: 0 };
        infoHtml = `
          <span class="di-icon">${iconSvg(u.kind)}</span>
          <div class="di-text">
            <div class="di-kicker">${localLabel} · ${esc(u.def.role)}</div>
            <div class="di-title">${esc(u.def.name)}</div>
            <div class="di-sub">${esc(u.def.desc)}</div>
            ${hpBlock()}
          </div>`;
      } else {
        let hpSum = 0;
        let maxSum = 0;
        const counts = new Map<UnitKind, number>();
        for (const u of units) {
          hpSum += u.hp;
          maxSum += u.maxHp;
          counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
        }
        hp = { hp: hpSum, maxHp: maxSum, team: 0 };
        const parts = UNIT_ORDER.filter((k) => counts.has(k)).map((k) => `${counts.get(k)} ${UNIT_DEFS[k].name}`);
        infoHtml = `
          <span class="di-icon">${iconSvg(units[0].kind)}</span>
          <div class="di-text">
            <div class="di-kicker">${localLabel} · SQUAD</div>
            <div class="di-title">${units.length} units</div>
            <div class="di-sub">${esc(parts.join(' · '))}</div>
            ${hpBlock()}
          </div>`;
      }
    } else if (info.context === 'building' && info.ownBuildings.length > 0) {
      const b = info.ownBuildings[0];
      hp = { hp: b.hp, maxHp: b.maxHp, team: 0 };
      infoHtml = `
        <span class="di-icon">${iconSvg(b.kind)}</span>
        <div class="di-text">
          <div class="di-kicker">${localLabel} · ${esc(b.def.role)}</div>
          <div class="di-title">${esc(b.def.name)}</div>
          <div class="di-sub">${esc(b.def.desc)}</div>
          ${hpBlock()}
        </div>`;
    } else if (info.enemies.length > 0) {
      const e = info.enemies[0];
      hp = { hp: e.hp, maxHp: e.maxHp, team: 1 };
      const iconName = isBuilding(e) ? e.kind : e.kind === 'commander' ? 'enemy' : e.kind;
      infoHtml = `
        <span class="di-icon enemy">${iconSvg(iconName)}</span>
        <div class="di-text">
          <div class="di-kicker enemy">${enemyLabel} · ${esc(e.def.role)}</div>
          <div class="di-title">${esc(e.def.name)}</div>
          <div class="di-sub">${e.kind === 'commander' ? 'Enemy Commander. Destroy it to win the battle.' : esc(e.def.desc)}</div>
          ${hpBlock(true)}
        </div>`;
    }
    // ---- Center column ----------------------------------------------------
    let centerHtml = '';
    const placementKind = ctx.placementKind;
    const teamBps = ctx.sim.blueprints.filter((bp) => bp.team === ctx.localTeam);
    const commanderBps = teamBps.filter((bp) => bp.builderId === null);
    const selectedBuilderIds = new Set(info.context === 'builder' ? info.ownUnits.map((u) => u.id) : []);
    const builderBps = teamBps.filter((bp) => bp.builderId !== null && selectedBuilderIds.has(bp.builderId));
    if (info.context === 'empty') {
      centerHtml = `
        <div class="empty-center">
          <span class="empty-tip">Select your Commander or a factory. Tap any unit, or use Box select to pick an army.</span>
          <div class="deck-actions">
            <button class="action-btn primary" type="button" data-action="select-commander">${iconSvg('commander')} Select Commander <kbd>F</kbd></button>
          </div>
        </div>`;
    } else if (info.context === 'commander') {
      const cards = buildTabCards(ctx.buildTabId, false)
        .map((k) => this.buildCardHtml(k, placementKind))
        .join('');
      const atkLabel = ctx.attackMoveMode ? 'Pick target…' : 'Attack-Move';
      centerHtml = `
        <div class="deck-row-head build-head">
          <div class="tab-row" role="tablist" aria-label="Build tabs">${this.buildTabsHtml(ctx.buildTabId, false)}</div>
          <div class="queue-strip bp-strip" title="Commander build queue (max ${ECONOMY.queueLimit})">
            ${this.bpQueueHtml(commanderBps)}
            ${commanderBps.length === 0 ? '<span class="queue-empty">No queued builds</span>' : ''}
            <span class="queue-count">${commanderBps.length}/${ECONOMY.queueLimit}</span>
          </div>
          <div class="mini-actions">
            <button class="action-btn mini-action${ctx.attackMoveMode ? ' active' : ''}" type="button" data-action="attack-move">${iconSvg('attackMove')} ${atkLabel} <kbd>Q</kbd></button>
            <button class="action-btn mini-action" type="button" data-action="stop">${iconSvg('stop')} Stop <kbd>X</kbd></button>
          </div>
        </div>
        <div class="cards-row" data-tab="${ctx.buildTabId}">${cards}</div>`;
    } else if (info.context === 'builder') {
      const cards = buildTabCards(ctx.buildTabId, true)
        .map((k) => this.buildCardHtml(k, placementKind))
        .join('');
      const atkLabel = ctx.attackMoveMode ? 'Pick target…' : 'Attack-Move';
      centerHtml = `
        <div class="deck-row-head build-head">
          <div class="tab-row" role="tablist" aria-label="Sapper build tabs">${this.buildTabsHtml(ctx.buildTabId, true)}</div>
          <div class="queue-strip bp-strip" title="Sapper build queue (max ${ECONOMY.queueLimit})">
            ${this.bpQueueHtml(builderBps)}
            ${builderBps.length === 0 ? '<span class="queue-empty">Tap a wreck to reclaim Iron</span>' : ''}
            <span class="queue-count">${builderBps.length}/${ECONOMY.queueLimit}</span>
          </div>
          <div class="mini-actions">
            <button class="action-btn mini-action${ctx.attackMoveMode ? ' active' : ''}" type="button" data-action="attack-move">${iconSvg('attackMove')} ${atkLabel} <kbd>Q</kbd></button>
            <button class="action-btn mini-action" type="button" data-action="stop">${iconSvg('stop')} Stop <kbd>X</kbd></button>
          </div>
        </div>
        <div class="cards-row" data-tab="${ctx.buildTabId}">${cards}</div>`;
    } else if (info.context === 'factory' && info.ownFactory) {
      const f = info.ownFactory;
      const unitTab = UNIT_TABS.find((t) => t.id === ctx.unitTabId) ?? UNIT_TABS[0];
      const cards = unitTab.cards.map((k) => this.unitCardHtml(k)).join('');
      const queueHtml =
        f.queue.length === 0
          ? `<span class="queue-empty">Empty — tap a unit card to queue</span>`
          : this.unitQueueHtml(f.queue);
      centerHtml = `
        <div class="deck-row-head queue-head">
          <div class="tab-row" role="tablist" aria-label="Unit tabs">${this.unitTabsHtml(unitTab.id)}</div>
          <div class="queue-strip" title="Factory queue (max ${ECONOMY.queueLimit}) · × cancels for a half refund">
            ${queueHtml}
            <span class="queue-count">${f.queue.length}/${ECONOMY.queueLimit}</span>
          </div>
          <span class="hint-inline">Right-click or tap ground to set rally · × cancels for half refund</span>
        </div>
        <div class="cards-row" data-tab="${unitTab.id}">${cards}</div>`;
    } else if (info.context === 'units') {
      const atkLabel = ctx.attackMoveMode ? 'Tap target area…' : 'Attack-Move';
      centerHtml = `
        <div class="deck-row-head">
          <span class="deck-head-label">SQUAD ORDERS</span>
          <span class="hint-inline">${ctx.attackMoveMode ? 'Tap the map to attack-move' : 'Tap ground or an enemy to move / attack'}</span>
        </div>
        <div class="deck-actions">
          <button class="action-btn${ctx.attackMoveMode ? ' active' : ''}" type="button" data-action="attack-move">${iconSvg('attackMove')} ${atkLabel} <kbd>Q</kbd></button>
          <button class="action-btn" type="button" data-action="stop">${iconSvg('stop')} Stop <kbd>X</kbd></button>
        </div>`;
    } else if (info.context === 'building' && info.ownBuildings.length > 0) {
      centerHtml = this.buildingInfoHtml(ctx, info.ownBuildings[0]);
    } else if (info.context === 'enemy' && info.enemies.length > 0) {
      centerHtml = this.enemyInfoHtml(info.enemies[0]);
    }

    // Signatures decide when the DOM is rebuilt.
    const factory = info.ownFactory;
    const bpSig = (bps: Blueprint[]) => bps.map((bp) => `${bp.id}:${bp.kind}:${bp.builderId ?? 'c'}`).join(',');
    const sigParts = [
      info.context,
      info.selected.map((e) => e.id).join(','),
      placementKind ?? '',
      ctx.placementBuilderId ?? '',
      ctx.attackMoveMode ? '1' : '0',
      ctx.buildTabId,
      ctx.unitTabId,
      factory ? `${factory.queue.join(',')}|${factory.id}` : '',
      info.context === 'commander' ? bpSig(commanderBps) : '',
      info.context === 'builder' ? bpSig(builderBps) : '',
    ];
    const infoSigParts = [
      info.context,
      info.selected.map((e) => e.id).join(','),
      factory ? factory.queue.length : 0,
      info.ownUnits.length,
      info.context === 'builder' ? builderBps.length : 0,
    ];
    const infoSig = infoSigParts.join('|');
    const centerSig = sigParts.join('|');

    if (infoSig !== this.infoSig) {
      this.deckInfo.innerHTML = infoHtml;
      this.infoSig = infoSig;
    }
    if (centerSig !== this.centerSig) {
      this.deckCenter.innerHTML = centerHtml;
      this.centerSig = centerSig;
    }

    // Live-updating values
    if (hp) {
      const pct = Math.max(0, Math.min(1, hp.hp / hp.maxHp));
      const fill = document.getElementById('deck-hp-fill');
      const num = document.getElementById('deck-hp-num');
      if (fill) {
        fill.style.width = `${pct * 100}%`;
        fill.classList.toggle('low', pct <= 0.3);
      }
      if (num) num.textContent = `${Math.ceil(hp.hp)} / ${hp.maxHp}`;
    }
    if (factory && factory.queue.length > 0) {
      for (const el of Array.from(this.deckCenter.querySelectorAll<HTMLElement>('[data-qprog]'))) {
        const idx = Number(el.dataset.qprog);
        const pct = idx === 0 ? Math.max(0, Math.min(100, factory.progress * 100)) : 0;
        el.style.width = `${pct}%`;
      }
    }
    const shownBps = info.context === 'commander' ? commanderBps : info.context === 'builder' ? builderBps : [];
    for (const bp of shownBps) {
      const chip = this.deckCenter.querySelector<HTMLElement>(`[data-bp="${bp.id}"]`);
      if (!chip) continue;
      const fill = chip.querySelector<HTMLElement>('.q-fill');
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, bp.progress * 100))}%`;
      chip.classList.toggle('active', ctx.sim.isBlueprintActive(bp));
    }
  }

  private buildTabsHtml(activeId: string, builderOnly: boolean): string {
    return BUILD_TABS.map((tab) => {
      const count = buildTabCards(tab.id, builderOnly).length;
      const active = tab.id === activeId;
      return `<button class="tab-btn${active ? ' active' : ''}" type="button" role="tab" aria-selected="${active}" data-build-tab="${tab.id}">${tab.label}<span class="tab-count">${count}</span></button>`;
    }).join('');
  }

  private unitTabsHtml(activeId: string): string {
    return UNIT_TABS.map((tab) => {
      const active = tab.id === activeId;
      return `<button class="tab-btn${active ? ' active' : ''}" type="button" role="tab" aria-selected="${active}" data-unit-tab="${tab.id}">${tab.label}<span class="tab-count">${tab.cards.length}</span></button>`;
    }).join('');
  }

  private bpQueueHtml(bps: Blueprint[]): string {
    return bps
      .map((bp) => {
        const worker = bp.builderId === null ? 'Commander' : 'Sapper';
        return `<span class="queue-chip bp-chip" data-bp="${bp.id}" title="${esc(bp.def.name)} — ${worker}">
          <span class="q-icon">${iconSvg(bp.kind)}</span>
          <span class="q-bar"><span class="q-fill"></span></span>
          <button class="q-cancel" type="button" data-cancel-bp="${bp.id}" aria-label="Cancel ${esc(bp.def.name)} and refund half" title="Cancel · refund 50%">×</button>
        </span>`;
      })
      .join('');
  }

  private unitQueueHtml(queue: UnitKind[]): string {
    return queue
      .map((k, i) => {
        const name = unitDef(k).name;
        return `<span class="queue-chip${i === 0 ? ' first' : ''}" data-qchip="${i}" title="${esc(name)}">
          <span class="q-icon">${iconSvg(k)}</span>
          <span class="q-bar"><span class="q-fill" data-qprog="${i}"></span></span>
          <button class="q-cancel" type="button" data-cancel-unit="${i}" aria-label="Cancel ${esc(name)} and refund half" title="Cancel · refund 50%">×</button>
        </span>`;
      })
      .join('');
  }

  private buildCardHtml(kind: BuildingKind, placementKind: BuildingKind | null): string {
    const def = BUILDING_DEFS[kind];
    const meta = BUILD_META[kind];
    const active = placementKind === kind ? ' active' : '';
    return `<button class="card${active}" type="button" data-card="${kind}" title="${esc(def.name)} — ${esc(def.desc)}">
      <span class="card-top"><span class="card-icon">${iconSvg(kind)}</span><span class="card-key">${def.hotkey}</span></span>
      <span class="card-name">${meta.short}</span>
      <span class="card-role">${meta.role}</span>
      <span class="card-cost"><span class="cost-m">${def.cost.mass}</span><span class="cost-e">${def.cost.energy}</span></span>
    </button>`;
  }

  private unitCardHtml(kind: Exclude<UnitKind, 'commander'>): string {
    const def = UNIT_DEFS[kind];
    const meta = UNIT_META[kind];
    return `<button class="card" type="button" data-card="${kind}" title="${esc(def.name)} — ${esc(def.desc)} Shift-click queues 5.">
      <span class="card-top"><span class="card-icon">${iconSvg(kind)}</span><span class="card-key">${def.hotkey}</span></span>
      <span class="card-name">${meta.short}</span>
      <span class="card-role">${meta.role}</span>
      <span class="card-cost"><span class="cost-m">${def.cost.mass}</span><span class="cost-e">${def.cost.energy}</span></span>
    </button>`;
  }

  private buildingInfoHtml(ctx: HudContext, b: Building): string {
    const sim = ctx.sim;
    if (b.kind === 'extractor') {
      const node = b.nodeId !== null ? sim.map.nodes[b.nodeId] : null;
      const rich = !!node && node.richness > 1;
      const rate = rich ? ECONOMY.richExtractorMassRate : ECONOMY.extractorMassRate;
      return `<div class="info-grid">
        <div class="info-chip amber"><b>+${rate}/s</b><span>Iron output</span></div>
        <div class="info-chip"><b>${rich ? 'Rich deposit' : 'Deposit'}</b><span>Source</span></div>
        <div class="info-chip teal"><b>Extractor</b><span>Economy</span></div>
      </div>`;
    }
    if (b.kind === 'generator') {
      const rate = b.boosted ? ECONOMY.ventGeneratorEnergyRate : ECONOMY.generatorEnergyRate;
      return `<div class="info-grid">
        <div class="info-chip cyan"><b>+${rate}/s</b><span>Ley output</span></div>
        <div class="info-chip"><b>${b.boosted ? 'Vent linked +9/s' : 'No vent link'}</b><span>Vent bonus</span></div>
        <div class="info-chip teal"><b>Generator</b><span>Economy</span></div>
      </div>`;
    }
    if (b.kind === 'extractor2') {
      return `<div class="info-grid">
        <div class="info-chip amber"><b>+${ECONOMY.extractor2MassRate}/s</b><span>Iron output</span></div>
        <div class="info-chip"><b>Rich deposit</b><span>Tier 2 source</span></div>
        <div class="info-chip teal"><b>Deep Extractor</b><span>Economy</span></div>
      </div>`;
    }
    if (b.kind === 'energyStorage') {
      return `<div class="info-grid">
        <div class="info-chip cyan"><b>+${b.def.energyCapBonus ?? 0}</b><span>Ley cap</span></div>
        <div class="info-chip"><b>${fmtCap(ctx.sim.players[ctx.localTeam].energyCap)}</b><span>Current cap</span></div>
        <div class="info-chip teal"><b>Ley Bank</b><span>Storage</span></div>
      </div>`;
    }
    if (b.kind === 'massStorage') {
      return `<div class="info-grid">
        <div class="info-chip amber"><b>+${b.def.massCapBonus ?? 0}</b><span>Iron cap</span></div>
        <div class="info-chip"><b>${fmtCap(ctx.sim.players[ctx.localTeam].massCap)}</b><span>Current cap</span></div>
        <div class="info-chip teal"><b>Iron Vault</b><span>Storage</span></div>
      </div>`;
    }
    if (b.kind === 'radar') {
      return `<div class="info-grid">
        <div class="info-chip cyan"><b>${b.def.sensorRadius ?? 0}</b><span>Sensor radius</span></div>
        <div class="info-chip"><b>Minimap</b><span>Reveals enemies</span></div>
        <div class="info-chip teal"><b>Radar Array</b><span>Sensor</span></div>
      </div>`;
    }
    if (b.kind === 'repair') {
      return `<div class="info-grid">
        <div class="info-chip"><b>${REPAIR_STATS.unitHpPerSecond} HP/s</b><span>Units healed</span></div>
        <div class="info-chip"><b>${REPAIR_STATS.buildingHpPerSecond} HP/s</b><span>Structures healed</span></div>
        <div class="info-chip teal"><b>${b.def.repairRadius ?? 0}</b><span>Repair radius</span></div>
      </div>`;
    }
    if (b.kind === 'turret') {
      return `<div class="info-grid">
        <div class="info-chip amber"><b>${TURRET_STATS.damage}</b><span>Damage</span></div>
        <div class="info-chip"><b>${TURRET_STATS.range}</b><span>Range</span></div>
        <div class="info-chip teal"><b>Auto-fire</b><span>Targeting</span></div>
      </div>`;
    }
    if (b.kind === 'pdd') {
      return `<div class="info-grid">
        <div class="info-chip amber"><b>${PDD_STATS.damage} / ${PDD_STATS.cooldown}s</b><span>Damage / cooldown</span></div>
        <div class="info-chip"><b>${PDD_STATS.range}</b><span>Range</span></div>
        <div class="info-chip teal"><b>Pulse Point-Defence</b><span>Fast defense</span></div>
      </div>`;
    }
    return `<div class="info-grid">
      <div class="info-chip teal"><b>${b.queue.length}/${ECONOMY.queueLimit}</b><span>Queue</span></div>
      <div class="info-chip"><b>Land Factory</b><span>Production</span></div>
    </div>`;
  }

  private enemyInfoHtml(e: Unit | Building): string {
    if (isBuilding(e)) {
      return `<div class="info-grid">
        <div class="info-chip"><b>${esc(e.def.role)}</b><span>Enemy structure</span></div>
        <div class="info-chip amber"><b>${Math.ceil(e.hp)}</b><span>Hit points</span></div>
        <div class="info-chip teal"><b>Destroy Commander</b><span>To win</span></div>
      </div>`;
    }
    if (e.kind === 'commander') {
      return `<div class="info-grid">
        <div class="info-chip amber"><b>Destroy it to win</b><span>Win condition</span></div>
        <div class="info-chip"><b>${e.def.damage} / ${e.def.range}</b><span>Damage / range</span></div>
        <div class="info-chip teal"><b>Auto-fire</b><span>Strong unit</span></div>
      </div>`;
    }
    return `<div class="info-grid">
      <div class="info-chip"><b>${esc(e.def.name)}</b><span>Enemy unit</span></div>
      <div class="info-chip amber"><b>${e.def.damage}</b><span>Damage</span></div>
      <div class="info-chip teal"><b>${e.def.range}</b><span>Range</span></div>
    </div>`;
  }

  // ---------------------------------------------------------------------------
  // Minimap
  // ---------------------------------------------------------------------------

  private drawMinimap(ctx: HudContext): void {
    const c = this.minimapCtx;
    if (!c) return;
    const W = this.minimap.width;
    const H = this.minimap.height;
    const sx = W / MAP_WIDTH;
    const sy = H / MAP_HEIGHT;
    const sim = ctx.sim;

    c.clearRect(0, 0, W, H);
    if (this.minimapTerrain) {
      c.imageSmoothingEnabled = true;
      c.drawImage(this.minimapTerrain, 0, 0, W, H);
    } else {
      c.fillStyle = '#0b2026';
      c.fillRect(0, 0, W, H);
    }
    c.fillStyle = 'rgba(4, 14, 18, 0.3)';
    c.fillRect(0, 0, W, H);

    // Nodes
    for (const n of sim.map.nodes) {
      c.beginPath();
      c.arc(n.x * sx, n.y * sy, n.type === 'mass' ? 3.4 : 2.8, 0, Math.PI * 2);
      c.fillStyle = n.type === 'mass' ? '#ffc35c' : '#64dcff';
      c.globalAlpha = n.reservedBy === null ? 0.95 : 0.55;
      c.fill();
      c.globalAlpha = 1;
      if (n.reservedBy !== null) {
        c.strokeStyle = 'rgba(4,14,18,0.85)';
        c.lineWidth = 1.2;
        c.stroke();
      }
    }

    // Radar coverage circles: wide sensor circles that reveal enemy blips.
    const me = ctx.localTeam;
    for (const b of sim.buildings) {
      if (b.dead || b.kind !== 'radar') continue;
      const R = b.def.sensorRadius ?? 900;
      const own = b.team === me;
      if (!own && !sim.isVisibleTo(me, b)) continue;
      c.save();
      c.beginPath();
      c.ellipse(b.x * sx, b.y * sy, R * sx, R * sy, 0, 0, Math.PI * 2);
      c.fillStyle = own ? 'rgba(100, 220, 255, 0.09)' : 'rgba(255, 106, 88, 0.08)';
      c.fill();
      c.strokeStyle = own ? 'rgba(120, 232, 255, 0.72)' : 'rgba(255, 140, 122, 0.6)';
      c.lineWidth = 1.5;
      c.setLineDash([5, 4]);
      c.stroke();
      c.restore();
    }

    // Blueprints
    for (const bp of sim.blueprints) {
      if (bp.team !== me && !sim.isPositionVisibleTo(me, bp.x, bp.y, bp.def.radius)) continue;
      const size = bp.kind === 'factory' ? 8 : 5;
      c.strokeStyle = bp.team === 0 ? 'rgba(147,255,226,0.65)' : 'rgba(255,180,163,0.65)';
      c.lineWidth = 1.4;
      c.strokeRect(bp.x * sx - size / 2, bp.y * sy - size / 2, size, size);
    }

    // Buildings
    for (const b of sim.buildings) {
      if (b.dead) continue;
      if (b.team !== me && !sim.isVisibleTo(me, b)) continue;
      const size = b.kind === 'factory' ? 10 : b.kind === 'turret' || b.kind === 'pdd' ? 6 : 7;
      c.fillStyle = b.team === 0 ? '#2fe3c0' : '#ff6a58';
      c.strokeStyle = 'rgba(3,12,16,0.9)';
      c.lineWidth = 1.5;
      c.fillRect(b.x * sx - size / 2, b.y * sy - size / 2, size, size);
      c.strokeRect(b.x * sx - size / 2, b.y * sy - size / 2, size, size);
    }

    // Units
    for (const u of sim.units) {
      if (u.dead) continue;
      if (u.team !== me && !sim.isVisibleTo(me, u)) continue;
      const col = u.team === 0 ? '#66f5d2' : '#ff8a76';
      c.fillStyle = col;
      c.beginPath();
      const r =
        u.kind === 'commander'
          ? 5.4
          : u.kind === 'siege'
            ? 3.8
            : u.kind === 'heavy' || u.kind === 'artillery'
              ? 3.2
              : u.kind === 'tank' || u.kind === 'missile'
                ? 2.8
                : u.kind === 'rocket' || u.kind === 'airscout'
                  ? 2.4
                  : u.kind === 'builder'
                    ? 2.2
                    : u.kind === 'swarm'
                      ? 1.7
                      : 2;
      c.arc(u.x * sx, u.y * sy, r, 0, Math.PI * 2);
      c.fill();
      if (u.kind === 'commander') {
        c.strokeStyle = u.team === 0 ? '#ffffff' : '#ffe0d8';
        c.lineWidth = 2;
        c.stroke();
        if (u.team !== me) {
          // Scouted enemy Commander: pulsing red ring on the minimap.
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
          c.strokeStyle = 'rgba(255, 120, 100, 0.92)';
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(u.x * sx, u.y * sy, 7.5 + pulse * 2.5, 0, Math.PI * 2);
          c.stroke();
          c.fillStyle = '#ffe1d9';
          c.beginPath();
          c.arc(u.x * sx, u.y * sy, 1.3, 0, Math.PI * 2);
          c.fill();
        }
      } else if (u.kind === 'airscout') {
        c.strokeStyle = col;
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(u.x * sx, u.y * sy, 4.2, 0, Math.PI * 2);
        c.stroke();
      }
    }

    // Wrecks: amber rings waiting to be reclaimed.
    for (const w of sim.wrecks) {
      if (ctx.online && !sim.isPositionVisibleTo(me, w.x, w.y, w.radius)) continue;
      const frac = Math.max(0, Math.min(1, w.mass / Math.max(0.01, w.maxMass)));
      c.beginPath();
      c.arc(w.x * sx, w.y * sy, 2.6, 0, Math.PI * 2);
      c.fillStyle = `rgba(255, 195, 92, ${0.28 + 0.42 * frac})`;
      c.fill();
      c.strokeStyle = 'rgba(255, 220, 150, 0.85)';
      c.lineWidth = 1.2;
      c.stroke();
    }

    // Under-attack ping on the minimap.
    if (this.attackPing) {
      const now = performance.now();
      if (now >= this.attackPing.until) {
        this.attackPing = null;
      } else {
        const px = this.attackPing.x * sx;
        const py = this.attackPing.y * sy;
        const phase = (now % 800) / 800;
        c.beginPath();
        c.arc(px, py, 3 + phase * 12, 0, Math.PI * 2);
        c.strokeStyle = `rgba(255, 120, 100, ${0.95 - phase * 0.82})`;
        c.lineWidth = 2.2;
        c.stroke();
        c.fillStyle = '#ff7a68';
        c.beginPath();
        c.arc(px, py, 2.4, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(255, 240, 235, 0.9)';
        c.lineWidth = 1.1;
        c.stroke();
      }
    }

    // Camera viewport
    const cam = ctx.camera;
    const left = (-cam.offsetX / cam.zoom) * sx;
    const top = (-cam.offsetY / cam.zoom) * sy;
    const vw = (cam.viewW / cam.zoom) * sx;
    const vh = (cam.viewH / cam.zoom) * sy;
    c.save();
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    c.strokeStyle = 'rgba(244, 255, 252, 0.92)';
    c.lineWidth = 2.4;
    c.strokeRect(left + 1, top + 1, vw - 2, vh - 2);
    c.strokeStyle = 'rgba(4, 14, 18, 0.55)';
    c.lineWidth = 1;
    c.strokeRect(left + 3.4, top + 3.4, vw - 6.8, vh - 6.8);
    c.restore();
  }
}
