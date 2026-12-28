import {
  CareerRole,
  NetworkClientMessage,
  NetworkServerMessage,
  PlayerPresence,
} from '../types/railway';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private state: ConnectionState = 'disconnected';
  private roomId = 'IR-MAIN';
  private player: Omit<PlayerPresence, 'lastSeen'> | null = null;
  private reconnectTimer: number | null = null;
  private manualClose = false;

  private onStateChange: (state: ConnectionState) => void;
  private onMessage: (msg: NetworkServerMessage) => void;

  constructor(
    onStateChange: (state: ConnectionState) => void,
    onMessage: (msg: NetworkServerMessage) => void
  ) {
    this.onStateChange = onStateChange;
    this.onMessage = onMessage;
  }

  public connect(
    roomId: string,
    player: { name: string; role: CareerRole; stationId: string; trainId: string }
  ) {
    this.roomId = roomId || 'IR-MAIN';
    this.player = { id: 'pending', ...player };

    // Detach the previous socket before closing it so its late close event
    // cannot schedule a second reconnect alongside the new connection.
    if (this.ws) {
      const previous = this.ws;
      this.ws = null;
      previous.onopen = null;
      previous.onmessage = null;
      previous.onclose = null;
      previous.onerror = null;
      previous.close();
    }
    this.manualClose = false;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    this.setState('connecting');
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.setState('connected');
        if (this.player) {
          this.send({ type: 'join', roomId: this.roomId, player: this.player });
        }
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as NetworkServerMessage;
          this.onMessage(parsed);
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.setState('disconnected');
        if (!this.manualClose) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        if (this.ws === ws) this.setState('disconnected');
      };
    } catch {
      this.setState('disconnected');
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose && this.player) {
        this.connect(this.roomId, this.player);
      }
    }, 4500);
  }

  public send(msg: NetworkClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public updatePresence(patch: Partial<Pick<PlayerPresence, 'role' | 'stationId' | 'trainId'>>) {
    if (this.player) {
      this.player = { ...this.player, ...patch };
    }
    this.send({ type: 'presence', player: patch });
  }

  public disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      socket.onclose = null;
      socket.onerror = null;
      socket.close();
    }
    this.setState('disconnected');
  }

  private setState(next: ConnectionState) {
    this.state = next;
    this.onStateChange(next);
  }

  public getState(): ConnectionState {
    return this.state;
  }
}
