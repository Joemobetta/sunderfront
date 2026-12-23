import type { ClientMsg, ConnStatus, ServerMsg } from './protocol';

export interface RoomClientHandlers {
  onMessage: (msg: ServerMsg) => void;
  onStatus: (status: ConnStatus) => void;
  onFatal: (code: string, message: string) => void;
}

export interface RoomClientOptions {
  url: string;
  room: string;
  token: string;
  name: string;
  create: boolean;
  /** Map chosen by the host when creating a room. */
  mapId?: string;
  handlers: RoomClientHandlers;
}

const FATAL_CLOSE_CODES = new Set([4004, 4005, 4006, 4007]);

/** WebSocket transport for one match room, with automatic reconnect for dropped links. */
export class RoomClient {
  private readonly opts: RoomClientOptions;
  private ws: WebSocket | null = null;
  private status: ConnStatus = 'offline';
  private closedByUser = false;
  private fatal = false;
  private ready = false;
  private retries = 0;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;

  constructor(opts: RoomClientOptions) {
    this.opts = { ...opts, handlers: { ...opts.handlers } };
    this.opts.handlers = opts.handlers;
  }

  connect(): void {
    if (this.closedByUser) return;
    this.clearRetry();
    this.setStatus(this.retries > 0 ? 'reconnecting' : 'connecting');
    const q = new URLSearchParams();
    q.set('room', this.opts.room);
    q.set('token', this.opts.token);
    q.set('name', this.opts.name);
    if (this.opts.create) {
      q.set('create', '1');
      if (this.opts.mapId) q.set('map', this.opts.mapId);
    }
    const url = `${this.opts.url}?${q.toString()}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    this.ready = false;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.retries = 0;
      // The authoritative seat/room details arrive in the welcome message.
      this.setStatus('online');
      this.startPing();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let msg: ServerMsg;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMsg;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') return;
      if (msg.t === 'error') {
        if (msg.fatal) {
          this.fatal = true;
          this.closedByUser = true;
        }
        this.opts.handlers.onMessage(msg);
        if (msg.fatal) {
          this.stopSocket();
          this.setStatus('offline');
        }
        return;
      }
      if (msg.t === 'welcome') this.ready = true;
      this.opts.handlers.onMessage(msg);
    };
    ws.onerror = () => {
      // onclose handles reconnect.
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.ready = false;
      this.stopPing();
      if (this.closedByUser || this.fatal) return;
      if (FATAL_CLOSE_CODES.has(ev.code)) {
        this.fatal = true;
        this.closedByUser = true;
        const [code, message] =
          ev.code === 4004
            ? ['no_room', 'Match not found. Check the link and try again.']
            : ev.code === 4005
              ? ['room_exists', 'Room code already in use.']
              : ev.code === 4006
                ? ['in_progress', 'This match has already started.']
                : ['room_full', 'Room is full. This match already has two players.'];
        this.opts.handlers.onFatal(code, message);
        this.setStatus('offline');
        return;
      }
      this.scheduleReconnect();
    };
  }

  /** Send a message; returns false if the socket is not open yet. */
  send(msg: ClientMsg): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    if (msg.t === 'input' || msg.t === 'finish') {
      if (!this.ready) return false;
    }
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  /** Leave the room on purpose and stop all reconnect attempts. */
  leave(): void {
    if (this.closedByUser) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ t: 'leave' } satisfies ClientMsg));
      } catch {
        // The close below still cleans up.
      }
    }
    this.closedByUser = true;
    this.clearRetry();
    this.stopPing();
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try {
        ws.close(4002, 'left');
      } catch {
        // Ignore.
      }
    }
    this.setStatus('offline');
  }

  /** Close the socket without sending a leave (used when the room is already over). */
  close(): void {
    this.closedByUser = true;
    this.clearRetry();
    this.stopPing();
    this.stopSocket();
    this.setStatus('offline');
  }

  getStatus(): ConnStatus {
    return this.status;
  }

  private stopSocket(): void {
    const ws = this.ws;
    this.ws = null;
    this.ready = false;
    if (ws) {
      try {
        ws.close();
      } catch {
        // Ignore.
      }
    }
  }

  private setStatus(status: ConnStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.opts.handlers.onStatus(status);
  }

  private scheduleReconnect(): void {
    this.clearRetry();
    this.setStatus('reconnecting');
    const delay = Math.min(2500, 400 + this.retries * 450);
    this.retries++;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.send({ t: 'ping' });
    }, 10000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
