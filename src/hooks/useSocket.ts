import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { pickRandomFunName } from '../../shared/names';
import type {
  ActivateSkillAction,
  ChatMessage,
  ChatPropType,
  GameView,
  PlayCardAction,
  RematchInvite,
  RespondPromptAction,
  RoomInfo,
  RoomSettings,
} from '../../shared/types';

function getOrCreatePlayerId(): string {
  try {
    // Use localStorage so refreshing or reopening a tab keeps your exact seat identity!
    let id = localStorage.getItem('ali_player_id');
    if (!id) {
      id = `player_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('ali_player_id', id);
    }
    return id;
  } catch {
    return `player_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getSavedPlayerName(): string {
  try {
    const saved = localStorage.getItem('ali_player_name')?.trim();
    if (saved) return saved;
    const def = pickRandomFunName();
    localStorage.setItem('ali_player_name', def);
    return def;
  } catch {
    return pickRandomFunName();
  }
}

function getInitialRoomFromUrlOrSession(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('room')?.trim().toUpperCase();
    if (urlCode) return urlCode;
    const sessCode = sessionStorage.getItem('ali_active_room')?.trim().toUpperCase();
    if (sessCode) return sessCode;
  } catch {}
  return null;
}

export function useGameSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [playerId] = useState<string>(getOrCreatePlayerId);
  const [connected, setConnected] = useState(false);
  const [autoJoiningRoom, setAutoJoiningRoom] = useState<string | null>(
    getInitialRoomFromUrlOrSession
  );
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [gameView, setGameView] = useState<GameView | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [rematchInvite, setRematchInvite] = useState<RematchInvite | null>(null);

  const activeRoomRef = useRef<{ roomCode: string; playerName: string } | null>(null);

  // Persist active room across page refreshes
  const persistActiveRoom = useCallback((roomCode: string | null, playerName?: string) => {
    if (roomCode) {
      const code = roomCode.toUpperCase();
      activeRoomRef.current = { roomCode: code, playerName: playerName || getSavedPlayerName() };
      try {
        sessionStorage.setItem('ali_active_room', code);
        const url = new URL(window.location.href);
        url.searchParams.set('room', code);
        window.history.replaceState({}, '', url.toString());
      } catch {}
    } else {
      activeRoomRef.current = null;
      try {
        sessionStorage.removeItem('ali_active_room');
        const url = new URL(window.location.href);
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      } catch {}
    }
  }, []);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      // Priority 1: Active room in memory (network blip reconnect)
      // Priority 2: URL ?room=XXXXXX or sessionStorage (invite link click OR page refresh!)
      const targetCode = activeRoomRef.current?.roomCode || getInitialRoomFromUrlOrSession();
      if (targetCode) {
        const pName = activeRoomRef.current?.playerName || getSavedPlayerName();
        setAutoJoiningRoom(targetCode);
        socket.emit(
          'room:join',
          { roomCode: targetCode, playerId, playerName: pName },
          (res: { ok: boolean; room?: RoomInfo; error?: string }) => {
            setAutoJoiningRoom(null);
            if (res?.ok && res.room) {
              persistActiveRoom(res.room.roomCode, pName);
              setRoom(res.room);
              setErrorMsg(null);
            } else {
              // Room expired or invalid: cleanly clear stale URL/session so user lands in Lobby
              persistActiveRoom(null);
              setRoom(null);
              setGameView(null);
              if (res?.error) {
                setErrorMsg(`房间 ${targetCode}：${res.error}`);
              }
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:update', (info: RoomInfo) => {
      setRoom(info);
      if (info.status === 'waiting') {
        setGameView(null);
      }
    });

    socket.on('game:state', (view: GameView) => {
      setGameView(view);
    });

    socket.on('room:chat_msg', (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev.slice(-119), msg]);
    });

    socket.on('room:rematch_invite', (invite: RematchInvite) => {
      setRematchInvite(invite);
    });

    return () => {
      socket.disconnect();
    };
  }, [playerId, persistActiveRoom]);

  const createRoom = useCallback(
    (
      playerName: string,
      settings?: Partial<RoomSettings>,
      soloAiFill = false,
      autoStart = false
    ): Promise<boolean> => {
      return new Promise((resolve) => {
        setErrorMsg(null);
        socketRef.current?.emit(
          'room:create',
          { playerId, playerName, settings, soloAiFill, autoStart },
          (res: { ok: boolean; room?: RoomInfo; error?: string }) => {
            if (res?.ok && res.room) {
              persistActiveRoom(res.room.roomCode, playerName);
              setRoom(res.room);
              resolve(true);
            } else {
              setErrorMsg(res?.error || '创建房间失败');
              resolve(false);
            }
          }
        );
      });
    },
    [playerId, persistActiveRoom]
  );

  const joinRoom = useCallback(
    (roomCode: string, playerName: string, asSpectator = false): Promise<boolean> => {
      return new Promise((resolve) => {
        setErrorMsg(null);
        const code = roomCode.trim().toUpperCase();
        socketRef.current?.emit(
          'room:join',
          { roomCode: code, playerId, playerName, asSpectator },
          (res: { ok: boolean; room?: RoomInfo; error?: string }) => {
            if (res?.ok && res.room) {
              persistActiveRoom(res.room.roomCode, playerName);
              setRoom(res.room);
              resolve(true);
            } else {
              setErrorMsg(res?.error || '加入房间失败');
              resolve(false);
            }
          }
        );
      });
    },
    [playerId, persistActiveRoom]
  );

  const switchSpectator = useCallback(
    (toSpectator: boolean) => {
      if (!room) return;
      socketRef.current?.emit('room:switch_spectator', { roomCode: room.roomCode, toSpectator });
    },
    [room]
  );

  const renamePlayer = useCallback(
    (newName: string) => {
      const clean = newName.trim().slice(0, 14);
      if (!clean) return;
      try {
        localStorage.setItem('ali_player_name', clean);
      } catch {}
      if (activeRoomRef.current) {
        activeRoomRef.current = { ...activeRoomRef.current, playerName: clean };
      }
      if (!room) return;
      socketRef.current?.emit('room:rename', { roomCode: room.roomCode, name: clean });
    },
    [room]
  );

  const sendChat = useCallback(
    (payload: {
      kind: 'text' | 'quick' | 'throw';
      text: string;
      targetId?: string;
      propType?: ChatPropType;
    }) => {
      if (!room) return;
      socketRef.current?.emit('room:chat', { roomCode: room.roomCode, ...payload });
    },
    [room]
  );

  const dismissRematchInvite = useCallback(() => {
    setRematchInvite(null);
  }, []);

  const leaveRoom = useCallback(() => {
    if (room) {
      if (room.status === 'playing') {
        socketRef.current?.emit('game:leave', { roomCode: room.roomCode });
      } else {
        socketRef.current?.emit('room:remove_seat', {
          roomCode: room.roomCode,
          targetPlayerId: playerId,
        });
      }
    }
    persistActiveRoom(null);
    setRoom(null);
    setGameView(null);
    setChatMessages([]);
    setRematchInvite(null);
  }, [room, playerId, persistActiveRoom]);

  const toggleAiTakeover = useCallback(
    (enabled: boolean) => {
      if (!room) return;
      socketRef.current?.emit('game:toggle_takeover', { roomCode: room.roomCode, enabled });
    },
    [room]
  );

  const updateSettings = useCallback(
    (settings: Partial<RoomSettings>) => {
      if (!room) return;
      socketRef.current?.emit('room:update_settings', { roomCode: room.roomCode, settings });
    },
    [room]
  );

  const addAi = useCallback(() => {
    if (!room) return;
    socketRef.current?.emit('room:add_ai', { roomCode: room.roomCode });
  }, [room]);

  const fillAi = useCallback(() => {
    if (!room) return;
    socketRef.current?.emit('room:fill_ai', { roomCode: room.roomCode });
  }, [room]);

  const removeSeat = useCallback(
    (targetPlayerId: string) => {
      if (!room) return;
      socketRef.current?.emit('room:remove_seat', { roomCode: room.roomCode, targetPlayerId });
    },
    [room]
  );

  const startGame = useCallback((): Promise<boolean> => {
    return new Promise((resolve) => {
      if (!room) return resolve(false);
      setErrorMsg(null);
      socketRef.current?.emit(
        'room:start',
        { roomCode: room.roomCode },
        (res: { ok: boolean; error?: string }) => {
          if (!res?.ok) {
            setErrorMsg(res?.error || '无法开始游戏');
            resolve(false);
          } else {
            resolve(true);
          }
        }
      );
    });
  }, [room]);

  const backToLobbyRoom = useCallback(() => {
    if (!room) return;
    socketRef.current?.emit('room:back_to_lobby', { roomCode: room.roomCode });
  }, [room]);

  const pickCharacter = useCallback(
    (characterId: string) => {
      if (!room) return;
      socketRef.current?.emit('game:pick_character', { roomCode: room.roomCode, characterId });
    },
    [room]
  );

  const playCard = useCallback(
    (action: PlayCardAction) => {
      if (!room) return;
      socketRef.current?.emit('game:play_card', { roomCode: room.roomCode, action });
    },
    [room]
  );

  const activateSkill = useCallback(
    (action: ActivateSkillAction) => {
      if (!room) return;
      socketRef.current?.emit('game:activate_skill', { roomCode: room.roomCode, action });
    },
    [room]
  );

  const endPlayPhase = useCallback(() => {
    if (!room) return;
    socketRef.current?.emit('game:end_play', { roomCode: room.roomCode });
  }, [room]);

  const respondPrompt = useCallback(
    (response: RespondPromptAction) => {
      if (!room) return;
      socketRef.current?.emit('game:respond_prompt', { roomCode: room.roomCode, response });
    },
    [room]
  );

  return {
    playerId,
    connected,
    autoJoiningRoom,
    room,
    gameView,
    errorMsg,
    chatMessages,
    rematchInvite,
    dismissRematchInvite,
    setErrorMsg,
    createRoom,
    joinRoom,
    switchSpectator,
    renamePlayer,
    sendChat,
    leaveRoom,
    toggleAiTakeover,
    updateSettings,
    addAi,
    fillAi,
    removeSeat,
    startGame,
    backToLobbyRoom,
    pickCharacter,
    playCard,
    activateSkill,
    endPlayPhase,
    respondPrompt,
  };
}
