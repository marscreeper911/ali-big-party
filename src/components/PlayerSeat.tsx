import { motion } from 'framer-motion';
import { Bot, Shield, Swords, Zap } from 'lucide-react';
import { CARD_BACKS, ROLES } from '../../shared/cards';
import type { GameCardInstance, PlayerPublicView } from '../../shared/types';
import { HpCardStack } from './HpCardStack';

interface PlayerSeatProps {
  player: PlayerPublicView;
  distance: number;
  isCurrentTurn: boolean;
  isWaiting: boolean;
  selectable: boolean;
  selected: boolean;
  onSelect: () => void;
  onInspect: () => void;
  onInspectCard?: (card: GameCardInstance, ownerName: string) => void;
  compact?: boolean;
}

const ROLE_COLORS: Record<string, string> = {
  role_ali: 'bg-[#d94235] text-white border-[#ffcf70]',
  role_dream_city: 'bg-[#2d826e] text-white border-[#a8f0da]',
  role_wizard: 'bg-[#7c3aed] text-white border-[#e0c3ff]',
  role_seal: 'bg-[#d97706] text-white border-[#fde68a]',
};

export function PlayerSeat({
  player,
  distance,
  isCurrentTurn,
  isWaiting,
  selectable,
  selected,
  onSelect,
  onInspect,
  onInspectCard,
  compact = false,
}: PlayerSeatProps) {
  const roleInfo = player.role ? ROLES[player.role] : null;
  const equipCount = Object.values(player.equipment).filter(Boolean).length;

  return (
    <motion.div
      layout
      whileHover={selectable ? { scale: 1.03, y: -3 } : undefined}
      onClick={() => {
        if (selectable) onSelect();
        else onInspect();
      }}
      className={`relative flex cursor-pointer flex-col rounded-2xl border-2 p-2.5 transition-all select-none ${
        !player.alive
          ? 'border-stone-600/60 bg-stone-900/75 opacity-60 grayscale'
          : selected
          ? 'border-[#ffe27a] bg-[#522914]/95 ring-[3px] ring-[#f7cf60] shadow-[0_0_24px_rgba(247,207,96,0.75)]'
          : selectable
          ? 'border-[#f59e0b] bg-[#4a2614]/90 ring-2 ring-[#f59e0b]/70 hover:border-[#ffe27a]'
          : isCurrentTurn
          ? 'border-[#f7cf60] bg-[#462514]/92 shadow-[0_0_20px_rgba(247,207,96,0.4)]'
          : 'border-[#c68d3a]/55 bg-[#331c11]/88 hover:border-[#e6b35c]/80'
      } ${compact ? 'min-w-[168px]' : 'w-[216px] sm:w-[244px] xl:w-[272px] 2xl:w-[296px]'}`}
    >
      {/* Top Identity & Status Row */}
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          {(player.isAi || player.aiTakeover) && (
            <Bot className="h-3.5 w-3.5 shrink-0 text-[#86e3ce]" />
          )}
          <span className="truncate text-xs sm:text-sm font-bold text-[#fff4dc]">{player.name}</span>
          {player.aiTakeover && (
            <span className="shrink-0 rounded bg-amber-500/25 border border-amber-400/60 px-1 text-[9px] font-bold text-amber-200">
              托管
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {roleInfo ? (
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-black leading-none ${ROLE_COLORS[roleInfo.id]}`}
            >
              {roleInfo.name}
            </span>
          ) : (
            <span className="rounded-md border border-[#c99542]/50 bg-[#25150c] px-1.5 py-0.5 text-[10px] font-bold text-[#d8b77a]">
              暗置
            </span>
          )}
        </div>
      </div>

      {/* Middle: Enlarged Character Portrait + Physical HP Card */}
      <div className="flex items-center gap-2.5">
        <div className="relative h-20 w-14 sm:h-24 sm:w-[68px] shrink-0 overflow-hidden rounded-lg border border-[#e7b55c]/75 bg-[#22120a] shadow-md">
          <img
            src={player.character ? player.character.frontImage : CARD_BACKS.character}
            alt={player.character?.name ?? '武将'}
            draggable={false}
            className="h-full w-full object-cover"
          />
          {!player.alive && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-black text-rose-400">
              阵亡
            </div>
          )}
        </div>

        <HpCardStack hp={player.hp} maxHp={player.maxHp} />

        {/* Quick stats column */}
        <div className="flex flex-1 flex-col gap-1.5 min-w-0 text-[11px] text-[#f5dfb3]">
          <div className="font-storybook truncate text-base text-[#ffe7a8]">
            {player.character?.name ?? '选将中'}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[10px] text-[#e0c492]">
            <span className="whitespace-nowrap rounded bg-[#22120a]/85 px-1.5 py-0.5 font-bold">
              手牌 {player.handCount}
            </span>
            <span className="whitespace-nowrap rounded bg-[#22120a]/85 px-1.5 py-0.5 font-bold">
              距 {distance >= 99 ? '—' : distance}
            </span>
          </div>
          {isWaiting && (
            <span className="animate-pulse text-[10px] font-bold text-[#ffd766]">
              思考响应中...
            </span>
          )}
        </div>
      </div>

      {/* Bottom Equipment & Judge Badges (ALL clickable to zoom inspect card!) */}
      {(equipCount > 0 || player.judgeZone.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1 border-t border-[#c68d3a]/30 pt-1.5">
          {player.equipment.weapon && (
            <button
              type="button"
              title="点击查看武器详情"
              onClick={(e) => {
                e.stopPropagation();
                onInspectCard?.(player.equipment.weapon!, player.name);
              }}
              className="inline-flex items-center gap-0.5 rounded bg-rose-950/90 border border-rose-500/60 px-1.5 py-0.5 text-[10px] xl:text-xs font-bold text-rose-100 transition hover:scale-105 hover:border-rose-300"
            >
              <Swords className="h-2.5 w-2.5" />
              {player.equipment.weapon.name}({player.equipment.weapon.attackRange ?? 1})
            </button>
          )}
          {player.equipment.armor && (
            <button
              type="button"
              title="点击查看防具详情"
              onClick={(e) => {
                e.stopPropagation();
                onInspectCard?.(player.equipment.armor!, player.name);
              }}
              className="inline-flex items-center gap-0.5 rounded bg-sky-950/90 border border-sky-400/60 px-1.5 py-0.5 text-[10px] xl:text-xs font-bold text-sky-100 transition hover:scale-105 hover:border-sky-200"
            >
              <Shield className="h-2.5 w-2.5" />
              {player.equipment.armor.name}
            </button>
          )}
          {player.equipment.horse_plus && (
            <button
              type="button"
              title="点击查看防御道具详情"
              onClick={(e) => {
                e.stopPropagation();
                onInspectCard?.(player.equipment.horse_plus!, player.name);
              }}
              className="rounded bg-emerald-950/90 border border-emerald-400/60 px-1.5 py-0.5 text-[10px] xl:text-xs font-bold text-emerald-100 transition hover:scale-105 hover:border-emerald-200"
            >
              +1 {player.equipment.horse_plus.name}
            </button>
          )}
          {player.equipment.horse_minus && (
            <button
              type="button"
              title="点击查看进攻道具详情"
              onClick={(e) => {
                e.stopPropagation();
                onInspectCard?.(player.equipment.horse_minus!, player.name);
              }}
              className="rounded bg-amber-950/90 border border-amber-400/60 px-1.5 py-0.5 text-[10px] xl:text-xs font-bold text-amber-100 transition hover:scale-105 hover:border-amber-200"
            >
              -1 {player.equipment.horse_minus.name}
            </button>
          )}
          {player.judgeZone.map((j, i) => (
            <button
              key={i}
              type="button"
              title="点击查看判定牌详情"
              onClick={(e) => {
                e.stopPropagation();
                onInspectCard?.(j.card, `${player.name} 判定区`);
              }}
              className="inline-flex items-center gap-0.5 rounded bg-purple-950/90 border border-purple-400/60 px-1.5 py-0.5 text-[10px] xl:text-xs font-bold text-purple-100 transition hover:scale-105 hover:border-purple-200"
            >
              <Zap className="h-2.5 w-2.5" />
              {j.asType === 'skill_nvshen' ? '女神' : '时光旅行'}
            </button>
          ))}
        </div>
      )}

      {/* Dying alert pulse */}
      {player.dying && (
        <div className="absolute -top-2.5 right-2 animate-bounce rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white shadow-lg">
          🆘 濒死求球
        </div>
      )}

      {/* Selectable target hint pill */}
      {selectable && (
        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#f5cc68] px-2.5 py-0.5 text-[10px] font-black text-[#3a220c] shadow">
          {selected ? '✓ 已选目标' : '点击选为目标'}
        </div>
      )}
    </motion.div>
  );
}
