/**
 * Sunderfront online 1v1 room server.
 *
 * One Durable Object (MatchRoom) per match room, addressed by the room code.
 * The object relays lockstep input packets between the two seats, stores the
 * command log for reconnect replay, and enforces lobby, leave and 30s-grace
 * rules. It never runs the game simulation.
 *
 * Protocol messages are JSON over WebSocket. See src/net/protocol.ts.
 */

const GRACE_MS = 30000;
const TICK_MS = 50;
const ROOM_CODE_RE = /^[A-Z0-9]{4,10}$/;
const TOKEN_RE = /^[a-f0-9]{16,64}$/i;
const MAX_COMMANDS_PER_TICK = 24;
const MAX_IDS_PER_COMMAND = 200;

const BUILDING_KINDS = new Set([
  'extractor',
  'extractor2',
  'generator',
  'energyStorage',
  'massStorage',
  'factory',
  'radar',
  'repair',
  'turret',
  'pdd',
]);
const UNIT_KINDS = new Set(['scout', 'raider', 'tank', 'rocket', 'heavy', 'artillery', 'builder', 'airscout', 'swarm', 'missile', 'siege']);
const MAP_IDS = new Set(['ashfall-basin', 'rift-narrows']);
const DEFAULT_MAP_ID = 'ashfall-basin';

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      ...extraHeaders,
    },
  });
}

function normalizeRoomCode(raw) {
  const s = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return ROOM_CODE_RE.test(s) ? s : '';
}

function cleanName(raw, fallback) {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return s || fallback;
}

function cleanToken(raw) {
  const s = String(raw ?? '').trim();
  return TOKEN_RE.test(s) ? s.toLowerCase() : '';
}

function randomSeed() {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return (b[0] || 1) >>> 0;
}

function finiteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function intNum(v) {
  return typeof v === 'number' && Number.isFinite(v) && Math.floor(v) === v;
}

function idList(v) {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_IDS_PER_COMMAND) return null;
  const out = [];
  for (const x of v) {
    if (!intNum(x)) return null;
    out.push(x);
  }
  return out;
}

function sanitizeCommand(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  switch (raw.op) {
    case 'place': {
      if (typeof raw.kind !== 'string' || !BUILDING_KINDS.has(raw.kind)) return null;
      if (!finiteNum(raw.x) || !finiteNum(raw.y)) return null;
      if (raw.builderId !== null && raw.builderId !== undefined && !intNum(raw.builderId)) return null;
      return { op: 'place', kind: raw.kind, x: raw.x, y: raw.y, builderId: raw.builderId ?? null };
    }
    case 'cancelBuild': {
      if (!intNum(raw.id)) return null;
      return { op: 'cancelBuild', id: raw.id };
    }
    case 'queue': {
      if (!intNum(raw.buildingId) || typeof raw.kind !== 'string' || !UNIT_KINDS.has(raw.kind)) return null;
      const count = intNum(raw.count) ? Math.max(1, Math.min(5, raw.count)) : 1;
      return { op: 'queue', buildingId: raw.buildingId, kind: raw.kind, count };
    }
    case 'cancelUnit': {
      if (!intNum(raw.buildingId) || !intNum(raw.index) || raw.index < 0) return null;
      return { op: 'cancelUnit', buildingId: raw.buildingId, index: raw.index };
    }
    case 'move': {
      const ids = idList(raw.ids);
      if (!ids || !finiteNum(raw.x) || !finiteNum(raw.y)) return null;
      return { op: 'move', ids, x: raw.x, y: raw.y, attackMove: !!raw.attackMove };
    }
    case 'attack': {
      const ids = idList(raw.ids);
      if (!ids || !intNum(raw.targetId)) return null;
      return { op: 'attack', ids, targetId: raw.targetId };
    }
    case 'stop': {
      const ids = idList(raw.ids);
      return ids ? { op: 'stop', ids } : null;
    }
    case 'reclaim': {
      const ids = idList(raw.ids);
      if (!ids || !intNum(raw.wreckId)) return null;
      return { op: 'reclaim', ids, wreckId: raw.wreckId };
    }
    case 'rally': {
      if (!intNum(raw.buildingId) || !finiteNum(raw.x) || !finiteNum(raw.y)) return null;
      return { op: 'rally', buildingId: raw.buildingId, x: raw.x, y: raw.y };
    }
    default:
      return null;
  }
}

function makeSeat(name, token) {
  return {
    token,
    name,
    ready: false,
    connected: false,
    left: false,
    disconnectedAt: null,
    joinedAt: Date.now(),
  };
}

