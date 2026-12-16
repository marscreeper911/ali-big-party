import { motion } from 'framer-motion';
import { BookOpen, Bot, DoorOpen, PlusCircle, Sparkles, Users } from 'lucide-react';
import { useState } from 'react';
import { CARD_BACKS, RULEBOOK_PAGES } from '../../shared/cards';
import type { RoomSettings } from '../../shared/types';

interface LobbyViewProps {
  connected: boolean;
  initialRoomCode?: string;
  errorMsg: string | null;
  onCreateRoom: (
    name: string,
    settings: Partial<RoomSettings>,
    soloAiFill: boolean,
    autoStart: boolean
  ) => void;
  onJoinRoom: (roomCode: string, name: string) => void;
  onOpenRulebook: () => void;
  onClickSound: () => void;
}

export function LobbyView({
  connected,
  initialRoomCode = '',
  errorMsg,
  onCreateRoom,
  onJoinRoom,
  onOpenRulebook,
  onClickSound,
}: LobbyViewProps) {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('ali_player_name') || '阿狸旅人';
    } catch {
      return '阿狸旅人';
    }
  });
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [soloPlayers, setSoloPlayers] = useState(5);
  const [haopaiAsWanjian, setHaopaiAsWanjian] = useState(false);

  const saveName = (n: string) => {
    setPlayerName(n);
    try {
      localStorage.setItem('ali_player_name', n);
    } catch {}
  };

  return (
    <div className="ali-table-bg relative flex min-h-dvh flex-col items-center justify-start sm:justify-center overflow-x-hidden px-3.5 pt-14 pb-10 sm:px-4 sm:py-8">
      {/* Subtle decorative floating card backs */}
      <motion.img
        src={CARD_BACKS.game}
        alt=""
        animate={{ y: [-8, 8, -8], rotate: [-14, -10, -14] }}
        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-8 top-14 hidden w-36 rounded-2xl opacity-25 shadow-2xl lg:block"
      />
      <motion.img
        src={CARD_BACKS.character}
        alt=""
        animate={{ y: [10, -10, 10], rotate: [12, 16, 12] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-8 bottom-12 hidden w-40 rounded-2xl opacity-25 shadow-2xl lg:block"
      />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative z-10 w-full max-w-4xl"
      >
        {/* Hero Banner */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex items-center gap-3">
            <motion.img
              src={RULEBOOK_PAGES[0]?.image}
              alt="阿狸大聚会封面"
              whileHover={{ rotate: -4, scale: 1.06 }}
              className="h-20 w-16 sm:h-24 sm:w-20 rounded-xl border-2 border-[#f7cf73] object-cover shadow-[0_8px_22px_rgba(0,0,0,0.55)]"
            />
            <div className="text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f5cc68]/60 bg-[#4b2714]/80 px-3 py-0.5 text-xs font-bold text-[#fbe09b]">
                <Sparkles className="h-3.5 w-3.5 text-[#f7cf60]" />
                实体扫描典藏数字化 · 全套 162 张卡牌
              </div>
              <h1 className="font-storybook mt-1 text-4xl sm:text-5xl tracking-wide text-[#fff4d6] drop-shadow-[0_4px_12px_rgba(140,32,18,0.85)]">
                阿狸大聚会
              </h1>
              <p className="text-xs sm:text-sm font-medium tracking-widest text-[#f3cf87]/90">
                ALI&apos;S PARTY · 多人实时联机 &amp; 人机对战
              </p>
            </div>
          </div>

          <div className="mt-1 flex items-center gap-2 text-xs text-[#f3dca8]/85">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>{connected ? '联机大厅已就绪' : '正在连接梦之城服务器...'}</span>
          </div>
        </div>

        {/* Nickname & Rulebook Strip */}
        <div className="ali-parchment mb-5 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-3">
            <label className="shrink-0 text-sm font-bold text-[#5a3518]">你的昵称</label>
            <input
              type="text"
              maxLength={14}
              value={playerName}
              onChange={(e) => saveName(e.target.value)}
              placeholder="输入昵称..."
              className="w-full max-w-xs rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] px-3.5 py-2 text-sm font-bold text-[#3a2618] outline-none transition focus:border-[#cc3628]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              onClickSound();
              onOpenRulebook();
            }}
            className="ali-btn-gold flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-black"
          >
            <BookOpen className="h-4 w-4" />
            翻阅官方玩法说明书（12页）
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-400 bg-rose-950/80 px-4 py-2.5 text-center text-sm font-bold text-rose-100 shadow-lg">
            {errorMsg}
          </div>
        )}

        {/* Two Mode Cards */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Card 1: Solo vs AI */}
          <div className="ali-parchment flex flex-col justify-between rounded-2xl p-5">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d94235] text-white shadow">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-storybook text-2xl text-[#4a2612]">单人人机对战</h2>
                  <p className="text-xs text-[#7c5938]">智能身份 AI 陪练，秒开一局</p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <div className="mb-1.5 text-xs font-bold text-[#614024]">选择对局人数</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[2, 4, 5, 6, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          onClickSound();
                          setSoloPlayers(n);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          soloPlayers === n
                            ? 'bg-[#cc3628] text-white shadow'
                            : 'border border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f6e3ba]'
                        }`}
                      >
                        {n} 人局
                      </button>
                    ))}
                  </div>
                </div>

                {/* 好牌 万箭齐发 toggle */}
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#d79c3a]/55 bg-[#fffaf0] px-3 py-2 text-xs">
                  <span className="font-bold text-[#5a3518]">
                    「好牌 ♥A」改为经典万箭齐发
                    <span className="block font-normal text-[11px] text-[#856241]">
                      开启后切换修订卡面，除你外全员出闪
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={haopaiAsWanjian}
                    onChange={(e) => setHaopaiAsWanjian(e.target.checked)}
                    className="h-4 w-4 accent-[#cc3628]"
                  />
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={!connected}
              onClick={() => {
                onClickSound();
                onCreateRoom(
                  playerName,
                  { maxPlayers: soloPlayers, haopaiAsWanjian },
                  true,
                  true
                );
              }}
              className="ali-btn-primary mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-base font-black"
            >
              <Bot className="h-5 w-5" />
              立即开始 {soloPlayers} 人人机对局
            </button>
          </div>

          {/* Card 2: Multiplayer Online */}
          <div className="ali-parchment flex flex-col justify-between rounded-2xl p-5">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2d826e] text-white shadow">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-storybook text-2xl text-[#4a2612]">好友实时联机</h2>
                  <p className="text-xs text-[#7c5938]">建房发链接即可同桌，支持 AI 补位与断线重连</p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => {
                    onClickSound();
                    onCreateRoom(
                      playerName,
                      { maxPlayers: 5, haopaiAsWanjian },
                      false,
                      false
                    );
                  }}
                  className="ali-btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-black"
                >
                  <PlusCircle className="h-4 w-4" />
                  创建联机房间（可自定义 2–10 人）
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#d79c3a]/50" />
                  <span className="mx-3 shrink-0 text-[11px] font-bold text-[#8a6541]">或加入好友房间</span>
                  <div className="flex-grow border-t border-[#d79c3a]/50" />
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="输入 6 位房间号"
                    className="flex-1 rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] px-3.5 py-2.5 text-center text-sm font-black tracking-widest text-[#3a2618] uppercase outline-none focus:border-[#2d826e]"
                  />
                  <button
                    type="button"
                    disabled={!connected || !joinCode.trim()}
                    onClick={() => {
                      onClickSound();
                      onJoinRoom(joinCode, playerName);
                    }}
                    className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#a8e0d0] bg-gradient-to-b from-[#399982] to-[#236b59] px-4 py-2 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-45"
                  >
                    <DoorOpen className="h-4 w-4" />
                    加入
                  </button>
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-[11px] text-[#856241]">
              支持手机竖屏 &amp; 电脑横屏无缝跨端联机 · 出牌提示默认关闭
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
