import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { ROLES } from '../../shared/cards';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
  onStartPractice: () => void;
  onSound?: () => void;
}

const STEPS = [
  {
    title: '第 1 步：认识四大身份与胜利目标',
    subtitle: '开局每人暗抽 1 张身份牌，只有「阿狸」立即公开亮出！',
    cards: [
      { img: ROLES.role_ali.frontImage, name: '阿狸（明置）', note: '消灭所有巫师和封印' },
      { img: ROLES.role_dream_city.frontImage, name: '梦之城（忠）', note: '死保阿狸，同胜同负' },
      { img: ROLES.role_wizard.frontImage, name: '巫师（反）', note: '集火击杀阿狸即胜' },
      { img: ROLES.role_seal.frontImage, name: '封印（内）', note: '先清场，最后单挑赢阿狸' },
    ],
    bullets: [
      '5 人及以上局时，阿狸额外 +1 点体力上限（4 人及以下不加血）。',
      '任何人击杀「巫师」立刻摸 3 张牌；阿狸若误杀「梦之城」，须弃光所有手牌与装备！',
    ],
  },
  {
    title: '第 2 步：三张最核心的基本牌',
    subtitle: '掌握「杀」「闪！」「球！」，你就已经会玩 70% 了！',
    cards: [
      { img: '/assets/processed/cards/game/basic_sha.webp', name: '杀（每回合限1次）', note: '打攻击范围内1人扣1血' },
      { img: '/assets/processed/cards/game/basic_shan.webp', name: '闪！（回合外防身）', note: '被杀时打出，抵消伤害' },
      { img: '/assets/processed/cards/game/basic_qiu.webp', name: '球！（回血救命）', note: '出牌回1血 / 濒死救人' },
    ],
    bullets: [
      '满血时不能主动吃「球！」；当任何人血量降到 ≤0 进入濒死时，全场逆时针依次询问是否出「球！」救活到 1 血。',
      '初始攻击范围为 1（只能杀左右紧挨着的邻居），装备武器或「-1」道具就能打到更远的对手！',
    ],
  },
  {
    title: '第 3 步：你的回合怎么走？（6 个阶段）',
    subtitle: '由阿狸开始按逆时针轮流行动，平时只需关注「摸牌 → 出牌 → 弃牌」',
    cards: [
      { img: '/assets/processed/cards/hp/hp_4.webp', name: '体力 = 手牌上限', note: '4血最多留4张手牌' },
      { img: '/assets/processed/cards/game/skill_nvshen.webp', name: '判定区（后进先出）', note: '中了女神非红桃跳过出牌' },
      { img: '/assets/processed/cards/game/skill_shiguanglvxing.webp', name: '时光旅行', note: '黑桃2~9扣3血，否则传下家' },
    ],
    bullets: [
      '① 开始阶段（如预言之龙观星）→ ② 判定阶段 → ③ 摸牌阶段（默认摸 2 张）',
      '④ 出牌阶段（想出几张出几张，默认限 1 张杀）→ ⑤ 弃牌阶段（手牌超过当前血量需弃掉多余手牌）→ ⑥ 结束阶段。',
    ],
  },
  {
    title: '第 4 步：技能牌与「魔法」无懈机制',
    subtitle: '关键问题：「魔法」能抵消哪些牌？',
    cards: [
      { img: '/assets/processed/cards/game/skill_mofa.webp', name: '魔法（无懈可击）', note: '仅抵消「技能牌」效果' },
      { img: '/assets/processed/cards/game/skill_beiwo.webp', name: '被窝（摸2张）', note: '可被魔法抵消' },
      { img: '/assets/processed/cards/game/skill_shengdankuaile.webp', name: '圣诞快乐（拆1牌）', note: '可被魔法抵消' },
      { img: '/assets/processed/cards/game/skill_lansemengxiang.webp', name: '蓝色梦想（距1顺1）', note: '可被魔法抵消' },
    ],
    bullets: [
      '✅ 「魔法」可以抵消所有【技能牌】（被窝、圣诞快乐、蓝色梦想、秘密、礼拜日、功课、礼物、家庭聚餐、好牌、女神、时光旅行，甚至另一张魔法）对一名角色的效果！',
      '❌ 「魔法」不能抵消【基本牌（杀/闪/球）】、【装备牌】或普通武将技能（且「我相信」发起的决斗不可被魔法抵消）。',
    ],
  },
  {
    title: '第 5 步：装备区与武将主/被动技能',
    subtitle: '忘记任何装备或武将效果？直接点击卡片或装备徽章就能放大看！',
    cards: [
      { img: '/assets/processed/cards/game/equip_chunjie.webp', name: '春节（无限出杀）', note: '点击装备徽章随时看效果' },
      { img: '/assets/processed/cards/game/equip_tuzixingqiu.webp', name: '兔子星球（防具）', note: '需要闪时可判定红=闪' },
      { img: '/assets/processed/cards/characters/char_shuguang.webp', name: '曙光（红牌转杀）', note: '出牌区上方有发光技能键' },
      { img: '/assets/processed/cards/characters/char_xunlongji.webp', name: '驯龙记（强力）', note: '任意手牌可当魔法，注意别误点！' },
    ],
    bullets: [
      '主动转牌技能（如「曙光·红牌转杀」「遥望·重铸」）会在手牌正上方亮起醒目金红技能按钮，点一下再选牌即可发动！',
      '如果抽到「驯龙记」（任意手牌皆可当魔法），别人放技能牌时若不想浪费手牌，请直接点「不抵消（跳过）」即可。',
    ],
  },
];

