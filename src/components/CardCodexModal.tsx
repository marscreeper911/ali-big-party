import { AnimatePresence, motion } from 'framer-motion';
import { BookMarked, Layers, RotateCw, Search, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CARD_BACKS,
  CHARACTERS,
  FULL_GAME_DECK,
  HP_CARD_IMAGES,
  ROLES,
} from '../../shared/cards';
import { Card3D } from './Card3D';

interface CardCodexModalProps {
  open: boolean;
  onClose: () => void;
  onSound?: () => void;
}

type CodexTab =
  | 'all'
  | 'basic'
  | 'skill_imm'
  | 'skill_del'
  | 'weapon'
  | 'armor'
  | 'horse'
  | 'character'
  | 'role_hp';

interface CodexItem {
  id: string;
  name: string;
  tab: Exclude<CodexTab, 'all'>;
  categoryLabel: string;
  frontImage: string;
  altImage?: string;
  backImage: string;
  quantity: number;
  description: string;
  altDescription?: string;
  copiesText?: string[];
  badge?: string;
  isEx?: boolean;
}

const TABS: Array<{ id: CodexTab; label: string }> = [
  { id: 'all', label: '全部 (162张)' },
  { id: 'basic', label: '基本牌 (53)' },
  { id: 'skill_imm', label: '即时技能 (31)' },
  { id: 'skill_del', label: '延时技能 (5)' },
  { id: 'weapon', label: '武器 (10)' },
  { id: 'armor', label: '防具 (3)' },
  { id: 'horse', label: '距离道具 (6)' },
  { id: 'character', label: '武将牌 (34)' },
  { id: 'role_hp', label: '身份 & 体力 (20)' },
];