export class MatchRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.room = null;
    this.log = [];
    this.logByTick = new Map();
    this.sockets = [null, null];
    this.lastPersist = 0;
    this.ctx.blockConcurrencyWhile(async () => {
      try {
        const room = await this.ctx.storage.get('room');
        const log = await this.ctx.storage.get('log');
        if (room) {
          this.room = room;
          if (!Array.isArray(this.room.sentUpTo)) this.room.sentUpTo = [0, 0];
          // Any sockets from before an eviction are gone. Treat connected seats as dropped.
          const now = Date.now();
          for (const seat of this.room.seats) {
            if (!seat) continue;
            if (seat.connected) {
              seat.connected = false;
              if (this.room.phase === 'playing' && !seat.left && !seat.disconnectedAt) seat.disconnectedAt = now;
            }
          }
        }
        if (Array.isArray(log)) {
          this.log = log;
          this.rebuildLogIndex();
        }
      } catch (err) {
        // A fresh room starts empty if stored data cannot be read.
      }
    });
  }

  // -------------------------------------------------------------------------
  // HTTP entry (WebSocket upgrade + room info)
  // -------------------------------------------------------------------------

  async fetch(request) {
    const url = new URL(request.url);
    const upgrade = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      const code = normalizeRoomCode(url.searchParams.get('code') || url.searchParams.get('room'));
      if (!this.room) return json({ exists: false, code: code || null });
      const room = this.publicRoom();
      return json({
        exists: true,
        code: this.room.code,
        phase: this.room.phase,
        seats: room.seats.map((s) => (s ? { name: s.name, ready: s.ready, connected: s.connected, left: s.left } : null)),
      });
    }

    const code = normalizeRoomCode(url.searchParams.get('room'));
    const token = cleanToken(url.searchParams.get('token'));
    const nameRaw = cleanName(url.searchParams.get('name'), '');
    const create = url.searchParams.get('create') === '1';
    const mapRaw = url.searchParams.get('map');
    const mapId = MAP_IDS.has(mapRaw) ? mapRaw : DEFAULT_MAP_ID;
    if (!code || !token) return this.rejectUpgrade('bad_request', 'Invalid room link or player token.', 4008);

    if (!this.room) {
      if (!create) return this.rejectUpgrade('no_room', 'Match not found. Check the link and try again.', 4004);
      this.createRoom(code, token, nameRaw || 'Vanguard', mapId);
    } else {
      if (this.room.code !== code) return this.rejectUpgrade('bad_request', 'Room mismatch.', 4008);
      if (create) return this.rejectUpgrade('room_exists', 'Room code already in use. Try again.', 4005);
    }

    const r = this.room;
    let seat = -1;
    for (let i = 0; i < 2; i++) {
      if (r.seats[i] && r.seats[i].token === token) {
        seat = i;
        break;
      }
    }
    if (seat < 0) {
      if (r.phase !== 'lobby') {
        return this.rejectUpgrade(
          'in_progress',
          r.phase === 'over' ? 'This match is already over.' : 'This match has already started.',
          4006,
        );
      }
      if (!r.seats[1]) {
        seat = 1;
        r.seats[1] = makeSeat(nameRaw || 'Challenger', token);
      } else if (!r.seats[0]) {
        seat = 0;
        r.seats[0] = makeSeat(nameRaw || 'Vanguard', token);
      } else {
        return this.rejectUpgrade('room_full', 'Room is full. This match already has two players.', 4007);
      }
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const old = this.sockets[seat];
    if (old && old !== server) {
      try {
        old.close(4001, 'replaced');
      } catch (err) {
        // Old socket is already gone.
      }
    }
    this.sockets[seat] = server;

    server.addEventListener('message', (ev) => {
      this.onMessage(seat, server, ev.data).catch(() => {});
    });
    const onGone = () => {
      this.onSocketGone(seat, server);
    };
    server.addEventListener('close', onGone);
    server.addEventListener('error', onGone);

    const st = r.seats[seat];
    const wasAway = !st.connected || st.left || st.disconnectedAt !== null;
    st.connected = true;
    st.left = false;
    st.disconnectedAt = null;

    let resumeTick = 0;
    let log = [];
    let over = null;
    if (r.phase === 'playing') {
      // Inputs are a contiguous prefix per seat. Align the returning seat to the
      // last tick both seats had confirmed, then let it resend from there.
      const confirmed = Math.min(r.sentUpTo[0], r.sentUpTo[1]);
      if (r.sentUpTo[seat] > confirmed) {
        r.sentUpTo[seat] = confirmed;
        this.dropSeatLogFrom(seat, confirmed);
      }
      resumeTick = confirmed;
      log = this.collectLog(resumeTick);
    } else if (r.phase === 'over') {
      resumeTick = r.finalTick ?? Math.min(r.sentUpTo[0], r.sentUpTo[1]);
      log = this.collectLog(resumeTick);
      over = {
        winner: r.winner,
        reason: r.reason ?? 'commander',
        finalTick: resumeTick,
        simReason: r.simReason ?? undefined,
      };
    }

    this.send(server, {
      t: 'welcome',
      seat,
      room: this.publicRoom(),
      resumeTick,
      log,
      over,
    });

    if (r.phase === 'playing') {
      const other = 1 - seat;
      const otherUpTo = r.sentUpTo[other];
      for (let tick = resumeTick; tick < otherUpTo; tick++) {
        const cmds = this.cmdsAt(tick, other);
        this.send(server, { t: 'input', seat: other, tick, cmds });
      }
      if (wasAway) {
        const otherWs = this.sockets[other];
        if (otherWs) this.send(otherWs, { t: 'resync', seat, fromTick: resumeTick });
      }
    }

    this.broadcastRoom();
    this.persist(false).catch(() => {});
    return new Response(null, { status: 101, webSocket: client });
  }

  rejectUpgrade(code, message, closeCode) {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    this.send(server, { t: 'error', code, message, fatal: true });
    try {
      server.close(closeCode, code);
    } catch (err) {
      // Ignore.
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // -------------------------------------------------------------------------
  // Room state
  // -------------------------------------------------------------------------

  createRoom(code, token, name, mapId = DEFAULT_MAP_ID) {
    this.room = {
      code,
      phase: 'lobby',
      seed: randomSeed(),
      mapId: MAP_IDS.has(mapId) ? mapId : DEFAULT_MAP_ID,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      seats: [makeSeat(name, token), null],
      sentUpTo: [0, 0],
      winner: null,
      reason: null,
      finalTick: null,
      simReason: null,
      startedAt: null,
      endedAt: null,
    };
    this.log = [];
    this.logByTick = new Map();
  }

  publicRoom(now = Date.now()) {
    const r = this.room;
    if (!r) return null;
    return {
      code: r.code,
      phase: r.phase,
      seed: r.seed,
      mapId: MAP_IDS.has(r.mapId) ? r.mapId : DEFAULT_MAP_ID,
      now,
      seats: r.seats.map((s, i) =>
        s
          ? {
              seat: i,
              name: s.name,
              ready: !!s.ready,
              connected: !!s.connected,
              left: !!s.left,
              disconnectedAt: s.disconnectedAt ?? null,
              claimAt: s.left ? now : s.disconnectedAt ? s.disconnectedAt + GRACE_MS : null,
            }
          : null,
      ),
      winner: r.winner ?? null,
      reason: r.reason ?? null,
      finalTick: r.finalTick ?? null,
      startedAt: r.startedAt ?? null,
    };
  }

  rebuildLogIndex() {
    this.logByTick = new Map();
    for (const entry of this.log) {
      if (!entry || !Number.isInteger(entry.tick) || (entry.seat !== 0 && entry.seat !== 1)) continue;
      let slot = this.logByTick.get(entry.tick);
      if (!slot) {
        slot = [null, null];
        this.logByTick.set(entry.tick, slot);
      }
      slot[entry.seat] = entry.cmds;
    }
  }

  dropSeatLogFrom(seat, fromTick) {
    const before = this.log.length;
    this.log = this.log.filter((e) => !(e.seat === seat && e.tick >= fromTick));
    if (this.log.length !== before) {
      this.logByTick.clear();
      this.rebuildLogIndex();
    } else {
      for (const [tick, slot] of this.logByTick) {
        if (tick >= fromTick) slot[seat] = null;
      }
    }
  }

  cmdsAt(tick, seat) {
    const slot = this.logByTick.get(tick);
    const cmds = slot ? slot[seat] : null;
    return Array.isArray(cmds) ? cmds : [];
  }

  collectLog(untilTick) {
    return this.log.filter((e) => e.tick < untilTick);
  }

  async persist(includeLog) {
    if (!this.room) return;
    this.room.updatedAt = Date.now();
    await this.ctx.storage.put('room', this.room);
    if (includeLog) await this.ctx.storage.put('log', this.log);
  }

  send(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch (err) {
      // Socket closed between checks.
    }
  }

  sendToSeat(seat, msg) {
    const ws = this.sockets[seat];
    if (ws) this.send(ws, msg);
  }

  broadcast(msg, exceptSeat = -1) {
    for (let i = 0; i < 2; i++) {
      if (i === exceptSeat) continue;
      const ws = this.sockets[i];
      if (ws) this.send(ws, msg);
    }
  }

  broadcastRoom() {
    if (!this.room) return;
    this.broadcast({ t: 'room', room: this.publicRoom() });
  }

  async scheduleGraceAlarm() {
    const r = this.room;
    if (!r || r.phase !== 'playing') return;
    const now = Date.now();
    let earliest = Infinity;
    for (const s of r.seats) {
      if (s && !s.left && !s.connected && s.disconnectedAt) {
        const at = s.disconnectedAt + GRACE_MS + 25;
        if (at > now + 50) earliest = Math.min(earliest, at);
      }
    }
    if (!Number.isFinite(earliest)) return;
    try {
      await this.ctx.storage.setAlarm(earliest);
    } catch (err) {
      // Clients keep a local countdown; the server still validates claim time.
    }
  }

  async alarm() {
    // Tell connected clients that the grace window has elapsed so the Claim Win
    // button becomes available even if their local timers drifted.
    if (!this.room || this.room.phase !== 'playing') return;
    this.broadcastRoom();
    await this.scheduleGraceAlarm();
  }

  // -------------------------------------------------------------------------
  // Socket events and messages
  // -------------------------------------------------------------------------

  onSocketGone(seat, ws) {
    if (this.sockets[seat] !== ws) return;
    this.sockets[seat] = null;
    const r = this.room;
    if (!r) return;
    const st = r.seats[seat];
    if (!st) return;
    if (r.phase === 'over') {
      st.connected = false;
      this.persist(false).catch(() => {});
      return;
    }
    if (!st.left) {
      st.connected = false;
      st.disconnectedAt = Date.now();
    }
    this.broadcastRoom();
    this.scheduleGraceAlarm().catch(() => {});
    this.persist(false).catch(() => {});
  }

  async onMessage(seat, ws, raw) {
    if (this.sockets[seat] !== ws) return;
    if (typeof raw !== 'string' || raw.length > 65536) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (err) {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    const r = this.room;
    if (!r) return;

    if (msg.t === 'ping') {
      this.send(ws, { t: 'pong' });
      return;
    }
    if (msg.t === 'ready') {
      if (r.phase !== 'lobby') return;
      const st = r.seats[seat];
      if (!st) return;
      st.ready = !!msg.ready;
      this.broadcastRoom();
      this.persist(false).catch(() => {});
      return;
    }
    if (msg.t === 'map') {
      if (r.phase !== 'lobby' || seat !== 0) return;
      if (typeof msg.mapId !== 'string' || !MAP_IDS.has(msg.mapId)) return;
      if (r.mapId === msg.mapId) return;
      r.mapId = msg.mapId;
      this.broadcastRoom();
      this.persist(false).catch(() => {});
      return;
    }
    if (msg.t === 'start') {
      if (r.phase !== 'lobby' || seat !== 0) return;
      const a = r.seats[0];
      const b = r.seats[1];
      if (!a || !b || !a.connected || !b.connected || !a.ready || !b.ready) {
        this.send(ws, { t: 'error', code: 'not_ready', message: 'Both players must be online and ready.', fatal: false });
        return;
      }
      await this.startMatch();
      return;
    }
    if (msg.t === 'input') {
      if (r.phase !== 'playing') return;
      this.onInput(seat, msg);
      return;
    }
    if (msg.t === 'finish') {
      if (r.phase !== 'playing') return;
      await this.onFinish(msg);
      return;
    }
    if (msg.t === 'claim') {
      if (r.phase !== 'playing') return;
      await this.onClaim(seat);
      return;
    }
    if (msg.t === 'leave') {
      await this.onLeave(seat);
    }
  }

  async startMatch() {
    const r = this.room;
    r.phase = 'playing';
    r.startedAt = Date.now();
    r.sentUpTo = [0, 0];
    r.winner = null;
    r.reason = null;
    r.finalTick = null;
    r.simReason = null;
    r.endedAt = null;
    this.log = [];
    this.logByTick = new Map();
    this.broadcast({
      t: 'start',
      room: this.publicRoom(),
      seed: r.seed,
      mapId: r.mapId,
      startedAt: r.startedAt,
    });
    await this.persist(true);
  }

  onInput(seat, msg) {
    const r = this.room;
    const tick = msg.tick;
    if (!Number.isInteger(tick) || tick < 0) return;
    if (tick !== r.sentUpTo[seat]) return;
    const maxAhead = r.startedAt ? Math.floor((Date.now() - r.startedAt) / TICK_MS) + 60 : 60;
    if (tick > maxAhead) return;
    const rawCmds = Array.isArray(msg.cmds) ? msg.cmds : [];
    if (rawCmds.length > MAX_COMMANDS_PER_TICK) return;
    const cmds = [];
    for (const raw of rawCmds) {
      const cmd = sanitizeCommand(raw);
      if (!cmd) return; // Drop the whole packet if it is malformed; keeps both clients aligned.
      cmds.push(cmd);
    }
    r.sentUpTo[seat] = tick + 1;
    if (cmds.length > 0) {
      const entry = { tick, seat, cmds };
      this.log.push(entry);
      let slot = this.logByTick.get(tick);
      if (!slot) {
        slot = [null, null];
        this.logByTick.set(tick, slot);
      }
      slot[seat] = cmds;
    }
    this.sendToSeat(1 - seat, { t: 'input', seat, tick, cmds });
    const now = Date.now();
    if (cmds.length > 0 || tick % 20 === 0 || now - this.lastPersist > 700) {
      this.lastPersist = now;
      this.persist(cmds.length > 0).catch(() => {});
    }
  }

  async onFinish(msg) {
    const r = this.room;
    if (r.phase !== 'playing') return;
    const tick = msg.tick;
    const winner = msg.winner;
    if (!Number.isInteger(tick) || tick < 1 || (winner !== 0 && winner !== 1)) return;
    const confirmed = Math.min(r.sentUpTo[0], r.sentUpTo[1]);
    if (tick > confirmed) return;
    r.phase = 'over';
    r.winner = winner;
    r.reason = 'commander';
    r.finalTick = tick;
    r.simReason = typeof msg.simReason === 'string' ? msg.simReason.slice(0, 100) : null;
    r.endedAt = Date.now();
    this.broadcast({
      t: 'over',
      winner,
      reason: 'commander',
      finalTick: tick,
      simReason: r.simReason ?? undefined,
    });
    await this.persist(true);
  }

  async onClaim(seat) {
    const r = this.room;
    if (r.phase !== 'playing') return;
    const other = r.seats[1 - seat];
    const ws = this.sockets[seat];
    if (!other) return;
    const now = Date.now();
    const claimable =
      other.left || (!other.connected && other.disconnectedAt !== null && now - other.disconnectedAt >= GRACE_MS);
    if (!claimable) {
      this.send(ws, {
        t: 'error',
        code: 'grace',
        message: 'Your opponent still has time to reconnect.',
        fatal: false,
      });
      return;
    }
    r.phase = 'over';
    r.winner = seat;
    r.reason = other.left ? 'left' : 'disconnected';
    r.finalTick = Math.min(r.sentUpTo[0], r.sentUpTo[1]);
    r.endedAt = now;
    this.broadcast({
      t: 'over',
      winner: seat,
      reason: r.reason,
      finalTick: r.finalTick,
    });
    await this.persist(true);
  }

  async onLeave(seat) {
    const r = this.room;
    const st = r.seats[seat];
    if (!st) return;
    const ws = this.sockets[seat];
    this.sockets[seat] = null;
    st.connected = false;
    st.left = true;
    if (r.phase === 'playing') {
      st.disconnectedAt = null;
    }
    if (ws) {
      try {
        ws.close(4002, 'left');
      } catch (err) {
        // Ignore.
      }
    }
    if (r.phase !== 'over') {
      this.broadcastRoom();
    }
    await this.persist(false);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return json({ ok: true, service: 'sunderfront-mp', rooms: true });
    }
    if (url.pathname === '/api/room') {
      const code = normalizeRoomCode(url.searchParams.get('code'));
      if (!code) return json({ error: 'bad_code' }, 400);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const infoUrl = new URL(request.url);
      infoUrl.pathname = '/info';
      infoUrl.search = `info=1&code=${encodeURIComponent(code)}`;
      return stub.fetch(new Request(infoUrl.toString(), { method: 'GET' }));
    }
    if (url.pathname === '/ws') {
      if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
        return json({ error: 'upgrade_required' }, 426);
      }
      const code = normalizeRoomCode(url.searchParams.get('room'));
      if (!code) return json({ error: 'bad_room' }, 400);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(request);
    }
    return json({
      ok: true,
      service: 'sunderfront-mp',
      websocket: '/ws?room=CODE&token=TOKEN&name=NAME&create=1',
      info: '/api/room?code=CODE',
    });
  },
};
