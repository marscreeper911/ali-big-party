import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Sparkles, X, ZoomIn } from 'lucide-react';
import { useState } from 'react';
import { CARD_BACKS, ROLES } from '../../shared/cards';
import type { CharacterDef, GameView } from '../../shared/types';
import { Card3D } from './Card3D';
import { CountdownBar } from './CountdownBar';

interface CharacterSelectModalProps {
  view: GameView;
  onPick: (characterId: string) => void;
  onFlipSound: () => void;
}

export function CharacterSelectModal({
  view,
  onPick,
  onFlipSound,
}: CharacterSelectModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewChar, setPreviewChar] = useState<CharacterDef | null>(null);
  const me = view.players.find((p) => p.playerId === view.viewerId);
  if (!me) return null;

  const isAliPhase = view.phase === 'setup_char_ali';
  const ali = view.players.find((p) => p.role === 'role_ali');
  const candidates = me.charCandidates ?? [];
  const myRole = me.role ? ROLES[me.role] : null;
  const canPickNow = candidates.length > 0 && !me.hasPickedChar;
  const selectedChar = candidates.find((c) => c.id === selectedId) ?? null;
  const aliBonus = me.role === 'role_ali' && view.players.length >= 5 ? 1 : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2.5 sm:p-6 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="ali-parchment flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl"
      >
        <div className="ali-scroll flex-1 overflow-y-auto p-3.5 sm:p-6">
          {/* Top Role Identity Reveal */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d79c3a]/50 pb-4">
            <div className="flex items-center gap-3">
              {myRole && (
                <Card3D
                  frontImage={myRole.frontImage}
                  backImage={CARD_BACKS.role}
                  size="xs"
                  onClick={onFlipSound}
                />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#cc3628]" />
                  <h2 className="font-storybook text-2xl sm:text-3xl text-[#4a2612]">
                    {isAliPhase ? '阿狸率先挑选武将' : '挑选你的出战武将'}
                  </h2>
                </div>
                {myRole && (
                  <p className="mt-1 text-xs sm:text-sm text-[#614024]">
                    你的身份是 <strong className="text-[#cc3628]">【{myRole.name}】</strong>（{myRole.alias}）：
                    {myRole.victoryCondition}
                  </p>
                )}
              </div>
            </div>

            {ali?.character && (
              <div className="flex items-center gap-2 rounded-xl border border-[#d79c3a]/60 bg-[#fffaf0] px-3 py-1.5 text-xs">
                <img
                  src={ali.character.frontImage}
                  alt={ali.character.name}
                  className="h-10 w-7 rounded object-cover"
                />
                <div>
                  <div className="font-bold text-[#cc3628]">阿狸已选将</div>
                  <div className="font-black text-[#3a2618]">{ali.character.name}</div>
                </div>
              </div>
            )}
          </div>

          {/* Waiting or Picking */}
          {!canPickNow ? (
            <div className="py-10 text-center">
              <div className="font-storybook text-2xl text-[#5a3518]">
                {me.hasPickedChar
                  ? '已暗选武将，等待其他玩家完成挑选后同时亮将...'
                  : `正在等待阿狸（${ali?.name}）从 5 张武将牌中挑选...`}
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {view.players.map((p) => (
                  <span
                    key={p.playerId}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                      p.hasPickedChar
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-[#f1dfb9] text-[#7c5938]'
                    }`}
                  >
                    {p.hasPickedChar && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <>
              <p className="mb-3 text-center text-xs sm:text-sm font-semibold text-[#6e4b2c]">
                {isAliPhase
                  ? '作为「阿狸」，请从以下 5 位武将中任选 1 位公开出战（5人及以上局额外 +1 体力上限）'
                  : '请从以下 3 位武将中暗选 1 位，全员选定后同时翻牌亮将'}
                <span className="mt-0.5 block text-[11px] text-[#9b6428]">
                  💡 提示：单击选中武将（下方立即显示完整技能），再次点击或点放大镜图标可高清大图查看！
                </span>
              </p>

              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:justify-center sm:gap-4">
                {candidates.map((ch, idx) => {
                  const isSel = selectedId === ch.id;
                  return (
                    <motion.div
                      key={ch.id}
                      initial={{ opacity: 0, y: 18, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: idx * 0.06, type: 'spring', stiffness: 280, damping: 22 }}
                      className={`relative flex cursor-pointer flex-col items-center rounded-2xl border-2 p-2 sm:w-[178px] sm:p-2.5 transition ${
                        isSel
                          ? 'border-[#cc3628] bg-[#fff5d6] shadow-[0_10px_25px_rgba(204,54,40,0.28)] ring-2 ring-[#f7cf60]'
                          : 'border-[#d79c3a]/60 bg-[#fffaf0] hover:border-[#cc3628]/70'
                      }`}
                      onClick={() => {
                        onFlipSound();
                        if (isSel) {
                          setPreviewChar(ch);
                        } else {
                          setSelectedId(ch.id);
                        }
                      }}
                    >
                      {/* Dedicated zoom button right on the card */}
                      <button
                        type="button"
                        title="点击放大查看高清卡面与完整技能"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFlipSound();
                          setSelectedId(ch.id);
                          setPreviewChar(ch);
                        }}
                        className="absolute right-1.5 top-1.5 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-[#f5cc68] bg-[#2a170c]/85 text-[#ffe6a3] shadow transition hover:scale-110 hover:bg-[#cc3628]"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>

                      <Card3D
                        frontImage={ch.frontImage}
                        backImage={CARD_BACKS.character}
                        size="sm"
                        selected={isSel}
                      />
                      <div className="mt-2 w-full text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="font-storybook text-sm sm:text-base text-[#3a2618]">
                            {ch.name}
                          </span>
                          <span className="rounded-full bg-[#393b7a] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {ch.maxHp + aliBonus}血
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-3 text-left text-[10px] sm:text-[11px] leading-snug text-[#6e4b2c]">
                          {ch.skillDescription}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onFlipSound();
                            setSelectedId(ch.id);
                            setPreviewChar(ch);
                          }}
                          className="mt-1 text-[10px] font-black text-[#b8451e] underline underline-offset-2 hover:text-[#cc3628]"
                        >
                          {isSel ? '再点放大看完整技能 🔍' : '展开详情'}
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Sticky bottom: Full untruncated selected skill preview + countdown + confirm button */}
        {canPickNow && (
          <div className="shrink-0 space-y-2 border-t-2 border-[#d79c3a]/50 bg-[#f6e5c3]/95 px-4 py-3 text-center">
            {selectedChar && (
              <div className="mx-auto max-w-2xl rounded-xl border border-[#d79c3a]/70 bg-[#fffaf0] px-3.5 py-2 text-left text-xs shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-[#cc3628]">
                    已选武将：【{selectedChar.name}】（{selectedChar.maxHp + aliBonus} 血）
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onFlipSound();
                      setPreviewChar(selectedChar);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-[#f5e3be] px-2 py-0.5 text-[11px] font-bold text-[#5a3518] hover:bg-[#ebd09c]"
                  >
                    <ZoomIn className="h-3 w-3" />
                    放大卡面
                  </button>
                </div>
                <p className="mt-1 leading-relaxed text-[#4a301a]">{selectedChar.skillDescription}</p>
              </div>
            )}

            <CountdownBar
              deadlineAt={view.actionDeadlineAt}
              durationMs={view.actionDurationMs}
              label="选将倒计时"
            />
            <button
              type="button"
              disabled={!selectedId}
              onClick={() => {
                if (selectedId) {
                  onFlipSound();
                  onPick(selectedId);
                }
              }}
              className="ali-btn-primary w-full sm:w-auto rounded-2xl px-10 py-2.5 text-sm sm:text-base font-black"
            >
              {selectedId ? `确认出战【${selectedChar?.name ?? ''}】` : '请先点击上方选择一位武将'}
            </button>
          </div>
        )}
      </motion.div>

      {/* High-Res Character Card Zoom Modal */}
      <AnimatePresence>
        {previewChar && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setPreviewChar(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.88 }}
              onClick={(e) => e.stopPropagation()}
              className="ali-parchment relative flex w-full max-w-sm flex-col items-center rounded-3xl p-5 text-center"
            >
              <button
                type="button"
                onClick={() => setPreviewChar(null)}
                className="absolute right-3 top-3 rounded-full bg-[#e9d1a3] p-1.5 text-[#5a3518] hover:bg-[#dfb975]"
              >
                <X className="h-4 w-4" />
              </button>
              <Card3D
                frontImage={previewChar.frontImage}
                backImage={CARD_BACKS.character}
                size="xl"
              />
              <div className="mt-3 flex items-center gap-2">
                <h3 className="font-storybook text-2xl text-[#4a2612]">{previewChar.name}</h3>
                <span className="rounded-full bg-[#393b7a] px-2 py-0.5 text-xs font-bold text-white">
                  {previewChar.maxHp + aliBonus} 血
                </span>
              </div>
              <p className="mt-2.5 w-full rounded-xl bg-[#fffaf0] p-3 text-left text-xs leading-relaxed text-[#4a301a]">
                {previewChar.skillDescription}
              </p>
              <div className="mt-4 flex w-full gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onFlipSound();
                    setSelectedId(previewChar.id);
                    setPreviewChar(null);
                  }}
                  className="ali-btn-primary flex-1 rounded-xl py-2 text-xs font-black"
                >
                  选中此武将
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewChar(null)}
                  className="ali-btn-gold rounded-xl px-4 py-2 text-xs font-black"
                >
                  关闭
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
