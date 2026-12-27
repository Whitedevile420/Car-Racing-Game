import type {
  CarId,
  MpCombatFirePacket,
  MpCombatHitResult,
  MpRemoteCarState,
  MpRoomState,
  MpRoomSummary,
  PlatformKind,
  RoomMode,
  TeamId,
  TrackId,
  WeaponKind,
  WeatherId,
} from './types';

export interface MultiplayerEvents {
  onStatusChange: (connected: boolean, onlineCount: number, selfId: string) => void;
  onLobbyUpdate: (rooms: MpRoomSummary[], onlineCount: number) => void;
  onRoomJoined: (room: MpRoomState, selfId: string) => void;
  onRoomState: (room: MpRoomState) => void;
  onRaceStart: (room: MpRoomState) => void;
  onRemoteCarState: (state: MpRemoteCarState) => void;
  onCombatFire?: (packet: MpCombatFirePacket) => void;
  onCombatHit?: (result: MpCombatHitResult) => void;
  onCombatRespawn?: (playerId: string) => void;
  onPlayerLeft: (id: string) => void;
  onError: (message: string) => void;
}

import { getServerBaseUrl, setServerBaseUrl } from './api';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private events: MultiplayerEvents;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private disposed = false;
  public selfId = '';
  public connected = false;

  constructor(events: MultiplayerEvents) {
    this.events = events;
    this.connect();
  }

  public getWsUrl(): string {
    const base = getServerBaseUrl();
    if (base) {
      const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
      return `${wsBase}/ws`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public reconnectWithUrl(rawUrl: string) {
    setServerBaseUrl(rawUrl);
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPing();
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
    this.connected = false;
    this.events.onStatusChange(false, 0, this.selfId);
    if (!this.disposed) {
      this.connect();
    }
  }

  private connect() {
    if (this.disposed) return;
    try {
      const url = this.getWsUrl();
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.startPing();
      };

      ws.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'connected') {
          this.selfId = String(msg.clientId || '');
          this.events.onStatusChange(true, Number(msg.onlineCount) || 1, this.selfId);
          this.events.onLobbyUpdate((msg.rooms || []) as MpRoomSummary[], Number(msg.onlineCount) || 1);
        } else if (type === 'lobby:update') {
          this.events.onLobbyUpdate((msg.rooms || []) as MpRoomSummary[], Number(msg.onlineCount) || 1);
        } else if (type === 'room:joined') {
          this.selfId = String(msg.selfId || this.selfId);
          this.events.onRoomJoined(msg.room as MpRoomState, this.selfId);
        } else if (type === 'room:state') {
          this.events.onRoomState(msg.room as MpRoomState);
        } else if (type === 'race:start') {
          this.events.onRaceStart(msg.room as MpRoomState);
        } else if (type === 'player:state') {
          this.events.onRemoteCarState(msg.state as MpRemoteCarState);
        } else if (type === 'combat:fire') {
          this.events.onCombatFire?.(msg.packet as MpCombatFirePacket);
        } else if (type === 'combat:hit') {
          this.events.onCombatHit?.(msg.result as MpCombatHitResult);
        } else if (type === 'combat:respawn') {
          this.events.onCombatRespawn?.(String(msg.playerId || ''));
        } else if (type === 'player:left') {
          this.events.onPlayerLeft(String(msg.id || ''));
        } else if (type === 'error') {
          this.events.onError(String(msg.message || 'Multiplayer error.'));
        } else if (type === 'pong' && typeof msg.ts === 'number') {
          const rtt = Math.max(4, Date.now() - msg.ts);
          this.send({ type: 'ping', rtt });
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.stopPing();
        this.events.onStatusChange(false, 0, this.selfId);
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2800);
        }
      };
    } catch {
      this.connected = false;
    }
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', ts: Date.now() });
      }
    }, 6000);
  }

  private stopPing() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public requestRooms() {
    this.send({ type: 'room:list' });
  }

  public quickMatch(params: {
    name: string;
    carId: CarId;
    color: string;
    platform: PlatformKind;
    trackId: TrackId;
    weatherId: WeatherId;
    laps: number;
    mode?: RoomMode;
  }) {
    this.send({ type: 'queue:quick', ...params });
  }

  public createRoom(params: {
    roomName: string;
    name: string;
    carId: CarId;
    color: string;
    platform: PlatformKind;
    trackId: TrackId;
    weatherId: WeatherId;
    laps: number;
    mode?: RoomMode;
  }) {
    this.send({ type: 'room:create', ...params });
  }

  public joinRoom(params: {
    roomId: string;
    name: string;
    carId: CarId;
    color: string;
    platform: PlatformKind;
  }) {
    this.send({ type: 'room:join', ...params });
  }

  public leaveRoom() {
    this.send({ type: 'room:leave' });
  }

  public setReady(ready: boolean) {
    this.send({ type: 'room:ready', ready });
  }

  public setTeam(team: 'red' | 'blue') {
    this.send({ type: 'room:team', team });
  }

  public updateRoom(patch: { trackId?: TrackId; weatherId?: WeatherId; laps?: number; mode?: RoomMode }) {
    this.send({ type: 'room:update', ...patch });
  }

  public startRace() {
    this.send({ type: 'room:start' });
  }

  public resetRoom() {
    this.send({ type: 'room:reset' });
  }

  public sendCombatFire(packet: {
    weapon: WeaponKind;
    x: number;
    y: number;
    z: number;
    heading: number;
    vx: number;
    vz: number;
  }) {
    this.send({ type: 'combat:fire', ...packet });
  }

  public sendCombatHit(targetId: string, weapon: WeaponKind) {
    this.send({ type: 'combat:hit', targetId, weapon });
  }

  public sendCarState(state: {
    x: number;
    y: number;
    z: number;
    heading: number;
    speed: number;
    steer: number;
    braking: boolean;
    nitro: boolean;
    lap: number;
    progress: number;
    finished: boolean;
    finishTimeMs: number;
  }) {
    this.send({ type: 'player:state', ...state });
  }

  public dispose() {
    this.disposed = true;
    this.stopPing();
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
  }
}
