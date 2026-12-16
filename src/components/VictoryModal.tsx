import { motion } from 'framer-motion';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { ROLES } from '../../shared/cards';
import type { GameView } from '../../shared/types';

interface VictoryModalProps {
  view: GameView;
  isHost: boolean;
  onPlayAgain: () => void;
  onBackToRoom: () => void;
  onLeave: () => void;
}

export function VictoryModal({
  view,
  isHost,
  onPlayAgain,
  onBackToRoom,
  onLeave,
}: VictoryModalProps) {
  if (!view.winner) return null;
  const didIWin = view.winner.winnerIds.includes(view.viewerId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        className="ali-parchment w-full max-w-2xl rounded-3xl p-5 sm:p-7 text-center"
      >
        <motion.div
          animate={{ rotate: [-6, 6, -6] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className={`mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg ${
            didIWin ? 'bg-gradient-to-b from-[#f8d46c] to-[#df9b26] text-[#4a2612]' : 'bg-[#64554a] text-[#f6ead8]'
          }`}
        >
          <Trophy className="h-9 w-9" />
        </motion.div>

        <div className="text-xs font-black tracking-widest text-[#b85a2b]">
          {didIWin ? '✨ 恭喜获得胜利！✨' : '本局遗憾落败，再来一局吧！'}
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

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {isHost && (
            <>
              <button
                type="button"
                onClick={onPlayAgain}
                className="ali-btn-primary flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-black"
              >
                <RotateCcw className="h-4 w-4" />
                原班人马再来一局
              </button>
              <button
                type="button"
                onClick={onBackToRoom}
                className="ali-btn-gold rounded-xl px-5 py-2.5 text-sm font-black"
              >
                返回房间调整配置
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 rounded-xl border-2 border-[#c99542] bg-[#fffaf0] px-4 py-2.5 text-sm font-bold text-[#5a3518] hover:bg-[#f2dbb1]"
          >
            <Home className="h-4 w-4" />
            返回大厅
          </button>
        </div>
      </motion.div>
    </div>
  );
}