export function CardCodexModal({ open, onClose, onSound }: CardCodexModalProps) {
  const [tab, setTab] = useState<CodexTab>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<CodexItem | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [showAltWanjian, setShowAltWanjian] = useState(false);

  const allItems = useMemo<CodexItem[]>(() => {
    const items: CodexItem[] = [];

    // Group 108 game card instances by designId
    const byDesign = new Map<string, typeof FULL_GAME_DECK>();
    for (const c of FULL_GAME_DECK) {
      const arr = byDesign.get(c.designId) ?? [];
      arr.push(c);
      byDesign.set(c.designId, arr);
    }

    for (const [, list] of byDesign.entries()) {
      const first = list[0];
      let itemTab: Exclude<CodexTab, 'all'> = 'basic';
      let catLabel = '基本牌';
      if (first.type === 'skill') {
        itemTab = first.subtype === 'delayed' ? 'skill_del' : 'skill_imm';
        catLabel = first.subtype === 'delayed' ? '延时技能牌' : '即时技能牌';
      } else if (first.type === 'equipment') {
        if (first.subtype === 'weapon') {
          itemTab = 'weapon';
          catLabel = `武器 · 攻击范围 ${first.attackRange ?? 1}`;
        } else if (first.subtype === 'armor') {
          itemTab = 'armor';
          catLabel = '防具';
        } else {
          itemTab = 'horse';
          catLabel = first.subtype === 'horse_plus' ? '距离 +1（防御道具）' : '距离 -1（进攻道具）';
        }
      }

      items.push({
        id: first.designId,
        name: first.name,
        tab: itemTab,
        categoryLabel: catLabel,
        frontImage: first.frontImage,
        altImage: first.altWanjianFrontImage,
        backImage: CARD_BACKS.game,
        quantity: list.length,
        description: first.description,
        altDescription: first.wanjianDescription,
        copiesText: list.map((c) => `${c.suitSymbol}${c.rank}${c.isEx ? '(EX)' : ''}`),
        badge: first.attackRange ? `范围${first.attackRange}` : first.distanceModifier ? (first.distanceModifier > 0 ? '+1' : '-1') : undefined,
        isEx: list.some((c) => c.isEx),
      });
    }

    // 34 Characters
    for (const ch of CHARACTERS) {
      items.push({
        id: ch.id,
        name: ch.name,
        tab: 'character',
        categoryLabel: `武将牌 · ${ch.maxHp} 血`,
        frontImage: ch.frontImage,
        backImage: CARD_BACKS.character,
        quantity: 1,
        description: ch.skillDescription,
        badge: `${ch.maxHp}血`,
      });
    }

    // 4 Roles (10 physical cards)
    const roleQty: Record<string, number> = {
      role_ali: 1,
      role_dream_city: 3,
      role_wizard: 4,
      role_seal: 2,
    };
    for (const r of Object.values(ROLES)) {
      items.push({
        id: r.id,
        name: `身份·${r.name}`,
        tab: 'role_hp',
        categoryLabel: `身份牌（${r.alias}）`,
        frontImage: r.frontImage,
        backImage: CARD_BACKS.role,
        quantity: roleQty[r.id] ?? 1,
        description: `胜利目标：${r.victoryCondition}`,
        badge: r.alias,
      });
    }

    // 6 HP Card Faces (0..5)
    for (const hpVal of [5, 4, 3, 2, 1, 0]) {
      items.push({
        id: `hp_${hpVal}`,
        name: `体力牌·${hpVal} 血`,
        tab: 'role_hp',
        categoryLabel: hpVal <= 2 ? '体力牌（AI 绘本补全）' : '体力牌（实体扫描）',
        frontImage: HP_CARD_IMAGES[hpVal],
        backImage: HP_CARD_IMAGES[Math.max(0, hpVal - 1)],
        quantity: hpVal === 4 ? 10 : hpVal === 3 ? 8 : hpVal === 5 ? 2 : 0,
        description:
          hpVal === 0
            ? '0 滴血空星云底卡：角色濒死或阵亡时展示。'
            : `代表角色当前剩余 ${hpVal} 点体力。扣血或回血时体力牌会 3D 翻转切换。`,
        badge: `${hpVal}血`,
      });
    }

    return items;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (tab !== 'all' && item.tab !== tab) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.altDescription?.toLowerCase().includes(q) ?? false) ||
        (item.copiesText?.some((t) => t.toLowerCase().includes(q)) ?? false)
      );
    });
  }, [allItems, tab, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="ali-parchment flex h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl text-[#3a2618]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#d79c3a]/60 bg-[#f3dfba]/95 px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-[#cc3628]" />
            <h2 className="font-storybook text-lg sm:text-2xl text-[#4a2612]">
              《阿狸大聚会》全牌卡片册
            </h2>
            <span className="hidden sm:inline rounded-full bg-[#e6c486] px-2.5 py-0.5 text-xs font-bold text-[#5a3518]">
              收录全部 162 张实体牌 + 补全卡面
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#cc3628] p-1.5 text-white shadow hover:bg-[#b22b1e]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Functional Category Tabs */}
        <div className="space-y-2 border-b border-[#d79c3a]/40 bg-[#fbf2dd] px-3.5 py-2.5 sm:px-5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#8c6640]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索卡牌名、技能关键词（如：摸牌、距离、判定、魔法、EX、春节...）"
              className="w-full rounded-xl border-2 border-[#d8a449] bg-[#fffcf4] py-2 pl-9 pr-8 text-xs sm:text-sm font-semibold text-[#3a2618] outline-none focus:border-[#cc3628]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 rounded-full p-0.5 text-[#8c6640] hover:bg-[#ebd4a7]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="ali-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onSound?.();
                  setTab(t.id);
                }}
                className={`shrink-0 rounded-xl px-3 py-1 text-xs font-bold transition ${
                  tab === t.id
                    ? 'bg-[#cc3628] text-white shadow'
                    : 'border border-[#d79c3a]/50 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f4ddb0]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cards Grid */}
        <div className="ali-scroll flex-1 overflow-y-auto bg-[#f9eed8]/70 p-3 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-sm font-bold text-[#8a6541]">
              没有找到与「{query}」匹配的卡牌，换个关键词试试吧！
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSound?.();
                    setSelected(item);
                    setFlipped(false);
                    setShowAltWanjian(false);
                  }}
                  className="group flex flex-col items-center rounded-2xl border-2 border-[#d79c3a]/50 bg-[#fffaf0] p-2.5 text-left shadow-xs transition hover:-translate-y-1 hover:border-[#cc3628] hover:shadow-md"
                >
                  <div className="relative w-full aspect-[5/7] overflow-hidden rounded-xl bg-[#fcfaf5] shadow">
                    <img
                      src={item.frontImage}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    {item.quantity > 0 && (
                      <span className="absolute right-1.5 top-1.5 rounded-full bg-[#3a2212]/85 px-2 py-0.5 text-[10px] font-black text-[#ffe6a3] shadow">
                        ×{item.quantity}
                      </span>
                    )}
                    {item.isEx && (
                      <span className="absolute left-1.5 bottom-1.5 rounded bg-[#b91c1c] px-1.5 py-0.5 text-[9px] font-black italic text-[#fff2c2]">
                        含EX
                      </span>
                    )}
                  </div>
                  <div className="mt-2 w-full">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-storybook truncate text-sm sm:text-base text-[#3a2618]">
                        {item.name}
                      </span>
                      {item.badge && (
                        <span className="shrink-0 rounded bg-[#efe0bf] px-1.5 py-0.5 text-[10px] font-bold text-[#7a4b20]">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#7c5938]">
                      {item.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Enlarged 3D Card Detail Sub-Modal */}
        <AnimatePresence>
          {selected && (
            <div
              className="fixed inset-0 z-60 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-xs"
              onClick={() => setSelected(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={(e) => e.stopPropagation()}
                className="ali-parchment ali-scroll max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl p-4 sm:p-6"
              >
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <Card3D
                      frontImage={
                        showAltWanjian && selected.altImage
                          ? selected.altImage
                          : selected.frontImage
                      }
                      backImage={selected.backImage}
                      faceDown={flipped}
                      size="lg"
                      onClick={() => {
                        onSound?.();
                        setFlipped((f) => !f);
                      }}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSound?.();
                          setFlipped((f) => !f);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-[#d79c3a] bg-[#fffaf0] px-2.5 py-1 text-xs font-bold text-[#5a3518] hover:bg-[#f4ddb0]"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        3D 翻看卡背
                      </button>
                      {selected.altImage && (
                        <button
                          type="button"
                          onClick={() => {
                            onSound?.();
                            setShowAltWanjian((v) => !v);
                          }}
                          className="flex items-center gap-1 rounded-lg bg-[#cc3628] px-2.5 py-1 text-xs font-bold text-white"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {showAltWanjian ? '看原版卡面' : '看万箭齐发版'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-storybook text-2xl text-[#4a2612]">{selected.name}</h3>
                      <button
                        type="button"
                        onClick={() => setSelected(null)}
                        className="rounded-lg bg-[#e9d1a3] p-1 text-[#5a3518]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                      <span className="rounded-full bg-[#cc3628]/15 px-2.5 py-0.5 text-[#b82d1e]">
                        {selected.categoryLabel}
                      </span>
                      {selected.quantity > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#3a2212]/10 px-2.5 py-0.5 text-[#5a3518]">
                          <Layers className="h-3 w-3" />
                          牌库共 {selected.quantity} 张
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#d79c3a]/50 bg-[#fffaf0] p-3 text-xs sm:text-sm leading-relaxed text-[#3a2618]">
                      {showAltWanjian && selected.altDescription
                        ? selected.altDescription
                        : selected.description}
                    </div>

                    {selected.copiesText && selected.copiesText.length > 0 && (
                      <div>
                        <div className="mb-1 text-xs font-bold text-[#6e4b2c]">
                          整副牌库花色与点数分布：
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {selected.copiesText.map((txt, i) => {
                            const isRed = txt.includes('♥') || txt.includes('♦');
                            return (
                              <span
                                key={i}
                                className={`rounded-md border border-[#d79c3a]/50 bg-white px-2 py-0.5 text-xs font-black ${
                                  isRed ? 'text-rose-600' : 'text-stone-900'
                                }`}
                              >
                                {txt}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
