import { motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Check, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GameView, PendingPrompt, RespondPromptAction, Suit } from '../../shared/types';
import { Card3D } from './Card3D';
import { CountdownBar } from './CountdownBar';

interface ActionOverlayProps {
  view: GameView;
  prompt: PendingPrompt;
  onRespond: (res: RespondPromptAction) => void;
  onSound: () => void;
}

/**
 * Modal overlay ONLY for prompts that require picking non-hand items
 * (功课选牌, 拆顺选目标牌, 观星排序, 雨天选花色, 遗计分牌, 孤单站选目标, 简单确认类).
 * Hand-card prompts (闪/杀/球/魔法/弃牌/改判/飞翔) are handled inline on the table hand dock!
 */
export function isModalPrompt(prompt: PendingPrompt): boolean {
  return [
    'choose_gongke',
    'choose_target_card',
    'choose_guanxing',
    'choose_yutian_suit',
    'choose_yiji_distribute',
    'choose_tuzi_bagua',
    'choose_gudanzhan_targets',
    'choose_weapon_effect',
    'choose_dadianhua',
  ].includes(prompt.type) && !(prompt.type === 'choose_weapon_effect' && prompt.weaponName === '金斧头');
}

export function ActionOverlay({ view, prompt, onRespond, onSound }: ActionOverlayProps) {
  const [topIds, setTopIds] = useState<string[]>([]);
  const [bottomIds, setBottomIds] = useState<string[]>([]);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [yijiTargetMap, setYijiTargetMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (prompt.type === 'choose_guanxing' && prompt.guanxingCards) {
      setTopIds(prompt.guanxingCards.map((c) => c.id));
      setBottomIds([]);
    }
    if (prompt.type === 'choose_yiji_distribute' && prompt.yijiCards) {
      const init: Record<string, string> = {};
      for (const c of prompt.yijiCards) init[c.id] = view.viewerId;
      setYijiTargetMap(init);
    }
    setSelectedTargets([]);
  }, [prompt.id, prompt.type, prompt.guanxingCards, prompt.yijiCards, view.viewerId]);

  if (!isModalPrompt(prompt)) return null;

  // 1. 功课 (五谷丰登)
  if (prompt.type === 'choose_gongke' && prompt.gongkeCards) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-3xl rounded-3xl p-4 sm:p-6 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">📖 功课 · 挑选 1 张牌</h3>
          <p className="mt-1 text-xs text-[#7c5938]">{prompt.message}</p>
          <div className="mt-2.5">
            <CountdownBar
              deadlineAt={prompt.timeoutAt ?? view.actionDeadlineAt}
              durationMs={view.actionDurationMs ?? 30000}
              label="选择剩余"
            />
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            {prompt.gongkeCards.map((c) => (
              <Card3D
                key={c.id}
                frontImage={c.frontImage}
                gameCard={c}
                haopaiAsWanjian={view.settings.haopaiAsWanjian}
                size="md"
                onClick={() => {
                  onSound();
                  onRespond({ promptId: prompt.id, accept: true, selectedCardId: c.id });
                }}
              />
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  // 2. 圣诞快乐 / 蓝色梦想 / 狮子座 / 勇士：选择目标的一张牌
  if (prompt.type === 'choose_target_card' && prompt.targetVictimId) {
    const victim = view.players.find((p) => p.playerId === prompt.targetVictimId);
    if (!victim) return null;
    const eqEntries = (['weapon', 'armor', 'horse_plus', 'horse_minus'] as const)
      .map((slot) => ({ slot, card: victim.equipment[slot] }))
      .filter((x) => Boolean(x.card));

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-xl rounded-3xl p-5 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">{prompt.message}</h3>
          <div className="mt-2.5">
            <CountdownBar
              deadlineAt={prompt.timeoutAt ?? view.actionDeadlineAt}
              durationMs={view.actionDurationMs ?? 30000}
              label="选择剩余"
            />
          </div>

          <div className="mt-4 space-y-4">
            {prompt.includeHand && victim.handCount > 0 && (
              <div>
                <div className="mb-2 text-xs font-bold text-[#6e4b2c]">
                  {victim.name} 的暗置手牌（共 {victim.handCount} 张，点击随机抽取 1 张）
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {Array.from({ length: Math.min(victim.handCount, 6) }).map((_, i) => (
                    <Card3D
                      key={i}
                      frontImage=""
                      faceDown
                      size="sm"
                      onClick={() => {
                        onSound();
                        onRespond({ promptId: prompt.id, accept: true, selectedZone: 'hand' });
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {prompt.includeEquip && eqEntries.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-bold text-[#6e4b2c]">装备区</div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {eqEntries.map(({ slot, card }) => (
                    <Card3D
                      key={slot}
                      frontImage={card!.frontImage}
                      gameCard={card!}
                      size="sm"
                      onClick={() => {
                        onSound();
                        onRespond({ promptId: prompt.id, accept: true, selectedZone: slot });
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {prompt.includeJudge && victim.judgeZone.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-bold text-[#6e4b2c]">判定区</div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {victim.judgeZone.map((j, idx) => (
                    <Card3D
                      key={idx}
                      frontImage={j.card.frontImage}
                      gameCard={j.card}
                      size="sm"
                      onClick={() => {
                        onSound();
                        onRespond({
                          promptId: prompt.id,
                          accept: true,
                          selectedZone: 'judge',
                          selectedIndex: idx,
                        });
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // 3. 预言之龙 观星
  if (prompt.type === 'choose_guanxing' && prompt.guanxingCards) {
    const byId = new Map(prompt.guanxingCards.map((c) => [c.id, c]));
    const moveToBottom = (id: string) => {
      onSound();
      setTopIds((arr) => arr.filter((x) => x !== id));
      setBottomIds((arr) => [...arr, id]);
    };
    const moveToTop = (id: string) => {
      onSound();
      setBottomIds((arr) => arr.filter((x) => x !== id));
      setTopIds((arr) => [...arr, id]);
    };

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-3xl rounded-3xl p-5 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">🐉 预言之龙 · 观星</h3>
          <p className="mt-1 text-xs text-[#6e4b2c]">点击卡牌可在「牌堆顶（即将摸到）」与「牌堆底」之间切换</p>

          <div className="mt-4 rounded-2xl border border-[#d79c3a]/60 bg-[#fffaf0] p-3">
            <div className="mb-2 flex items-center justify-center gap-1 text-xs font-black text-emerald-700">
              <ArrowUp className="h-3.5 w-3.5" /> 放回牌堆顶（从左到右依次摸取）
            </div>
            <div className="flex min-h-[120px] flex-wrap items-center justify-center gap-2.5">
              {topIds.map((id) => {
                const c = byId.get(id)!;
                return (
                  <Card3D
                    key={id}
                    frontImage={c.frontImage}
                    gameCard={c}
                    haopaiAsWanjian={view.settings.haopaiAsWanjian}
                    size="sm"
                    onClick={() => moveToBottom(id)}
                  />
                );
              })}
              {topIds.length === 0 && <span className="text-xs text-[#a08060]">（空）</span>}
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-[#d79c3a]/50 bg-[#f4e4c4]/70 p-3">
            <div className="mb-2 flex items-center justify-center gap-1 text-xs font-black text-[#7c5938]">
              <ArrowDown className="h-3.5 w-3.5" /> 放回牌堆底
            </div>
            <div className="flex min-h-[120px] flex-wrap items-center justify-center gap-2.5">
              {bottomIds.map((id) => {
                const c = byId.get(id)!;
                return (
                  <Card3D
                    key={id}
                    frontImage={c.frontImage}
                    gameCard={c}
                    haopaiAsWanjian={view.settings.haopaiAsWanjian}
                    size="sm"
                    onClick={() => moveToTop(id)}
                  />
                );
              })}
              {bottomIds.length === 0 && <span className="text-xs text-[#a08060]">（空）</span>}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onSound();
              onRespond({ promptId: prompt.id, accept: true, topCardIds: topIds, bottomCardIds: bottomIds });
            }}
            className="ali-btn-primary mt-4 rounded-xl px-8 py-2.5 text-sm font-black"
          >
            确认观星排列
          </button>
        </motion.div>
      </div>
    );
  }

  // 4. 雨天 (反间) 选花色
  if (prompt.type === 'choose_yutian_suit') {
    const suits: Array<{ id: Suit; sym: string; label: string; color: string }> = [
      { id: 'spade', sym: '♠', label: '黑桃', color: 'text-stone-900' },
      { id: 'heart', sym: '♥', label: '红桃', color: 'text-rose-600' },
      { id: 'club', sym: '♣', label: '梅花', color: 'text-stone-900' },
      { id: 'diamond', sym: '♦', label: '方块', color: 'text-rose-600' },
    ];
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-md rounded-3xl p-5 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">🌧️ 雨天 · 猜花色</h3>
          <p className="mt-1 text-xs text-[#6e4b2c]">{prompt.message}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {suits.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSound();
                  onRespond({ promptId: prompt.id, accept: true, suit: s.id });
                }}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#d79c3a] bg-[#fffaf0] py-4 text-lg font-black shadow transition hover:scale-105 hover:bg-[#ffefc8]"
              >
                <span className={`text-2xl ${s.color}`}>{s.sym}</span>
                <span className="text-[#3a2618]">{s.label}</span>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  // 5. 等待 (遗计) 分牌
  if (prompt.type === 'choose_yiji_distribute' && prompt.yijiCards) {
    const alivePlayers = view.players.filter((p) => p.alive);
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-xl rounded-3xl p-5 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">💌 等待 · 分配摸到的牌</h3>
          <div className="mt-4 flex flex-wrap justify-center gap-5">
            {prompt.yijiCards.map((c) => (
              <div key={c.id} className="flex flex-col items-center gap-2">
                <Card3D frontImage={c.frontImage} gameCard={c} size="sm" />
                <select
                  value={yijiTargetMap[c.id] ?? view.viewerId}
                  onChange={(e) => setYijiTargetMap((m) => ({ ...m, [c.id]: e.target.value }))}
                  className="rounded-lg border border-[#c99542] bg-white px-2.5 py-1 text-xs font-bold text-[#3a2618]"
                >
                  {alivePlayers.map((p) => (
                    <option key={p.playerId} value={p.playerId}>
                      交给：{p.name} {p.playerId === view.viewerId ? '(自己)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onSound();
              const dist: Record<string, string[]> = {};
              for (const [cid, pid] of Object.entries(yijiTargetMap)) {
                if (!dist[pid]) dist[pid] = [];
                dist[pid].push(cid);
              }
              onRespond({ promptId: prompt.id, accept: true, distribution: dist });
            }}
            className="ali-btn-primary mt-5 rounded-xl px-8 py-2.5 text-sm font-black"
          >
            确认分配
          </button>
        </motion.div>
      </div>
    );
  }

  // 6. 孤单站 (突袭) 选至多2名目标
  if (prompt.type === 'choose_gudanzhan_targets') {
    const cands = (prompt.availableTargetIds ?? [])
      .map((id) => view.players.find((p) => p.playerId === id))
      .filter(Boolean);
    const toggle = (id: string) => {
      onSound();
      setSelectedTargets((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : prev
      );
    };
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-md rounded-3xl p-5 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">🏝️ 孤单站 · 发动技能</h3>
          <p className="mt-1 text-xs text-[#6e4b2c]">{prompt.message}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {cands.map((p) => {
              const sel = selectedTargets.includes(p!.playerId);
              return (
                <button
                  key={p!.playerId}
                  type="button"
                  onClick={() => toggle(p!.playerId)}
                  className={`rounded-xl border-2 px-3.5 py-2 text-xs font-bold transition ${
                    sel
                      ? 'border-[#cc3628] bg-[#cc3628] text-white'
                      : 'border-[#d79c3a] bg-[#fffaf0] text-[#3a2618]'
                  }`}
                >
                  {p!.name}（手牌 {p!.handCount}）
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              disabled={selectedTargets.length === 0}
              onClick={() => {
                onSound();
                onRespond({ promptId: prompt.id, accept: true, targetIds: selectedTargets });
              }}
              className="ali-btn-primary rounded-xl px-6 py-2 text-sm font-black"
            >
              偷牌（已选 {selectedTargets.length}/2）
            </button>
            <button
              type="button"
              onClick={() => {
                onSound();
                onRespond({ promptId: prompt.id, accept: false });
              }}
              className="rounded-xl border border-[#c99542] bg-[#fffaf0] px-5 py-2 text-sm font-bold text-[#5a3518]"
            >
              正常摸 2 张
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // 7. 打电话 响应（弃1手牌 或 让对方摸1）
  if (prompt.type === 'choose_dadianhua') {
    const me = view.players.find((p) => p.playerId === view.viewerId);
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ali-parchment w-full max-w-lg rounded-3xl p-5 text-center"
        >
          <h3 className="font-storybook text-2xl text-[#4a2612]">📞 武器「打电话」触发</h3>
          <p className="mt-1 text-xs text-[#6e4b2c]">{prompt.message}</p>
          {me?.hand && me.hand.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-xs font-bold text-[#6e4b2c]">点击任意 1 张手牌弃置：</div>
              <div className="flex flex-wrap justify-center gap-2">
                {me.hand.map((c) => (
                  <Card3D
                    key={c.id}
                    frontImage={c.frontImage}
                    gameCard={c}
                    size="xs"
                    onClick={() => {
                      onSound();
                      onRespond({ promptId: prompt.id, accept: true, choice: 'discard', cardIds: [c.id] });
                    }}
                  />
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              onSound();
              onRespond({ promptId: prompt.id, accept: true, choice: 'draw' });
            }}
            className="ali-btn-gold mt-4 rounded-xl px-6 py-2 text-sm font-black"
          >
            不弃牌，让对方摸 1 张牌
          </button>
        </motion.div>
      </div>
    );
  }

  // 8. Simple Yes/No Confirm (兔子星球判定、狮子座/打电话/寄出我的爱触发)
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="ali-parchment w-full max-w-md rounded-3xl p-5 text-center"
      >
        <div className="mb-3">
          <CountdownBar
            deadlineAt={prompt.timeoutAt ?? view.actionDeadlineAt}
            durationMs={view.actionDurationMs ?? 30000}
            label="操作剩余"
          />
        </div>
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5cc68]/40 text-[#c83e2b]">
          {prompt.type === 'choose_tuzi_bagua' ? (
            <ShieldAlert className="h-6 w-6" />
          ) : (
            <Sparkles className="h-6 w-6" />
          )}
        </div>
        <h3 className="font-storybook text-xl text-[#4a2612]">技能 / 装备触发</h3>
        <p className="mt-2 text-sm font-semibold text-[#5a3518]">{prompt.message}</p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              onSound();
              onRespond({ promptId: prompt.id, accept: true });
            }}
            className="ali-btn-primary flex items-center gap-1.5 rounded-xl px-6 py-2.5 text-sm font-black"
          >
            <Check className="h-4 w-4" />
            发动
          </button>
          <button
            type="button"
            onClick={() => {
              onSound();
              onRespond({ promptId: prompt.id, accept: false });
            }}
            className="flex items-center gap-1 rounded-xl border-2 border-[#c99542] bg-[#fffaf0] px-5 py-2.5 text-sm font-bold text-[#5a3518] hover:bg-[#f2dbb1]"
          >
            <X className="h-4 w-4" />
            跳过
          </button>
        </div>
      </motion.div>
    </div>
  );
}
