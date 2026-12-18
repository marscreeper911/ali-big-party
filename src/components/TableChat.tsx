import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, ChatPropType } from '../../shared/types';

export const QUICK_PHRASES: string[] = [
  '快点儿吧，花儿都谢了！⏰',
  '手下留情，我是好人！🙏',
  '别打我，快去打阿狸/巫师啊！😱',
  '精彩操作，给你点赞！👏',
  '救命！谁有「球！」救救我！🆘',
  '哈哈哈哈我就静静看戏 🍿',
  '魔法管够，有本事放马过来！✨',
  '这波稳了，梦之城必胜！🦊',
];

export const CHAT_PROPS: Array<{
  type: ChatPropType;
  emoji: string;
  label: string;
  splash: string;
  color: string;
  verb: string;
}> = [
  {
    type: 'egg',
    emoji: '🥚',
    label: '丢鸡蛋',
    splash: '🍳',
    color: 'from-amber-200 to-yellow-400 text-amber-950',
    verb: '丢了一颗鸡蛋！',
  },
  {
    type: 'tomato',
    emoji: '🍅',
    label: '砸番茄',
    splash: '💥',
    color: 'from-rose-400 to-red-600 text-white',
    verb: '砸了一颗红番茄！',
  },
  {
    type: 'flower',
    emoji: '🌸',
    label: '送鲜花',
    splash: '✨',
    color: 'from-pink-300 to-rose-400 text-rose-950',
    verb: '送了一束梦之城鲜花！',
  },
  {
    type: 'hurry',
    emoji: '⏰',
    label: '催出牌',
    splash: '🔔',
    color: 'from-sky-300 to-indigo-500 text-white',
    verb: '摇响闹钟催快出牌！',
  },
];

interface ChatTarget {
  playerId: string;
  name: string;
}

interface TableChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  viewerId: string;
  targets: ChatTarget[];
  onClose: () => void;
  onSend: (payload: {
    kind: 'text' | 'quick' | 'throw';
    text: string;
    targetId?: string;
    propType?: ChatPropType;
  }) => void;
  onSound?: () => void;
}

