import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ActivateSkillAction,
  GameView,
  PlayCardAction,
  RespondPromptAction,
  RoomInfo,
  RoomSettings,
} from '../../shared/types';

function getOrCreatePlayerId(): string {
  try {
    let id = sessionStorage.getItem('ali_player_id');
    if (!id) {
      id = `player_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('ali_player_id', id);
    }
    return id;
  } catch {
    return `player_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function useGameSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [playerId] = useState<string>(getOrCreatePlayerId);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [gameView, setGameView] = useState<GameView | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeRoomRef = useRef<{ roomCode: string; playerName: string } | null>(null);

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
      // Automatic reconnect into active room!
      if (activeRoomRef.current) {
        socket.emit('room:join', {
          roomCode: activeRoomRef.current.roomCode,
          playerId,
          playerName: activeRoomRef.current.playerName,
        });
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

    return () => {
      socket.disconnect();
    };
  }, [playerId]);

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
              activeRoomRef.current = { roomCode: res.room.roomCode, playerName };
              setRoom(res.room);
              try {
                const url = new URL(window.location.href);
                url.searchParams.set('room', res.room.roomCode);
                window.history.replaceState({}, '', url.toString());
              } catch {}
              resolve(true);
            } else {
              setErrorMsg(res?.error || '创建房间失败');
              resolve(false);
            }
          }
        );
      });
    },
    [playerId]
  );

  const joinRoom = useCallback(
    (roomCode: string, playerName: string): Promise<boolean> => {
      return new Promise((resolve) => {
        setErrorMsg(null);
        const code = roomCode.trim().toUpperCase();
        socketRef.current?.emit(
          'room:join',
          { roomCode: code, playerId, playerName },
          (res: { ok: boolean; room?: RoomInfo; error?: string }) => {
            if (res?.ok && res.room) {
              activeRoomRef.current = { roomCode: res.room.roomCode, playerName };
              setRoom(res.room);
              try {
                const url = new URL(window.location.href);
                url.searchParams.set('room', res.room.roomCode);
                window.history.replaceState({}, '', url.toString());
              } catch {}
              resolve(true);
            } else {
              setErrorMsg(res?.error || '加入房间失败');
              resolve(false);
            }
          }
        );
      });
    },
    [playerId]
  );

  const leaveRoom = useCallback(() => {
    if (room) {
      socketRef.current?.emit('room:remove_seat', {
        roomCode: room.roomCode,
        targetPlayerId: playerId,
      });
    }
    activeRoomRef.current = null;
    setRoom(null);
    setGameView(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    } catch {}
  }, [room, playerId]);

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
    room,
    gameView,
    errorMsg,
    setErrorMsg,
    createRoom,
    joinRoom,
    leaveRoom,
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
