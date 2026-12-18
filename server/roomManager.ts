import type { RoomInfo, RoomSeat, RoomSettings, RoomSpectator } from '../shared/types.js';
import { SmartAiPlayer } from './aiPlayer.js';
import { GameEngine } from './gameEngine.js';

const AI_NAMES = [
  '桃子机器人',
  '大熊机器人',
  '影子机器人',
  '米卡机器人',
  '月亮精灵',
  '魔法兔兔',
  '梦之城守卫',
  '狐狸星旅人',
  '时光邮差',
];

function genRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export interface ManagedRoom {
  roomCode: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  settings: RoomSettings;
  seats: RoomSeat[];
  spectators: RoomSpectator[];
  engine: GameEngine | null;
  createdAt: number;
}

export class RoomManager {
  private rooms = new Map<string, ManagedRoom>();
  private readonly ai = new SmartAiPlayer();
  private readonly onRoomBroadcast: (room: ManagedRoom) => void;
  private readonly onGameBroadcast: (room: ManagedRoom) => void;

  constructor(
    onRoomBroadcast: (room: ManagedRoom) => void,
    onGameBroadcast: (room: ManagedRoom) => void
  ) {
    this.onRoomBroadcast = onRoomBroadcast;
    this.onGameBroadcast = onGameBroadcast;
    // Periodically clean up stale/abandoned rooms (> 2 hours old with no connected humans)
    setInterval(() => this.cleanupStaleRooms(), 15 * 60 * 1000).unref?.();
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  private cleanupStaleRooms(): void {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [code, room] of this.rooms.entries()) {
      const hasOnlineHuman = room.seats.some((s) => !s.isAi && s.connected);
      if (!hasOnlineHuman && room.createdAt < cutoff) {
        room.engine?.destroy();
        this.rooms.delete(code);
      }
    }
  }

  public getRoom(roomCode: string): ManagedRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  public toRoomInfo(room: ManagedRoom): RoomInfo {
    return {
      roomCode: room.roomCode,
      hostId: room.hostId,
      status: room.status,
      settings: room.settings,
      seats: room.seats,
      spectators: room.spectators,
    };
  }

  public createRoom(
    hostPlayerId: string,
    hostName: string,
    partialSettings?: Partial<RoomSettings>,
    soloAiFill = false
  ): ManagedRoom {
    let code = genRoomCode();
    while (this.rooms.has(code)) code = genRoomCode();

    const settings: RoomSettings = {
      maxPlayers: Math.min(10, Math.max(2, partialSettings?.maxPlayers ?? 5)),
      doubleSealVariant: partialSettings?.doubleSealVariant ?? false,
      haopaiAsWanjian: partialSettings?.haopaiAsWanjian ?? false,
      aiSpeed: partialSettings?.aiSpeed ?? 'normal',
      aiDifficulty: partialSettings?.aiDifficulty ?? 'normal',
    };

    const room: ManagedRoom = {
      roomCode: code,
      hostId: hostPlayerId,
      status: 'waiting',
      settings,
      seats: [
        {
          seatIndex: 0,
          playerId: hostPlayerId,
          name: hostName.trim() || '阿狸玩家',
          isAi: false,
          isHost: true,
          connected: true,
          ready: true,
        },
      ],
      spectators: [],
      engine: null,
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);

    if (soloAiFill) {
      this.fillWithAi(code, hostPlayerId);
    }

    return room;
  }

  public joinRoom(
    roomCode: string,
    playerId: string,
    playerName: string,
    asSpectator = false
  ): { ok: true; room: ManagedRoom; joinedAsSpectator?: boolean } | { ok: false; error: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: '房间不存在，请检查房间号！' };

    // 1. Reconnect existing seated player
    const existing = room.seats.find((s) => s.playerId === playerId);
    if (existing) {
      existing.connected = true;
      if (playerName.trim()) existing.name = playerName.trim();
      room.engine?.setConnection(playerId, true);
      this.onRoomBroadcast(room);
      if (room.engine) this.onGameBroadcast(room);
      return { ok: true, room, joinedAsSpectator: false };
    }

