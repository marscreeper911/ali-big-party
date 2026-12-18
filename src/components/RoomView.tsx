import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Crown,
  Dices,
  Eye,
  Globe,
  LogOut,
  MessageCircle,
  Play,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getRolesForPlayerCount } from '../../shared/cards';
import { pickRandomFunName } from '../../shared/names';
import type { ChatMessage, ChatPropType, RoomInfo, RoomSettings } from '../../shared/types';

interface RoomViewProps {
  room: RoomInfo;
  playerId: string;
  errorMsg: string | null;
  chatMessages: ChatMessage[];
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onRename: (newName: string) => void;
  onSendChat: (payload: {
    kind: 'text' | 'quick' | 'throw';
    text: string;
    targetId?: string;
    propType?: ChatPropType;
  }) => void;
  onAddAi: () => void;
  onFillAi: () => void;
  onRemoveSeat: (targetId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
  onSwitchSpectator: (toSpectator: boolean) => void;
  onClickSound: () => void;
}

interface NetworkInfo {
  publicUrl: string | null;
  lanUrls: string[];
  port: number;
}

export function RoomView({
  room,
  playerId,
  errorMsg,
  chatMessages,
  onUpdateSettings,
  onRename,
  onSendChat,
  onAddAi,
  onFillAi,
  onRemoveSeat,
  onStartGame,
  onLeave,
  onSwitchSpectator,
  onClickSound,
}: RoomViewProps) {
  const isHost = room.hostId === playerId;
  const isSpectator = room.spectators?.some((s) => s.playerId === playerId) ?? false;
  const mySeat = room.seats.find((s) => s.playerId === playerId);
  const mySpec = room.spectators?.find((s) => s.playerId === playerId);
  const serverMyName = mySeat?.name ?? mySpec?.name ?? '';
  const [nameInput, setNameInput] = useState(serverMyName);
  const [nameSavedFlash, setNameSavedFlash] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [copiedType, setCopiedType] = useState<'public' | 'lan' | null>(null);
  const [netInfo, setNetInfo] = useState<NetworkInfo | null>(null);

  useEffect(() => {
    if (serverMyName) setNameInput(serverMyName);
  }, [serverMyName]);

  const commitRename = (next: string) => {
    const clean = next.trim().slice(0, 14);
    if (!clean) return;
    setNameInput(clean);
    onRename(clean);
    setNameSavedFlash(true);
    setTimeout(() => setNameSavedFlash(false), 1400);
  };

  useEffect(() => {
    let active = true;
    const fetchNet = async () => {
      try {
        const res = await fetch('/api/network-info');
        if (res.ok && active) {
          setNetInfo((await res.json()) as NetworkInfo);
        }
      } catch {}
    };
    void fetchNet();
    const timer = setInterval(fetchNet, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isLocalhostOrigin =
    currentOrigin.includes('localhost') || currentOrigin.includes('127.0.0.1');

  // Prefer: 1) non-localhost current origin (e.g. Render / trycloudflare), 2) registered tunnel publicUrl, 3) LAN IP
  const publicBase = !isLocalhostOrigin
    ? currentOrigin
    : netInfo?.publicUrl || null;
  const lanBase = netInfo?.lanUrls?.[0] || null;
  const shareBase = publicBase || lanBase || currentOrigin;
  const shareUrl = `${shareBase}/?room=${room.roomCode}`;
  const isLocalOnly = !publicBase && !lanBase;

  const copyInvite = async (base: string, type: 'public' | 'lan') => {
    onClickSound();
    const link = `${base}/?room=${room.roomCode}`;
    try {
      await navigator.clipboard.writeText(
        `快来一起玩《阿狸大聚会》！房间号：${room.roomCode}\n点击链接直接加入：${link}`
      );
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {}
  };

  const rolesPreview = getRolesForPlayerCount(room.settings.maxPlayers, room.settings.doubleSealVariant);
  const roleCount = {
    ali: rolesPreview.filter((r) => r === 'role_ali').length,
    dream: rolesPreview.filter((r) => r === 'role_dream_city').length,
    wizard: rolesPreview.filter((r) => r === 'role_wizard').length,
    seal: rolesPreview.filter((r) => r === 'role_seal').length,
  };

  return (
    <div className="ali-table-bg flex min-h-dvh w-full max-w-full items-start sm:items-center justify-center overflow-x-hidden px-3 pt-14 pb-12 sm:px-6 sm:py-8 box-border">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="ali-parchment w-full max-w-5xl 2xl:max-w-6xl min-w-0 rounded-3xl p-3.5 sm:p-6 xl:p-7 box-border"
      >
        {/* Top Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#d79c3a]/50 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[#cc3628] px-2.5 py-0.5 text-xs font-black text-white">
                等待开局
              </span>
              <h2 className="font-storybook text-2xl sm:text-3xl text-[#4a2612]">
                房间 {room.roomCode}
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#7c5938]">
              身份配比：{roleCount.ali}阿狸 · {roleCount.dream}梦之城 · {roleCount.wizard}巫师 · {roleCount.seal}封印
              {room.settings.maxPlayers >= 5 ? '（阿狸上限+1血）' : '（4人及以下阿狸不加血）'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyInvite(shareBase, 'public')}
              className="ali-btn-gold flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-black"
            >
              {copiedType === 'public' ? (
                <Check className="h-4 w-4 text-emerald-700" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedType === 'public'
                ? '已复制邀请链接！'
                : publicBase
                ? '复制公网邀请链接'
                : lanBase
                ? '复制同Wi-Fi邀请链接'
                : '复制邀请链接'}
            </button>
            {publicBase && lanBase && (
              <button
                type="button"
                onClick={() => copyInvite(lanBase, 'lan')}
                className="flex items-center gap-1 rounded-xl border border-[#c49246] bg-[#fff7e5] px-3 py-2 text-xs font-bold text-[#6e4522] hover:bg-[#f2dbb1]"
              >
                <Wifi className="h-3.5 w-3.5" />
                {copiedType === 'lan' ? '已复制局域网链接' : '同Wi-Fi直连'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClickSound();
                onLeave();
              }}
              className="flex items-center gap-1 rounded-xl border border-[#c49246] bg-[#fff7e5] px-3 py-2 text-xs font-bold text-[#6e4522] hover:bg-[#f2dbb1]"
            >
              <LogOut className="h-4 w-4" />
              离开
            </button>
          </div>
        </div>

        {/* Invite Link Status Strip (prevents sending localhost to friends!) */}
        <div
          className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
            publicBase
              ? 'border-emerald-400/70 bg-emerald-50 text-emerald-900'
              : lanBase
              ? 'border-amber-400/80 bg-amber-50 text-amber-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0 w-full">
            {publicBase ? (
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : lanBase ? (
              <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span className="min-w-0 flex-1 break-all font-semibold leading-relaxed">
              {publicBase ? (
                <>
                  <strong>公网联机已就绪</strong>（好友点开直达房间）：<code className="rounded bg-white/80 px-1.5 py-0.5 break-all">{shareUrl}</code>
                </>
              ) : lanBase ? (
                <>
                  <strong>局域网地址</strong>（同一 Wi-Fi 可用）：<code className="rounded bg-white/80 px-1.5 py-0.5 break-all">{shareUrl}</code>
                </>
              ) : (
                <>
                  <strong>当前为本机 localhost 地址</strong>，其他设备无法直接访问。
                </>
              )}
            </span>
          </div>
          {isLocalOnly && (
            <span className="text-[11px] font-bold text-rose-700">请勿直接转发 localhost</span>
          )}
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-xl bg-rose-100 border border-rose-400 px-3 py-2 text-sm font-bold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Inline Nickname Editor + Random Fun Name Dice (lets invite-link joiners rename immediately!) */}
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#d79c3a]/60 bg-[#fffaf0]/90 px-3.5 py-2.5">
          <span className="text-xs font-black text-[#5a3518]">我的游戏昵称：</span>
          <input
            type="text"
            maxLength={14}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onClickSound();
                commitRename(nameInput);
              }
            }}
            placeholder="输入你的昵称..."
            className="min-w-[140px] flex-1 max-w-xs rounded-xl border-2 border-[#d8a449] bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-[#3a2618] outline-none focus:border-[#cc3628]"
          />
          <button
            type="button"
            onClick={() => {
              onClickSound();
              commitRename(nameInput);
            }}
            className="ali-btn-gold rounded-xl px-3 py-1.5 text-xs font-black"
          >
            {nameSavedFlash ? '✓ 已改名' : '确认改名'}
          </button>
          <button
            type="button"
            title="随机换一个有趣好听的昵称"
            onClick={() => {
              onClickSound();
              commitRename(pickRandomFunName(nameInput));
            }}
            className="inline-flex items-center gap-1 rounded-xl border-2 border-[#d8a449] bg-[#fff7e2] px-3 py-1.5 text-xs font-black text-[#5a3518] hover:bg-[#f4ddb0]"
          >
            <Dices className="h-3.5 w-3.5 text-[#cc3628]" />
            随机昵称
          </button>
        </div>

        <div className="grid gap-5 md:grid-cols-5">
          {/* Left: Seats List */}
          <div className="md:col-span-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#4a2612]">
                座位列表（{room.seats.length} / {room.settings.maxPlayers}）
              </h3>
              {isHost && room.seats.length < room.settings.maxPlayers && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClickSound();
                      onAddAi();
                    }}
                    className="flex items-center gap-1 rounded-lg border border-[#d79c3a] bg-[#fffaf0] px-2.5 py-1 text-xs font-bold text-[#5a3518] hover:bg-[#f6e3ba]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    +1 AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClickSound();
                      onFillAi();
                    }}
                    className="flex items-center gap-1 rounded-lg bg-[#2d826e] px-2.5 py-1 text-xs font-bold text-white hover:brightness-110"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    一键AI补满
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Array.from({ length: room.settings.maxPlayers }).map((_, idx) => {
                const seat = room.seats[idx];
                if (!seat) {
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-center rounded-xl border-2 border-dashed border-[#d79c3a]/45 bg-[#fffaf0]/50 py-3.5 text-xs font-semibold text-[#9e7a52]"
                    >
                      {idx + 1} 号位 · 等待好友加入...
                    </div>
                  );
                }
                return (
                  <div
                    key={seat.playerId}
                    className="flex items-center justify-between rounded-xl border-2 border-[#d79c3a]/70 bg-[#fffaf0] px-3 py-2.5 shadow-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e9c47c] text-xs font-black text-[#4a2612]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 truncate text-sm font-bold text-[#3a2618]">
                          {seat.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-[#d98a18]" />}
                          {seat.isAi && <Bot className="h-3.5 w-3.5 shrink-0 text-[#2d826e]" />}
                          <span className="truncate">{seat.name}</span>
                          {seat.playerId === playerId && (
                            <span className="rounded bg-[#cc3628]/15 px-1 text-[10px] text-[#cc3628]">我</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#856241]">
                          {seat.isAi ? '智能 AI 机器人' : seat.connected ? '在线就绪' : '已断线'}
                        </div>
                      </div>
                    </div>

                    {isHost && seat.playerId !== playerId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClickSound();
                          onRemoveSeat(seat.playerId);
                        }}
                        title="移出座位"
                        className="rounded-lg p-1.5 text-[#a06848] hover:bg-rose-100 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Spectator Lounge */}
            <div className="mt-3 rounded-2xl border border-[#d79c3a]/50 bg-[#fffaf0]/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#5a3518]">
                  <Eye className="h-4 w-4 text-[#2d826e]" />
                  观战席（{room.spectators?.length ?? 0} 人）
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClickSound();
                    onSwitchSpectator(!isSpectator);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#d79c3a] bg-[#fff7e2] px-2.5 py-1 text-xs font-bold text-[#5a3518] hover:bg-[#f4ddb0]"
                >
                  {isSpectator ? (
                    <>
                      <Users className="h-3.5 w-3.5" />
                      上桌入座
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      切到观战席
                    </>
                  )}
                </button>
              </div>
              {room.spectators && room.spectators.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {room.spectators.map((sp) => (
                    <span
                      key={sp.playerId}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2d826e]/40 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-900"
                    >
                      👁️ {sp.name}
                      {sp.playerId === playerId && ' (我)'}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-[#8a6541]">
                  暂无观战者。未入座或开局后进入房间的好友将自动进入观战席实时观战。
                </p>
              )}
            </div>

            {/* Waiting Room Compact Public Chat */}
            <div className="mt-3 rounded-2xl border border-[#d79c3a]/50 bg-[#fffaf0]/85 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-[#5a3518]">
                <MessageCircle className="h-3.5 w-3.5 text-[#cc3628]" />
                房间公屏聊天
              </div>
              <div className="ali-scroll mb-2 max-h-24 space-y-1 overflow-y-auto pr-1 text-[11px]">
                {chatMessages.length === 0 ? (
                  <div className="text-[#9e7a52]">开局前可以先聊聊，催催房主开局！</div>
                ) : (
                  chatMessages.slice(-15).map((m) => (
                    <div key={m.id} className="text-[#4a301a]">
                      <strong className="text-[#b8451e]">{m.senderName}：</strong>
                      <span>{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={80}
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && chatDraft.trim()) {
                      onClickSound();
                      onSendChat({ kind: 'text', text: chatDraft.trim() });
                      setChatDraft('');
                    }
                  }}
                  placeholder="说点什么..."
                  className="min-w-0 flex-1 rounded-lg border border-[#d79c3a]/70 bg-white px-2.5 py-1 text-xs text-[#3a2618] outline-none focus:border-[#cc3628]"
                />
                <button
                  type="button"
                  disabled={!chatDraft.trim()}
                  onClick={() => {
                    if (!chatDraft.trim()) return;
                    onClickSound();
                    onSendChat({ kind: 'text', text: chatDraft.trim() });
                    setChatDraft('');
                  }}
                  className="ali-btn-gold flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black disabled:opacity-45"
                >
                  <Send className="h-3 w-3" />
                  发送
                </button>
              </div>
            </div>
          </div>

          {/* Right: Room Rule Settings */}
          <div className="md:col-span-2 flex flex-col justify-between rounded-2xl border border-[#d79c3a]/60 bg-[#fffaf0]/90 p-4">
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 text-sm font-black text-[#4a2612]">
                <Sparkles className="h-4 w-4 text-[#cc3628]" />
                房间规则配置 {isHost ? '（房主可调）' : '（仅房主可调）'}
              </div>

              <div>
                <div className="mb-1.5 text-xs font-bold text-[#614024]">对局人数（2–10 人）</div>
                <div className="grid grid-cols-5 gap-1">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        onClickSound();
                        onUpdateSettings({ maxPlayers: n });
                      }}
                      className={`rounded-lg py-1 text-xs font-bold transition ${
                        room.settings.maxPlayers === n
                          ? 'bg-[#cc3628] text-white shadow'
                          : 'border border-[#d79c3a]/50 bg-white text-[#5a3518] hover:bg-[#f6e3ba]'
                      } disabled:opacity-65`}
                    >
                      {n}人
                    </button>
                  ))}
                </div>
              </div>

              {(room.settings.maxPlayers === 6 || room.settings.maxPlayers === 8) && (
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#d79c3a]/40 bg-[#fbf3e1] px-3 py-2 text-xs">
                  <span className="font-bold text-[#5a3518]">方案 B：双封印局</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.doubleSealVariant}
                    onChange={(e) => onUpdateSettings({ doubleSealVariant: e.target.checked })}
                    className="h-4 w-4 accent-[#cc3628]"
                  />
                </label>
              )}

              <div className="rounded-xl border border-[#d79c3a]/60 bg-[#fbf3e1] p-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#4a2612]">「好牌 ♥A」改为万箭齐发</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.haopaiAsWanjian}
                    onChange={(e) => onUpdateSettings({ haopaiAsWanjian: e.target.checked })}
                    className="h-4 w-4 accent-[#cc3628]"
                  />
                </label>
                <div className="mt-2 flex items-center gap-2.5">
                  <img
                    src={
                      room.settings.haopaiAsWanjian
                        ? '/assets/processed/cards/game/skill_haopai_wanjian.webp'
                        : '/assets/processed/cards/game/skill_haopai.webp'
                    }
                    alt="好牌当前卡面"
                    className="h-24 w-[68px] rounded-lg border border-[#d79c3a] object-cover shadow"
                  />
                  <p className="text-[11px] leading-relaxed text-[#6e4b2c]">
                    {room.settings.haopaiAsWanjian
                      ? '已切换修订卡面：除你外全员依次打出一张[闪]，否则受 1 点伤害。'
                      : '当前使用实体原版：对所有角色使用，各回复 1 点体力。'}
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-1 text-xs font-bold text-[#614024]">AI 出牌节奏</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['relaxed', '新手慢速'],
                    ['normal', '舒适'],
                    ['fast', '快节奏'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        onClickSound();
                        onUpdateSettings({ aiSpeed: val });
                      }}
                      className={`rounded-lg py-1 text-xs font-bold ${
                        room.settings.aiSpeed === val
                          ? 'bg-[#2d826e] text-white'
                          : 'border border-[#d79c3a]/50 bg-white text-[#5a3518]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-xs font-bold text-[#614024]">AI 策略难度</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['easy', '休闲萌新'],
                    ['normal', '进阶策略'],
                    ['hard', '梦之城大师'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        onClickSound();
                        onUpdateSettings({ aiDifficulty: val });
                      }}
                      className={`rounded-lg py-1 text-xs font-bold ${
                        (room.settings.aiDifficulty ?? 'normal') === val
                          ? 'bg-[#b85a1c] text-white'
                          : 'border border-[#d79c3a]/50 bg-white text-[#5a3518]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5">
              {isHost ? (
                <button
                  type="button"
                  disabled={room.seats.length < 2}
                  onClick={() => {
                    onClickSound();
                    onStartGame();
                  }}
                  className="ali-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-base font-black"
                >
                  <Play className="h-5 w-5 fill-current" />
                  开始对局（{room.seats.length} 人）
                </button>
              ) : (
                <div className="rounded-xl bg-[#f1dfb9] py-3 text-center text-xs font-bold text-[#6e4522]">
                  等待房主开始游戏...
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
