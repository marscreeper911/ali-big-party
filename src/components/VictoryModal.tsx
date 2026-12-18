import { motion } from 'framer-motion';
import { History, Home, RotateCcw, Trophy, Users } from 'lucide-react';
import { ROLES } from '../../shared/cards';
import type { GameView } from '../../shared/types';

interface VictoryModalProps {
  view: GameView;
  isHost: boolean;
  onPlayAgain: () => void;
  onBackToRoom: () => void;
  onOpenReview: () => void;
  onLeave: () => void;
}

export function VictoryModal({
  view,
  isHost,
  onPlayAgain,
  onBackToRoom,
  onOpenReview,
  onLeave,
}: VictoryModalProps) {
  if (!view.winner) return null;
  const didIWin = view.winner.winnerIds.includes(view.viewerId);
  const isSeatedPlayer = view.players.some((p) => p.playerId === view.viewerId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        className="ali-parchment max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl p-5 sm:p-7 text-center"
      >
        <motion.div
          animate={{ rotate: [-6, 6, -6] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className={`mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg ${
            didIWin
              ? 'bg-gradient-to-b from-[#f8d46c] to-[#df9b26] text-[#4a2612]'
              : 'bg-[#64554a] text-[#f6ead8]'
          }`}
        >
          <Trophy className="h-9 w-9" />
        </motion.div>

        <div className="text-xs font-black tracking-widest text-[#b85a2b]">
          {view.isSpectator
            ? '👁️ 本局观战已结束'
            : didIWin
            ? '✨ 恭喜获得胜利！✨'
            : '本局遗憾落败，再来一局吧！'}
        </div>
        <h2 className="font-storybook mt-1 text-3xl sm:text-4xl text-[#4a2612]">
          {view.winner.title}
        </h2>
        <p className="mt-1 text-sm text-[#6e4b2c]">{view.winner.description}</p>

        {/* Reveal all players' identities & characters */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-left">
          {view.players.map((p) => {
            const roleDef = p.role ? ROLES[p.role] : null;
            const isWin = view.winner!.winnerIds.includes(p.playerId);
            return (
              <div
                key={p.playerId}
                className={`flex items-center gap-2 rounded-xl border-2 p-2 ${
                  isWin
                    ? 'border-[#e09d2c] bg-[#fff8dc]'
                    : 'border-[#d79c3a]/40 bg-[#f6ebd5]/80 opacity-85'
                }`}
              >
                {roleDef && (
                  <img
                    src={roleDef.frontImage}
                    alt={roleDef.name}
                    className="h-12 w-9 rounded object-cover shadow-xs"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-black text-[#3a2618]">
                    {p.name} {p.playerId === view.viewerId && '(我)'}
                  </div>
                  <div className="text-[11px] font-bold text-[#cc3628]">
                    {roleDef?.name ?? '?'} · {p.character?.name ?? '?'}
                  </div>
                  <div className="text-[10px] text-[#7c5938]">
                    {p.alive ? `存活 (${p.hp}/${p.maxHp}血)` : '已阵亡'} {isWin ? '🏆 胜' : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          {isHost && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="ali-btn-primary flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black"
            >
              <RotateCcw className="h-4 w-4" />
              原班人马再来一局
            </button>
          )}

          {(isHost || isSeatedPlayer) && (
            <button
              type="button"
              onClick={onBackToRoom}
              className="ali-btn-gold flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
            >
              <Users className="h-4 w-4" />
              {isHost ? '返回房间调整配置' : '返回房间备战席'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenReview}
            className="flex items-center gap-1.5 rounded-xl border-2 border-[#2d826e] bg-[#2d826e] px-4 py-2.5 text-sm font-black text-white shadow-md transition hover:brightness-110"
          >
            <History className="h-4 w-4" />
            战局回顾 / 复盘
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-xl border-2 border-[#c99542] bg-[#fffaf0] px-4 py-2.5 text-sm font-bold text-[#5a3518] hover:bg-[#f2dbb1]"
          >
            <Home className="h-4 w-4" />
            退出返回大厅
          </button>
        </div>

        {!isHost && isSeatedPlayer && (
          <p className="mt-3 text-[11px] font-semibold text-[#856241]">
            点击「返回房间备战席」可保留你的玩家座位等待下局；点击「退出返回大厅」将离开当前房间。
          </p>
        )}
      </motion.div>
    </div>
  );
}
