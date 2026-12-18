import { Music, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface AudioControlProps {
  enabled: boolean;
  volume: number;
  bgmEnabled: boolean;
  bgmVolume: number;
  onToggle: (v: boolean) => void;
  onVolumeChange: (v: number) => void;
  onToggleBgm: (v: boolean) => void;
  onBgmVolumeChange: (v: number) => void;
  onTestClick?: () => void;
}

export function AudioControl({
  enabled,
  volume,
  bgmEnabled,
  bgmVolume,
  onToggle,
  onVolumeChange,
  onToggleBgm,
  onBgmVolumeChange,
  onTestClick,
}: AudioControlProps) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const openSlider = hoverOpen || pinnedOpen;
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openSlider) return;
    const onOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setPinnedOpen(false);
      setHoverOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [openSlider]);

  const anyActive = (enabled && volume > 0) || (bgmEnabled && bgmVolume > 0);

  return (
    <div
      ref={wrapRef}
      className="relative flex items-center"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setHoverOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHoverOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setPinnedOpen((v) => !v)}
        title="音量控制（点击或悬停独立调节音效与背景音乐）"
        className="flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[#f5cc68]/70 bg-[#3a2315]/85 text-[#fce8b2] shadow-md backdrop-blur-sm transition hover:scale-105 hover:bg-[#52301b]"
      >
        {anyActive ? (
          <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        ) : (
          <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4 opacity-70" />
        )}
      </button>

      {openSlider && (
        <div
          ref={panelRef}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setHoverOpen(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setHoverOpen(false);
          }}
          className="fixed right-2.5 top-12 sm:right-4 sm:top-14 z-[65] w-60 space-y-2.5 rounded-2xl border-2 border-[#d79c3a] bg-[#fbf4e4] p-3.5 text-[#4a2612] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#d79c3a]/35 pb-1.5">
            <span className="text-xs font-black text-[#4a2612]">声音控制</span>
            <button
              type="button"
              onClick={() => {
                setPinnedOpen(false);
                setHoverOpen(false);
              }}
              className="rounded-lg p-0.5 text-[#7a5230] hover:bg-[#ecd7af]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* SFX Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  onToggle(!enabled);
                  if (!enabled && onTestClick) setTimeout(onTestClick, 40);
                }}
                className="flex items-center gap-1.5 text-xs font-black text-[#4a2612] hover:text-[#cc3628]"
              >
                {enabled && volume > 0 ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#2d826e]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-stone-400" />
                )}
                <span>牌桌音效</span>
              </button>
              <span className="text-[11px] font-bold text-[#7a5230]">
                {Math.round((enabled ? volume : 0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={enabled ? volume : 0}
              onChange={(e) => {
                const val = Number(e.target.value);
                onVolumeChange(val);
                if (val > 0 && !enabled) onToggle(true);
              }}
              className="h-1.5 w-full cursor-pointer accent-[#2d826e]"
            />
          </div>

          <div className="border-t border-[#d79c3a]/35" />

          {/* BGM Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => onToggleBgm(!bgmEnabled)}
                className="flex items-center gap-1.5 text-xs font-black text-[#4a2612] hover:text-[#cc3628]"
              >
                <Music
                  className={`h-3.5 w-3.5 ${
                    bgmEnabled && bgmVolume > 0 ? 'text-[#d94235]' : 'text-stone-400'
                  }`}
                />
                <span>背景音乐</span>
              </button>
              <span className="text-[11px] font-bold text-[#7a5230]">
                {Math.round((bgmEnabled ? bgmVolume : 0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={bgmEnabled ? bgmVolume : 0}
              onChange={(e) => {
                const val = Number(e.target.value);
                onBgmVolumeChange(val);
                if (val > 0 && !bgmEnabled) onToggleBgm(true);
              }}
              className="h-1.5 w-full cursor-pointer accent-[#d94235]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
