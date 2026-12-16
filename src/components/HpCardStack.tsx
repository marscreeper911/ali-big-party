import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { HP_CARD_IMAGES } from '../../shared/cards';

interface HpCardStackProps {
  hp: number;
  maxHp: number;
  compact?: boolean;
}

export function HpCardStack({ hp, maxHp, compact = false }: HpCardStackProps) {
  const clamped = Math.max(0, Math.min(5, hp));
  const prevHpRef = useRef(hp);
  const [delta, setDelta] = useState<{ val: number; key: number } | null>(null);

  useEffect(() => {
    if (hp !== prevHpRef.current) {
      const diff = hp - prevHpRef.current;
      setDelta({ val: diff, key: Date.now() });
      prevHpRef.current = hp;
      const t = setTimeout(() => setDelta(null), 1100);
      return () => clearTimeout(t);
    }
  }, [hp]);

  const imgUrl = HP_CARD_IMAGES[clamped] ?? HP_CARD_IMAGES[0];

  return (
    <div className="relative flex flex-col items-center">
      <div
        className={`perspective-1200 relative overflow-hidden rounded-lg border border-[#7288e0]/60 shadow-[0_4px_12px_rgba(12,18,52,0.5)] ${
          compact ? 'h-14 w-10' : 'h-20 w-14 sm:h-24 sm:w-[68px]'
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={clamped}
            src={imgUrl}
            alt={`体力 ${clamped}`}
            draggable={false}
            initial={{ rotateY: 90, opacity: 0.4, scale: 0.92 }}
            animate={{ rotateY: 0, opacity: 1, scale: 1 }}
            exit={{ rotateY: -90, opacity: 0.4, scale: 0.92 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="h-full w-full object-cover"
          />
        </AnimatePresence>

        {/* Crisp numeric pill overlay */}
        <div className="absolute bottom-0.5 inset-x-0.5 rounded bg-[#18224a]/80 text-center text-[10px] font-bold text-[#f6f1ff] backdrop-blur-xs">
          {Math.max(0, hp)}/{maxHp}
        </div>
      </div>

      {/* Floating +1 / -1 HP feedback badge */}
      <AnimatePresence>
        {delta && (
          <motion.div
            key={delta.key}
            initial={{ opacity: 0, y: 8, scale: 0.7 }}
            animate={{ opacity: 1, y: -18, scale: 1.15 }}
            exit={{ opacity: 0, y: -34, scale: 0.9 }}
            transition={{ duration: 0.7 }}
            className={`pointer-events-none absolute -top-2 z-20 rounded-full px-2 py-0.5 text-xs font-black shadow-lg ${
              delta.val > 0
                ? 'bg-emerald-500 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            {delta.val > 0 ? `+${delta.val}` : delta.val}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