export function TableChatDrawer({
  open,
  messages,
  viewerId,
  targets,
  onClose,
  onSend,
  onSound,
}: TableChatDrawerProps) {
  const [tab, setTab] = useState<'chat' | 'quick' | 'throw'>('chat');
  const [draft, setDraft] = useState('');
  const [targetId, setTargetId] = useState<string>('');
  const listRef = useRef<HTMLDivElement>(null);

  const otherTargets = targets.filter((t) => t.playerId !== viewerId);
  const effectiveTargetId =
    otherTargets.some((t) => t.playerId === targetId) ? targetId : otherTargets[0]?.playerId ?? '';

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages.length]);

  const submitText = () => {
    const clean = draft.trim();
    if (!clean) return;
    onSound?.();
    onSend({ kind: 'text', text: clean });
    setDraft('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 320, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 320, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 26 }}
          className="fixed right-2 top-14 bottom-4 z-40 flex w-[calc(100vw-1rem)] max-w-sm flex-col rounded-2xl border-2 border-[#d79c3a] bg-[#2a170d]/96 p-3 text-[#fff4dc] shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <div className="mb-2 flex items-center justify-between border-b border-[#d79c3a]/40 pb-2">
            <span className="font-storybook flex items-center gap-1.5 text-base text-[#f7cf73]">
              <MessageCircle className="h-4 w-4 text-[#ffd45c]" />
              梦之城公屏聊天 &amp; 互动
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-[#e8c68b] hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="mb-2 grid grid-cols-3 gap-1 rounded-xl bg-[#1c0f08] p-1 text-[11px] font-black">
            {(
              [
                ['chat', '💬 聊天'],
                ['quick', '⚡ 快捷语'],
                ['throw', '🥚 丢道具'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  onSound?.();
                  setTab(k);
                }}
                className={`rounded-lg py-1 transition ${
                  tab === k ? 'bg-[#cc3628] text-white shadow' : 'text-[#d9bc89] hover:bg-white/5'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Message Feed */}
          <div
            ref={listRef}
            className="ali-scroll flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs"
          >
            {messages.length === 0 ? (
              <div className="py-10 text-center text-[11px] text-[#b99666]">
                公屏还很安静，发句话搞搞气氛，或者给好友丢颗鸡蛋吧！🥚
              </div>
            ) : (
              messages.map((m) => {
                const isMe = m.senderId === viewerId;
                const prop = m.propType ? CHAT_PROPS.find((p) => p.type === m.propType) : null;
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl px-2.5 py-1.5 leading-relaxed ${
                      m.kind === 'throw'
                        ? 'border border-[#f5cc68]/50 bg-[#472512]/90 text-[#ffe8a6]'
                        : isMe
                        ? 'bg-[#5a2914]/90 text-[#fff5da]'
                        : 'bg-[#382113]/90 text-[#f3dfb8]'
                    }`}
                  >
                    <span className="font-black text-[#f7cf73]">
                      {m.senderName}
                      {isMe ? '(我)' : ''}
                    </span>
                    {m.kind === 'throw' && prop ? (
                      <span className="ml-1">
                        {prop.emoji} 对 <strong className="text-[#ffd45c]">{m.targetName ?? '全场'}</strong> {prop.verb}
                      </span>
                    ) : (
                      <span className="ml-1.5 break-words">{m.text}</span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Interactive Tray */}
          <div className="mt-2 border-t border-[#d79c3a]/35 pt-2">
            {tab === 'chat' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={80}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitText();
                  }}
                  placeholder="发句话聊聊或搞搞心态..."
                  className="min-w-0 flex-1 rounded-xl border border-[#d79c3a]/70 bg-[#1d1008] px-3 py-1.5 text-xs text-[#fff4dc] placeholder:text-[#9c7b52] outline-none focus:border-[#ffd45c]"
                />
                <button
                  type="button"
                  onClick={submitText}
                  disabled={!draft.trim()}
                  className="ali-btn-gold flex h-8 w-8 shrink-0 items-center justify-center rounded-xl disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {tab === 'quick' && (
              <div className="ali-scroll grid max-h-40 grid-cols-1 gap-1 overflow-y-auto pr-0.5">
                {QUICK_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      onSound?.();
                      onSend({ kind: 'quick', text: phrase });
                    }}
                    className="rounded-lg border border-[#d79c3a]/40 bg-[#3c2213] px-2.5 py-1.5 text-left text-[11px] font-bold text-[#ffe9b5] transition hover:border-[#ffd45c] hover:bg-[#532e18]"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            )}

            {tab === 'throw' && (
              <div className="space-y-2">
                {otherTargets.length === 0 ? (
                  <div className="text-center text-[11px] text-[#b99666]">当前没有可选互动目标</div>
                ) : (
                  <>
                    <div>
                      <div className="mb-1.5 text-[11px] font-bold text-[#e5c792]">选择互动目标：</div>
                      <div className="no-scrollbar flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
                        {otherTargets.map((t) => {
                          const active = t.playerId === effectiveTargetId;
                          return (
                            <button
                              key={t.playerId}
                              type="button"
                              onClick={() => {
                                onSound?.();
                                setTargetId(t.playerId);
                              }}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-black transition ${
                                active
                                  ? 'border-[#ffe27a] bg-[#cc3628] text-white shadow-md ring-1 ring-[#ffe27a]/80'
                                  : 'border-[#d79c3a]/60 bg-[#3a2113] text-[#f5dfb3] hover:border-[#f5cc68] hover:bg-[#522e19]'
                              }`}
                            >
                              {active ? '🎯 ' : ''}
                              {t.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CHAT_PROPS.map((prop) => (
                        <button
                          key={prop.type}
                          type="button"
                          onClick={() => {
                            const tgt = otherTargets.find((t) => t.playerId === effectiveTargetId);
                            if (!tgt) return;
                            onSound?.();
                            onSend({
                              kind: 'throw',
                              text: prop.verb,
                              targetId: tgt.playerId,
                              propType: prop.type,
                            });
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-[#f5cc68]/60 bg-[#462614] py-2 text-xs font-black text-[#fff3cf] transition hover:scale-[1.02] hover:bg-[#5f341b]"
                        >
                          <span className="text-base">{prop.emoji}</span>
                          <span>{prop.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

interface ActivePropFlight {
  msg: ChatMessage;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  xs: number[];
  ys: number[];
  spinDir: number;
}

function getVisiblePlayerCenter(playerId?: string): { x: number; y: number } | null {
  if (!playerId || typeof document === 'undefined') return null;
  const nodes = document.querySelectorAll<HTMLElement>(`[data-player-id="${CSS.escape(playerId)}"]`);
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return null;
}

function buildFlightTrajectory(msg: ChatMessage): ActivePropFlight {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const start = getVisiblePlayerCenter(msg.senderId) ?? { x: vw * 0.5, y: vh * 0.84 };
  const end = getVisiblePlayerCenter(msg.targetId) ?? { x: vw * 0.5, y: vh * 0.3 };

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  const arcLift = Math.min(180, Math.max(70, dist * 0.3));
  const cx = (start.x + end.x) / 2;
  const cy = Math.max(54, Math.min(start.y, end.y) - arcLift);

  // Sample 13 points along exact quadratic Bezier curve for silky smooth physics motion
  const steps = 12;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    xs.push(inv * inv * start.x + 2 * inv * t * cx + t * t * end.x);
    ys.push(inv * inv * start.y + 2 * inv * t * cy + t * t * end.y);
  }

  return {
    msg,
    sx: start.x,
    sy: start.y,
    cx,
    cy,
    ex: end.x,
    ey: end.y,
    xs,
    ys,
    spinDir: dx >= 0 ? 1 : -1,
  };
}

const IMPACT_BURST_VECTORS = [
  { angle: -155, dist: 56, size: 8 },
  { angle: -115, dist: 64, size: 6 },
  { angle: -70, dist: 58, size: 9 },
  { angle: -25, dist: 62, size: 7 },
  { angle: 20, dist: 52, size: 8 },
  { angle: 65, dist: 60, size: 6 },
  { angle: 120, dist: 55, size: 7 },
  { angle: 160, dist: 48, size: 6 },
];

/** Bespoke coordinate-targeted parabolic throw animation + multi-particle impact VFX */
function PropFlightVfx({ flight }: { flight: ActivePropFlight }) {
  const prop = CHAT_PROPS.find((p) => p.type === flight.msg.propType);
  if (!prop) return null;

  const flightSec = 0.62;
  const trailColor =
    prop.type === 'egg'
      ? '#fde047'
      : prop.type === 'tomato'
      ? '#fb7185'
      : prop.type === 'flower'
      ? '#f9a8d4'
      : '#7dd3fc';

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {/* 1. Graceful SVG Glowing Parabolic Arc Trail */}
      <svg className="fixed inset-0 h-full w-full overflow-visible">
        <motion.path
          d={`M ${flight.sx} ${flight.sy} Q ${flight.cx} ${flight.cy} ${flight.ex} ${flight.ey}`}
          fill="none"
          stroke={trailColor}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="6 10"
          initial={{ pathLength: 0, opacity: 0.85 }}
          animate={{ pathLength: [0, 1], opacity: [0.85, 0.55, 0] }}
          transition={{ duration: flightSec + 0.35, ease: 'easeOut' }}
        />
      </svg>

      {/* 2. Spinning Projectile flying along exact Bezier waypoints */}
      <motion.div
        initial={{
          x: flight.sx,
          y: flight.sy,
          scale: 0.65,
          opacity: 0,
          rotate: 0,
        }}
        animate={{
          x: flight.xs,
          y: flight.ys,
          scale: [0.7, 1.32, 1.12, 0.9],
          opacity: [0.3, 1, 1, 0],
          rotate: flight.spinDir * (prop.type === 'hurry' ? 360 : 540),
        }}
        transition={{
          duration: flightSec,
          ease: [0.22, 0.82, 0.36, 1],
        }}
        className="fixed left-0 top-0 -ml-6 -mt-6 flex h-12 w-12 items-center justify-center text-4xl drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
      >
        {prop.emoji}
      </motion.div>

      {/* 3. Bespoke Target Impact VFX anchored precisely at Target Seat (ex, ey) */}
      <div
        style={{ left: flight.ex, top: flight.ey }}
        className="fixed -translate-x-1/2 -translate-y-1/2"
      >
        {/* EGG SPLAT: Organic egg-white + golden yolk + radial yolk droplets */}
        {prop.type === 'egg' && (
          <>
            <motion.svg
              viewBox="0 0 120 120"
              initial={{ scale: 0.2, opacity: 0, rotate: -15 }}
              animate={{ scale: [0.2, 1.18, 1.05], opacity: [0, 1, 1, 0], y: [0, 0, 10] }}
              transition={{ delay: flightSec - 0.05, duration: 0.95, times: [0, 0.18, 0.72, 1] }}
              className="h-28 w-28 drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
            >
              <path
                d="M60,14 C74,10 88,20 96,34 C106,46 108,68 94,82 C82,94 74,106 58,104 C40,102 22,94 18,76 C14,60 20,44 30,30 C40,18 48,18 60,14 Z"
                fill="#fffbeb"
                fillOpacity="0.93"
                stroke="#fde68a"
                strokeWidth="2.5"
              />
              <circle cx="60" cy="58" r="21" fill="#f59e0b" />
              <circle cx="54" cy="51" r="6" fill="#fef3c7" opacity="0.85" />
            </motion.svg>
            {IMPACT_BURST_VECTORS.map((v, i) => {
              const rad = (v.angle * Math.PI) / 180;
              return (
                <motion.span
                  key={i}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                  animate={{
                    x: Math.cos(rad) * v.dist,
                    y: Math.sin(rad) * v.dist + 12,
                    scale: [0, 1.2, 0.4],
                    opacity: [0, 1, 0],
                  }}
                  transition={{ delay: flightSec - 0.04, duration: 0.62, ease: 'easeOut' }}
                  style={{ width: v.size, height: v.size }}
                  className="absolute left-1/2 top-1/2 -ml-1 -mt-1 rounded-full bg-[#fbbf24] shadow"
                />
              );
            })}
          </>
        )}

        {/* TOMATO SPLAT: Crimson starburst juice splat + radial red drops */}
        {prop.type === 'tomato' && (
          <>
            <motion.svg
              viewBox="0 0 120 120"
              initial={{ scale: 0.2, opacity: 0, rotate: 12 }}
              animate={{ scale: [0.2, 1.22, 1.08], opacity: [0, 0.96, 0.92, 0], y: [0, 0, 12] }}
              transition={{ delay: flightSec - 0.05, duration: 0.95, times: [0, 0.16, 0.72, 1] }}
              className="h-28 w-28 drop-shadow-[0_4px_12px_rgba(127,29,29,0.5)]"
            >
              <path
                d="M60,10 L70,32 L96,20 L84,46 L110,58 L84,70 L98,94 L70,84 L60,110 L48,84 L22,96 L36,70 L10,58 L36,46 L24,22 L50,32 Z"
                fill="#ef4444"
                fillOpacity="0.92"
              />
              <circle cx="52" cy="52" r="7" fill="#fca5a5" opacity="0.65" />
              <circle cx="70" cy="66" r="4" fill="#fef08a" opacity="0.8" />
            </motion.svg>
            {IMPACT_BURST_VECTORS.map((v, i) => {
              const rad = (v.angle * Math.PI) / 180;
              return (
                <motion.span
                  key={i}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                  animate={{
                    x: Math.cos(rad) * (v.dist + 10),
                    y: Math.sin(rad) * (v.dist + 10) + 14,
                    scale: [0, 1.25, 0.3],
                    opacity: [0, 1, 0],
                  }}
                  transition={{ delay: flightSec - 0.04, duration: 0.65, ease: 'easeOut' }}
                  style={{ width: v.size + 1, height: v.size + 1 }}
                  className="absolute left-1/2 top-1/2 -ml-1 -mt-1 rounded-full bg-rose-500 shadow"
                />
              );
            })}
          </>
        )}

        {/* FLOWER BLOSSOM: Soft pink halo + fluttering sakura petals */}
        {prop.type === 'flower' && (
          <>
            <motion.div
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: [0.3, 1.55], opacity: [0, 0.85, 0] }}
              transition={{ delay: flightSec - 0.04, duration: 0.85, ease: 'easeOut' }}
              className="h-24 w-24 rounded-full border-4 border-pink-300/90 bg-pink-200/20 shadow-[0_0_24px_rgba(244,114,182,0.7)]"
            />
            {IMPACT_BURST_VECTORS.map((v, i) => {
              const rad = (v.angle * Math.PI) / 180;
              return (
                <motion.span
                  key={i}
                  initial={{ x: 0, y: 0, scale: 0.3, opacity: 0, rotate: 0 }}
                  animate={{
                    x: Math.cos(rad) * (v.dist + 14),
                    y: Math.sin(rad) * (v.dist + 8) - 18,
                    scale: [0.4, 1.15, 0.7],
                    opacity: [0, 1, 0],
                    rotate: i % 2 === 0 ? 180 : -180,
                  }}
                  transition={{ delay: flightSec - 0.04 + i * 0.025, duration: 0.95, ease: 'easeOut' }}
                  className="absolute left-1/2 top-1/2 -ml-2 -mt-2 text-lg"
                >
                  {i % 3 === 0 ? '✨' : '🌸'}
                </motion.span>
              );
            })}
          </>
        )}

        {/* HURRY ALARM: Expanding soundwave rings + vibrating clock + cute bubble */}
        {prop.type === 'hurry' && (
          <>
            {[0, 0.16].map((d, idx) => (
              <motion.div
                key={idx}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: [0.4, 1.75], opacity: [0, 0.9, 0] }}
                transition={{ delay: flightSec - 0.04 + d, duration: 0.75, ease: 'easeOut' }}
                className="absolute left-1/2 top-1/2 -ml-10 -mt-10 h-20 w-20 rounded-full border-[3px] border-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.65)]"
              />
            ))}
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{
                scale: [0, 1.3, 1.15, 1.15, 0],
                rotate: [0, -18, 18, -14, 14, 0],
                opacity: [0, 1, 1, 1, 0],
              }}
              transition={{ delay: flightSec - 0.04, duration: 0.9 }}
              className="flex flex-col items-center"
            >
              <span className="text-4xl drop-shadow-lg">⏰</span>
              <span className="mt-0.5 whitespace-nowrap rounded-full border border-sky-200 bg-sky-900/95 px-2.5 py-0.5 text-[11px] font-black text-white shadow-lg">
                快出牌呀！
              </span>
            </motion.div>
          </>
        )}

        {/* Subtle sender -> target badge fading out cleanly above impact */}
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.85 }}
          animate={{ opacity: [0, 1, 1, 0], y: [-14, -34, -44], scale: 1 }}
          transition={{ delay: flightSec - 0.04, duration: 0.95 }}
          className={`absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r px-2.5 py-0.5 text-[10px] font-black shadow-md ${prop.color}`}
        >
          {flight.msg.senderName} {prop.emoji} {prop.label}
        </motion.div>
      </div>
    </div>
  );
}

/** Lightweight, non-intrusive floating chat toast + coordinate-targeted parabolic prop effects */
export function TableChatEffects({
  messages,
  onPropImpact,
}: {
  messages: ChatMessage[];
  onPropImpact?: (propType: ChatPropType) => void;
}) {
  const [recentToasts, setRecentToasts] = useState<ChatMessage[]>([]);
  const [flights, setFlights] = useState<ActivePropFlight[]>([]);
  const lastSeenIdRef = useRef<string | null>(null);
  const onPropImpactRef = useRef(onPropImpact);
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  onPropImpactRef.current = onPropImpact;

  // Clean up all pending timers ONLY when unmounting (never cancel live toast timers on re-render!)
  useEffect(() => {
    const timers = activeTimersRef.current;
    return () => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (messages.length === 0) return;
    const latest = messages[messages.length - 1];
    if (latest.id === lastSeenIdRef.current) return;
    lastSeenIdRef.current = latest.id;

    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        activeTimersRef.current.delete(id);
        fn();
      }, ms);
      activeTimersRef.current.add(id);
    };

    // Show snappy 2.8s floating toast (max 2 stacked so it NEVER clutters mobile!)
    setRecentToasts((prev) => [...prev.slice(-1), latest]);
    schedule(() => {
      setRecentToasts((prev) => prev.filter((m) => m.id !== latest.id));
    }, 2800);

    // If it's a throwable prop, launch exact coordinate-to-coordinate parabolic VFX!
    if (latest.kind === 'throw' && latest.propType) {
      const flight = buildFlightTrajectory(latest);
      setFlights((prev) => [...prev.slice(-2), flight]);
      const pt = latest.propType;
      schedule(() => {
        onPropImpactRef.current?.(pt);
      }, 580);
      schedule(() => {
        setFlights((prev) => prev.filter((f) => f.msg.id !== latest.id));
      }, 1700);
    }
  }, [messages]);

  return (
    <>
      {/* Subtle non-blocking chat bubble toast on left safe edge (snappy auto-dismiss!) */}
      <div className="pointer-events-none fixed left-2.5 top-[168px] md:top-[152px] z-30 flex max-w-[235px] sm:max-w-xs flex-col gap-1">
        <AnimatePresence>
          {recentToasts.map((m) => {
            const prop = m.propType ? CHAT_PROPS.find((p) => p.type === m.propType) : null;
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, x: -20, scale: 0.94 }}
                animate={{ opacity: 0.96, x: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.94 }}
                transition={{ duration: 0.22 }}
                style={{ backgroundColor: 'rgba(34, 18, 10, 0.94)' }}
                className="flex items-start gap-1.5 rounded-2xl border border-[#f5cc68]/65 px-2.5 py-1 text-[11px] text-[#fff3d1] shadow-xl backdrop-blur-md"
              >
                <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#f7cf60]" />
                <span className="line-clamp-2 leading-snug">
                  <strong className="text-[#ffd978]">{m.senderName}</strong>
                  {m.kind === 'throw' && prop
                    ? ` ${prop.emoji} → ${m.targetName ?? ''}：${prop.verb}`
                    : `：${m.text}`}
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Coordinate-Targeted Parabolic Prop Flights + Impact Particle Bursts */}
      {flights.map((flight) => (
        <PropFlightVfx key={flight.msg.id} flight={flight} />
      ))}
    </>
  );
}
