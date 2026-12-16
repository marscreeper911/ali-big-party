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
  const [aiSpeed, setAiSpeed] = useState<RoomSettings['aiSpeed']>('normal');
  const [haopaiAsWanjian, setHaopaiAsWanjian] = useState(false);

  const saveName = (n: string) => {
    setPlayerName(n);
    try {
      localStorage.setItem('ali_player_name', n);
    } catch {}
  };

  return (
    <div className="ali-table-bg relative flex min-h-dvh w-full max-w-full flex-col items-center justify-start sm:justify-center overflow-x-hidden px-3 pt-14 pb-12 sm:px-4 sm:py-8 box-border">
      {/* Subtle decorative floating card backs (desktop only) */}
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
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-4xl min-w-0"
      >
        {/* Hero Banner */}
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-2 flex items-center justify-center gap-3 max-w-full">
            <motion.img
              src={RULEBOOK_PAGES[0]?.image}
              alt="阿狸大聚会封面"
              whileHover={{ rotate: -4, scale: 1.06 }}
              className="h-16 w-12 sm:h-24 sm:w-20 shrink-0 rounded-xl border-2 border-[#f7cf73] object-cover shadow-[0_8px_22px_rgba(0,0,0,0.55)]"
            />
            <div className="min-w-0 text-left">
              <div className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#f5cc68]/60 bg-[#4b2714]/80 px-2.5 py-0.5 text-[11px] font-bold text-[#fbe09b]">
                <Sparkles className="h-3 w-3 shrink-0 text-[#f7cf60]" />
                <span className="truncate">全套 162 张实体卡牌数字化</span>
              </div>
              <h1 className="font-storybook mt-1 text-3xl sm:text-5xl tracking-wide text-[#fff4d6] drop-shadow-[0_4px_12px_rgba(140,32,18,0.85)]">
                阿狸大聚会
              </h1>
              <p className="text-[11px] sm:text-sm font-medium tracking-wider text-[#f3cf87]/90">
                ALI&apos;S PARTY · 实时联机 &amp; 人机对战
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
        <div className="ali-parchment mb-4 flex w-full min-w-0 flex-col gap-2.5 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4 box-border">
          <div className="flex w-full min-w-0 flex-1 items-center gap-2.5">
            <label className="shrink-0 text-xs sm:text-sm font-bold text-[#5a3518]">你的昵称</label>
            <input
              type="text"
              maxLength={14}
              value={playerName}
              onChange={(e) => saveName(e.target.value)}
              placeholder="输入昵称..."
              className="min-w-0 flex-1 rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] px-3 py-2 text-sm font-bold text-[#3a2618] outline-none transition focus:border-[#cc3628]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              onClickSound();
              onOpenRulebook();
            }}
            className="ali-btn-gold flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-black"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            翻阅官方玩法说明书（12页）
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-400 bg-rose-950/85 px-3.5 py-2.5 text-center text-xs sm:text-sm font-bold text-rose-100 shadow-lg break-words">
            {errorMsg}
          </div>
        )}

        {/* Two Mode Cards — strictly min-w-0 & w-full so mobile never clips right edges! */}
        <div className="grid w-full min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
          {/* Card 1: Solo vs AI */}
          <div className="ali-parchment flex w-full min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 box-border">
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d94235] text-white shadow">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-storybook text-xl sm:text-2xl text-[#4a2612]">单人人机对战</h2>
                  <p className="text-xs text-[#7c5938]">智能身份 AI 陪练，秒开一局</p>
                </div>
              </div>

              <div className="mt-3.5 space-y-3">
                <div>
                  <div className="mb-1.5 text-xs font-bold text-[#614024]">选择对局人数</div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[2, 4, 5, 6, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          onClickSound();
                          setSoloPlayers(n);
                        }}
                        className={`rounded-lg py-1.5 text-xs font-bold transition ${
                          soloPlayers === n
                            ? 'bg-[#cc3628] text-white shadow'
                            : 'border border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f6e3ba]'
                        }`}
                      >
                        {n}人
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-bold text-[#614024]">AI 出牌节奏</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['relaxed', '新手慢速'],
                      ['normal', '舒适节奏'],
                      ['fast', '快节奏'],
                    ] as const).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          onClickSound();
                          setAiSpeed(val);
                        }}
                        className={`rounded-lg py-1.5 text-xs font-bold transition ${
                          aiSpeed === val
                            ? 'bg-[#2d826e] text-white shadow'
                            : 'border border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f6e3ba]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#d79c3a]/55 bg-[#fffaf0] px-3 py-2 text-xs">
                  <span className="min-w-0 font-bold text-[#5a3518]">
                    「好牌 ♥A」改为经典万箭齐发
                    <span className="block font-normal text-[11px] text-[#856241]">
                      开启后切换修订卡面，除你外全员出闪
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={haopaiAsWanjian}
                    onChange={(e) => setHaopaiAsWanjian(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#cc3628]"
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
                  { maxPlayers: soloPlayers, haopaiAsWanjian, aiSpeed },
                  true,
                  true
                );
              }}
              className="ali-btn-primary mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm sm:text-base font-black"
            >
              <Bot className="h-5 w-5 shrink-0" />
              立即开始 {soloPlayers} 人人机对局
            </button>
          </div>

          {/* Card 2: Multiplayer Online */}
          <div className="ali-parchment flex w-full min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 box-border">
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2d826e] text-white shadow">
                  <Users className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-storybook text-xl sm:text-2xl text-[#4a2612]">好友实时联机</h2>
                  <p className="text-xs text-[#7c5938]">点邀请链接直达房间，支持刷新重连</p>
                </div>
              </div>

              <div className="mt-3.5 space-y-3">
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => {
                    onClickSound();
                    onCreateRoom(
                      playerName,
                      { maxPlayers: 5, haopaiAsWanjian, aiSpeed },
                      false,
                      false
                    );
                  }}
                  className="ali-btn-gold flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-black"
                >
                  <PlusCircle className="h-4 w-4 shrink-0" />
                  <span>创建联机房间（2–10人）</span>
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#d79c3a]/50" />
                  <span className="mx-3 shrink-0 text-[11px] font-bold text-[#8a6541]">或输入房间号加入</span>
                  <div className="flex-grow border-t border-[#d79c3a]/50" />
                </div>

                {/* Stacked cleanly on narrow mobile so Join button is 100% visible & easy to tap! */}
                <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="输入 6 位房间号"
                    className="w-full min-w-0 sm:flex-1 rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] px-3 py-2.5 text-center text-sm font-black tracking-widest text-[#3a2618] uppercase outline-none focus:border-[#2d826e] box-border"
                  />
                  <button
                    type="button"
                    disabled={!connected || !joinCode.trim()}
                    onClick={() => {
                      onClickSound();
                      onJoinRoom(joinCode, playerName);
                    }}
                    className="flex w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#a8e0d0] bg-gradient-to-b from-[#399982] to-[#236b59] px-5 py-2.5 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-45"
                  >
                    <DoorOpen className="h-4 w-4 shrink-0" />
                    加入房间
                  </button>
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-[#856241]">
              手机竖屏 &amp; 电脑横屏自适应 · 刷新页面自动重连回原房间
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
