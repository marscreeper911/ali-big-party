import { Timer } from 'lucide-react';
import { useEffect, useState } from 'react';

interface CountdownBarProps {
  deadlineAt?: number | null;
  durationMs?: number | null;
  compact?: boolean;
  label?: string;
}

export function CountdownBar({
  deadlineAt,
  durationMs,
  compact = false,
  label,
}: CountdownBarProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!deadlineAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [deadlineAt]);

  if (!deadlineAt) return null;

  const remainingMs = Math.max(0, deadlineAt - now);
  const seconds = Math.ceil(remainingMs / 1000);
  const total = Math.max(1000, durationMs ?? 30000);
  const pct = Math.min(100, Math.max(0, (remainingMs / total) * 100));
  const urgent = seconds <= 10;
  const warn = seconds <= 20 && !urgent;

  const barColor = urgent
    ? 'bg-rose-500'
    : warn
    ? 'bg-amber-400'
    : 'bg-emerald-400';

  const pillColor = urgent
    ? 'border-rose-400 bg-rose-950/90 text-rose-100 animate-pulse'
    : warn
    ? 'border-amber-400/80 bg-amber-950/85 text-amber-100'
    : 'border-[#f5cc68]/70 bg-[#2b170c]/90 text-[#ffe6a3]';

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-black tabular-nums ${pillColor}`}
        >
          <Timer className="h-3 w-3 shrink-0" />
          <span>{seconds}s</span>
        </div>
        <div className="hidden sm:block h-1.5 w-16 overflow-hidden rounded-full bg-black/45">
          <div
            className={`h-full transition-[width] duration-200 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center gap-2">
      <div
        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-black tabular-nums ${pillColor}`}
      >
        <Timer className="h-3.5 w-3.5 shrink-0" />
        <span>
          {label ? `${label} ` : ''}
          {seconds}s
        </span>
      </div>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/35 border border-[#d79c3a]/35">
        <div
          className={`h-full rounded-full transition-[width] duration-200 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
