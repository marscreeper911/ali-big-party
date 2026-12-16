import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RULEBOOK_PAGES } from '../../shared/cards';

interface FlipbookModalProps {
  open: boolean;
  onClose: () => void;
  onPageTurn?: () => void;
}

// Desktop spreads: [leftIdx | null, rightIdx | null]
const DESKTOP_SPREADS: Array<[number | null, number | null]> = [
  [null, 0], // 封面
  [1, 2], // 目录 + 第1页
  [3, 4], // 第2页 + 第3页
  [5, 6], // 第4页 + 第5页
  [7, 8], // 第6页 + 第7页
  [9, 10], // 第8页 + 第9页
  [11, null], // 封底
];

interface FlipAnimState {
  fromSpread: number;
  toSpread: number;
  dir: 1 | -1;
}

export function FlipbookModal({ open, onClose, onPageTurn }: FlipbookModalProps) {
  const [spreadIdx, setSpreadIdx] = useState(0); // desktop 0..6
  const [mobilePageIdx, setMobilePageIdx] = useState(0); // mobile 0..11
  const [mobileDir, setMobileDir] = useState<1 | -1>(1);
  const [flipping, setFlipping] = useState<FlipAnimState | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 860 : true
  );
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 860);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const triggerSpreadFlip = useCallback(
    (target: number) => {
      if (flipping) return;
      const clamped = Math.max(0, Math.min(DESKTOP_SPREADS.length - 1, target));
      if (clamped === spreadIdx) return;
      onPageTurn?.();
      setFlipping({
        fromSpread: spreadIdx,
        toSpread: clamped,
        dir: clamped > spreadIdx ? 1 : -1,
      });
    },
    [flipping, spreadIdx, onPageTurn]
  );

  const goNext = useCallback(() => {
    if (isDesktop) {
      triggerSpreadFlip(spreadIdx + 1);
    } else if (mobilePageIdx < RULEBOOK_PAGES.length - 1) {
      setMobileDir(1);
      onPageTurn?.();
      setMobilePageIdx((p) => Math.min(RULEBOOK_PAGES.length - 1, p + 1));
    }
  }, [isDesktop, triggerSpreadFlip, spreadIdx, mobilePageIdx, onPageTurn]);

  const goPrev = useCallback(() => {
    if (isDesktop) {
      triggerSpreadFlip(spreadIdx - 1);
    } else if (mobilePageIdx > 0) {
      setMobileDir(-1);
      onPageTurn?.();
      setMobilePageIdx((p) => Math.max(0, p - 1));
    }
  }, [isDesktop, triggerSpreadFlip, spreadIdx, mobilePageIdx, onPageTurn]);

  const jumpToPage = (idx: number) => {
    if (isDesktop) {
      const targetSp = DESKTOP_SPREADS.findIndex(([l, r]) => l === idx || r === idx);
      if (targetSp >= 0) triggerSpreadFlip(targetSp);
    } else {
      setMobileDir(idx >= mobilePageIdx ? 1 : -1);
      onPageTurn?.();
      setMobilePageIdx(idx);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, goNext, goPrev]);

  if (!open) return null;

  const activeSpreadIdx = flipping ? flipping.toSpread : spreadIdx;
  const activeIndices: number[] = isDesktop
    ? DESKTOP_SPREADS[activeSpreadIdx].filter((n): n is number => n !== null)
    : [mobilePageIdx];

  const canPrev = isDesktop ? spreadIdx > 0 && !flipping : mobilePageIdx > 0;
  const canNext = isDesktop
    ? spreadIdx < DESKTOP_SPREADS.length - 1 && !flipping
    : mobilePageIdx < RULEBOOK_PAGES.length - 1;

  // Compute desktop base & turning leaf pages during a real book-spine page turn!
  const [curL, curR] = DESKTOP_SPREADS[spreadIdx];
  const [fromL, fromR] = flipping ? DESKTOP_SPREADS[flipping.fromSpread] : [curL, curR];
  const [toL, toR] = flipping ? DESKTOP_SPREADS[flipping.toSpread] : [curL, curR];

  // Static desk pages underneath the turning leaf:
  const baseLeftIdx = flipping ? (flipping.dir === 1 ? fromL : toL) : curL;
  const baseRightIdx = flipping ? (flipping.dir === 1 ? toR : fromR) : curR;

  // Turning leaf front & back faces:
  const leafFrontIdx = flipping ? (flipping.dir === 1 ? fromR : fromL) : null;
  const leafBackIdx = flipping ? (flipping.dir === 1 ? toL : toR) : null;

  const renderPageFace = (pageIndex: number | null, side: 'left' | 'right') => {
    if (pageIndex === null) {
      return (
        <div className="h-full w-full bg-[radial-gradient(circle_at_center,#382214_0%,#24150c_100%)]" />
      );
    }
    const page = RULEBOOK_PAGES[pageIndex];
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#fbf4e4]">
        <img
          src={page.image}
          alt={page.label}
          draggable={false}
          className="h-full w-full object-contain"
        />
        {/* Realistic book spine gutter crease shading */}
        {side === 'left' ? (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-black/28 via-black/10 to-transparent" />
        ) : (
          <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-black/28 via-black/10 to-transparent" />
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94 }}
        onClick={(e) => e.stopPropagation()}
        className="ali-parchment relative flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl"
      >
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#d79c3a]/60 bg-[#f3dfba]/90 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#c83e2b]" />
            <h2 className="font-storybook text-lg sm:text-xl text-[#4a2612]">
              《阿狸大聚会》官方玩法说明书
            </h2>
            <span className="hidden sm:inline rounded-full bg-[#e6c486] px-2.5 py-0.5 text-xs font-semibold text-[#5a3518]">
              {activeIndices.map((i) => RULEBOOK_PAGES[i].label).join(' · ')}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
              className="rounded-lg border border-[#c99038] bg-[#fff8e7] p-1.5 text-[#5a3518] hover:bg-[#fae4b7]"
              title="缩小"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="w-11 text-center text-xs font-bold text-[#5a3518]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.35).toFixed(2))))}
              className="rounded-lg border border-[#c99038] bg-[#fff8e7] p-1.5 text-[#5a3518] hover:bg-[#fae4b7]"
              title="放大阅读"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-2 rounded-lg bg-[#cc3628] p-1.5 text-white shadow hover:bg-[#b22b1e]"
              title="关闭说明书"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Interactive Physical Flipbook Stage */}
        <div
          className="ali-scroll relative flex flex-1 items-center justify-center overflow-auto bg-[radial-gradient(circle_at_center,#4c2f1d_0%,#24150c_100%)] p-3 sm:p-6"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
            touchStartX.current = null;
            if (dx < -45) goNext();
            else if (dx > 45) goPrev();
          }}
        >
          {isDesktop ? (
            /* ==================== DESKTOP TRUE BOOK-SPINE LEAF FLIP ==================== */
            <div
              style={{
                perspective: '2200px',
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
                transition: 'transform 0.25s ease',
              }}
              className="relative flex select-none"
            >
              {/* Book Container: Fixed 2-page geometry with layered paper-edge thickness */}
              <div
                className="relative flex"
                style={{
                  width: 'min(84vw, 840px)',
                  aspectRatio: '2200 / 1450',
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* LEFT BASE PAGE */}
                <div
                  onClick={() => canPrev && goPrev()}
                  title={canPrev ? '点击左页翻回上一页' : undefined}
                  className={`relative h-full w-1/2 overflow-hidden rounded-l-lg ${
                    baseLeftIdx !== null
                      ? 'shadow-[-6px_12px_28px_rgba(0,0,0,0.55),-3px_0_0_#e8d7b7,-6px_0_0_#d5bf96] ring-1 ring-[#d79c3a]/60'
                      : ''
                  } ${canPrev ? 'cursor-pointer group' : ''}`}
                >
                  {renderPageFace(baseLeftIdx, 'left')}

                  {/* Sweeping cast shadow on underlying left page during backward turn */}
                  {flipping && flipping.dir === -1 && (
                    <motion.div
                      initial={{ opacity: 0.55 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 0.64, ease: [0.645, 0.045, 0.355, 1] }}
                      className="pointer-events-none absolute inset-0 bg-gradient-to-l from-black/55 via-black/25 to-transparent"
                    />
                  )}

                  {/* Subtle corner peel cue on hover */}
                  {canPrev && baseLeftIdx !== null && (
                    <div className="pointer-events-none absolute bottom-0 left-0 h-12 w-12 origin-bottom-left bg-gradient-to-tr from-[#e4cca0] via-[#fdf6e6] to-transparent opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-90" />
                  )}
                </div>

                {/* RIGHT BASE PAGE */}
                <div
                  onClick={() => canNext && goNext()}
                  title={canNext ? '点击右页翻到下一页' : undefined}
                  className={`relative h-full w-1/2 overflow-hidden rounded-r-lg ${
                    baseRightIdx !== null
                      ? 'shadow-[6px_12px_28px_rgba(0,0,0,0.55),3px_0_0_#e8d7b7,6px_0_0_#d5bf96] ring-1 ring-[#d79c3a]/60'
                      : ''
                  } ${canNext ? 'cursor-pointer group' : ''}`}
                >
                  {renderPageFace(baseRightIdx, 'right')}

                  {/* Sweeping cast shadow on underlying right page during forward turn */}
                  {flipping && flipping.dir === 1 && (
                    <motion.div
                      initial={{ opacity: 0.58 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 0.64, ease: [0.645, 0.045, 0.355, 1] }}
                      className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/55 via-black/25 to-transparent"
                    />
                  )}

                  {/* Subtle corner peel cue on hover */}
                  {canNext && baseRightIdx !== null && (
                    <div className="pointer-events-none absolute bottom-0 right-0 h-12 w-12 origin-bottom-right bg-gradient-to-tl from-[#e4cca0] via-[#fdf6e6] to-transparent opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-90" />
                  )}
                </div>

                {/* ANIMATED 3D BOOK-SPINE TURNING LEAF (hinged strictly at center spine!) */}
                {flipping && (
                  <motion.div
                    key={`${flipping.fromSpread}-${flipping.toSpread}`}
                    initial={{ rotateY: 0 }}
                    animate={{ rotateY: flipping.dir === 1 ? -180 : 180 }}
                    transition={{
                      duration: 0.68,
                      ease: [0.645, 0.045, 0.355, 1],
                    }}
                    onAnimationComplete={() => {
                      setSpreadIdx(flipping.toSpread);
                      setFlipping(null);
                    }}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: flipping.dir === 1 ? '50%' : '0%',
                      width: '50%',
                      height: '100%',
                      transformOrigin: flipping.dir === 1 ? 'left center' : 'right center',
                      transformStyle: 'preserve-3d',
                      zIndex: 25,
                    }}
                  >
                    {/* Front side of turning leaf */}
                    <div
                      className={`backface-hidden absolute inset-0 overflow-hidden shadow-2xl ${
                        flipping.dir === 1 ? 'rounded-r-lg' : 'rounded-l-lg'
                      }`}
                    >
                      {renderPageFace(leafFrontIdx, flipping.dir === 1 ? 'right' : 'left')}
                      {/* Dynamic fold highlight & shadow as page bends through 90deg */}
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: [0, 0.38, 0] }}
                        transition={{ duration: 0.68, times: [0, 0.5, 1] }}
                        className={`pointer-events-none absolute inset-0 ${
                          flipping.dir === 1
                            ? 'bg-gradient-to-r from-black/45 via-white/25 to-black/20'
                            : 'bg-gradient-to-l from-black/45 via-white/25 to-black/20'
                        }`}
                      />
                    </div>

                    {/* Back side of turning leaf (visible from 90deg -> 180deg!) */}
                    <div
                      className={`backface-hidden absolute inset-0 overflow-hidden shadow-2xl ${
                        flipping.dir === 1 ? 'rounded-l-lg' : 'rounded-r-lg'
                      }`}
                      style={{ transform: 'rotateY(180deg)' }}
                    >
                      {renderPageFace(leafBackIdx, flipping.dir === 1 ? 'left' : 'right')}
                      <motion.div
                        initial={{ opacity: 0.4 }}
                        animate={{ opacity: [0.4, 0.28, 0] }}
                        transition={{ duration: 0.68, times: [0, 0.5, 1] }}
                        className={`pointer-events-none absolute inset-0 ${
                          flipping.dir === 1
                            ? 'bg-gradient-to-l from-black/40 via-white/20 to-transparent'
                            : 'bg-gradient-to-r from-black/40 via-white/20 to-transparent'
                        }`}
                      />
                    </div>
                  </motion.div>
                )}
              </div>
            </div>
          ) : (
            /* ==================== MOBILE SINGLE-PAGE LEAF TURN ==================== */
            <div
              style={{
                perspective: '1600px',
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className="relative w-[86vw] max-w-[430px] aspect-[1100/1450]"
            >
              <AnimatePresence mode="popLayout" initial={false} custom={mobileDir}>
                <motion.div
                  key={mobilePageIdx}
                  custom={mobileDir}
                  initial={(d: number) => ({
                    rotateY: d > 0 ? 0 : -110,
                    opacity: d > 0 ? 1 : 0.3,
                    zIndex: d > 0 ? 1 : 10,
                  })}
                  animate={{ rotateY: 0, opacity: 1, zIndex: 5 }}
                  exit={(d: number) => ({
                    rotateY: d > 0 ? -115 : 0,
                    opacity: d > 0 ? 0.15 : 0.9,
                    zIndex: d > 0 ? 15 : 1,
                  })}
                  transition={{ duration: 0.52, ease: [0.645, 0.045, 0.355, 1] }}
                  style={{ transformOrigin: 'left center', transformStyle: 'preserve-3d' }}
                  onClick={() => setZoom((z) => (z === 1 ? 1.55 : 1))}
                  className="absolute inset-0 overflow-hidden rounded-r-xl rounded-l-sm bg-[#fbf4e4] shadow-[0_18px_45px_rgba(0,0,0,0.6),4px_0_0_#e8d7b7] ring-1 ring-[#d79c3a]/70"
                >
                  <img
                    src={RULEBOOK_PAGES[mobilePageIdx].image}
                    alt={RULEBOOK_PAGES[mobilePageIdx].label}
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-black/25 to-transparent" />
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Bottom Navigation + Quick Page Jump */}
        <div className="flex flex-col gap-2 border-t-2 border-[#d79c3a]/60 bg-[#f3dfba]/95 px-4 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!canPrev}
              onClick={goPrev}
              className="ali-btn-gold flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-sm font-bold disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              上一页
            </button>

            <div className="flex flex-wrap items-center justify-center gap-1">
              {RULEBOOK_PAGES.map((p, idx) => {
                const active = activeIndices.includes(idx);
                return (
                  <button
                    key={p.pageNum}
                    type="button"
                    onClick={() => jumpToPage(idx)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                      active
                        ? 'bg-[#cc3628] text-white shadow'
                        : 'bg-[#fff7e2] text-[#6a4120] hover:bg-[#f4d48c]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!canNext}
              onClick={goNext}
              className="ali-btn-gold flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-sm font-bold disabled:opacity-40"
            >
              下一页
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="hidden sm:block text-center text-[11px] text-[#7c5938]">
            💡 提示：可直接点击书本左/右页或按键盘 ← / → 键翻页
          </div>
        </div>
      </motion.div>
    </div>
  );
}
