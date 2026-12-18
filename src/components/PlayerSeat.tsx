import { motion } from 'framer-motion';
import { Bot, Lock, Shield, Swords, Zap } from 'lucide-react';
import { CARD_BACKS, ROLES } from '../../shared/cards';
import type { GameCardInstance, JudgeCardEntry, PlayerPublicView } from '../../shared/types';
import { HpCardStack } from './HpCardStack';

export interface PrivatePlayerNote {
  tags: string[];
  customText: string;
}

interface PlayerSeatProps {
  player: PlayerPublicView;
  distance: number;
  isCurrentTurn: boolean;
  isWaiting: boolean;
  selectable: boolean;
  selected: boolean;
  justDamaged?: boolean;
  privateNote?: PrivatePlayerNote;
  onSelect: () => void;
  onInspect: () => void;
  onInspectCard?: (card: GameCardInstance, ownerName: string) => void;
  onInspectJudge?: (entry: JudgeCardEntry, ownerName: string) => void;
  onRightClick?: (e: React.MouseEvent) => void;
  compact?: boolean;
}

const ROLE_COLORS: Record<string, string> = {
  role_ali: 'bg-[#d94235] text-white border-[#ffcf70]',
  role_dream_city: 'bg-[#2d826e] text-white border-[#a8f0da]',
  role_wizard: 'bg-[#7c3aed] text-white border-[#e0c3ff]',
  role_seal: 'bg-[#d97706] text-white border-[#fde68a]',
};

const TAG_STYLES: Record<string, string> = {
  像梦之城: 'bg-emerald-950/95 border-emerald-400/70 text-emerald-200',
  像巫师: 'bg-purple-950/95 border-purple-400/70 text-purple-200',
  像封印: 'bg-amber-950/95 border-amber-400/70 text-amber-200',
  疑似队友: 'bg-sky-950/95 border-sky-400/70 text-sky-200',
  重点集火: 'bg-rose-950/95 border-rose-400/70 text-rose-200',
  '有魔法/闪': 'bg-indigo-950/95 border-indigo-400/70 text-indigo-200',
};