export function TutorialModal({
  open,
  onClose,
  onStartPractice,
  onSound,
}: TutorialModalProps) {
  const [step, setStep] = useState(0);
  const [quizAnswer, setQuizAnswer] = useState<string | null>(null);

  if (!open) return null;

  const isQuizStep = step === STEPS.length;
  const current = !isQuizStep ? STEPS[step] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2.5 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="ali-parchment flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl text-[#3a2618]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#d79c3a]/60 bg-[#f3dfba]/95 px-4 py-3">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[#cc3628]" />
            <h2 className="font-storybook text-lg sm:text-2xl text-[#4a2612]">
              新手 1 分钟速成教程
            </h2>
            <span className="rounded-full bg-[#e6c486] px-2.5 py-0.5 text-xs font-bold text-[#5a3518]">
              {step + 1} / {STEPS.length + 1}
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

        {/* Body */}
        <div className="ali-scroll flex-1 overflow-y-auto p-4 sm:p-6">
          <AnimatePresence mode="wait">
            {!isQuizStep && current ? (
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div>
                  <h3 className="font-storybook text-xl sm:text-2xl text-[#4a2612]">
                    {current.title}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm font-semibold text-[#7c5938]">
                    {current.subtitle}
                  </p>
                </div>

                {/* Card Visuals */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {current.cards.map((c) => (
                    <div
                      key={c.name}
                      className="flex flex-col items-center rounded-2xl border border-[#d79c3a]/55 bg-[#fffaf0] p-2 text-center shadow-xs"
                    >
                      <img
                        src={c.img}
                        alt={c.name}
                        className="w-24 sm:w-28 aspect-[5/7] rounded-lg object-cover shadow"
                      />
                      <div className="mt-1.5 text-xs font-black text-[#4a2612]">{c.name}</div>
                      <div className="mt-0.5 text-[11px] leading-snug text-[#7c5938]">{c.note}</div>
                    </div>
                  ))}
                </div>

                {/* Key Takeaways */}
                <div className="space-y-2 rounded-2xl border border-[#d79c3a]/50 bg-[#fffaf0] p-3.5 text-xs sm:text-sm leading-relaxed text-[#4a301a]">
                  {current.bullets.map((b, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#cc3628]" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : (
              /* Step 6: Mini Interactive Quiz + 1-Click Guided Practice Launch! */
              <motion.div
                key="quiz"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-4 text-center"
              >
                <h3 className="font-storybook text-2xl text-[#4a2612]">
                  🎉 小测验：实战准备好了吗？
                </h3>
                <div className="rounded-2xl border border-[#d79c3a]/60 bg-[#fffaf0] p-4 text-left">
                  <div className="text-sm font-black text-[#4a2612]">
                    随堂问答：对手对你打出一张「杀」，你手里只有一张「魔法」，能用「魔法」抵消这张「杀」吗？
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSound?.();
                        setQuizAnswer('wrong');
                      }}
                      className={`rounded-xl border-2 px-3 py-2.5 text-left text-xs font-bold transition ${
                        quizAnswer === 'wrong'
                          ? 'border-rose-500 bg-rose-50 text-rose-800'
                          : 'border-[#d79c3a]/50 bg-white hover:bg-[#fbf1db]'
                      }`}
                    >
                      A. 可以，魔法能抵消任何牌
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSound?.();
                        setQuizAnswer('right');
                      }}
                      className={`rounded-xl border-2 px-3 py-2.5 text-left text-xs font-bold transition ${
                        quizAnswer === 'right'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-[#d79c3a]/50 bg-white hover:bg-[#fbf1db]'
                      }`}
                    >
                      B. 不可以，魔法只能抵消「技能牌」，杀需要用「闪！」抵消
                    </button>
                  </div>
                  {quizAnswer && (
                    <div
                      className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ${
                        quizAnswer === 'right'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-rose-100 text-rose-900'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {quizAnswer === 'right'
                        ? '回答正确！你已经完全掌握核心规则啦！'
                        : '差一点哦~ 记住：「魔法」只针对技能牌（如被窝、圣诞快乐、女神等），抵消「杀」要用「闪！」。'}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border-2 border-[#d79c3a] bg-gradient-to-b from-[#fff8e3] to-[#f7e2b5] p-4">
                  <div className="font-storybook text-xl text-[#4a2612]">
                    来一局「新手慢速热身局」边玩边学！
                  </div>
                  <p className="mt-1 text-xs text-[#6e4b2c]">
                    点击下方按钮将为你自动开启一局 <strong>4 人新手慢速人机局</strong>，并贴心为你临时开启「出牌合法性高亮提示」（随时可在设置中关闭）。
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSound?.();
                      onClose();
                      onStartPractice();
                    }}
                    className="ali-btn-primary mt-3 inline-flex items-center gap-2 rounded-xl px-7 py-3 text-sm sm:text-base font-black"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    立即进入新手教学热身局
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Nav */}
        <div className="flex items-center justify-between border-t-2 border-[#d79c3a]/50 bg-[#f3dfba]/95 px-4 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => {
              onSound?.();
              setStep((s) => Math.max(0, s - 1));
            }}
            className="ali-btn-gold flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs sm:text-sm font-black disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            上一步
          </button>

          <div className="flex gap-1.5">
            {Array.from({ length: STEPS.length + 1 }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onSound?.();
                  setStep(i);
                }}
                className={`h-2.5 rounded-full transition-all ${
                  i === step ? 'w-6 bg-[#cc3628]' : 'w-2.5 bg-[#cfa25a]'
                }`}
              />
            ))}
          </div>

          {step < STEPS.length ? (
            <button
              type="button"
              onClick={() => {
                onSound?.();
                setStep((s) => Math.min(STEPS.length, s + 1));
              }}
              className="ali-btn-primary flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs sm:text-sm font-black"
            >
              下一步
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="ali-btn-gold rounded-xl px-4 py-1.5 text-xs sm:text-sm font-black"
            >
              完成教程
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
