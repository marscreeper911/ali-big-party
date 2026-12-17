import { motion } from 'framer-motion';
import { ZoomIn } from 'lucide-react';
import type { GameCardInstance } from '../../shared/types';
import { CARD_BACKS, getEffectiveCardImage } from '../../shared/cards';

interface Card3DProps {
  frontImage: string;
  backImage?: string;
  faceDown?: boolean;
  gameCard?: GameCardInstance;
  haopaiAsWanjian?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  badgeText?: string;
  className?: string;
  onClick?: () => void;
  onZoom?: () => void;
  onHoverSound?: () => void;
  size?: 'xs' | 'mobile' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<Card3DProps['size']>, string> = {
  xs: 'w-[70px] aspect-[5/7]',
  mobile: 'w-[92px] aspect-[5/7]',
  sm: 'w-24 sm:w-28 xl:w-32 2xl:w-36 aspect-[5/7]',
  md: 'w-28 sm:w-36 md:w-40 xl:w-44 2xl:w-48 aspect-[5/7]',
  lg: 'w-36 sm:w-44 xl:w-48 aspect-[5/7]',
  xl: 'w-60 sm:w-72 xl:w-80 aspect-[5/7]',
};

export function Card3D({
  frontImage,
  backImage = CARD_BACKS.game,
  faceDown = false,
  gameCard,
  haopaiAsWanjian = false,
  selected = false,
  highlighted = false,
  disabled = false,
  badgeText,
  className = '',
  onClick,
  onZoom,
  onHoverSound,
  size = 'md',
}: Card3DProps) {
  const resolvedFront = gameCard
    ? getEffectiveCardImage(gameCard, haopaiAsWanjian)
    : frontImage;

  const isRed = gameCard?.color === 'red';

  const rankFontSize =
    size === 'xs'
      ? '10px'
      : size === 'mobile'
      ? '12px'
      : size === 'sm'
      ? '13px'
      : size === 'xl'
      ? '28px'
      : size === 'lg'
      ? '18px'
      : '15px';

  return (
    <div
      className={`perspective-1200 relative select-none ${SIZE_CLASSES[size]} ${className}`}
      onMouseEnter={() => {
        if (!disabled && onHoverSound) onHoverSound();
      }}
    >
      <motion.div
        className={`preserve-3d relative h-full w-full rounded-xl transition-shadow duration-200 ${
          disabled ? 'cursor-not-allowed opacity-45 grayscale-[35%]' : 'cursor-pointer'
        } ${
          selected
            ? 'ring-[3px] ring-[#ffe484] shadow-[0_14px_32px_rgba(245,204,104,0.72)]'
            : highlighted
            ? 'card-hint-glow'
            : 'shadow-[0_8px_20px_rgba(12,6,2,0.5)]'
        }`}
        animate={{
          rotateY: faceDown ? 180 : 0,
          scale: selected ? 1.03 : 1,
        }}
        transition={{
          type: 'spring',
          stiffness: 260,
          damping: 22,
        }}
        onClick={() => {
          if (!disabled && onClick) onClick();
        }}
      >
        {/* FRONT FACE */}
        <div className="backface-hidden absolute inset-0 overflow-hidden rounded-xl bg-[#fcfaf5]">
          <img
            src={resolvedFront}
            alt={gameCard?.name ?? 'card'}
            draggable={false}
            className="h-full w-full object-cover"
            loading="lazy"
          />

          {/* Dynamic Pixel-Matched Suit & Rank Medallion for all 108 Game Card Instances */}
          {gameCard && (
            <div
              className="pointer-events-none absolute flex flex-col items-center justify-center rounded-full border-[2px] border-[#f9dd6c] shadow-[inset_0_1px_4px_rgba(255,255,255,0.55),0_2px_4px_rgba(60,20,5,0.45)]"
              style={{
                left: '5.5%',
                top: '4.4%',
                width: '21.5%',
                aspectRatio: '1 / 1',
                background:
                  'radial-gradient(circle at 35% 30%, #f59449 0%, #df4b2a 58%, #b9281a 100%)',
              }}
            >
              <span
                className="font-black leading-none tracking-tighter drop-shadow-[0_1px_1px_rgba(255,240,200,0.45)]"
                style={{
                  color: isRed ? '#7f0a0a' : '#16110e',
                  fontSize: rankFontSize,
                }}
              >
                {gameCard.rank}
              </span>
              <span
                className="leading-none -mt-0.5"
                style={{
                  color: isRed ? '#7f0a0a' : '#16110e',
                  fontSize: rankFontSize,
                }}
              >
                {gameCard.suitSymbol}
              </span>
            </div>
          )}

          {/* EX Extension Stamp for the 4 EX cards */}
          {gameCard?.isEx && (
            <div className="pointer-events-none absolute right-[8%] top-[14%] rounded bg-[#b91c1c]/90 px-1.5 py-0.5 text-[10px] font-black italic tracking-wider text-[#fff2c2] shadow">
              EX
            </div>
          )}

          {/* Optional conversion/response helper badge */}
          {badgeText && !faceDown && (
            <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#ffe17d] bg-[#b82d1e]/92 px-2 py-0.5 text-[10px] font-black text-[#fff7dc] shadow-md">
              {badgeText}
            </div>
          )}

          {/* Optional zoom preview button */}
          {onZoom && !faceDown && (
            <button
              type="button"
              title="放大查看卡面详情"
              onClick={(e) => {
                e.stopPropagation();
                onZoom();
              }}
              className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-[#3a2618]/75 text-[#fdf5e0] opacity-85 backdrop-blur-xs transition hover:scale-110 hover:opacity-100"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* BACK FACE */}
        <div
          className="backface-hidden absolute inset-0 overflow-hidden rounded-xl bg-[#2a190e]"
          style={{ transform: 'rotateY(180deg)' }}
        >
          <img
            src={backImage}
            alt="card back"
            draggable={false}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </div>
      </motion.div>
    </div>
  );
}