export function PlayerSeat({
  player,
  distance,
  isCurrentTurn,
  isWaiting,
  selectable,
  selected,
  justDamaged = false,
  privateNote,
  onSelect,
  onInspect,
  onInspectCard,
  onInspectJudge,
  onRightClick,
  compact = false,
}: PlayerSeatProps) {
  const roleInfo = player.role ? ROLES[player.role] : null;
  const equipCount = Object.values(player.equipment).filter(Boolean).length;
  const hasNote = Boolean(
    privateNote && (privateNote.tags.length > 0 || privateNote.customText.trim().length > 0)
  );

  return (
    <motion.div
      data-player-id={player.playerId}
      animate={
        justDamaged
          ? { x: [0, -7, 7, -4, 4, 0], scale: [1, 1.03, 0.98, 1] }
          : { x: 0, scale: 1 }
      }
      transition={{ duration: 0.36 }}
      whileHover={selectable ? { scale: 1.03, y: -2 } : undefined}
      onClick={() => {
        if (selectable) onSelect();
        else onInspect();
      }}
      onContextMenu={(e) => {
        if (onRightClick) {
          e.preventDefault();
          onRightClick(e);
        }
      }}
      title="左键查看武将 / 选为目标 · 右键添加仅自己可见的身份猜测标记"
      className={`relative flex cursor-pointer flex-col rounded-2xl border-2 transition-colors select-none ${
        compact ? 'p-1.5 w-[184px] lg:w-[198px] xl:w-[216px] 2xl:w-[234px]' : 'p-2 w-[206px] lg:w-[224px] xl:w-[248px] 2xl:w-[266px]'
      } ${
        !player.alive
          ? 'border-stone-600/60 bg-stone-900/75 opacity-60 grayscale'
          : justDamaged
          ? 'border-rose-400 bg-rose-950/90 ring-[3px] ring-rose-500/80 shadow-[0_0_26px_rgba(244,63,94,0.85)]'
          : selected
          ? 'border-[#ffe27a] bg-[#522914]/95 ring-[3px] ring-[#f7cf60] shadow-[0_0_24px_rgba(247,207,96,0.75)]'
          : selectable
          ? 'border-[#f59e0b] bg-[#4a2614]/90 ring-2 ring-[#f59e0b]/70 hover:border-[#ffe27a]'
          : isCurrentTurn
          ? 'border-[#f7cf60] bg-[#462514]/94 shadow-[0_0_20px_rgba(247,207,96,0.45)]'
          : 'border-[#c68d3a]/55 bg-[#331c11]/88 hover:border-[#e6b35c]/80'
      }`}
    >
      {/* Top Identity & Status Row */}
      <div className="mb-1 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <span className="shrink-0 rounded bg-[#1d1008]/90 px-1 py-0.5 text-[9px] font-black text-[#e5be72]">
            #{player.seatIndex + 1}
          </span>
          {(player.isAi || player.aiTakeover) && (
            <Bot className="h-3 w-3 shrink-0 text-[#86e3ce]" />
          )}
          <span className="truncate text-[11px] xl:text-xs font-bold text-[#fff4dc]">
            {player.name}
          </span>
          {player.aiTakeover && (
            <span className="shrink-0 rounded bg-amber-500/25 border border-amber-400/60 px-1 text-[9px] font-bold text-amber-200">
              托管
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {roleInfo ? (
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9px] xl:text-[10px] font-black leading-none ${ROLE_COLORS[roleInfo.id]}`}
            >
              {roleInfo.name}
            </span>
          ) : (
            <span className="rounded-md border border-[#c99542]/50 bg-[#25150c] px-1.5 py-0.5 text-[9px] xl:text-[10px] font-bold text-[#d8b77a]">
              暗置
            </span>
          )}
        </div>
      </div>

      {/* Middle: Character Portrait + Physical HP Card + Quick Stats */}
      <div className="flex items-center gap-2">
        <div
          className={`relative shrink-0 overflow-hidden rounded-lg border border-[#e7b55c]/75 bg-[#22120a] shadow-md ${
            compact ? 'h-[66px] w-[47px] xl:h-[74px] xl:w-[53px]' : 'h-[76px] w-[54px] xl:h-[84px] xl:w-[60px]'
          }`}
        >
          <img
            src={player.character ? player.character.frontImage : CARD_BACKS.character}
            alt={player.character?.name ?? '武将'}
            draggable={false}
            className="h-full w-full object-cover"
          />
          {!player.alive && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/65 text-[11px] font-black text-rose-400">
              阵亡
            </div>
          )}
        </div>

        <HpCardStack hp={player.hp} maxHp={player.maxHp} compact />

        {/* Quick stats column */}
        <div className="flex flex-1 flex-col gap-1 min-w-0 text-[10px] text-[#f5dfb3]">
          <div className="font-storybook truncate text-sm xl:text-base text-[#ffe7a8] leading-tight">
            {player.character?.name ?? '选将中'}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] xl:text-[10px] text-[#e0c492]">
            <span className="whitespace-nowrap rounded bg-[#22120a]/85 px-1.5 py-0.5 font-bold">
              牌 {player.handCount}
            </span>
            <span className="whitespace-nowrap rounded bg-[#22120a]/85 px-1.5 py-0.5 font-bold">
              距 {distance >= 99 ? '—' : distance}
            </span>
          </div>
          {isWaiting && (
            <span className="animate-pulse text-[9px] xl:text-[10px] font-bold text-[#ffd766]">
              思考响应中...
            </span>
          )}
        </div>
      </div>

      {/* Private Right-Click Personal Identity Guess Notes (visible ONLY to viewer!) */}
      {hasNote && privateNote && (
        <div className="mt-1 flex flex-wrap items-center gap-1 border-t border-[#f5cc68]/20 pt-1">
          <Lock className="h-2.5 w-2.5 shrink-0 text-[#f7cf73]/80" />
          {privateNote.tags.map((tag) => (
            <span
              key={tag}
              className={`rounded border px-1 py-0.5 text-[9px] font-black leading-none ${
                TAG_STYLES[tag] ?? 'bg-amber-950/90 border-amber-400/60 text-amber-100'
              }`}
            >
              {tag}
            </span>
          ))}
          {privateNote.customText.trim() && (
            <span className="max-w-full truncate rounded bg-[#1d1109]/90 border border-[#f5cc68]/40 px-1.5 py-0.5 text-[9px] font-bold text-[#ffe6a6]">
              {privateNote.customText.trim()}
            </span>
          )}
        </div>
      )}

      {/* Bottom Equipment & Judge Badges (ALL clickable to zoom inspect card!) */}
      {(equipCount > 0 || player.judgeZone.length > 0) && (
        <div className="mt-1.5 flex flex-wrap gap-1 border-t border-[#c68d3a]/30 pt-1">
          {player.equipment.weapon && (
            <button
              type="button"
              title="点击查看武器详情"
              onClick={(e) => {
                e.stopPropagation();
                onInspectCard?.(player.equipment.weapon!, player.name);
              }}
              className="inline-flex items-center gap-0.5 rounded bg-rose-950/90 border border-rose-500/60 px-1.5 py-0.5 text-[9px] xl:text-[10px] font-bold text-rose-100 transition hover:scale-105 hover:border-rose-300"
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
              className="inline-flex items-center gap-0.5 rounded bg-sky-950/90 border border-sky-400/60 px-1.5 py-0.5 text-[9px] xl:text-[10px] font-bold text-sky-100 transition hover:scale-105 hover:border-sky-200"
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
              className="rounded bg-emerald-950/90 border border-emerald-400/60 px-1.5 py-0.5 text-[9px] xl:text-[10px] font-bold text-emerald-100 transition hover:scale-105 hover:border-emerald-200"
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
              className="rounded bg-amber-950/90 border border-amber-400/60 px-1.5 py-0.5 text-[9px] xl:text-[10px] font-bold text-amber-100 transition hover:scale-105 hover:border-amber-200"
            >
              -1 {player.equipment.horse_minus.name}
            </button>
          )}
          {player.judgeZone.map((j, i) => (
            <button
              key={i}
              type="button"
              title="点击查看判定牌详情与放置者"
              onClick={(e) => {
                e.stopPropagation();
                if (onInspectJudge) {
                  onInspectJudge(j, `${player.name} 判定区`);
                } else {
                  onInspectCard?.(j.card, `${player.name} 判定区`);
                }
              }}
              className="inline-flex items-center gap-0.5 rounded bg-purple-950/90 border border-purple-400/60 px-1.5 py-0.5 text-[9px] xl:text-[10px] font-bold text-purple-100 transition hover:scale-105 hover:border-purple-200"
            >
              <Zap className="h-2.5 w-2.5" />
              {j.asType === 'skill_nvshen' ? '女神' : '时光旅行'}
            </button>
          ))}
        </div>
      )}

      {/* Dying alert pulse */}
      {player.dying && (
        <div className="absolute -top-2.5 right-2 animate-bounce rounded-full bg-rose-600 px-2 py-0.5 text-[9px] font-black text-white shadow-lg">
          🆘 濒死求球
        </div>
      )}

      {/* Selectable target hint pill */}
      {selectable && (
        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#f5cc68] px-2.5 py-0.5 text-[9px] font-black text-[#3a220c] shadow">
          {selected ? '✓ 已选目标' : '点击选为目标'}
        </div>
      )}
    </motion.div>
  );
}
