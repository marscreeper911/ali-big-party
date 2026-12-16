import { Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';

interface AudioControlProps {
  enabled: boolean;
  volume: number;
  onToggle: (v: boolean) => void;
  onVolumeChange: (v: number) => void;
  onTestClick?: () => void;
}

export function AudioControl({
  enabled,
  volume,
  onToggle,
  onVolumeChange,
  onTestClick,
}: AudioControlProps) {
  const [openSlider, setOpenSlider] = useState(false);

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={() => setOpenSlider(true)}
      onMouseLeave={() => setOpenSlider(false)}
    >
      <button
        type="button"
        onClick={() => {
          onToggle(!enabled);
          if (!enabled && onTestClick) setTimeout(onTestClick, 40);
        }}
        title={enabled ? '点击静音（悬停调音量）' : '点击开启音效'}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#f5cc68]/70 bg-[#3a2315]/85 text-[#fce8b2] shadow-md backdrop-blur-sm transition hover:scale-105 hover:bg-[#52301b]"
      >
        {enabled && volume > 0 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 opacity-70" />}
      </button>

      {openSlider && (
        <div className="absolute right-0 top-10 z-50 flex items-center gap-2 rounded-xl border border-[#d79c3a] bg-[#fbf4e4] px-3 py-2 shadow-xl">
          <span className="text-xs font-bold text-[#5a3b22] whitespace-nowrap">音效</span>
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
            className="h-1.5 w-24 cursor-pointer accent-[#d94235]"
          />
          <span className="w-7 text-right text-[11px] font-semibold text-[#7a5230]">
            {Math.round((enabled ? volume : 0) * 100)}%
          </span>
        </div>
      )}
    </div>
  );
}
