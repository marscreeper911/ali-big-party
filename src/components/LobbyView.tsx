import { motion } from 'framer-motion';
import {
  BookMarked,
  BookOpen,
  Bot,
  Dices,
  DoorOpen,
  Eye,
  GraduationCap,
  PlusCircle,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { CARD_BACKS, RULEBOOK_PAGES } from '../../shared/cards';
import { APP_VERSION } from '../../shared/changelog';
import { pickRandomFunName } from '../../shared/names';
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
  onJoinRoom: (roomCode: string, name: string, asSpectator?: boolean) => void;
  onOpenRulebook: () => void;
  onOpenCodex: () => void;
  onOpenTutorial: () => void;
  onOpenChangelog: () => void;
  onClickSound: () => void;
}

const FIREFLIES = [
  { left: '8%', top: '22%', size: 6, delay: 0, dur: 5.5 },
  { left: '16%', top: '76%', size: 4, delay: 1.2, dur: 6.8 },
  { left: '28%', top: '12%', size: 5, delay: 2.1, dur: 7.2 },
  { left: '72%', top: '15%', size: 6, delay: 0.7, dur: 6.1 },
  { left: '86%', top: '34%', size: 5, delay: 1.8, dur: 5.8 },
  { left: '91%', top: '70%', size: 7, delay: 0.4, dur: 7.5 },
  { left: '64%', top: '86%', size: 4, delay: 2.5, dur: 6.4 },
  { left: '42%', top: '90%', size: 5, delay: 1.1, dur: 6.9 },
];

