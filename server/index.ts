import cors from 'cors';
import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type {
  ActivateSkillAction,
  ChatMessage,
  ChatPropType,
  PlayCardAction,
  RespondPromptAction,
  RoomSettings,
} from '../shared/types.js';
import { RoomManager, type ManagedRoom } from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Works cleanly in both `tsx server/index.ts` and compiled `dist-server/server/index.js`
const PROJECT_ROOT = path.resolve(__dirname, __dirname.includes('dist-server') ? '../..' : '..');

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

// Serve standardized WebP cards & rulebook pages with strong cache headers
app.use(
  '/assets',
  express.static(path.join(PROJECT_ROOT, 'assets'), {
    maxAge: '7d',
  })
);

const PORT = Number(process.env.PORT || 3001);
let registeredPublicUrl: string | null = process.env.PUBLIC_URL || null;

function getLanUrls(): string[] {
  const urls: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  return urls;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, game: '阿狸大聚会', timestamp: Date.now() });
});

app.get('/api/network-info', (_req, res) => {
  res.json({
    publicUrl: registeredPublicUrl,
    lanUrls: getLanUrls(),
    port: PORT,
  });
});

app.post('/api/public-url', (req, res) => {
  const remote = req.socket.remoteAddress || '';
  const isLocal = remote.includes('127.0.0.1') || remote === '::1' || remote.endsWith('::ffff:127.0.0.1');
  if (!isLocal) {
    res.status(403).json({ ok: false });
    return;
  }
  const url = typeof req.body?.url === 'string' ? req.body.url.trim().replace(/\/+$/, '') : '';
  if (url.startsWith('https://') || url.startsWith('http://')) {
    registeredPublicUrl = url;
    console.log(`🌐 已绑定公网联机地址: ${registeredPublicUrl}`);
    res.json({ ok: true, publicUrl: registeredPublicUrl });
  } else {
    res.status(400).json({ ok: false });
  }
});

// Serve built frontend bundle in production
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
app.use(express.static(DIST_DIR));

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
  pingInterval: 15000,
  pingTimeout: 30000,
});

// Track playerId <-> socketId mapping & light chat rate limit
const playerSockets = new Map<string, string>();
const socketToPlayer = new Map<string, { playerId: string; roomCode: string | null }>();
const lastChatAt = new Map<string, number>();

function broadcastRoom(room: ManagedRoom): void {
  const info = roomManager.toRoomInfo(room);
  io.to(room.roomCode).emit('room:update', info);
}

function broadcastGame(room: ManagedRoom): void {
  if (!room.engine) return;
  const specCount = room.spectators.filter((s) => s.connected).length;
  for (const seat of room.seats) {
    if (seat.isAi) continue;
    const sid = playerSockets.get(seat.playerId);
    if (sid) {
      io.to(sid).emit('game:state', room.engine.getViewFor(seat.playerId, specCount));
    }
  }
  for (const spec of room.spectators) {
    if (!spec.connected) continue;
    const sid = playerSockets.get(spec.playerId);
    if (sid) {
      io.to(sid).emit('game:state', room.engine.getViewFor(spec.playerId, specCount));
    }
  }
}