    // 2. Reconnect existing spectator
    const existingSpec = room.spectators.find((s) => s.playerId === playerId);
    if (existingSpec) {
      existingSpec.connected = true;
      if (playerName.trim()) existingSpec.name = playerName.trim();
      this.onRoomBroadcast(room);
      if (room.engine) this.onGameBroadcast(room);
      return { ok: true, room, joinedAsSpectator: true };
    }

    // 3. Explicit spectator OR game already playing OR room full (no AI to replace) -> join Spectator Seat!
    const roomFullNoAi =
      room.seats.length >= room.settings.maxPlayers && !room.seats.some((s) => s.isAi);
    if (asSpectator || room.status === 'playing' || roomFullNoAi) {
      room.spectators.push({
        playerId,
        name: playerName.trim() || `观战观众${room.spectators.length + 1}`,
        connected: true,
      });
      this.onRoomBroadcast(room);
      if (room.engine) this.onGameBroadcast(room);
      return { ok: true, room, joinedAsSpectator: true };
    }

    if (room.seats.length >= room.settings.maxPlayers) {
      // Replace an AI seat if available
      const aiIdx = room.seats.findIndex((s) => s.isAi);
      if (aiIdx >= 0) {
        room.seats[aiIdx] = {
          seatIndex: aiIdx,
          playerId,
          name: playerName.trim() || `玩家${aiIdx + 1}`,
          isAi: false,
          isHost: false,
          connected: true,
          ready: true,
        };
        this.onRoomBroadcast(room);
        return { ok: true, room, joinedAsSpectator: false };
      }
    }