export function LobbyView({
  connected,
  initialRoomCode = '',
  errorMsg,
  onCreateRoom,
  onJoinRoom,
  onOpenRulebook,
  onOpenCodex,
  onOpenTutorial,
  onOpenChangelog,
  onClickSound,
}: LobbyViewProps) {
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('ali_player_name')?.trim();
      if (saved) return saved;
      const fresh = pickRandomFunName();
      localStorage.setItem('ali_player_name', fresh);
      return fresh;
    } catch {
      return pickRandomFunName();
    }
  });
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [soloPlayers, setSoloPlayers] = useState(5);
  const [aiSpeed, setAiSpeed] = useState<RoomSettings['aiSpeed']>('normal');
  const [aiDifficulty, setAiDifficulty] = useState<RoomSettings['aiDifficulty']>('normal');
  const [haopaiAsWanjian, setHaopaiAsWanjian] = useState(false);

  const saveName = (n: string) => {
    setPlayerName(n);
    try {
      localStorage.setItem('ali_player_name', n);
    } catch {}
  };

  return (
    <div className="ali-table-bg relative flex min-h-dvh w-full max-w-full flex-col items-center justify-start sm:justify-center overflow-hidden px-3 pt-14 pb-12 sm:px-6 sm:py-10 box-border">
      {/* ==================== STORYBOOK AMBIENT ART LAYER ==================== */}
      {/* Slow rotating ornate golden Roman-clock mandala (faithful to official game card back!) */}
      <motion.svg
        viewBox="0 0 600 600"
        animate={{ rotate: 360 }}
        transition={{ duration: 150, repeat: Infinity, ease: 'linear' }}
        className="pointer-events-none absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 opacity-[0.11] xl:h-[980px] xl:w-[980px] 2xl:h-[1120px] 2xl:w-[1120px]"
      >
        <defs>
          <radialGradient id="aliClockGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffe89c" stopOpacity="0.35" />
            <stop offset="65%" stopColor="#f5c451" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#f5c451" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="300" cy="300" r="290" fill="url(#aliClockGlow)" />
        {/* Outer double fluted sunburst border */}
        <circle cx="300" cy="300" r="286" fill="none" stroke="#f7cf73" strokeWidth="2.5" />
        <circle cx="300" cy="300" r="276" fill="none" stroke="#f7cf73" strokeWidth="1.2" />
        <circle cx="300" cy="300" r="250" fill="none" stroke="#f7cf73" strokeWidth="2.2" />
        <circle cx="300" cy="300" r="244" fill="none" stroke="#f7cf73" strokeWidth="1" strokeDasharray="3 3" />
        {/* 72 radial sunburst flutes between r=250 and r=276 */}
        {Array.from({ length: 72 }).map((_, i) => (
          <line
            key={`flute-${i}`}
            x1="300"
            y1="24"
            x2="300"
            y2="50"
            stroke="#f7cf73"
            strokeWidth={i % 6 === 0 ? '2' : '1'}
            opacity={i % 6 === 0 ? 0.95 : 0.6}
            transform={`rotate(${i * 5} 300 300)`}
          />
        ))}
        {/* 12 Circular Medallions with Roman Numerals (XII - XI) + Spandrel 5-Point Stars */}
        {(['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] as const).map(
          (roman, i) => {
            const angle = i * 30;
            const starAngle = angle + 15;
            return (
              <g key={roman}>
                <g transform={`rotate(${angle} 300 300)`}>
                  <circle cx="300" cy="108" r="36" fill="none" stroke="#f7cf73" strokeWidth="2" />
                  <circle cx="300" cy="108" r="31" fill="none" stroke="#f7cf73" strokeWidth="0.9" strokeDasharray="3 2" />
                  <text
                    x="300"
                    y="118"
                    textAnchor="middle"
                    fill="#ffe394"
                    fontSize="26"
                    fontFamily="Georgia, 'Times New Roman', serif"
                    fontWeight="700"
                    letterSpacing="1"
                  >
                    {roman}
                  </text>
                </g>
                {/* 5-point star & diamond dot between medallions (exact card-back detail!) */}
                <g transform={`rotate(${starAngle} 300 300)`}>
                  <polygon
                    points="300,58 302.8,64.2 309.5,64.8 304.4,69.2 306,75.8 300,72.2 294,75.8 295.6,69.2 290.5,64.8 297.2,64.2"
                    fill="#ffe394"
                    opacity="0.85"
                  />
                  <polygon points="300,145 304,151 300,157 296,151" fill="#f7cf73" opacity="0.7" />
                </g>
              </g>
            );
          }
        )}
        {/* Inner ornate compass rings & sunburst petals */}
        <circle cx="300" cy="300" r="144" fill="none" stroke="#f7cf73" strokeWidth="2.2" />
        <circle cx="300" cy="300" r="134" fill="none" stroke="#f7cf73" strokeWidth="1.2" strokeDasharray="5 4" />
        <circle cx="300" cy="300" r="98" fill="none" stroke="#f7cf73" strokeWidth="1.8" />
        <circle cx="300" cy="300" r="88" fill="none" stroke="#f7cf73" strokeWidth="1" />
        {Array.from({ length: 24 }).map((_, i) => (
          <path
            key={`petal-${i}`}
            d="M 300 166 L 306 202 L 300 212 L 294 202 Z"
            fill="none"
            stroke="#f7cf73"
            strokeWidth="1.1"
            opacity="0.75"
            transform={`rotate(${i * 15} 300 300)`}
          />
        ))}
        {/* Central Dream City Clock Rosette & Hands */}
        <circle cx="300" cy="300" r="46" fill="none" stroke="#f7cf73" strokeWidth="1.6" strokeDasharray="4 3" />
        <path d="M 300 300 L 300 232" stroke="#ffe599" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M 300 300 L 348 326" stroke="#ffe599" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="300" cy="300" r="9" fill="#ffe599" />
        <circle cx="300" cy="300" r="4" fill="#3c2417" />
      </motion.svg>

      {/* Warm drifting storybook fireflies / starlight motes */}
      {FIREFLIES.map((f, idx) => (
        <motion.span
          key={idx}
          animate={{
            y: [-14, 14, -14],
            opacity: [0.18, 0.72, 0.18],
            scale: [0.85, 1.25, 0.85],
          }}
          transition={{ duration: f.dur, delay: f.delay, repeat: Infinity, ease: 'easeInOut' }}
          style={{ left: f.left, top: f.top, width: f.size, height: f.size }}
          className="pointer-events-none absolute rounded-full bg-[#ffe596] shadow-[0_0_12px_#f7cf60]"
        />
      ))}

      {/* Four-corner floating storybook card showcase on desktop / 2K screens */}
      <motion.img
        src={CARD_BACKS.game}
        alt=""
        animate={{ y: [-10, 10, -10], rotate: [-15, -10, -15] }}
        transition={{ duration: 7.2, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute left-4 top-12 hidden w-36 xl:w-44 2xl:w-52 rounded-2xl opacity-30 shadow-2xl lg:block"
      />
      <motion.img
        src="/assets/processed/cards/characters/char_yuyanzhilong.webp"
        alt=""
        animate={{ y: [10, -12, 10], rotate: [11, 15, 11] }}
        transition={{ duration: 8.6, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute right-6 top-16 hidden w-32 xl:w-40 2xl:w-48 rounded-2xl opacity-25 shadow-2xl lg:block"
      />
      <motion.img
        src="/assets/processed/cards/game/skill_lansemengxiang.webp"
        alt=""
        animate={{ y: [8, -10, 8], rotate: [-8, -13, -8] }}
        transition={{ duration: 7.8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute left-8 bottom-10 hidden w-32 xl:w-40 2xl:w-48 rounded-2xl opacity-25 shadow-2xl xl:block"
      />
      <motion.img
        src={CARD_BACKS.character}
        alt=""
        animate={{ y: [12, -10, 12], rotate: [12, 17, 12] }}
        transition={{ duration: 8.1, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute right-5 bottom-10 hidden w-36 xl:w-44 2xl:w-52 rounded-2xl opacity-30 shadow-2xl lg:block"
      />

      {/* ==================== MAIN FOREGROUND CONTENT (Scales cleanly up to 2K/4K!) ==================== */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-4xl xl:max-w-5xl 2xl:max-w-6xl min-w-0"
      >
        {/* Hero Banner */}
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-2 flex items-center justify-center gap-3.5 max-w-full">
            <motion.img
              src={RULEBOOK_PAGES[0]?.image}
              alt="阿狸大聚会封面"
              whileHover={{ rotate: -4, scale: 1.06 }}
              className="h-16 w-12 sm:h-24 sm:w-20 xl:h-28 xl:w-22 shrink-0 rounded-xl border-2 border-[#f7cf73] object-cover shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
            />
            <div className="min-w-0 text-left">
              <div className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#f5cc68]/60 bg-[#4b2714]/80 px-2.5 py-0.5 text-[11px] xl:text-xs font-bold text-[#fbe09b]">
                <Sparkles className="h-3 w-3 shrink-0 text-[#f7cf60]" />
                <span className="truncate">全套 162 张实体卡牌数字化 · 含观战席</span>
              </div>
              <h1 className="font-storybook mt-1 text-3xl sm:text-5xl xl:text-6xl tracking-wide text-[#fff4d6] drop-shadow-[0_4px_12px_rgba(140,32,18,0.85)]">
                阿狸大聚会
              </h1>
              <p className="text-[11px] sm:text-sm xl:text-base font-medium tracking-wider text-[#f3cf87]/90">
                ALI&apos;S PARTY · 多人实时联机 &amp; 人机对战
              </p>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs xl:text-sm text-[#f3dca8]/85">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>{connected ? '梦之城联机大厅已就绪' : '正在连接梦之城服务器...'}</span>
            <button
              type="button"
              onClick={() => {
                onClickSound();
                onOpenChangelog();
              }}
              title="点击查看游戏更新日志"
              className="rounded-full border border-[#f5cc68]/50 bg-[#3d2112]/85 px-2.5 py-0.5 text-[11px] font-black text-[#ffe49e] transition hover:border-[#ffe27a] hover:bg-[#572f19]"
            >
              {APP_VERSION} · 更新日志
            </button>
          </div>
        </div>

        {/* Nickname + Rulebook + Card Codex + Beginner Tutorial Strip */}
        <div className="ali-parchment mb-4 flex w-full min-w-0 flex-col gap-3 rounded-2xl p-3.5 sm:p-4 xl:p-5 box-border">
          <div className="flex w-full min-w-0 flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex w-full min-w-0 flex-1 items-center gap-2">
              <label className="shrink-0 text-xs sm:text-sm xl:text-base font-bold text-[#5a3518]">
                你的昵称
              </label>
              <input
                type="text"
                maxLength={14}
                value={playerName}
                onChange={(e) => saveName(e.target.value)}
                placeholder="输入昵称..."
                className="min-w-0 flex-1 rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] px-3 py-2 text-sm xl:text-base font-bold text-[#3a2618] outline-none transition focus:border-[#cc3628]"
              />
              <button
                type="button"
                title="随机换一个有趣昵称"
                onClick={() => {
                  onClickSound();
                  saveName(pickRandomFunName(playerName));
                }}
                className="flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#d8a449] bg-[#fff7e2] px-2.5 py-2 text-xs font-black text-[#5a3518] shadow-xs transition hover:bg-[#f4ddb0]"
              >
                <Dices className="h-4 w-4 text-[#cc3628]" />
                <span className="hidden sm:inline">随机</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 lg:flex lg:shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClickSound();
                  onOpenRulebook();
                }}
                className="ali-btn-gold flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 sm:px-3.5 text-xs sm:text-sm font-black"
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span>玩法手册</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClickSound();
                  onOpenCodex();
                }}
                className="ali-btn-gold flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 sm:px-3.5 text-xs sm:text-sm font-black"
              >
                <BookMarked className="h-4 w-4 shrink-0" />
                <span>全牌卡片册</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClickSound();
                  onOpenTutorial();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#a8e0d0] bg-gradient-to-b from-[#399982] to-[#236b59] px-2.5 py-2 sm:px-3.5 text-xs sm:text-sm font-black text-white shadow-md transition hover:brightness-105"
              >
                <GraduationCap className="h-4 w-4 shrink-0" />
                <span>新手教程</span>
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-400 bg-rose-950/85 px-3.5 py-2.5 text-center text-xs sm:text-sm font-bold text-rose-100 shadow-lg break-words">
            {errorMsg}
          </div>
        )}

        {/* Two Mode Cards */}
        <div className="grid w-full min-w-0 grid-cols-1 gap-4 xl:gap-6 md:grid-cols-2">
          {/* Card 1: Solo vs AI */}
          <div className="ali-parchment flex w-full min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 xl:p-6 box-border">
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2.5">
                <div className="flex h-10 w-10 xl:h-12 xl:w-12 shrink-0 items-center justify-center rounded-xl bg-[#d94235] text-white shadow">
                  <Bot className="h-5 w-5 xl:h-6 xl:w-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-storybook text-xl sm:text-2xl xl:text-3xl text-[#4a2612]">
                    单人人机对战
                  </h2>
                  <p className="text-xs xl:text-sm text-[#7c5938]">公平无透视 AI 陪练，秒开一局</p>
                </div>
              </div>

              <div className="mt-3.5 space-y-3">
                <div>
                  <div className="mb-1.5 text-xs xl:text-sm font-bold text-[#614024]">选择对局人数</div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[2, 4, 5, 6, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          onClickSound();
                          setSoloPlayers(n);
                        }}
                        className={`rounded-lg py-1.5 xl:py-2 text-xs xl:text-sm font-bold transition ${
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

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-xs xl:text-sm font-bold text-[#614024]">AI 出牌节奏</div>
                    <div className="grid grid-cols-3 gap-1">
                      {([
                        ['relaxed', '慢速'],
                        ['normal', '舒适'],
                        ['fast', '快速'],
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

                  <div>
                    <div className="mb-1.5 text-xs xl:text-sm font-bold text-[#614024]">AI 策略难度</div>
                    <div className="grid grid-cols-3 gap-1">
                      {([
                        ['easy', '萌新'],
                        ['normal', '进阶'],
                        ['hard', '大师'],
                      ] as const).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            onClickSound();
                            setAiDifficulty(val);
                          }}
                          className={`rounded-lg py-1.5 text-xs font-bold transition ${
                            aiDifficulty === val
                              ? 'bg-[#b85a1c] text-white shadow'
                              : 'border border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f6e3ba]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#d79c3a]/55 bg-[#fffaf0] px-3 py-2 text-xs xl:text-sm">
                  <span className="min-w-0 font-bold text-[#5a3518]">
                    「好牌 ♥A」改为经典万箭齐发
                    <span className="block font-normal text-[11px] xl:text-xs text-[#856241]">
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
                  { maxPlayers: soloPlayers, haopaiAsWanjian, aiSpeed, aiDifficulty },
                  true,
                  true
                );
              }}
              className="ali-btn-primary mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3 xl:py-3.5 text-sm sm:text-base xl:text-lg font-black"
            >
              <Bot className="h-5 w-5 shrink-0" />
              立即开始 {soloPlayers} 人人机对局
            </button>
          </div>

          {/* Card 2: Multiplayer Online + Spectator Join */}
          <div className="ali-parchment flex w-full min-w-0 flex-col justify-between rounded-2xl p-4 sm:p-5 xl:p-6 box-border">
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-2.5">
                <div className="flex h-10 w-10 xl:h-12 xl:w-12 shrink-0 items-center justify-center rounded-xl bg-[#2d826e] text-white shadow">
                  <Users className="h-5 w-5 xl:h-6 xl:w-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-storybook text-xl sm:text-2xl xl:text-3xl text-[#4a2612]">
                    好友实时联机
                  </h2>
                  <p className="text-xs xl:text-sm text-[#7c5938]">
                    点邀请链接直达房间，支持观战席与刷新重连
                  </p>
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
                      { maxPlayers: 5, haopaiAsWanjian, aiSpeed, aiDifficulty },
                      false,
                      false
                    );
                  }}
                  className="ali-btn-gold flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 xl:py-3 text-sm xl:text-base font-black"
                >
                  <PlusCircle className="h-4 w-4 shrink-0" />
                  <span>创建联机房间（2–10人）</span>
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#d79c3a]/50" />
                  <span className="mx-3 shrink-0 text-[11px] xl:text-xs font-bold text-[#8a6541]">
                    或输入房间号加入 / 观战
                  </span>
                  <div className="flex-grow border-t border-[#d79c3a]/50" />
                </div>

                <div className="flex w-full min-w-0 flex-col gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="输入 6 位房间号"
                    className="w-full min-w-0 rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] px-3 py-2.5 text-center text-sm xl:text-base font-black tracking-widest text-[#3a2618] uppercase outline-none focus:border-[#2d826e] box-border"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!connected || !joinCode.trim()}
                      onClick={() => {
                        onClickSound();
                        onJoinRoom(joinCode, playerName, false);
                      }}
                      className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#a8e0d0] bg-gradient-to-b from-[#399982] to-[#236b59] px-3 py-2.5 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-45"
                    >
                      <DoorOpen className="h-4 w-4 shrink-0" />
                      入座游玩
                    </button>
                    <button
                      type="button"
                      disabled={!connected || !joinCode.trim()}
                      onClick={() => {
                        onClickSound();
                        onJoinRoom(joinCode, playerName, true);
                      }}
                      className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#d79c3a] bg-[#fff7e2] px-3 py-2.5 text-sm font-black text-[#5a3518] shadow-xs transition hover:bg-[#f6e1b2] disabled:opacity-45"
                    >
                      <Eye className="h-4 w-4 shrink-0" />
                      进入观战
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-[11px] xl:text-xs leading-relaxed text-[#856241]">
              开局后好友点链接也可自动进入观战席 · 多房间并行互不干扰
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
