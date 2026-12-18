import { motion } from 'framer-motion';
import { Bot, History, Lightbulb, LogOut, Music, Settings, Sparkles, Volume2, X } from 'lucide-react';
import { APP_VERSION } from '../../shared/changelog';
import type { RoomSettings } from '../../shared/types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  showPlayHints: boolean;
  onTogglePlayHints: (v: boolean) => void;
  soundEnabled: boolean;
  volume: number;
  bgmEnabled: boolean;
  bgmVolume: number;
  onToggleSound: (v: boolean) => void;
  onVolumeChange: (v: number) => void;
  onToggleBgm: (v: boolean) => void;
  onBgmVolumeChange: (v: number) => void;
  onOpenChangelog: () => void;
  roomSettings?: RoomSettings;
  inGame?: boolean;
  aiTakeover?: boolean;
  onToggleAiTakeover?: (v: boolean) => void;
  onLeaveGame?: () => void;
}

export function SettingsModal({
  open,
  onClose,
  showPlayHints,
  onTogglePlayHints,
  soundEnabled,
  volume,
  bgmEnabled,
  bgmVolume,
  onToggleSound,
  onVolumeChange,
  onToggleBgm,
  onBgmVolumeChange,
  onOpenChangelog,
  roomSettings,
  inGame = false,
  aiTakeover = false,
  onToggleAiTakeover,
  onLeaveGame,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="ali-parchment flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl text-[#3a2618]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#d79c3a]/50 bg-[#f6e4be]/85 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#cc3628]" />
            <h3 className="font-storybook text-xl">对局设置</h3>
            <span className="rounded-full bg-[#e9d2a3] px-2 py-0.5 text-[11px] font-black text-[#5a3518]">
              {APP_VERSION}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#e9d1a3] p-1.5 text-[#5a3518] hover:bg-[#dfb975]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ali-scroll flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          {/* Play Hint Toggle (DEFAULT OFF!) */}
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[#d79c3a]/60 bg-[#fffaf0] p-3.5">
            <div className="flex gap-2.5">
              <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[#d98a18]" />
              <div>
                <div className="font-bold text-sm">出牌合法性高亮与策略提示</div>
                <p className="mt-0.5 text-xs text-[#7c5938]">
                  默认关闭。开启后，出牌阶段会高亮当前可合法打出的手牌并显示简洁策略建议。
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showPlayHints}
              onClick={() => onTogglePlayHints(!showPlayHints)}
              className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors ${
                showPlayHints ? 'bg-[#cc3628]' : 'bg-[#cbb898]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  showPlayHints ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Audio controls */}
          <div className="rounded-xl border border-[#d79c3a]/60 bg-[#fffaf0] p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Volume2 className="h-4 w-4 text-[#2d826e]" />
                <span>拟真桌游音效</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundEnabled}
                onClick={() => onToggleSound(!soundEnabled)}
                className={`relative h-6 w-11 rounded-full transition-colors ${
                  soundEnabled ? 'bg-[#2d826e]' : 'bg-[#cbb898]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    soundEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-xs text-[#7c5938]">音效音量</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundEnabled ? volume : 0}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onVolumeChange(v);
                  if (v > 0 && !soundEnabled) onToggleSound(true);
                }}
                className="h-1.5 flex-1 cursor-pointer accent-[#2d826e]"
              />
              <span className="w-8 text-right text-xs font-bold text-[#5a3518]">
                {Math.round((soundEnabled ? volume : 0) * 100)}%
              </span>
            </div>

            <div className="mt-3.5 border-t border-[#d79c3a]/30 pt-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Music className="h-4 w-4 text-[#d94235]" />
                  <span>梦之城绘本背景音乐</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={bgmEnabled}
                  onClick={() => onToggleBgm(!bgmEnabled)}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    bgmEnabled ? 'bg-[#d94235]' : 'bg-[#cbb898]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      bgmEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <span className="text-xs text-[#7c5938]">音乐音量</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={bgmEnabled ? bgmVolume : 0}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onBgmVolumeChange(v);
                    if (v > 0 && !bgmEnabled) onToggleBgm(true);
                  }}
                  className="h-1.5 flex-1 cursor-pointer accent-[#d94235]"
                />
                <span className="w-8 text-right text-xs font-bold text-[#5a3518]">
                  {Math.round((bgmEnabled ? bgmVolume : 0) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* In-Game AI Takeover & Exit Room Controls */}
          {inGame && onToggleAiTakeover && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#d79c3a]/60 bg-[#fffaf0] p-3.5">
              <div className="flex gap-2.5">
                <Bot className="mt-0.5 h-5 w-5 shrink-0 text-[#2d826e]" />
                <div>
                  <div className="font-bold text-sm">AI 自动托管</div>
                  <p className="mt-0.5 text-xs text-[#7c5938]">
                    临时有事可让 AI 替你出牌，随时可关闭恢复手动操作。
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={aiTakeover}
                onClick={() => onToggleAiTakeover(!aiTakeover)}
                className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors ${
                  aiTakeover ? 'bg-[#2d826e]' : 'bg-[#cbb898]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    aiTakeover ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Current Room Rule Info */}
          {roomSettings && (
            <div className="rounded-xl border border-[#d79c3a]/50 bg-[#f6e6c5]/70 p-3 text-xs text-[#614024]">
              <div className="mb-1.5 flex items-center gap-1.5 font-bold text-[#4a2612]">
                <Sparkles className="h-3.5 w-3.5 text-[#c83e2b]" />
                当前房间规则配置
              </div>
              <ul className="space-y-1">
                <li>
                  • 「好牌 ♥A」规则：
                  <strong className="text-[#b82d1e]">
                    {roomSettings.haopaiAsWanjian
                      ? '经典补位（万箭齐发·全体出闪，已启用修订卡面）'
                      : '实体原版（全员回复 1 点体力）'}
                  </strong>
                </li>
                <li>• 武将血量：按技能强弱平衡（3 血 / 4 血；5 人及以上局阿狸上限 +1）</li>
                <li>• 人数规模：{roomSettings.maxPlayers} 人局</li>
              </ul>
            </div>
          )}

          {/* Version & Changelog Entry */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#d79c3a]/55 bg-[#fffaf0] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#4a2612]">
              <History className="h-4 w-4 text-[#d98a18]" />
              <span>当前版本：{APP_VERSION}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenChangelog();
              }}
              className="ali-btn-gold rounded-lg px-3 py-1 text-xs font-black"
            >
              查看更新日志
            </button>
          </div>

          {inGame && onLeaveGame && (
            <div className="border-t border-[#d79c3a]/40 pt-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLeaveGame();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-rose-400 bg-rose-50 py-2.5 text-sm font-black text-rose-700 transition hover:bg-rose-100"
              >
                <LogOut className="h-4 w-4" />
                退出当前对局并返回大厅
              </button>
              <p className="mt-1.5 text-center text-[11px] text-[#856241]">
                多人局退出后将由 AI 暂时代管你的座位，随时可用房间号回来继续游玩；单人人机局退出将直接结束本局。
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
