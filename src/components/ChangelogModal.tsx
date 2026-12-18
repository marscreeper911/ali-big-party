import { AnimatePresence, motion } from 'framer-motion';
import { History, Sparkles, X } from 'lucide-react';
import { APP_VERSION, CHANGELOG } from '../../shared/changelog';

interface ChangelogModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangelogModal({ open, onClose }: ChangelogModalProps) {
  if (!open) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94 }}
          onClick={(e) => e.stopPropagation()}
          className="ali-parchment flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl text-[#3a2618]"
        >
          <div className="flex shrink-0 items-center justify-between border-b-2 border-[#d79c3a]/50 bg-[#f6e4be]/90 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#cc3628] text-white shadow">
                <History className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-storybook text-xl sm:text-2xl text-[#4a2612]">
                    《阿狸大聚会》更新日志
                  </h2>
                  <span className="rounded-full bg-[#cc3628] px-2 py-0.5 text-[11px] font-black text-white">
                    当前 {APP_VERSION}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#7c5938]">
                  记录每一次梦之城牌桌的迭代与打磨
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#e7cfa0] p-2 text-[#5a3518] hover:bg-[#dcba7a]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="ali-scroll flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
            {CHANGELOG.map((entry, idx) => (
              <div
                key={entry.version}
                className={`rounded-2xl border-2 p-4 ${
                  idx === 0
                    ? 'border-[#cc3628]/70 bg-[#fff9e6] shadow-sm'
                    : 'border-[#d79c3a]/45 bg-[#fffaf0]/85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black ${
                        idx === 0
                          ? 'bg-[#cc3628] text-white'
                          : 'bg-[#e9d2a3] text-[#4a2612]'
                      }`}
                    >
                      {idx === 0 && <Sparkles className="h-3 w-3" />}
                      {entry.version}
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-[#4a2612]">
                      {entry.title}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#8a6541]">{entry.date}</span>
                </div>

                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#52351e]">
                  {entry.highlights.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d94235]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