const roomManager = new RoomManager(broadcastRoom, broadcastGame);

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (
      payload: {
        playerId: string;
        playerName: string;
        settings?: Partial<RoomSettings>;
        soloAiFill?: boolean;
        autoStart?: boolean;
      },
      ack?: (res: { ok: boolean; room?: ReturnType<RoomManager['toRoomInfo']>; error?: string }) => void
    ) => {
      const pid = payload.playerId || `p_${socket.id}`;
      playerSockets.set(pid, socket.id);
      const room = roomManager.createRoom(pid, payload.playerName, payload.settings, payload.soloAiFill);
      socketToPlayer.set(socket.id, { playerId: pid, roomCode: room.roomCode });
      void socket.join(room.roomCode);

      if (payload.autoStart) {
        roomManager.startGame(room.roomCode, pid);
      } else {
        broadcastRoom(room);
      }
      ack?.({ ok: true, room: roomManager.toRoomInfo(room) });
    }
  );

  socket.on(
    'room:join',
    (
      payload: { roomCode: string; playerId: string; playerName: string; asSpectator?: boolean },
      ack?: (res: { ok: boolean; room?: ReturnType<RoomManager['toRoomInfo']>; joinedAsSpectator?: boolean; error?: string }) => void
    ) => {
      const pid = payload.playerId || `p_${socket.id}`;
      playerSockets.set(pid, socket.id);
      const result = roomManager.joinRoom(
        payload.roomCode,
        pid,
        payload.playerName,
        Boolean(payload.asSpectator)
      );
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      socketToPlayer.set(socket.id, { playerId: pid, roomCode: result.room.roomCode });
      void socket.join(result.room.roomCode);
      ack?.({
        ok: true,
        room: roomManager.toRoomInfo(result.room),
        joinedAsSpectator: result.joinedAsSpectator,
      });
      if (result.room.engine) {
        const specCount = result.room.spectators.filter((s) => s.connected).length;
        socket.emit('game:state', result.room.engine.getViewFor(pid, specCount));
      }
    }
  );

  socket.on('room:switch_spectator', (payload: { roomCode: string; toSpectator: boolean }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.switchRoleSeat(payload.roomCode, meta.playerId, payload.toSpectator);
  });

  socket.on('room:rename', (payload: { roomCode: string; name: string }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.renamePlayer(payload.roomCode, meta.playerId, payload.name);
  });

  socket.on(
    'room:chat',
    (payload: {
      roomCode: string;
      kind: 'text' | 'quick' | 'throw';
      text: string;
      targetId?: string;
      propType?: ChatPropType;
    }) => {
      const meta = socketToPlayer.get(socket.id);
      if (!meta) return;
      const room = roomManager.getRoom(payload.roomCode);
      if (!room) return;
      const now = Date.now();
      const prev = lastChatAt.get(meta.playerId) ?? 0;
      if (now - prev < 500) return;
      lastChatAt.set(meta.playerId, now);

      const senderSeat = room.seats.find((s) => s.playerId === meta.playerId);
      const senderSpec = room.spectators.find((s) => s.playerId === meta.playerId);
      const senderName = senderSeat?.name ?? senderSpec?.name ?? '阿狸玩家';
      const targetSeat = payload.targetId
        ? room.seats.find((s) => s.playerId === payload.targetId)
        : undefined;

      const cleanText = String(payload.text ?? '').trim().slice(0, 80);
      if (!cleanText && payload.kind !== 'throw') return;

      const msg: ChatMessage = {
        id: `chat_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        roomCode: room.roomCode,
        senderId: meta.playerId,
        senderName,
        kind: payload.kind,
        text: cleanText,
        targetId: targetSeat?.playerId,
        targetName: targetSeat?.name,
        propType: payload.propType,
        timestamp: now,
      };
      io.to(room.roomCode).emit('room:chat_msg', msg);
    }
  );

  socket.on('room:update_settings', (payload: { roomCode: string; settings: Partial<RoomSettings> }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.updateSettings(payload.roomCode, meta.playerId, payload.settings);
  });

  socket.on('room:add_ai', (payload: { roomCode: string }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.addAiSeat(payload.roomCode, meta.playerId);
  });

  socket.on('room:fill_ai', (payload: { roomCode: string }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.fillWithAi(payload.roomCode, meta.playerId);
  });

  socket.on('game:leave', (payload: { roomCode: string }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.leaveActiveGame(payload.roomCode, meta.playerId);
    void socket.leave(payload.roomCode);
    socketToPlayer.set(socket.id, { playerId: meta.playerId, roomCode: null });
  });

  socket.on('game:toggle_takeover', (payload: { roomCode: string; enabled: boolean }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    roomManager.toggleAiTakeover(payload.roomCode, meta.playerId, payload.enabled);
  });

  socket.on('room:remove_seat', (payload: { roomCode: string; targetPlayerId: string }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    const removed = roomManager.removeSeat(payload.roomCode, meta.playerId, payload.targetPlayerId);
    if (removed && payload.targetPlayerId === meta.playerId) {
      void socket.leave(payload.roomCode);
      socketToPlayer.set(socket.id, { playerId: meta.playerId, roomCode: null });
    }
  });

  socket.on(
    'room:start',
    (
      payload: { roomCode: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const meta = socketToPlayer.get(socket.id);
      if (!meta) return ack?.({ ok: false, error: '未加入房间' });
      const res = roomManager.startGame(payload.roomCode, meta.playerId);
      ack?.(res.ok ? { ok: true } : { ok: false, error: res.error });
    }
  );

  socket.on('room:back_to_lobby', (payload: { roomCode: string }) => {
    const meta = socketToPlayer.get(socket.id);
    if (!meta) return;
    const res = roomManager.returnToWaiting(payload.roomCode, meta.playerId);
    if (res.ok && res.hostRematchInvite) {
      // Send a friendly "Host invites you for another round!" popup to all other players in this room
      socket.to(payload.roomCode.toUpperCase()).emit('room:rematch_invite', {
        roomCode: payload.roomCode.toUpperCase(),
        hostName: res.hostName ?? '房主',
        timestamp: Date.now(),
      });
    }
  });

  // ==================== GAME ACTIONS ====================

  socket.on('game:pick_character', (payload: { roomCode: string; characterId: string }) => {
    const meta = socketToPlayer.get(socket.id);
    const room = meta ? roomManager.getRoom(payload.roomCode) : undefined;
    room?.engine?.submitCharacterPick(meta!.playerId, payload.characterId);
  });

  socket.on('game:play_card', (payload: { roomCode: string; action: PlayCardAction }) => {
    const meta = socketToPlayer.get(socket.id);
    const room = meta ? roomManager.getRoom(payload.roomCode) : undefined;
    room?.engine?.submitPlayCard(meta!.playerId, payload.action);
  });

  socket.on('game:activate_skill', (payload: { roomCode: string; action: ActivateSkillAction }) => {
    const meta = socketToPlayer.get(socket.id);
    const room = meta ? roomManager.getRoom(payload.roomCode) : undefined;
    room?.engine?.submitActivateSkill(meta!.playerId, payload.action);
  });

  socket.on('game:end_play', (payload: { roomCode: string }) => {
    const meta = socketToPlayer.get(socket.id);
    const room = meta ? roomManager.getRoom(payload.roomCode) : undefined;
    room?.engine?.submitEndPlayPhase(meta!.playerId);
  });

  socket.on('game:respond_prompt', (payload: { roomCode: string; response: RespondPromptAction }) => {
    const meta = socketToPlayer.get(socket.id);
    const room = meta ? roomManager.getRoom(payload.roomCode) : undefined;
    room?.engine?.submitPromptResponse(meta!.playerId, payload.response);
  });

  socket.on('disconnect', () => {
    const meta = socketToPlayer.get(socket.id);
    if (meta) {
      if (playerSockets.get(meta.playerId) === socket.id) {
        playerSockets.delete(meta.playerId);
        roomManager.handleDisconnect(meta.playerId);
      }
      socketToPlayer.delete(socket.id);
    }
  });
});

// SPA fallback for direct invite links (e.g. /?room=ABC123)
app.get('*', (_req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`🦊 《阿狸大聚会》服务器已启动: http://localhost:${PORT}`);
});
