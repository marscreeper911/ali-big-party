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
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-[11px] font-bold text-[#e5c792]">丢给谁：</span>
                      <select
                        value={effectiveTargetId}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-[#d79c3a]/70 bg-[#1d1008] px-2 py-1 text-xs font-bold text-[#ffe7a8]"
                      >
                        {otherTargets.map((t) => (
                          <option key={t.playerId} value={t.playerId}>
                            {t.name}
                          </option>
                        ))}
                      </select>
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

/** Lightweight, non-intrusive floating chat toast + silky flying prop effect */
export function TableChatEffects({
  messages,
}: {
  messages: ChatMessage[];
}) {
  const [recentToasts, setRecentToasts] = useState<ChatMessage[]>([]);
  const [flyingProps, setFlyingProps] = useState<ChatMessage[]>([]);
  const lastSeenIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (messages.length === 0) return;
    const latest = messages[messages.length - 1];
    if (latest.id === lastSeenIdRef.current) return;
    lastSeenIdRef.current = latest.id;

    // Show subtle 3.8s floating toast
    setRecentToasts((prev) => [...prev.slice(-2), latest]);
    const toastTimer = setTimeout(() => {
      setRecentToasts((prev) => prev.filter((m) => m.id !== latest.id));
    }, 3800);

    // If it's a throwable prop, trigger a silky 1.15s arc flight + splash!
    let propTimer: ReturnType<typeof setTimeout> | undefined;
    if (latest.kind === 'throw' && latest.propType) {
      setFlyingProps((prev) => [...prev.slice(-3), latest]);
      propTimer = setTimeout(() => {
        setFlyingProps((prev) => prev.filter((m) => m.id !== latest.id));
      }, 1250);
    }

    return () => {
      clearTimeout(toastTimer);
      if (propTimer) clearTimeout(propTimer);
    };
  }, [messages]);

  return (
    <>
      {/* Subtle non-blocking chat bubble toast in upper-left */}
      <div className="pointer-events-none fixed left-3 top-14 z-30 flex max-w-[260px] sm:max-w-xs flex-col gap-1.5">
        <AnimatePresence>
          {recentToasts.map((m) => {
            const prop = m.propType ? CHAT_PROPS.find((p) => p.type === m.propType) : null;
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, x: -20, scale: 0.94 }}
                animate={{ opacity: 0.94, x: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.94 }}
                transition={{ duration: 0.22 }}
                className="flex items-start gap-1.5 rounded-2xl border border-[#f5cc68]/50 bg-[#24130a]/88 px-3 py-1.5 text-[11px] text-[#fff3d1] shadow-lg backdrop-blur-sm"
              >
                <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[#f7cf60]" />
                <span className="leading-snug">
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

      {/* Silky lightweight parabolic prop flight (non-intrusive, ~1.2s) */}
      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        <AnimatePresence>
          {flyingProps.map((m) => {
            const prop = CHAT_PROPS.find((p) => p.type === m.propType);
            if (!prop) return null;
            return (
              <motion.div
                key={m.id}
                initial={{ left: '22%', top: '76%', scale: 0.7, opacity: 0, rotate: -35 }}
                animate={{
                  left: ['22%', '46%', '52%'],
                  top: ['76%', '28%', '42%'],
                  scale: [0.75, 1.35, 1.15],
                  opacity: [0, 1, 1, 0],
                  rotate: [-35, 190, 360],
                }}
                transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
                className="fixed -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <div className="relative flex items-center justify-center text-4xl sm:text-5xl drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)]">
                  <span>{prop.emoji}</span>
                  <motion.span
                    initial={{ opacity: 0, scale: 0.4 }}
                    animate={{ opacity: [0, 0, 1, 0], scale: [0.4, 0.6, 1.45, 1.7] }}
                    transition={{ duration: 1.15, times: [0, 0.55, 0.75, 1] }}
                    className="absolute text-3xl"
                  >
                    {prop.splash}
                  </motion.span>
                </div>
                <span
                  className={`mt-1 whitespace-nowrap rounded-full bg-gradient-to-r px-2.5 py-0.5 text-[11px] font-black shadow-md ${prop.color}`}
                >
                  {m.senderName} → {m.targetName ?? '大家'}
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </>
  );
}
