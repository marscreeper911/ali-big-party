import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Filter, History, ScrollText, ShieldAlert, Sparkles, Trophy, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROLES } from '../../shared/cards';
import type { GameLogEvent, GameView } from '../../shared/types';

interface MatchReviewModalProps {
  open: boolean;
  view: GameView;
  onClose: () => void;
  onSound?: () => void;
}

interface RoundBucket {
  round: number;
  events: GameLogEvent[];
}

export function MatchReviewModal({ open, view, onClose, onSound }: MatchReviewModalProps) {
  const [selectedRound, setSelectedRound] = useState<number | 'all'>('all');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('all');
  const [onlyKeyEvents, setOnlyKeyEvents] = useState(false);
  const [copied, setCopied] = useState(false);

  // Split logs into chronological rounds based on "进入第 X 轮" or round markers
  const { buckets, playerStats } = useMemo(() => {
    const roundMap = new Map<number, GameLogEvent[]>();
    let curRound = 1;
    const stats: Record<
      string,
      { damageDealt: number; damageTaken: number; heals: number; skills: number; cardsPlayed: number }
    > = {};

    for (const p of view.players) {
      stats[p.playerId] = { damageDealt: 0, damageTaken: 0, heals: 0, skills: 0, cardsPlayed: 0 };
    }

    for (const evt of view.logs) {
      if (typeof evt.round === 'number' && evt.round >= 1) {
        curRound = evt.round;
      } else {
        const m = evt.text.match(/第\s*(\d+)\s*轮/);
        if (m) {
          const parsed = Number(m[1]);
          if (parsed >= 1) curRound = parsed;
        }
      }
      if (!roundMap.has(curRound)) roundMap.set(curRound, []);
      roundMap.get(curRound)!.push(evt);

      if (evt.kind === 'damage') {
        const amt = evt.amount ?? 1;
        if (evt.actorId && stats[evt.actorId]) stats[evt.actorId].damageDealt += amt;
        if (evt.targetId && stats[evt.targetId]) stats[evt.targetId].damageTaken += amt;
      } else if (evt.kind === 'heal') {
        const amt = evt.amount ?? 1;
        if (evt.actorId && stats[evt.actorId]) stats[evt.actorId].heals += amt;
      } else if (evt.kind === 'skill') {
        if (evt.actorId && stats[evt.actorId]) stats[evt.actorId].skills += 1;
      } else if (evt.kind === 'play_card') {
        if (evt.actorId && stats[evt.actorId]) stats[evt.actorId].cardsPlayed += 1;
      }
    }

    const sortedBuckets: RoundBucket[] = [...roundMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([round, events]) => ({ round, events }));

    return { buckets: sortedBuckets, playerStats: stats };
  }, [view.logs, view.players]);

  const filteredBuckets = useMemo(() => {
    return buckets
      .filter((b) => selectedRound === 'all' || b.round === selectedRound)
      .map((b) => ({
        round: b.round,
        events: b.events.filter((e) => {
          if (selectedPlayerId !== 'all') {
            const p = view.players.find((pl) => pl.playerId === selectedPlayerId);
            const matchesId = e.actorId === selectedPlayerId || e.targetId === selectedPlayerId;
            const matchesName = p ? e.text.includes(p.name) : false;
            if (!matchesId && !matchesName) return false;
          }
          if (onlyKeyEvents) {
            return (
              e.kind === 'damage' ||
              e.kind === 'heal' ||
              e.kind === 'death' ||
              e.kind === 'skill' ||
              e.kind === 'judge' ||
              e.kind === 'reveal'
            );
          }
          return true;
        }),
      }))
      .filter((b) => b.events.length > 0);
  }, [buckets, selectedRound, selectedPlayerId, onlyKeyEvents, view.players]);

  const copySummary = async () => {
    onSound?.();
    const header = `【《阿狸大聚会》战局复盘 · 房间 ${view.roomCode} · 共 ${view.roundNumber} 轮】\n胜方：${
      view.winner?.title ?? ''
    }\n`;
    const roster = view.players
      .map((p) => {
        const r = p.role ? ROLES[p.role]?.name : '?';
        const s = playerStats[p.playerId];
        return `- ${p.name}（${r} / ${p.character?.name ?? '?'}）：伤害 ${s?.damageDealt ?? 0}，承伤 ${
          s?.damageTaken ?? 0
        }，回复 ${s?.heals ?? 0}，技能 ${s?.skills ?? 0}`;
      })
      .join('\n');
    const timeline = view.logs.map((l) => l.text).join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n${roster}\n\n--- 完整时间线 ---\n${timeline}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-2.5 sm:p-5 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94 }}
          onClick={(e) => e.stopPropagation()}
          className="ali-parchment flex h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl text-[#3a2618]"
        >
          {/* Header */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#d79c3a]/50 bg-[#f6e4be]/90 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#cc3628] text-white shadow">
                <History className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-storybook text-xl sm:text-2xl text-[#4a2612]">
                  战局回顾与复盘 · 共 {view.roundNumber} 轮
                </h2>
                <p className="text-[11px] sm:text-xs font-semibold text-[#7c5938]">
                  {view.winner?.title} · 共记录 {view.logs.length} 条关键行动
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copySummary}
                className="ali-btn-gold flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-800" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '已复制战报' : '复制复盘战报'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#e7cfa0] p-2 text-[#5a3518] hover:bg-[#dcba7a]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="ali-scroll flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Section 1: Player Performance Scoreboard */}
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#4a2612]">
                <Trophy className="h-4 w-4 text-[#d98a18]" />
                全员身份揭晓与本局数据统计
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {view.players.map((p) => {
                  const r = p.role ? ROLES[p.role] : null;
                  const s = playerStats[p.playerId];
                  const isWin = view.winner?.winnerIds.includes(p.playerId);
                  return (
                    <div
                      key={p.playerId}
                      className={`flex items-center gap-2.5 rounded-2xl border-2 p-2.5 ${
                        isWin
                          ? 'border-[#e09d2c] bg-[#fff9e2]'
                          : 'border-[#d79c3a]/45 bg-[#fffaf0]/80'
                      }`}
                    >
                      {p.character && (
                        <img
                          src={p.character.frontImage}
                          alt={p.character.name}
                          className="h-14 w-10 shrink-0 rounded-lg border border-[#d79c3a] object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-black text-[#3a2618]">
                            #{p.seatIndex + 1} {p.name}
                            {p.playerId === view.viewerId && ' (我)'}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-black ${
                              isWin ? 'bg-[#cc3628] text-white' : 'bg-[#e6d5b8] text-[#6e4b2c]'
                            }`}
                          >
                            {r?.name ?? '?'} {isWin ? '🏆' : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-bold text-[#99451e]">
                          {p.character?.name ?? '?'} · {p.alive ? `存活 ${p.hp}/${p.maxHp}血` : '已阵亡'}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-[#6e4b2c]">
                          <span className="rounded bg-[#f5e3be] px-1.5 py-0.5 font-bold">
                            输出 {s?.damageDealt ?? 0}
                          </span>
                          <span className="rounded bg-[#f5e3be] px-1.5 py-0.5 font-bold">
                            承伤 {s?.damageTaken ?? 0}
                          </span>
                          <span className="rounded bg-[#f5e3be] px-1.5 py-0.5 font-bold">
                            回血 {s?.heals ?? 0}
                          </span>
                          <span className="rounded bg-[#f5e3be] px-1.5 py-0.5 font-bold">
                            出牌 {s?.cardsPlayed ?? 0}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 2: Interactive Timeline Filters */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#4a2612]">
                  <ScrollText className="h-4 w-4 text-[#cc3628]" />
                  逐轮行动时间线回放
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 text-xs">
                    <Filter className="h-3.5 w-3.5 text-[#7c5938]" />
                    <select
                      value={selectedPlayerId}
                      onChange={(e) => setSelectedPlayerId(e.target.value)}
                      className="rounded-lg border border-[#d79c3a] bg-[#fffaf0] px-2 py-1 text-xs font-bold text-[#4a2612]"
                    >
                      <option value="all">全部玩家</option>
                      {view.players.map((p) => (
                        <option key={p.playerId} value={p.playerId}>
                          #{p.seatIndex + 1} {p.name}（{p.character?.name ?? '?'}）
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSound?.();
                      setOnlyKeyEvents((v) => !v);
                    }}
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                      onlyKeyEvents
                        ? 'border-[#cc3628] bg-[#cc3628] text-white'
                        : 'border-[#d79c3a] bg-[#fffaf0] text-[#5a3518] hover:bg-[#f6e3ba]'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    仅看关键高光（伤/奶/技/亡）
                  </button>
                </div>
              </div>

              {/* Round selector pills */}
              <div className="ali-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedRound('all')}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-black transition ${
                    selectedRound === 'all'
                      ? 'bg-[#4a2612] text-[#ffe8a6]'
                      : 'border border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f4ddb0]'
                  }`}
                >
                  全部轮次
                </button>
                {buckets.map((b) => (
                  <button
                    key={b.round}
                    type="button"
                    onClick={() => setSelectedRound(b.round)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                      selectedRound === b.round
                        ? 'bg-[#cc3628] text-white'
                        : 'border border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f4ddb0]'
                    }`}
                  >
                    第 {b.round} 轮
                  </button>
                ))}
              </div>

              {/* Chronological Log Cards */}
              <div className="space-y-3">
                {filteredBuckets.length === 0 ? (
                  <div className="rounded-2xl border border-[#d79c3a]/40 bg-[#fffaf0] py-8 text-center text-xs font-bold text-[#8a6541]">
                    当前筛选条件下没有记录，试试切换「全部轮次」或关闭「仅看关键高光」
                  </div>
                ) : (
                  filteredBuckets.map((b) => (
                    <div
                      key={b.round}
                      className="rounded-2xl border border-[#d79c3a]/50 bg-[#fffaf0]/90 p-3"
                    >
                      <div className="mb-2 inline-flex items-center gap-1 rounded-full bg-[#4a2612] px-2.5 py-0.5 text-[11px] font-black text-[#ffe6a3]">
                        第 {b.round} 轮（{b.events.length} 条）
                      </div>
                      <div className="space-y-1">
                        {b.events.map((evt) => {
                          const style =
                            evt.kind === 'death'
                              ? 'border-l-4 border-rose-600 bg-rose-50 font-black text-rose-900'
                              : evt.kind === 'damage'
                              ? 'border-l-4 border-amber-500 bg-amber-50/90 font-bold text-[#7a2914]'
                              : evt.kind === 'heal'
                              ? 'border-l-4 border-emerald-500 bg-emerald-50/90 font-bold text-emerald-900'
                              : evt.kind === 'skill'
                              ? 'border-l-4 border-purple-500 bg-purple-50/85 font-bold text-purple-950'
                              : 'border-l-2 border-[#d79c3a]/50 bg-[#fbf4e4]/70 text-[#4a301a]';
                          return (
                            <div
                              key={evt.id}
                              className={`flex items-start gap-2 rounded-r-lg px-2.5 py-1.5 text-xs leading-relaxed ${style}`}
                            >
                              {evt.kind === 'death' && (
                                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                              )}
                              <span>{evt.text}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