    room.seats.push({
      seatIndex: room.seats.length,
      playerId,
      name: playerName.trim() || `玩家${room.seats.length + 1}`,
      isAi: false,
      isHost: false,
      connected: true,
      ready: true,
    });
    this.reindexSeats(room);
    this.onRoomBroadcast(room);
    return { ok: true, room, joinedAsSpectator: false };
  }

  /** Switch between player seat and spectator seat in waiting room */
  public switchRoleSeat(roomCode: string, playerId: string, toSpectator: boolean): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.status === 'playing') return false;

    if (toSpectator) {
      const idx = room.seats.findIndex((s) => s.playerId === playerId && !s.isAi);
      if (idx === -1) return false;
      const [seat] = room.seats.splice(idx, 1);
      room.spectators.push({ playerId: seat.playerId, name: seat.name, connected: seat.connected });
      if (room.hostId === playerId) {
        const nextHuman = room.seats.find((s) => !s.isAi);
        if (nextHuman) room.hostId = nextHuman.playerId;
      }
      this.reindexSeats(room);
      this.onRoomBroadcast(room);
      return true;
    } else {
      const sIdx = room.spectators.findIndex((s) => s.playerId === playerId);
      if (sIdx === -1) return false;
      const spec = room.spectators[sIdx];
      if (room.seats.length >= room.settings.maxPlayers) {
        const aiIdx = room.seats.findIndex((s) => s.isAi);
        if (aiIdx === -1) return false;
        room.seats.splice(aiIdx, 1);
      }
      room.spectators.splice(sIdx, 1);
      room.seats.push({
        seatIndex: room.seats.length,
        playerId: spec.playerId,
        name: spec.name,
        isAi: false,
        isHost: room.seats.filter((s) => !s.isAi).length === 0,
        connected: spec.connected,
        ready: true,
      });
      if (!room.seats.some((s) => s.playerId === room.hostId)) {
        room.hostId = spec.playerId;
      }
      this.reindexSeats(room);
      this.onRoomBroadcast(room);
      return true;
    }
  }

  public updateSettings(
    roomCode: string,
    actorId: string,
    patch: Partial<RoomSettings>
  ): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.hostId !== actorId || room.status === 'playing') return false;

    if (patch.maxPlayers !== undefined) {
      const nextMax = Math.min(10, Math.max(2, patch.maxPlayers));
      room.settings.maxPlayers = nextMax;
      // Trim excess AI seats if maxPlayers lowered
      while (room.seats.length > nextMax) {
        const aiIdx = [...room.seats].reverse().findIndex((s) => s.isAi);
        if (aiIdx >= 0) {
          room.seats.splice(room.seats.length - 1 - aiIdx, 1);
        } else {
          break;
        }
      }
      room.settings.maxPlayers = Math.max(room.settings.maxPlayers, room.seats.length);
      this.reindexSeats(room);
    }
    if (patch.doubleSealVariant !== undefined) {
      room.settings.doubleSealVariant = patch.doubleSealVariant;
    }
    if (patch.haopaiAsWanjian !== undefined) {
      room.settings.haopaiAsWanjian = patch.haopaiAsWanjian;
    }
    if (patch.aiSpeed !== undefined) {
      room.settings.aiSpeed = patch.aiSpeed;
    }
    if (patch.aiDifficulty !== undefined) {
      room.settings.aiDifficulty = patch.aiDifficulty;
    }

    this.onRoomBroadcast(room);
    return true;
  }

  public addAiSeat(roomCode: string, actorId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.hostId !== actorId || room.status === 'playing') return false;
    if (room.seats.length >= room.settings.maxPlayers) return false;

    const usedNames = new Set(room.seats.map((s) => s.name));
    const name =
      AI_NAMES.find((n) => !usedNames.has(n)) ?? `AI 伙伴 ${room.seats.length + 1}`;
    room.seats.push({
      seatIndex: room.seats.length,
      playerId: `ai_${room.roomCode}_${Date.now().toString(36)}_${room.seats.length}`,
      name,
      isAi: true,
      isHost: false,
      connected: true,
      ready: true,
    });
    this.reindexSeats(room);
    this.onRoomBroadcast(room);
    return true;
  }

  public fillWithAi(roomCode: string, actorId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.hostId !== actorId || room.status === 'playing') return false;
    while (room.seats.length < room.settings.maxPlayers) {
      this.addAiSeat(roomCode, actorId);
    }
    this.onRoomBroadcast(room);
    return true;
  }

  public leaveActiveGame(roomCode: string, playerId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;

    // Spectator leaving
    const specIdx = room.spectators.findIndex((s) => s.playerId === playerId);
    if (specIdx >= 0) {
      room.spectators.splice(specIdx, 1);
      this.onRoomBroadcast(room);
      if (room.engine) this.onGameBroadcast(room);
      return true;
    }

    const seat = room.seats.find((s) => s.playerId === playerId);
    if (!seat) return false;

    // Waiting or finished room: remove seat normally
    if (room.status !== 'playing' || !room.engine) {
      return this.removeSeat(roomCode, playerId, playerId);
    }

    // Active game: mark disconnected & check if any other online human remains
    seat.connected = false;
    const remainingOnlineHumans = room.seats.filter(
      (s) => !s.isAi && s.playerId !== playerId && s.connected
    );

    if (remainingOnlineHumans.length === 0) {
      // Solo player vs AI (or last human) left: cleanly terminate match & delete room
      room.engine.destroy();
      room.engine = null;
      this.rooms.delete(room.roomCode);
      return true;
    }

    // Other real friends are still playing -> hand seat immediately over to AI!
    // Transfer host if leaving player was host
    if (room.hostId === playerId) {
      room.hostId = remainingOnlineHumans[0].playerId;
      this.reindexSeats(room);
    }
    room.engine.setConnection(playerId, false);
    room.engine.setAiTakeover(playerId, true, '暂离房间');
    this.onRoomBroadcast(room);
    return true;
  }

  public toggleAiTakeover(roomCode: string, playerId: string, enabled: boolean): boolean {
    const room = this.getRoom(roomCode);
    if (!room || !room.engine) return false;
    room.engine.setAiTakeover(playerId, enabled, enabled ? '手动开启托管' : undefined);
    return true;
  }

  public removeSeat(roomCode: string, actorId: string, targetPlayerId: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room || room.status === 'playing') return false;
    if (actorId !== room.hostId && actorId !== targetPlayerId) return false;

    const specIdx = room.spectators.findIndex((s) => s.playerId === targetPlayerId);
    if (specIdx >= 0) {
      room.spectators.splice(specIdx, 1);
      this.onRoomBroadcast(room);
      return true;
    }

    const idx = room.seats.findIndex((s) => s.playerId === targetPlayerId);
    if (idx === -1) return false;
    room.seats.splice(idx, 1);

    if (room.seats.filter((s) => !s.isAi).length === 0 && room.spectators.length === 0) {
      room.engine?.destroy();
      this.rooms.delete(room.roomCode);
      return true;
    }

    if (room.hostId === targetPlayerId) {
      const nextHuman = room.seats.find((s) => !s.isAi);
      if (nextHuman) {
        room.hostId = nextHuman.playerId;
        nextHuman.isHost = true;
      }
    }
    this.reindexSeats(room);
    this.onRoomBroadcast(room);
    return true;
  }

  public handleDisconnect(playerId: string): void {
    for (const room of this.rooms.values()) {
      const spec = room.spectators.find((s) => s.playerId === playerId);
      if (spec) {
        spec.connected = false;
        this.onRoomBroadcast(room);
        continue;
      }
      const seat = room.seats.find((s) => s.playerId === playerId);
      if (!seat) continue;
      seat.connected = false;
      room.engine?.setConnection(playerId, false);
      this.onRoomBroadcast(room);
    }
  }

  public startGame(
    roomCode: string,
    actorId: string
  ): { ok: true; room: ManagedRoom } | { ok: false; error: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: '房间不存在' };
    if (room.hostId !== actorId) return { ok: false, error: '只有房主可以开始游戏' };

    // Auto-fill AI if fewer seats than maxPlayers? Or require >= 2
    if (room.seats.length < 2) {
      return { ok: false, error: '至少需要 2 名玩家（可点击「一键AI补位」）' };
    }

    room.engine?.destroy();
    room.status = 'playing';
    room.engine = new GameEngine(
      room.roomCode,
      room.seats,
      room.settings,
      this.ai,
      () => {
        if (room.engine?.phase === 'game_over' && room.status !== 'finished') {
          room.status = 'finished';
          this.onRoomBroadcast(room);
        }
        this.onGameBroadcast(room);
      },
      false
    );
    this.onRoomBroadcast(room);
    void room.engine.start();
    return { ok: true, room };
  }

  public renamePlayer(roomCode: string, playerId: string, newName: string): boolean {
    const room = this.getRoom(roomCode);
    if (!room) return false;
    const clean = newName.trim().slice(0, 14);
    if (!clean) return false;
    let changed = false;
    const seat = room.seats.find((s) => s.playerId === playerId && !s.isAi);
    if (seat) {
      seat.name = clean;
      changed = true;
    }
    const spec = room.spectators.find((s) => s.playerId === playerId);
    if (spec) {
      spec.name = clean;
      changed = true;
    }
    if (room.engine) {
      const ep = room.engine.getPlayer(playerId);
      if (ep) {
        ep.name = clean;
        changed = true;
      }
    }
    if (changed) {
      this.onRoomBroadcast(room);
      if (room.engine) this.onGameBroadcast(room);
    }
    return changed;
  }

  public returnToWaiting(roomCode: string, actorId: string): { ok: boolean; hostRematchInvite?: boolean; hostName?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false };
    // Allow host anytime, OR any seated player once the match has already finished!
    const isHost = room.hostId === actorId;
    const isSeatedFinished =
      room.status === 'finished' && room.seats.some((s) => s.playerId === actorId);
    if (!isHost && !isSeatedFinished) return { ok: false };
    const wasFinishedByHost = isHost && (room.status === 'finished' || room.engine?.phase === 'game_over');
    const hostSeat = room.seats.find((s) => s.playerId === room.hostId);
    room.engine?.destroy();
    room.engine = null;
    room.status = 'waiting';
    this.onRoomBroadcast(room);
    return {
      ok: true,
      hostRematchInvite: wasFinishedByHost,
      hostName: hostSeat?.name ?? '房主',
    };
  }

  private reindexSeats(room: ManagedRoom): void {
    room.seats.forEach((s, i) => {
      s.seatIndex = i;
      s.isHost = s.playerId === room.hostId;
    });
  }
}
