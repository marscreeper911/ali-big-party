import { AnimatePresence, motion } from 'framer-motion';
import {
  BookMarked,
  BookOpen,
  Bot,
  Check,
  Copy,
  Eye,
  Lightbulb,
  Lock,
  LogOut,
  MessageCircle,
  Mic,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CARD_BACKS,
  HP_CARD_IMAGES,
  ROLES,
  calcDistance,
  computePlayHints,
  getAttackRange,
  getEffectiveCardDescription,
  getEffectiveCardImage,
  inAttackRange,
} from '../../shared/cards';
import type {
  ActivateSkillAction,
  ChatMessage,
  ChatPropType,
  GameCardInstance,
  GameView,
  JudgeCardEntry,
  PlayCardAction,
  PlayerPublicView,
  RespondPromptAction,
} from '../../shared/types';
import type { SoundEffectName } from '../hooks/useSound';
import { ActionOverlay, isModalPrompt } from './ActionOverlay';
import { AudioControl } from './AudioControl';
import { Card3D } from './Card3D';
import { CharacterSelectModal } from './CharacterSelectModal';
import { CountdownBar } from './CountdownBar';
import { HpCardStack } from './HpCardStack';
import { MatchReviewModal } from './MatchReviewModal';
import { PlayerSeat, type PrivatePlayerNote } from './PlayerSeat';
import { CHAT_PROPS, TableChatDrawer, TableChatEffects } from './TableChat';
import { VictoryModal } from './VictoryModal';

const QUICK_PRIVATE_TAGS = ['像梦之城', '像巫师', '像封印', '疑似队友', '重点集火', '有魔法/闪'];

interface GameTableProps {
  view: GameView;
  isHost: boolean;
  showPlayHints: boolean;
  soundEnabled: boolean;
  volume: number;
  bgmEnabled: boolean;
  bgmVolume: number;
  onToggleSound: (v: boolean) => void;
  onVolumeChange: (v: number) => void;
  onToggleBgm: (v: boolean) => void;
  onBgmVolumeChange: (v: number) => void;
  onPlaySound: (name: SoundEffectName) => void;
  onOpenRulebook: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  onPickCharacter: (charId: string) => void;
  onPlayCard: (action: PlayCardAction) => void;
  onActivateSkill: (action: ActivateSkillAction) => void;
  onEndPlayPhase: () => void;
  onRespondPrompt: (res: RespondPromptAction) => void;
  onPlayAgain: () => void;
  onBackToRoom: () => void;
  onLeave: () => void;
  onToggleAiTakeover: (enabled: boolean) => void;
  chatMessages: ChatMessage[];
  onSendChat: (payload: {
    kind: 'text' | 'quick' | 'throw';
    text: string;
    targetId?: string;
    propType?: ChatPropType;
  }) => void;
}

const PHASE_LABELS: Record<string, string> = {
  setup_char_ali: '阿狸选将',
  setup_char_others: '暗选武将',
  start: '开始阶段',
  judge: '判定阶段',
  draw: '摸牌阶段',
  play: '出牌阶段',
  discard: '弃牌阶段',
  end: '结束阶段',
  game_over: '游戏结束',
};

type SpecialMode =
  | null
  | 'skill_yiwang'
  | 'skill_woxiangxin'
  | 'skill_chuipaopao'
  | 'skill_yutian'
  | 'skill_fangxiang'
  | 'skill_riguang'
  | 'skill_yaowang'
  | 'skill_mojing'
  | 'convert_motianlun'
  | 'convert_sha'
  | 'convert_shengdan'
  | 'convert_nvshen';

export function GameTable({
  view,
  isHost,
  showPlayHints,
  soundEnabled,
  volume,
  bgmEnabled,
  bgmVolume,
  onToggleSound,
  onVolumeChange,
  onToggleBgm,
  onBgmVolumeChange,
  onPlaySound,
  onOpenRulebook,
  onOpenCodex,
  onOpenSettings,
  onPickCharacter,
  onPlayCard,
  onActivateSkill,
  onEndPlayPhase,
  onRespondPrompt,
  onPlayAgain,
  onBackToRoom,
  onLeave,
  onToggleAiTakeover,
  chatMessages,
  onSendChat,
}: GameTableProps) {
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [selectedTargetIds, setSelectedTargetIds] = useState<string[]>([]);
  const [specialMode, setSpecialMode] = useState<SpecialMode>(null);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [zoomItem, setZoomItem] = useState<{
    title: string;
    subtitle?: string;
    image: string;
    desc: string;
    gameCard?: GameCardInstance;
  } | null>(null);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [lastReadChatCount, setLastReadChatCount] = useState(0);
  const [skillBanner, setSkillBanner] = useState<{ id: string; text: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [damagedIds, setDamagedIds] = useState<string[]>([]);
  const [privateNotes, setPrivateNotes] = useState<Record<string, PrivatePlayerNote>>({});
  const [noteMenu, setNoteMenu] = useState<{
    playerId: string;
    playerName: string;
    x: number;
    y: number;
  } | null>(null);
  const [dealFlightKey, setDealFlightKey] = useState(0);
  const [dealFlightCount, setDealFlightCount] = useState(0);

  const me = view.players.find((p) => p.playerId === view.viewerId);
  const opponents = useMemo(() => {
    const myIdx = view.players.findIndex((p) => p.playerId === view.viewerId);
    if (myIdx === -1) return view.players;
    const res: PlayerPublicView[] = [];
    for (let i = 1; i < view.players.length; i++) {
      res.push(view.players[(myIdx + i) % view.players.length]);
    }
    return res;
  }, [view.players, view.viewerId]);

  const isMyTurn = view.currentTurnPlayerId === view.viewerId;
  const isMyPlayPhase = isMyTurn && view.phase === 'play' && !view.prompt;
  const inlinePrompt = view.prompt && !isModalPrompt(view.prompt) ? view.prompt : null;

  // Trigger organic Foley sounds & hit-flash across ALL newly arrived events (never drops damage SFX!)
  const lastLogIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (view.logs.length === 0) return;
    let newEvents = view.logs;
    if (lastLogIdRef.current) {
      const idx = view.logs.findIndex((l) => l.id === lastLogIdRef.current);
      if (idx === view.logs.length - 1) return;
      newEvents = idx >= 0 ? view.logs.slice(idx + 1) : view.logs.slice(-1);
    } else {
      newEvents = view.logs.slice(-1);
    }
    lastLogIdRef.current = view.logs[view.logs.length - 1].id;

    const playedSounds = new Set<SoundEffectName>();
    const newlyDamaged: string[] = [];

    for (const evt of newEvents) {
      switch (evt.kind) {
        case 'play_card': {
          const s: SoundEffectName =
            evt.card?.designId === 'basic_sha' || evt.card?.designId === 'skill_mimi'
              ? 'cardPlayHeavy'
              : 'cardPlay';
          if (!playedSounds.has(s)) {
            playedSounds.add(s);
            onPlaySound(s);
          }
          break;
        }
        case 'damage':
          if (!playedSounds.has('damage')) {
            playedSounds.add('damage');
            onPlaySound('damage');
          }
          if (evt.targetId) newlyDamaged.push(evt.targetId);
          break;
        case 'heal':
          if (!playedSounds.has('heal')) {
            playedSounds.add('heal');
            onPlaySound('heal');
          }
          break;
        case 'skill':
          if (!playedSounds.has('skill')) {
            playedSounds.add('skill');
            onPlaySound('skill');
          }
          setSkillBanner({ id: evt.id, text: evt.text });
          break;
        case 'judge':
        case 'reveal':
          if (!playedSounds.has('cardFlip')) {
            playedSounds.add('cardFlip');
            onPlaySound('cardFlip');
          }
          break;
        case 'draw':
          if (!playedSounds.has('cardDeal')) {
            playedSounds.add('cardDeal');
            onPlaySound('cardDeal');
          }
          break;
        case 'equip':
          if (!playedSounds.has('cardPlay')) {
            playedSounds.add('cardPlay');
            onPlaySound('cardPlay');
          }
          break;
        case 'system':
          if (
            (evt.text.includes('的回合') || evt.text.includes('全员拿牌完毕')) &&
            evt.actorId === view.viewerId &&
            !playedSounds.has('turnStart')
          ) {
            playedSounds.add('turnStart');
            onPlaySound('turnStart');
          } else if (evt.text.includes('洗混') && !playedSounds.has('shuffle')) {
            playedSounds.add('shuffle');
            onPlaySound('shuffle');
          }
          if (evt.text.includes('全员拿牌完毕')) {
            setSkillBanner({ id: evt.id, text: evt.text });
          }
          break;
      }
    }

    if (newlyDamaged.length > 0) {
      setDamagedIds((prev) => [...new Set([...prev, ...newlyDamaged])]);
      const t = setTimeout(() => {
        setDamagedIds((prev) => prev.filter((id) => !newlyDamaged.includes(id)));
      }, 650);
      return () => clearTimeout(t);
    }
  }, [view.logs, view.viewerId, onPlaySound]);

  // Clear private notes when switching room or starting a fresh match
  useEffect(() => {
    setPrivateNotes({});
    setNoteMenu(null);
    setReviewOpen(false);
  }, [view.roomCode]);

  // Close private note menu on Escape
  useEffect(() => {
    if (!noteMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNoteMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [noteMenu]);

  // Track newly drawn cards into viewer's hand for silky deck-to-hand deal animation!
  const prevHandIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const curIds = (me?.hand ?? []).map((c) => c.id);
    if (prevHandIdsRef.current.size > 0) {
      const added = curIds.filter((id) => !prevHandIdsRef.current.has(id));
      if (added.length > 0) {
        setDealFlightCount(Math.min(4, added.length));
        setDealFlightKey((k) => k + 1);
      }
    }
    prevHandIdsRef.current = new Set(curIds);
  }, [me?.hand]);

  // Clockwise Perimeter Ring Seating for Desktop (zero center overlap for 2-10 players!)
  // Bottom (6 o'clock) = Me -> Left (bottom-to-top = 下家) -> Top (left-to-right) -> Right (top-to-bottom = 上家)
  const ringSeats = useMemo(() => {
    const n = opponents.length;
    if (n <= 2) {
      return { leftCol: [] as PlayerPublicView[], topRow: opponents, rightCol: [] as PlayerPublicView[] };
    }
    if (n <= 5) {
      return {
        leftCol: [opponents[0]],
        topRow: opponents.slice(1, n - 1),
        rightCol: [opponents[n - 1]],
      };
    }
    // 6-9 opponents (7-10 players): 2 on left (bottom-up so opponents[0] sits bottom-left!), 2 on right (top-down), rest on top
    return {
      leftCol: [opponents[1], opponents[0]],
      topRow: opponents.slice(2, n - 2),
      rightCol: [opponents[n - 2], opponents[n - 1]],
    };
  }, [opponents]);

  const getCardFlightOrigin = (actorId: string): { x: number; y: number } => {
    if (actorId === view.viewerId) return { x: 0, y: 135 };
    if (ringSeats.leftCol.some((p) => p.playerId === actorId)) return { x: -175, y: 10 };
    if (ringSeats.rightCol.some((p) => p.playerId === actorId)) return { x: 175, y: 10 };
    return { x: 0, y: -115 };
  };

  const openPrivateNoteMenu = (opp: PlayerPublicView, e: React.MouseEvent) => {
    onPlaySound('click');
    noteMenuOpenedAtRef.current = Date.now();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    setNoteMenu({
      playerId: opp.playerId,
      playerName: opp.name,
      x: Math.min(e.clientX, vw - 310),
      y: Math.min(e.clientY, vh - 340),
    });
  };

  // Mobile touch long-press (450ms) to open the exact same interact/mark menu!
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const noteMenuOpenedAtRef = useRef<number>(0);

  const cancelMobileLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const openMobileNoteMenu = (opp: PlayerPublicView) => {
    onPlaySound('click');
    noteMenuOpenedAtRef.current = Date.now();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(18);
      } catch {}
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 360;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 740;
    setNoteMenu({
      playerId: opp.playerId,
      playerName: opp.name,
      x: Math.max(12, Math.round((vw - 304) / 2)),
      y: Math.max(24, Math.round((vh - 340) / 2)),
    });
  };

  const togglePrivateTag = (playerId: string, tag: string) => {
    onPlaySound('click');
    setPrivateNotes((prev) => {
      const cur = prev[playerId] ?? { tags: [], customText: '' };
      const tags = cur.tags.includes(tag)
        ? cur.tags.filter((t) => t !== tag)
        : [...cur.tags, tag];
      return { ...prev, [playerId]: { ...cur, tags } };
    });
  };

  const setPrivateCustomText = (playerId: string, customText: string) => {
    setPrivateNotes((prev) => {
      const cur = prev[playerId] ?? { tags: [], customText: '' };
      return { ...prev, [playerId]: { ...cur, customText } };
    });
  };

  const clearPrivateNote = (playerId: string) => {
    onPlaySound('click');
    setPrivateNotes((prev) => {
      const next = { ...prev };
      delete next[playerId];
      return next;
    });
  };

  // Victory / Defeat fanfare
  const playedVictoryRef = useRef(false);
  useEffect(() => {
    if (view.winner && !playedVictoryRef.current) {
      playedVictoryRef.current = true;
      onPlaySound(view.winner.winnerIds.includes(view.viewerId) ? 'victory' : 'defeat');
    } else if (!view.winner) {
      playedVictoryRef.current = false;
    }
  }, [view.winner, view.viewerId, onPlaySound]);

  // Reset local selection when phase/prompt/turn changes
  useEffect(() => {
    setSelectedCardIds([]);
    setSelectedTargetIds([]);
    setSpecialMode(null);
  }, [view.phase, view.currentTurnPlayerId, view.prompt?.id]);

  // Urgent sound cue whenever a Magic (魔法) prompt asks the viewer
  useEffect(() => {
    if (inlinePrompt?.type === 'respond_mofa') {
      onPlaySound('skill');
    }
  }, [inlinePrompt?.id, inlinePrompt?.type, onPlaySound]);

  // Clear unread chat badge when drawer is open
  useEffect(() => {
    if (showChatDrawer) {
      setLastReadChatCount(chatMessages.length);
    }
  }, [showChatDrawer, chatMessages.length]);

  const unreadChatCount = showChatDrawer ? 0 : Math.max(0, chatMessages.length - lastReadChatCount);

  // Detect whether current respond_mofa is a harmful/negative trick targeting viewer!
  const isMofaThreatToMe = useMemo(() => {
    if (!inlinePrompt || inlinePrompt.type !== 'respond_mofa' || !me) return false;
    const desc = inlinePrompt.triggerCardName ?? '';
    const isBeneficial =
      desc.includes('被窝') ||
      desc.includes('家庭聚餐') ||
      (desc.includes('好牌') && !view.settings.haopaiAsWanjian);
    if (isBeneficial) return false;
    return inlinePrompt.sourcePlayerId === me.playerId || desc.includes(me.name);
  }, [inlinePrompt, me, view.settings.haopaiAsWanjian]);

  const inspectJudgeCard = (entry: JudgeCardEntry, ownerLabel: string) => {
    onPlaySound('click');
    const placer = view.players.find((p) => p.playerId === entry.sourcePlayerId);
    const placerText = placer
      ? `${placer.name}${placer.character ? `（${placer.character.name}）` : ''}`
      : '未知玩家';
    const card = entry.card;
    const effectTitle = entry.asType === 'skill_nvshen' ? '女神' : '时光旅行';
    setZoomItem({
      title: `${effectTitle}（${card.suitSymbol}${card.rank} · 原牌：${card.name}）`,
      subtitle: `${ownerLabel} · 放置者：${placerText}`,
      image: getEffectiveCardImage(card, view.settings.haopaiAsWanjian),
      desc:
        entry.asType === 'skill_nvshen'
          ? `由 ${placerText} 放置的延时技能【女神】：判定阶段判定不为红桃，跳过本回合出牌阶段。`
          : `由 ${placerText} 放置的延时技能【时光旅行】：判定阶段判定为黑桃 2~9，受到 3 点无来源伤害，否则传给下家。`,
      gameCard: card,
    });
  };

  // Auto-hide skill trigger toast banner
  useEffect(() => {
    if (!skillBanner) return;
    const t = setTimeout(() => setSkillBanner(null), 2600);
    return () => clearTimeout(t);
  }, [skillBanner]);

  const inspectGameCard = (card: GameCardInstance, ownerLabel?: string) => {
    onPlaySound('click');
    const typeLabel =
      card.type === 'basic'
        ? '基本牌'
        : card.type === 'equipment'
        ? card.subType === 'weapon'
          ? `武器牌 · 攻击范围 ${card.attackRange ?? 1}`
          : card.subType === 'armor'
          ? '防具牌'
          : card.subType === 'horse_plus'
          ? '+1 距离道具'
          : '-1 距离道具'
        : card.subType === 'delayed_skill'
        ? '延时技能牌'
        : '即时技能牌';
    setZoomItem({
      title: `${card.name}（${card.suitSymbol}${card.rank}${card.isEx ? ' EX' : ''}）`,
      subtitle: ownerLabel ? `${ownerLabel} · ${typeLabel}` : typeLabel,
      image: getEffectiveCardImage(card, view.settings.haopaiAsWanjian),
      desc: getEffectiveCardDescription(card, view.settings.haopaiAsWanjian),
      gameCard: card,
    });
  };

  // Optional play hints ONLY when explicitly turned ON (DEFAULT OFF!)
  const hints = useMemo(() => {
    if (!showPlayHints) return { playableCardIds: [] as string[], tip: '' };
    return computePlayHints(view);
  }, [showPlayHints, view]);

  const myHand = me?.hand ?? [];
  const primarySelectedCard =
    selectedCardIds.length > 0 ? myHand.find((c) => c.id === selectedCardIds[0]) : undefined;

  // Check per-card eligibility & conversion badge during inline prompts or active skill modes
  const getHandCardMeta = (card: GameCardInstance): { disabled: boolean; badge?: string } => {
    if (!me) return { disabled: false };
    const cid = me.character?.id;

    if (inlinePrompt) {
      if (inlinePrompt.type === 'respond_shan') {
        if (card.designId === 'basic_shan') return { disabled: false, badge: '闪避' };
        if (cid === 'char_yangguang' && card.designId === 'basic_sha')
          return { disabled: false, badge: '阳光·当【闪】' };
        if (cid === 'char_shizhong' && card.color === 'black')
          return { disabled: false, badge: '时钟·当【闪】' };
        return { disabled: true };
      }
      if (inlinePrompt.type === 'respond_sha' || inlinePrompt.type === 'choose_liwu_sha') {
        if (me.equipment.weapon?.designId === 'equip_motianlun') {
          return {
            disabled: false,
            badge: card.designId === 'basic_sha' ? '杀' : '摩天轮(2牌)',
          };
        }
        if (card.designId === 'basic_sha') return { disabled: false, badge: '出杀' };
        if (cid === 'char_yangguang' && card.designId === 'basic_shan')
          return { disabled: false, badge: '阳光·当【杀】' };
        if ((cid === 'char_xuanzhuanmuma' || cid === 'char_shuguang') && card.color === 'red')
          return { disabled: false, badge: `${me.character?.name}·当【杀】` };
        return { disabled: true };
      }
      if (inlinePrompt.type === 'respond_qiu') {
        return card.designId === 'basic_qiu'
          ? { disabled: false, badge: '救援' }
          : { disabled: true };
      }
      if (inlinePrompt.type === 'respond_mofa') {
        if (card.designId === 'skill_mofa') return { disabled: false, badge: '魔法抵消' };
        if (cid === 'char_mengxiangdechibang' && card.suit === 'club')
          return { disabled: false, badge: '梅花·当【魔法】' };
        if (cid === 'char_xunlongji') return { disabled: false, badge: '驯龙·当【魔法】' };
        return { disabled: true };
      }
      return { disabled: false };
    }

    // Active special conversion modes during play phase
    if (specialMode === 'convert_sha') {
      if (cid === 'char_yangguang') {
        return card.designId === 'basic_shan'
          ? { disabled: false, badge: '当【杀】' }
          : { disabled: true };
      }
      if (cid === 'char_fenfangdeyuanye') {
        return card.color === 'black' ? { disabled: false, badge: '黑牌当【杀】' } : { disabled: true };
      }
      return card.color === 'red' ? { disabled: false, badge: '红牌当【杀】' } : { disabled: true };
    }
    if (specialMode === 'convert_shengdan') {
      return card.color === 'black' ? { disabled: false, badge: '当【圣诞快乐】' } : { disabled: true };
    }
    if (specialMode === 'convert_nvshen') {
      return card.suit === 'diamond' ? { disabled: false, badge: '当【女神】' } : { disabled: true };
    }
    if (specialMode === 'skill_mojing') {
      return card.designId === 'basic_sha' ? { disabled: false, badge: '魔镜双杀' } : { disabled: true };
    }
    if (specialMode === 'convert_motianlun') {
      return { disabled: false, badge: '合当【杀】' };
    }

    return { disabled: false };
  };

  // Determine how many targets & which players are selectable right now
  const targetConfig = useMemo(() => {
    if (!me || !me.alive) return { needed: 0, max: 0, validIds: new Set<string>() };

    if (inlinePrompt?.type === 'choose_feixiang_redirect') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(inlinePrompt.availableTargetIds ?? []),
      };
    }

    if (!isMyPlayPhase) return { needed: 0, max: 0, validIds: new Set<string>() };

    const aliveOthers = view.players.filter((p) => p.alive && p.playerId !== me.playerId);

    if (specialMode === 'skill_yiwang') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(view.players.filter((p) => p.alive && p.hp < p.maxHp).map((p) => p.playerId)),
      };
    }
    if (specialMode === 'skill_woxiangxin') {
      return { needed: 2, max: 2, validIds: new Set(view.players.filter((p) => p.alive).map((p) => p.playerId)) };
    }
    if (specialMode === 'skill_chuipaopao') {
      return {
        needed: 1,
        max: 2,
        validIds: new Set(aliveOthers.filter((p) => p.handCount > 0).map((p) => p.playerId)),
      };
    }
    if (specialMode === 'skill_yutian' || specialMode === 'skill_fangxiang' || specialMode === 'skill_riguang') {
      return { needed: 1, max: 1, validIds: new Set(aliveOthers.map((p) => p.playerId)) };
    }
    if (specialMode === 'skill_mojing') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter((t) => !(t.character?.id === 'char_yuyanzhilong' && t.handCount === 0))
            .map((p) => p.playerId)
        ),
      };
    }
    if (specialMode === 'convert_motianlun' || specialMode === 'convert_sha') {
      const isLast =
        specialMode === 'convert_sha' &&
        me.equipment.weapon?.designId === 'equip_lansefengche' &&
        myHand.length === 1;
      return {
        needed: 1,
        max: isLast ? 3 : 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) =>
                inAttackRange(view.players, me.playerId, t.playerId) &&
                !(t.character?.id === 'char_yuyanzhilong' && t.handCount === 0)
            )
            .map((p) => p.playerId)
        ),
      };
    }
    if (specialMode === 'convert_shengdan') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) => t.handCount > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0
            )
            .map((p) => p.playerId)
        ),
      };
    }
    if (specialMode === 'convert_nvshen') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) =>
                t.character?.id !== 'char_mengxiangdechibang' &&
                t.character?.id !== 'char_aishangni' &&
                !t.judgeZone.some((j) => j.asType === 'skill_nvshen')
            )
            .map((p) => p.playerId)
        ),
      };
    }

    if (!primarySelectedCard) return { needed: 0, max: 0, validIds: new Set<string>() };

    const d = primarySelectedCard.designId;
    if (d === 'basic_sha') {
      const isLast = me.equipment.weapon?.designId === 'equip_lansefengche' && myHand.length === 1;
      return {
        needed: 1,
        max: isLast ? 3 : 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) =>
                inAttackRange(view.players, me.playerId, t.playerId) &&
                !(t.character?.id === 'char_yuyanzhilong' && t.handCount === 0)
            )
            .map((p) => p.playerId)
        ),
      };
    }
    if (d === 'skill_shengdankuaile') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) => t.handCount > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0
            )
            .map((p) => p.playerId)
        ),
      };
    }
    if (d === 'skill_lansemengxiang') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) =>
                calcDistance(view.players, me.playerId, t.playerId) <= 1 &&
                t.character?.id !== 'char_aishangni' &&
                (t.handCount > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0)
            )
            .map((p) => p.playerId)
        ),
      };
    }
    if (d === 'skill_libairi') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter((t) => !(t.character?.id === 'char_yuyanzhilong' && t.handCount === 0))
            .map((p) => p.playerId)
        ),
      };
    }
    if (d === 'skill_nvshen') {
      return {
        needed: 1,
        max: 1,
        validIds: new Set(
          aliveOthers
            .filter(
              (t) =>
                t.character?.id !== 'char_mengxiangdechibang' &&
                t.character?.id !== 'char_aishangni' &&
                !t.judgeZone.some((j) => j.asType === 'skill_nvshen')
            )
            .map((p) => p.playerId)
        ),
      };
    }
    if (d === 'skill_liwu') {
      if (selectedTargetIds.length === 0) {
        return {
          needed: 2,
          max: 2,
          validIds: new Set(aliveOthers.filter((t) => Boolean(t.equipment.weapon)).map((p) => p.playerId)),
        };
      }
      const holder = view.players.find((p) => p.playerId === selectedTargetIds[0]);
      if (holder) {
        return {
          needed: 2,
          max: 2,
          validIds: new Set(
            view.players
              .filter(
                (t) =>
                  t.alive &&
                  t.playerId !== holder.playerId &&
                  inAttackRange(view.players, holder.playerId, t.playerId)
              )
              .map((p) => p.playerId)
          ),
        };
      }
    }

    return { needed: 0, max: 0, validIds: new Set<string>() };
  }, [me, inlinePrompt, isMyPlayPhase, specialMode, primarySelectedCard, view.players, myHand.length, selectedTargetIds]);

  const myEquipCount = me ? Object.values(me.equipment).filter(Boolean).length : 0;

  const canSelectOwnEquip = (card: GameCardInstance): boolean => {
    if (!me || !me.alive) return false;
    const cid = me.character?.id;
    if (inlinePrompt) {
      if (inlinePrompt.type === 'choose_weapon_effect' && inlinePrompt.weaponName === '金斧头') {
        return me.equipment.weapon?.id !== card.id;
      }
      if (inlinePrompt.type === 'choose_judge_modify' && cid === 'char_jiwang') {
        return true;
      }
      if (inlinePrompt.type === 'choose_feixiang_redirect') {
        return true;
      }
      return false;
    }
    if (!isMyPlayPhase) return false;
    if (specialMode === 'skill_yaowang' || specialMode === 'skill_woxiangxin') return true;
    if (specialMode === 'convert_sha' && (cid === 'char_shuguang' || cid === 'char_xuanzhuanmuma')) {
      return card.color === 'red';
    }
    if (specialMode === 'convert_shengdan' && cid === 'char_yangwang') {
      return card.color === 'black';
    }
    if (specialMode === 'convert_nvshen' && cid === 'char_feixiang') {
      return card.suit === 'diamond';
    }
    return false;
  };

  const handleOwnEquipClick = (card: GameCardInstance, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (canSelectOwnEquip(card)) {
      toggleCardSelection(card.id);
    } else {
      inspectGameCard(card, '我的装备区');
    }
  };

  const maxCardSelect = useMemo(() => {
    if (inlinePrompt) {
      if (inlinePrompt.type === 'choose_discard') return inlinePrompt.requiredCount ?? 1;
      if (inlinePrompt.type === 'choose_weapon_effect' && inlinePrompt.weaponName === '金斧头') return 2;
      if (
        (inlinePrompt.type === 'respond_sha' || inlinePrompt.type === 'choose_liwu_sha') &&
        me?.equipment.weapon?.designId === 'equip_motianlun'
      ) {
        return 2;
      }
      return 1;
    }
    if (specialMode === 'skill_yiwang' || specialMode === 'skill_mojing' || specialMode === 'convert_motianlun') {
      return 2;
    }
    if (specialMode === 'skill_yaowang') {
      return myHand.length + myEquipCount || 1;
    }
    if (specialMode === 'skill_fangxiang' || specialMode === 'skill_riguang') {
      return myHand.length || 1;
    }
    return 1;
  }, [inlinePrompt, specialMode, me?.equipment.weapon?.designId, myHand.length, myEquipCount]);

  const toggleCardSelection = (cardId: string) => {
    onPlaySound('click');
    setSelectedTargetIds([]);
    setSelectedCardIds((prev) => {
      if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
      if (maxCardSelect === 1) return [cardId];
      if (prev.length >= maxCardSelect) return [...prev.slice(1), cardId];
      return [...prev, cardId];
    });
  };

  const toggleTargetSelection = (pid: string) => {
    onPlaySound('click');
    setSelectedTargetIds((prev) => {
      if (prev.includes(pid)) return prev.filter((x) => x !== pid);
      if (targetConfig.max === 1) return [pid];
      if (prev.length >= targetConfig.max) return [...prev.slice(1), pid];
      return [...prev, pid];
    });
  };

  const canUseShaNow = useMemo(() => {
    if (!me) return false;
    const unlimited =
      me.equipment.weapon?.designId === 'equip_chunjie' ||
      me.character?.id === 'char_xiangcai' ||
      me.character?.id === 'char_zhongta';
    return unlimited || me.shaUsedThisTurn < 1;
  }, [me]);

  const canConfirmPlay = useMemo(() => {
    if (!isMyPlayPhase || !me) return false;
    if (specialMode) {
      if (specialMode === 'skill_yiwang') return selectedCardIds.length === 2 && selectedTargetIds.length === 1;
      if (specialMode === 'skill_woxiangxin') return selectedCardIds.length === 1 && selectedTargetIds.length === 2;
      if (specialMode === 'skill_chuipaopao') return selectedTargetIds.length >= 1;
      if (specialMode === 'skill_yutian') return selectedTargetIds.length === 1 && myHand.length > 0;
      if (specialMode === 'skill_fangxiang' || specialMode === 'skill_riguang') {
        return selectedCardIds.length >= 1 && selectedTargetIds.length === 1;
      }
      if (specialMode === 'skill_yaowang') return selectedCardIds.length >= 1;
      if (specialMode === 'skill_mojing') {
        return canUseShaNow && selectedCardIds.length === 2 && selectedTargetIds.length === 1;
      }
      if (specialMode === 'convert_motianlun') {
        return canUseShaNow && selectedCardIds.length === 2 && selectedTargetIds.length === 1;
      }
      if (specialMode === 'convert_sha') {
        return canUseShaNow && selectedCardIds.length === 1 && selectedTargetIds.length === 1;
      }
      if (specialMode === 'convert_shengdan' || specialMode === 'convert_nvshen') {
        return selectedCardIds.length === 1 && selectedTargetIds.length === 1;
      }
      return false;
    }

    if (!primarySelectedCard) return false;
    if (primarySelectedCard.designId === 'basic_shan' || primarySelectedCard.designId === 'skill_mofa') {
      return false;
    }
    if (primarySelectedCard.designId === 'basic_qiu' && me.hp >= me.maxHp) return false;
    if (primarySelectedCard.designId === 'basic_sha' && !canUseShaNow) return false;
    if (targetConfig.needed > 0 && selectedTargetIds.length < targetConfig.needed) return false;
    return true;
  }, [isMyPlayPhase, me, specialMode, selectedCardIds, selectedTargetIds, myHand.length, primarySelectedCard, targetConfig.needed, canUseShaNow]);

  const handleConfirmPlay = () => {
    if (!canConfirmPlay || !me) return;

    if (
      specialMode === 'skill_yiwang' ||
      specialMode === 'skill_woxiangxin' ||
      specialMode === 'skill_chuipaopao' ||
      specialMode === 'skill_yutian' ||
      specialMode === 'skill_fangxiang' ||
      specialMode === 'skill_riguang' ||
      specialMode === 'skill_yaowang'
    ) {
      onActivateSkill({
        skillId: `char_${specialMode.replace('skill_', '')}`,
        cardIds: selectedCardIds,
        targetIds: selectedTargetIds,
      });
    } else if (specialMode === 'skill_mojing') {
      onPlayCard({ cardIds: selectedCardIds, targetIds: selectedTargetIds, asDesignId: 'basic_sha', skillId: 'char_mojing' });
    } else if (specialMode === 'convert_motianlun' || specialMode === 'convert_sha') {
      onPlayCard({ cardIds: selectedCardIds, targetIds: selectedTargetIds, asDesignId: 'basic_sha' });
    } else if (specialMode === 'convert_shengdan') {
      onPlayCard({ cardIds: selectedCardIds, targetIds: selectedTargetIds, asDesignId: 'skill_shengdankuaile' });
    } else if (specialMode === 'convert_nvshen') {
      onPlayCard({ cardIds: selectedCardIds, targetIds: selectedTargetIds, asDesignId: 'skill_nvshen' });
    } else {
      onPlayCard({ cardIds: selectedCardIds, targetIds: selectedTargetIds });
    }
    setSelectedCardIds([]);
    setSelectedTargetIds([]);
    setSpecialMode(null);
  };

  // Active Skill Buttons available to viewer during play phase
  const activeSkillButtons = useMemo(() => {
    if (!me || !me.alive || !isMyPlayPhase || !me.character) return [];
    const cid = me.character.id;
    const used = (id: string) => me.usedSkillsThisTurn.includes(id);
    const btns: Array<{ mode: SpecialMode; label: string; instant?: () => void; desc: string }> = [];

    if (cid === 'char_yiwang' && !used(cid))
      btns.push({ mode: 'skill_yiwang', label: '遗忘(弃2双回)', desc: '选2张手牌 + 1名不满血角色' });
    if (cid === 'char_woxiangxin' && !used(cid))
      btns.push({ mode: 'skill_woxiangxin', label: '我相信(离间)', desc: '选1张牌 + 2名角色决斗' });
    if (cid === 'char_chuipaopao' && !used(cid))
      btns.push({ mode: 'skill_chuipaopao', label: '吹泡泡(偷看)', desc: '选1~2名有手牌角色偷看' });
    if (cid === 'char_yutian' && !used(cid) && myHand.length > 0)
      btns.push({ mode: 'skill_yutian', label: '雨天(反间)', desc: '选1名角色猜花色抽牌' });
    if (cid === 'char_yongshi')
      btns.push({
        mode: null,
        label: '勇士(失1血摸2)',
        desc: '立即失去1点体力摸2张牌',
        instant: () => onActivateSkill({ skillId: 'char_yongshi' }),
      });
    if (cid === 'char_fangxiang' && myHand.length > 0)
      btns.push({ mode: 'skill_fangxiang', label: '方向(分牌)', desc: '选任意手牌 + 1名角色给出' });
    if (cid === 'char_riguang' && myHand.length > 0)
      btns.push({ mode: 'skill_riguang', label: '日光(分牌)', desc: '选任意手牌 + 1名角色给出' });
    if (cid === 'char_yaowang' && !used(cid) && myHand.length > 0)
      btns.push({ mode: 'skill_yaowang', label: '遥望(重铸)', desc: '选任意张手牌弃置摸等量' });
    if (cid === 'char_mojing' && canUseShaNow)
      btns.push({ mode: 'skill_mojing', label: '魔镜(双杀)', desc: '选2张杀 + 任意1名目标(无视距离)' });
    if (cid === 'char_yangwang')
      btns.push({ mode: 'convert_shengdan', label: '仰望(黑牌拆)', desc: '选1张黑牌当「圣诞快乐」' });
    if (cid === 'char_feixiang')
      btns.push({ mode: 'convert_nvshen', label: '飞翔(方块女神)', desc: '选1张方块牌当「女神」' });
    if (
      canUseShaNow &&
      (cid === 'char_yangguang' ||
        cid === 'char_xiangban' ||
        cid === 'char_xuanzhuanmuma' ||
        cid === 'char_shuguang' ||
        cid === 'char_fenfangdeyuanye')
    ) {
      btns.push({ mode: 'convert_sha', label: `${me.character.name}(转杀)`, desc: '选符合条件的手牌当「杀」' });
    }
    if (canUseShaNow && me.equipment.weapon?.designId === 'equip_motianlun' && myHand.length >= 2) {
      btns.push({ mode: 'convert_motianlun', label: '摩天轮(2牌当杀)', desc: '选2张手牌当「杀」' });
    }
    return btns;
  }, [me, isMyPlayPhase, myHand.length, onActivateSkill, canUseShaNow]);

  // Live Play-by-Play Narrator (fixed snug 4 lines!)
  const liveNarrations = useMemo(() => {
    return view.logs.slice(-4);
  }, [view.logs]);

  const copyMatchLogs = async () => {
    onPlaySound('click');
    const txt = view.logs
      .map((l) => `[${new Date(l.timestamp).toLocaleTimeString('zh-CN', { hour12: false })}] ${l.text}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedLogs(true);
      setTimeout(() => setCopiedLogs(false), 2000);
    } catch {}
  };

  const currentActor = view.players.find((p) => p.playerId === view.currentTurnPlayerId);
  const myRole = me?.role ? ROLES[me.role] : null;

  return (
    <div className="ali-table-bg relative flex h-dvh w-full flex-col overflow-hidden text-[#fff5df]">
      {/* ==================== TOP HEADER BAR ==================== */}
      <header className="z-30 flex w-full max-w-full shrink-0 items-center justify-between gap-1 sm:gap-2 border-b border-[#e5b357]/30 bg-[#23130a]/85 px-1.5 py-1.5 sm:px-4 sm:py-2 backdrop-blur-md">
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
          <span className="font-storybook hidden md:inline text-lg text-[#f7cf73]">阿狸大聚会</span>
          <span className="hidden sm:inline rounded-lg border border-[#f5cc68]/50 bg-[#3d2314] px-2 py-0.5 text-[11px] font-black text-[#fce19c]">
            房间 {view.roomCode}
          </span>
          <span className="truncate rounded-lg bg-[#cc3628]/90 px-1.5 sm:px-2.5 py-0.5 text-[10px] sm:text-xs font-bold text-white shadow">
            第{view.roundNumber}轮·{currentActor?.name ?? ''}·{PHASE_LABELS[view.phase] ?? view.phase}
          </span>
          {(view.spectatorCount ?? 0) > 0 && (
            <span className="hidden md:inline-flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-950/75 px-2 py-0.5 text-[11px] font-bold text-sky-200">
              <Eye className="h-3 w-3" />
              {view.spectatorCount}人观战
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              onPlaySound('click');
              setShowLogDrawer(false);
              setShowChatDrawer((v) => !v);
            }}
            title="公屏聊天 & 丢鸡蛋互动"
            className="relative flex h-7 w-7 sm:h-9 sm:w-auto items-center justify-center gap-1 rounded-full border border-[#f5cc68]/60 bg-[#3a2315]/85 sm:px-2.5 text-xs font-bold text-[#fce8b2] hover:bg-[#52301b]"
          >
            <MessageCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden md:inline">公屏</span>
            {unreadChatCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e03828] px-1 text-[9px] font-black text-white shadow">
                {unreadChatCount > 9 ? '9+' : unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onPlaySound('click');
              setShowChatDrawer(false);
              setShowLogDrawer((v) => !v);
            }}
            title="完整战报日志"
            className="flex h-7 w-7 sm:h-9 sm:w-auto items-center justify-center gap-1 rounded-full border border-[#f5cc68]/60 bg-[#3a2315]/85 sm:px-2.5 text-xs font-bold text-[#fce8b2] hover:bg-[#52301b]"
          >
            <ScrollText className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden md:inline">战报</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onPlaySound('pageTurn');
              onOpenRulebook();
            }}
            title="翻阅官方玩法说明书"
            className="flex h-7 w-7 sm:h-9 sm:w-auto items-center justify-center gap-1 rounded-full border border-[#f5cc68]/60 bg-[#3a2315]/85 sm:px-2.5 text-xs font-bold text-[#fce8b2] hover:bg-[#52301b]"
          >
            <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">说明书</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onPlaySound('click');
              onOpenCodex();
            }}
            title="查看 162 张全牌卡片册（可搜索）"
            className="flex h-7 w-7 sm:h-9 sm:w-auto items-center justify-center gap-1 rounded-full border border-[#f5cc68]/60 bg-[#3a2315]/85 sm:px-2.5 text-xs font-bold text-[#fce8b2] hover:bg-[#52301b]"
          >
            <BookMarked className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">卡片册</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onPlaySound('click');
              onOpenSettings();
            }}
            title="对局设置（提示 / 托管 / 退出）"
            className="flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[#f5cc68]/60 bg-[#3a2315]/85 text-[#fce8b2] hover:bg-[#52301b]"
          >
            <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              onPlaySound('click');
              if (!me || !me.alive || view.phase === 'game_over') {
                onLeave();
              } else {
                setConfirmExitOpen(true);
              }
            }}
            title="退出对局返回大厅"
            className="flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-rose-400/60 bg-rose-950/80 text-rose-100 hover:bg-rose-900"
          >
            <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <AudioControl
            enabled={soundEnabled}
            volume={volume}
            bgmEnabled={bgmEnabled}
            bgmVolume={bgmVolume}
            onToggle={onToggleSound}
            onVolumeChange={onVolumeChange}
            onToggleBgm={onToggleBgm}
            onBgmVolumeChange={onBgmVolumeChange}
            onTestClick={() => onPlaySound('click')}
          />
        </div>
      </header>

      {/* ==================== URGENT MAGIC (魔法 / 驯龙记) FLOATING ALERT (SOLID OPAQUE + BELOW OPPONENTS!) ==================== */}
      <AnimatePresence>
        {inlinePrompt?.type === 'respond_mofa' && (
          <motion.div
            key={`mofa-alert-${inlinePrompt.id}`}
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: [1, 1.02, 1] }}
            exit={{ opacity: 0, y: -8, scale: 0.94 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none fixed left-1/2 top-[168px] md:top-[154px] z-40 w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2"
          >
            <div
              style={{
                background: isMofaThreatToMe
                  ? 'linear-gradient(90deg, rgba(136, 19, 55, 0.98), rgba(107, 33, 168, 0.98), rgba(136, 19, 55, 0.98))'
                  : 'linear-gradient(90deg, rgba(59, 21, 87, 0.97), rgba(88, 28, 135, 0.97), rgba(59, 21, 87, 0.97))',
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-4 py-2 text-center shadow-[0_12px_32px_rgba(0,0,0,0.72)] backdrop-blur-md ${
                isMofaThreatToMe ? 'animate-pulse border-rose-300 text-white' : 'border-purple-300 text-purple-50'
              }`}
            >
              <div className="text-xs sm:text-sm font-black tracking-wide drop-shadow-xs">
                {isMofaThreatToMe
                  ? `🚨 危险预警！敌方技能即将对你生效：${inlinePrompt.triggerCardName ?? ''}`
                  : `✨ 魔法抵消机会：${inlinePrompt.triggerCardName ?? ''}`}
              </div>
              <div className="text-[11px] font-bold text-[#ffe89e]">
                {me?.character?.id === 'char_xunlongji'
                  ? '🐉【驯龙记】被动生效中：点选任意一张手牌即可当【魔法】抵消，或点下方「不抵消（跳过）」'
                  : '点选下方高亮的【魔法】牌即可抵消，不想用请点「不抵消（跳过）」'}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== SKILL TRIGGER FLOATING BANNER (SOLID OPAQUE + ZERO OVERLAP WITH TOP CARDS!) ==================== */}
      <AnimatePresence>
        {skillBanner && inlinePrompt?.type !== 'respond_mofa' && (
          <motion.div
            key={skillBanner.id}
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="pointer-events-none fixed left-1/2 top-[168px] md:top-[154px] z-40 w-[calc(100vw-1.5rem)] max-w-md sm:max-w-lg -translate-x-1/2"
          >
            <div
              style={{
                background:
                  'linear-gradient(90deg, rgba(118, 24, 18, 0.97), rgba(168, 42, 30, 0.97), rgba(118, 24, 18, 0.97))',
              }}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#ffe27a] px-4 py-2 text-center text-xs sm:text-sm font-black text-[#fff7d6] shadow-[0_10px_28px_rgba(0,0,0,0.7)] backdrop-blur-md"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[#ffe27a]" />
              <span className="line-clamp-2 leading-snug">{skillBanner.text}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== MAIN TABLETOP AREA ==================== */}
      {/* ---------- A. DEDICATED MOBILE PORTRAIT LAYOUT (< 768px) ---------- */}
      <main className="relative flex w-full max-w-full flex-1 min-h-0 min-w-0 flex-col justify-between overflow-hidden px-2 py-1.5 md:hidden">
        {/* M1. Compact Swipeable Opponents Strip (clean touch-swipe, zero native scrollbar!) */}
        <section className="no-scrollbar z-10 flex w-full max-w-full min-w-0 shrink-0 items-stretch gap-2 overflow-x-auto pb-1 snap-x">
          {opponents.map((opp) => {
            const dist = me ? calcDistance(view.players, me.playerId, opp.playerId) : 1;
            const isSelectable = targetConfig.validIds.has(opp.playerId);
            const isSelected = selectedTargetIds.includes(opp.playerId);
            const roleInfo = opp.role ? ROLES[opp.role] : null;
            const oppHpImg = HP_CARD_IMAGES[Math.max(0, Math.min(5, opp.hp))] ?? HP_CARD_IMAGES[0];
            const oppNote = privateNotes[opp.playerId];
            return (
              <div
                key={opp.playerId}
                data-player-id={opp.playerId}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  touchStartPosRef.current = t ? { x: t.clientX, y: t.clientY } : null;
                  longPressTriggeredRef.current = false;
                  cancelMobileLongPress();
                  longPressTimerRef.current = setTimeout(() => {
                    longPressTriggeredRef.current = true;
                    openMobileNoteMenu(opp);
                  }, 450);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  const st = touchStartPosRef.current;
                  if (t && st && Math.hypot(t.clientX - st.x, t.clientY - st.y) > 8) {
                    cancelMobileLongPress();
                  }
                }}
                onTouchEnd={(e) => {
                  cancelMobileLongPress();
                  if (longPressTriggeredRef.current) {
                    e.preventDefault();
                  }
                }}
                onTouchCancel={cancelMobileLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelMobileLongPress();
                  if (Date.now() - noteMenuOpenedAtRef.current > 500) {
                    openMobileNoteMenu(opp);
                  }
                }}
                style={{ WebkitTouchCallout: 'none', touchAction: 'pan-x' }}
                onClick={() => {
                  if (longPressTriggeredRef.current) {
                    longPressTriggeredRef.current = false;
                    return;
                  }
                  if (isSelectable) toggleTargetSelection(opp.playerId);
                  else if (opp.character) {
                    onPlaySound('click');
                    setZoomItem({
                      title: `${opp.name} · ${opp.character.name}`,
                      subtitle: `体力 ${opp.hp}/${opp.maxHp} · 距离 ${dist >= 99 ? '—' : dist} · 手牌 ${opp.handCount} · 长按可互动/标记`,
                      image: opp.character.frontImage,
                      desc: opp.character.skillDescription,
                    });
                  }
                }}
                className={`snap-start relative flex w-[158px] shrink-0 flex-col rounded-xl border-2 p-1.5 select-none transition ${
                  !opp.alive
                    ? 'border-stone-600/60 bg-stone-900/75 opacity-60 grayscale'
                    : isSelected
                    ? 'border-[#ffe27a] bg-[#5a2b14] ring-2 ring-[#f7cf60]'
                    : isSelectable
                    ? 'border-[#f59e0b] bg-[#4c2614] ring-2 ring-[#f59e0b]/70'
                    : view.currentTurnPlayerId === opp.playerId
                    ? 'border-[#f7cf60] bg-[#442414]/95'
                    : 'border-[#c68d3a]/50 bg-[#2f1a10]/90'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-bold text-[#fff4dc]">
                    {opp.name}
                    {opp.aiTakeover ? ' [托管]' : ''}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-black leading-none ${
                      roleInfo ? 'bg-[#d94235] text-white' : 'bg-[#22120a] text-[#d8b77a]'
                    }`}
                  >
                    {roleInfo ? roleInfo.name : '暗置'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <img
                    src={opp.character ? opp.character.frontImage : CARD_BACKS.character}
                    alt={opp.character?.name ?? '武将'}
                    className="h-12 w-9 shrink-0 rounded border border-[#e7b55c]/70 object-cover"
                  />
                  <div className="relative h-12 w-9 shrink-0 overflow-hidden rounded border border-[#7288e0]/60">
                    <img src={oppHpImg} alt="HP" className="h-full w-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-[#18224a]/85 text-center text-[9px] font-black text-white">
                      {Math.max(0, opp.hp)}/{opp.maxHp}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 text-[10px]">
                    <div className="font-storybook truncate text-xs text-[#ffe7a8]">
                      {opp.character?.name ?? '...'}
                    </div>
                    <div className="mt-0.5 text-[#e0c492] whitespace-nowrap">
                      牌{opp.handCount} · 距{dist >= 99 ? '—' : dist}
                    </div>
                  </div>
                </div>

                {oppNote && (oppNote.tags.length > 0 || oppNote.customText.trim()) && (
                  <div className="mt-1 flex flex-wrap items-center gap-0.5 text-[8px]">
                    <Lock className="h-2.5 w-2.5 shrink-0 text-[#f7cf73]" />
                    {oppNote.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-amber-400/60 bg-amber-950/90 px-1 py-0.5 font-black text-amber-100 leading-none"
                      >
                        {tag}
                      </span>
                    ))}
                    {oppNote.customText.trim() && (
                      <span className="max-w-[96px] truncate rounded bg-[#1d1109] px-1 py-0.5 font-bold text-[#ffe6a6] leading-none">
                        {oppNote.customText.trim()}
                      </span>
                    )}
                  </div>
                )}

                {(Object.values(opp.equipment).some(Boolean) || opp.judgeZone.length > 0) && (
                  <div className="mt-1 flex flex-wrap gap-1 text-[9px]">
                    {opp.equipment.weapon && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          inspectGameCard(opp.equipment.weapon!, `${opp.name} 的武器`);
                        }}
                        className="rounded border border-rose-500/50 bg-rose-950 px-1 py-0.5 text-rose-100 active:scale-95"
                      >
                        ⚔{opp.equipment.weapon.name}
                      </button>
                    )}
                    {opp.equipment.armor && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          inspectGameCard(opp.equipment.armor!, `${opp.name} 的防具`);
                        }}
                        className="rounded border border-sky-400/50 bg-sky-950 px-1 py-0.5 text-sky-100 active:scale-95"
                      >
                        🛡{opp.equipment.armor.name}
                      </button>
                    )}
                    {opp.equipment.horse_plus && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          inspectGameCard(opp.equipment.horse_plus!, `${opp.name} 的+1道具`);
                        }}
                        className="rounded border border-emerald-400/50 bg-emerald-950 px-1 py-0.5 text-emerald-100 active:scale-95"
                      >
                        +1{opp.equipment.horse_plus.name}
                      </button>
                    )}
                    {opp.equipment.horse_minus && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          inspectGameCard(opp.equipment.horse_minus!, `${opp.name} 的-1道具`);
                        }}
                        className="rounded border border-amber-400/50 bg-amber-950 px-1 py-0.5 text-amber-100 active:scale-95"
                      >
                        -1{opp.equipment.horse_minus.name}
                      </button>
                    )}
                    {opp.judgeZone.map((j, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          inspectJudgeCard(j, `${opp.name} 判定区`);
                        }}
                        className="rounded border border-purple-400/60 bg-purple-950 px-1 py-0.5 text-purple-100 active:scale-95"
                      >
                        ⚡{j.asType === 'skill_nvshen' ? '女神' : '时光'}
                      </button>
                    ))}
                  </div>
                )}

                {isSelectable && (
                  <div className="mt-1 rounded bg-[#f5cc68] py-0.5 text-center text-[9px] font-black text-[#3a220c]">
                    {isSelected ? '✓ 已选目标' : '点选目标'}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* M2. Flexible Center Play Stage + Live Progress + 2-Line Live Narrator */}
        <section className="relative flex flex-1 min-h-0 flex-col items-center justify-center gap-1.5 py-1 overflow-hidden">
          {/* Mobile Silky Deck-to-Hand Deal Flight Animation */}
          <AnimatePresence>
            {dealFlightKey > 0 && dealFlightCount > 0 && (
              <div
                key={`mobile-deal-burst-${dealFlightKey}`}
                className="pointer-events-none absolute left-1/2 top-1/3 z-30 -translate-x-1/2 -translate-y-1/2"
              >
                {Array.from({ length: dealFlightCount }).map((_, idx) => (
                  <motion.img
                    key={idx}
                    src={CARD_BACKS.game}
                    alt=""
                    initial={{ opacity: 0.95, x: -75, y: -18, scale: 0.48, rotate: -14 + idx * 6 }}
                    animate={{
                      opacity: 0,
                      x: (idx - (dealFlightCount - 1) / 2) * 26,
                      y: 195,
                      scale: 0.78,
                      rotate: 0,
                    }}
                    transition={{ duration: 0.48, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute h-20 w-14 rounded-lg border border-[#f5cc68] shadow-xl"
                  />
                ))}
              </div>
            )}
          </AnimatePresence>

          <div className="relative flex w-full items-center justify-between gap-2.5 rounded-2xl border border-[#f5cc68]/25 bg-[#1e1008]/50 px-2.5 py-2 min-h-[124px]">
            {/* Mobile Physical Draw Pile Card-Back Stack (matching Desktop!) */}
            <div className="relative ml-0.5 flex shrink-0 flex-col items-center">
              <div className="relative">
                <div className="absolute -right-0.5 -bottom-0.5 h-full w-full rounded-lg border border-[#c99238]/60 bg-[#3a2212]" />
                <Card3D frontImage="" backImage={CARD_BACKS.game} faceDown size="xs" />
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#f5cc68] bg-[#2a170c] px-2 py-0.5 text-[9px] font-black text-[#ffe6a3] shadow">
                  牌堆 {view.drawPileCount}
                </div>
              </div>
            </div>

            {/* Mobile Active Played Cards Stage */}
            <div className="flex flex-1 min-w-0 items-center justify-center">
              {view.recentPlayed.length === 0 ? (
                <div className="text-center text-xs text-[#d6b47e]/80">
                  <div className="font-storybook text-base text-[#f3cf87]">阿狸梦之城牌桌</div>
                  <div className="text-[10px]">点击任意卡牌可放大查看详情</div>
                </div>
              ) : (
                <div className="flex items-center justify-center -space-x-3">
                  <AnimatePresence mode="popLayout">
                    {view.recentPlayed.slice(-3).map((item, idx) => {
                      const isFromMe = item.actorId === view.viewerId;
                      return (
                        <motion.div
                          key={item.id}
                          initial={{
                            opacity: 0,
                            y: isFromMe ? 95 : -75,
                            scale: 0.7,
                            rotate: isFromMe ? -10 : 10,
                          }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            rotate: (idx - 1) * 3,
                          }}
                          exit={{ opacity: 0, scale: 0.7, y: -18 }}
                          transition={{ type: 'spring', stiffness: 220, damping: 22, mass: 0.85 }}
                          className="flex flex-col items-center"
                        >
                          <Card3D
                            frontImage={item.card.frontImage}
                            gameCard={item.card}
                            haopaiAsWanjian={view.settings.haopaiAsWanjian}
                            size="xs"
                            badgeText={item.label}
                            onClick={() =>
                              setZoomItem({
                                title: `${item.card.name}（${item.card.suitSymbol}${item.card.rank}）`,
                                subtitle: `${item.actorName}${item.targetName ? ` → ${item.targetName}` : ''}${item.label ? ` · ${item.label}` : ''}`,
                                image: getEffectiveCardImage(item.card, view.settings.haopaiAsWanjian),
                                desc: getEffectiveCardDescription(item.card, view.settings.haopaiAsWanjian),
                                gameCard: item.card,
                              })
                            }
                          />
                          <span className="mt-0.5 max-w-[78px] truncate rounded bg-black/75 px-1.5 text-[9px] font-bold text-[#ffe6a3]">
                            {item.actorName}
                          </span>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>

          {view.waitingMessage && !view.prompt && (
            <div className="w-full animate-pulse truncate rounded-full border border-[#f5cc68]/65 bg-[#3a2212]/95 px-3 py-1 text-center text-[11px] font-bold text-[#ffe8a6] shadow">
              ⏳ {view.waitingMessage}
            </div>
          )}

          {/* Mobile Compact Live Narrator (tap to open full battle log) */}
          <button
            type="button"
            onClick={() => {
              onPlaySound('click');
              setShowLogDrawer(true);
            }}
            className="w-full rounded-xl border border-[#f5cc68]/35 bg-[#231209]/85 px-2.5 py-1.5 text-left"
          >
            <div className="flex items-start gap-1.5">
              <span className="mt-0.5 shrink-0 rounded-full bg-[#cc3628] px-1.5 py-0.5 text-[9px] font-black text-white">
                旁白
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                {liveNarrations.slice(-2).map((evt, idx, arr) => (
                  <div
                    key={evt.id}
                    className={`truncate ${
                      idx === arr.length - 1
                        ? 'text-[11px] font-bold text-[#fff3cc]'
                        : 'text-[10px] text-[#cbb082]'
                    }`}
                  >
                    {evt.text}
                  </div>
                ))}
              </div>
            </div>
          </button>

          {showPlayHints && hints.tip && (
            <div className="flex w-full items-center gap-1 rounded-lg border border-[#f7cf60]/70 bg-[#4a2b10]/90 px-2.5 py-1 text-[11px] text-[#fff1c2]">
              <Lightbulb className="h-3 w-3 shrink-0 text-[#f7cf60]" />
              <span className="truncate">{hints.tip}</span>
            </div>
          )}
        </section>

        {/* M3. Ergonomic Mobile Bottom Dock */}
        {me && (
          <section className="z-20 shrink-0 -mx-2 rounded-t-2xl border-t-2 border-[#e5b357]/60 bg-gradient-to-b from-[#331c10]/96 to-[#1d0f08] px-2 pt-1.5 pb-1.5">
            {/* Row A: Prompt or Play Action Controls */}
            <div className="mb-1.5 flex items-center justify-between gap-1.5">
              {inlinePrompt ? (
                <div
                  className={`flex w-full flex-col gap-1.5 rounded-xl border-2 px-2.5 py-1.5 ${
                    inlinePrompt.type === 'respond_mofa'
                      ? 'border-purple-400 bg-[#331747] shadow-[0_0_16px_rgba(168,85,247,0.35)]'
                      : 'border-[#f5cc68] bg-[#522414]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-black text-[#fff0c2] leading-snug">
                      {inlinePrompt.type === 'respond_mofa' ? '✨ 魔法抵消询问：' : '⚡ '}
                      {inlinePrompt.message}
                    </div>
                    <CountdownBar
                      deadlineAt={inlinePrompt.timeoutAt ?? view.actionDeadlineAt}
                      durationMs={view.actionDurationMs ?? 25000}
                      compact
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={
                        selectedCardIds.length === 0 ||
                        (inlinePrompt.type === 'choose_discard' &&
                          selectedCardIds.length < (inlinePrompt.requiredCount ?? 1)) ||
                        (inlinePrompt.type === 'choose_weapon_effect' &&
                          inlinePrompt.weaponName === '金斧头' &&
                          selectedCardIds.length < 2) ||
                        (inlinePrompt.type === 'choose_feixiang_redirect' &&
                          selectedTargetIds.length < 1)
                      }
                      onClick={() => {
                        onPlaySound('cardPlay');
                        onRespondPrompt({
                          promptId: inlinePrompt.id,
                          accept: true,
                          cardIds: selectedCardIds,
                          targetIds: selectedTargetIds,
                        });
                      }}
                      className="ali-btn-primary rounded-lg px-3 py-1 text-xs font-black"
                    >
                      {inlinePrompt.type === 'respond_mofa'
                        ? `打出魔法抵消(${selectedCardIds.length})`
                        : `确认打出(${selectedCardIds.length})`}
                    </button>
                    {inlinePrompt.optional && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySound('click');
                          onRespondPrompt({ promptId: inlinePrompt.id, accept: false });
                        }}
                        className={
                          inlinePrompt.type === 'respond_mofa'
                            ? 'ali-btn-gold rounded-lg px-3 py-1 text-xs font-black'
                            : 'rounded-lg border border-[#f5cc68]/60 bg-[#2d170c] px-2.5 py-1 text-xs font-bold text-[#f3d49b]'
                        }
                      >
                        {inlinePrompt.type === 'respond_mofa' ? '不抵消（跳过）' : '放弃'}
                      </button>
                    )}
                  </div>
                </div>
              ) : isMyPlayPhase ? (
                <div className="flex w-full items-center gap-1.5">
                  <div className="ali-scroll flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
                    {activeSkillButtons.map((btn) => {
                      const active = btn.mode !== null && specialMode === btn.mode;
                      return (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => {
                            onPlaySound('skill');
                            if (btn.instant) btn.instant();
                            else {
                              setSelectedCardIds([]);
                              setSelectedTargetIds([]);
                              setSpecialMode(active ? null : btn.mode);
                            }
                          }}
                          className={`shrink-0 rounded-xl border-2 px-2.5 py-1 text-[11px] font-black shadow-md transition ${
                            active
                              ? 'border-[#fff2a6] bg-[#e03828] text-white ring-2 ring-[#ffe17d]/70'
                              : 'border-[#ffd45c] bg-gradient-to-r from-[#8f2d18] to-[#b5481a] text-[#fff6cf]'
                          }`}
                        >
                          ✨发动：{btn.label}
                        </button>
                      );
                    })}
                    {activeSkillButtons.length === 0 && me.character && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySound('click');
                          setZoomItem({
                            title: `${me.character!.name}（我的武将技）`,
                            subtitle: `体力 ${me.hp}/${me.maxHp} · 身份：${myRole?.name ?? ''}`,
                            image: me.character!.frontImage,
                            desc: me.character!.skillDescription,
                          });
                        }}
                        className="shrink-0 rounded-xl border border-[#f7cf60]/75 bg-[#4a2614] px-2.5 py-1 text-[11px] font-black text-[#ffe7a3]"
                      >
                        ⚡被动技：【{me.character.name}】
                      </button>
                    )}
                    {!specialMode && primarySelectedCard && targetConfig.needed > 0 && (
                      <span className="shrink-0 text-[11px] font-bold text-[#ffd873]">
                        点上方目标({selectedTargetIds.length}/{targetConfig.needed})
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <CountdownBar
                      deadlineAt={view.actionDeadlineAt}
                      durationMs={view.actionDurationMs ?? 60000}
                      compact
                    />
                    {(selectedCardIds.length > 0 || specialMode) && (
                      <button
                        type="button"
                        disabled={!canConfirmPlay}
                        onClick={handleConfirmPlay}
                        className="ali-btn-primary rounded-lg px-3 py-1 text-xs font-black"
                      >
                        出牌
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySound('click');
                        onEndPlayPhase();
                      }}
                      className="ali-btn-gold rounded-lg px-2.5 py-1 text-xs font-black"
                    >
                      结束
                    </button>
                  </div>
                </div>
              ) : me.aiTakeover ? (
                <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-2.5 py-1.5 text-xs">
                  <span className="flex items-center gap-1 font-bold text-amber-100">
                    <Bot className="h-3.5 w-3.5" />
                    当前由 AI 自动托管中
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onPlaySound('click');
                      onToggleAiTakeover(false);
                    }}
                    className="ali-btn-gold rounded-lg px-2.5 py-1 text-[11px] font-black"
                  >
                    取消托管
                  </button>
                </div>
              ) : (
                <div className="flex w-full items-center justify-between gap-2 text-[11px] text-[#e5c998]">
                  <span className="truncate">
                    {me.alive ? `${currentActor?.name ?? ''} 回合中...` : '你已阵亡，正在观战中'}
                  </span>
                  {!me.alive ? (
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySound('click');
                        onLeave();
                      }}
                      className="ali-btn-gold shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black"
                    >
                      返回大厅
                    </button>
                  ) : (
                    <span className="shrink-0 text-[10px] text-[#c8a774]">
                      范围{getAttackRange(me)} · 手牌{myHand.length}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Row B: Ultra-Sleek Single-Line Self Status Strip */}
            <div
              data-player-id={me.playerId}
              onClick={() => {
                if (me.character) {
                  onPlaySound('click');
                  setZoomItem({
                    title: `${me.character.name}（我的武将）`,
                    subtitle: `体力 ${me.hp}/${me.maxHp} · 身份：${myRole?.name ?? ''}`,
                    image: me.character.frontImage,
                    desc: me.character.skillDescription,
                  });
                }
              }}
              className="mb-1 flex items-center gap-2 rounded-xl border border-[#d79c3a]/40 bg-[#26140b]/90 px-2 py-1"
            >
              <div className="relative h-11 w-8 shrink-0 overflow-hidden rounded border border-[#f5cc68]">
                <img
                  src={me.character ? me.character.frontImage : CARD_BACKS.character}
                  alt={me.character?.name ?? '武将'}
                  className="h-full w-full object-cover"
                />
                {myRole && (
                  <span className="absolute bottom-0 inset-x-0 bg-[#cc3628]/92 text-center text-[8px] font-black text-white leading-tight">
                    {myRole.name}
                  </span>
                )}
              </div>

              <div className="relative h-11 w-8 shrink-0 overflow-hidden rounded border border-[#7288e0]/70">
                <img
                  src={HP_CARD_IMAGES[Math.max(0, Math.min(5, me.hp))] ?? HP_CARD_IMAGES[0]}
                  alt="我的体力"
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-0 inset-x-0 bg-[#18224a]/85 text-center text-[9px] font-black text-white">
                  {Math.max(0, me.hp)}/{me.maxHp}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-storybook text-sm text-[#ffe5a0] truncate">
                    {me.character?.name ?? me.name}
                  </span>
                  <span className="text-[10px] text-[#c8a774]">范围{getAttackRange(me)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-1 text-[9px]">
                  {me.equipment.weapon && (
                    <button
                      type="button"
                      onClick={(e) => handleOwnEquipClick(me.equipment.weapon!, e)}
                      className={`rounded border px-1.5 py-0.5 font-bold ${
                        selectedCardIds.includes(me.equipment.weapon.id)
                          ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-1 ring-[#ffe17d]'
                          : canSelectOwnEquip(me.equipment.weapon)
                          ? 'border-[#ffd45c] bg-rose-900 text-rose-100'
                          : 'border-rose-500/50 bg-rose-950 text-rose-200'
                      }`}
                    >
                      ⚔{me.equipment.weapon.name}({me.equipment.weapon.attackRange ?? 1})
                    </button>
                  )}
                  {me.equipment.armor && (
                    <button
                      type="button"
                      onClick={(e) => handleOwnEquipClick(me.equipment.armor!, e)}
                      className={`rounded border px-1.5 py-0.5 font-bold ${
                        selectedCardIds.includes(me.equipment.armor.id)
                          ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-1 ring-[#ffe17d]'
                          : canSelectOwnEquip(me.equipment.armor)
                          ? 'border-[#ffd45c] bg-sky-900 text-sky-100'
                          : 'border-sky-400/50 bg-sky-950 text-sky-200'
                      }`}
                    >
                      🛡{me.equipment.armor.name}
                    </button>
                  )}
                  {me.equipment.horse_plus && (
                    <button
                      type="button"
                      onClick={(e) => handleOwnEquipClick(me.equipment.horse_plus!, e)}
                      className={`rounded border px-1.5 py-0.5 font-bold ${
                        selectedCardIds.includes(me.equipment.horse_plus.id)
                          ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-1 ring-[#ffe17d]'
                          : canSelectOwnEquip(me.equipment.horse_plus)
                          ? 'border-[#ffd45c] bg-emerald-900 text-emerald-100'
                          : 'border-emerald-400/50 bg-emerald-950 text-emerald-200'
                      }`}
                    >
                      +1{me.equipment.horse_plus.name}
                    </button>
                  )}
                  {me.equipment.horse_minus && (
                    <button
                      type="button"
                      onClick={(e) => handleOwnEquipClick(me.equipment.horse_minus!, e)}
                      className={`rounded border px-1.5 py-0.5 font-bold ${
                        selectedCardIds.includes(me.equipment.horse_minus.id)
                          ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-1 ring-[#ffe17d]'
                          : canSelectOwnEquip(me.equipment.horse_minus)
                          ? 'border-[#ffd45c] bg-amber-900 text-amber-100'
                          : 'border-amber-400/50 bg-amber-950 text-amber-200'
                      }`}
                    >
                      -1{me.equipment.horse_minus.name}
                    </button>
                  )}
                  {me.judgeZone.map((j, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        inspectJudgeCard(j, '我的判定区');
                      }}
                      className="rounded border border-purple-400/60 bg-purple-950 px-1.5 py-0.5 font-bold text-purple-200"
                    >
                      ⚡{j.asType === 'skill_nvshen' ? '女神' : '时光'}
                    </button>
                  ))}
                  {!Object.values(me.equipment).some(Boolean) && me.judgeZone.length === 0 && (
                    <span className="text-[#9e7d54]">点击查看我的武将技能</span>
                  )}
                </div>
              </div>
            </div>

            {/* Row C: Smooth Horizontal Scrollable Mobile Hand Cards (with silky deal-in & play-out flight!) */}
            <div className="no-scrollbar flex items-end gap-1.5 overflow-x-auto overflow-y-hidden pb-1 pt-5 px-1">
              <AnimatePresence initial={false}>
                {myHand.map((card) => {
                  const isSel = selectedCardIds.includes(card.id);
                  const isHinted = showPlayHints && hints.playableCardIds.includes(card.id);
                  const meta = getHandCardMeta(card);
                  return (
                    <motion.div
                      key={card.id}
                      initial={{ opacity: 0, y: -88, scale: 0.65, rotate: -8 }}
                      animate={{ opacity: 1, y: isSel ? -14 : 0, scale: 1, rotate: 0 }}
                      exit={{
                        opacity: 0,
                        y: -120,
                        scale: 0.7,
                        transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
                      }}
                      transition={{ type: 'spring', stiffness: 260, damping: 23 }}
                      className="shrink-0"
                    >
                      <Card3D
                        frontImage={card.frontImage}
                        gameCard={card}
                        haopaiAsWanjian={view.settings.haopaiAsWanjian}
                        size="mobile"
                        selected={isSel}
                        highlighted={isHinted}
                        disabled={meta.disabled}
                        badgeText={meta.badge}
                        onClick={() => toggleCardSelection(card.id)}
                        onZoom={() => {
                          onPlaySound('click');
                          setZoomItem({
                            title: `${card.name}（${card.suitSymbol}${card.rank}${card.isEx ? ' EX' : ''}）`,
                            subtitle:
                              card.type === 'basic'
                                ? '基本牌'
                                : card.type === 'equipment'
                                ? '装备牌'
                                : '技能牌',
                            image: getEffectiveCardImage(card, view.settings.haopaiAsWanjian),
                            desc: getEffectiveCardDescription(card, view.settings.haopaiAsWanjian),
                            gameCard: card,
                          });
                        }}
                      />
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {myHand.length === 0 && (
                <div className="w-full py-8 text-center text-xs text-[#b8976a]">当前手牌为空</div>
              )}
            </div>
          </section>
        )}

        {!me && view.isSpectator && (
          <section className="z-20 shrink-0 -mx-2 rounded-t-2xl border-t-2 border-sky-400/60 bg-gradient-to-b from-[#1e2736]/96 to-[#131924] px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-black text-sky-200">
                  <Eye className="h-4 w-4 text-sky-300 shrink-0" />
                  实时观战模式中（隐藏暗置身份与手牌）
                </div>
                <p className="mt-0.5 text-[10px] text-sky-100/75">
                  点击任意角色卡或装备徽章可放大查看技能详情
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onPlaySound('click');
                  onLeave();
                }}
                className="ali-btn-gold shrink-0 rounded-xl px-3 py-1.5 text-xs font-black"
              >
                退出观战
              </button>
            </div>
          </section>
        )}
      </main>

      {/* ---------- B. DESKTOP LANDSCAPE LAYOUT (>= 768px): CLOCKWISE PERIMETER RING + 2-BLOCK SPLIT DOCK ---------- */}
      <main className="relative hidden md:flex flex-1 min-h-0 flex-col justify-between gap-1.5 overflow-hidden px-3 py-1.5 xl:px-6 xl:py-2 2xl:px-9">
        {/* 1. TOP OPPONENTS ROW (Single clean row, never wraps onto center pile!) */}
        {ringSeats.topRow.length > 0 && (
          <section className="z-10 flex shrink-0 items-start justify-center gap-2 xl:gap-3">
            {ringSeats.topRow.map((opp) => {
              const dist = me ? calcDistance(view.players, me.playerId, opp.playerId) : 1;
              const isSelectable = targetConfig.validIds.has(opp.playerId);
              const isSelected = selectedTargetIds.includes(opp.playerId);
              return (
                <PlayerSeat
                  key={opp.playerId}
                  player={opp}
                  distance={dist}
                  compact={opponents.length >= 4}
                  isCurrentTurn={view.currentTurnPlayerId === opp.playerId}
                  isWaiting={view.waitingForPlayerId === opp.playerId}
                  selectable={isSelectable}
                  selected={isSelected}
                  justDamaged={damagedIds.includes(opp.playerId)}
                  privateNote={privateNotes[opp.playerId]}
                  onSelect={() => toggleTargetSelection(opp.playerId)}
                  onInspectCard={(card, ownerName) => inspectGameCard(card, ownerName)}
                  onInspectJudge={(entry, ownerName) => inspectJudgeCard(entry, ownerName)}
                  onRightClick={(e) => openPrivateNoteMenu(opp, e)}
                  onInspect={() => {
                    if (opp.character) {
                      onPlaySound('click');
                      setZoomItem({
                        title: `${opp.name} · ${opp.character.name}`,
                        subtitle: `体力 ${opp.hp}/${opp.maxHp} · 距离 ${dist >= 99 ? '—' : dist} · 手牌 ${opp.handCount}`,
                        image: opp.character.frontImage,
                        desc: opp.character.skillDescription,
                      });
                    }
                  }}
                />
              );
            })}
          </section>
        )}

        {/* 2. MIDDLE 3-COLUMN BAND: LEFT WING (下家) | CENTER DECK & PLAYED STAGE | RIGHT WING (上家) */}
        <section className="relative z-10 flex flex-1 min-h-0 items-center justify-between gap-2 xl:gap-4">
          {/* Left Wing (clockwise after me: bottom-left is immediate 下家!) */}
          {ringSeats.leftCol.length > 0 && (
            <div className="flex shrink-0 flex-col justify-center gap-2.5">
              {ringSeats.leftCol.map((opp) => {
                const dist = me ? calcDistance(view.players, me.playerId, opp.playerId) : 1;
                const isSelectable = targetConfig.validIds.has(opp.playerId);
                const isSelected = selectedTargetIds.includes(opp.playerId);
                return (
                  <PlayerSeat
                    key={opp.playerId}
                    player={opp}
                    distance={dist}
                    compact={opponents.length >= 4}
                    isCurrentTurn={view.currentTurnPlayerId === opp.playerId}
                    isWaiting={view.waitingForPlayerId === opp.playerId}
                    selectable={isSelectable}
                    selected={isSelected}
                    justDamaged={damagedIds.includes(opp.playerId)}
                    privateNote={privateNotes[opp.playerId]}
                    onSelect={() => toggleTargetSelection(opp.playerId)}
                    onInspectCard={(card, ownerName) => inspectGameCard(card, ownerName)}
                    onRightClick={(e) => openPrivateNoteMenu(opp, e)}
                    onInspect={() => {
                      if (opp.character) {
                        onPlaySound('click');
                        setZoomItem({
                          title: `${opp.name} · ${opp.character.name}`,
                          subtitle: `体力 ${opp.hp}/${opp.maxHp} · 距离 ${dist >= 99 ? '—' : dist} · 手牌 ${opp.handCount}`,
                          image: opp.character.frontImage,
                          desc: opp.character.skillDescription,
                        });
                      }
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Center Tabletop: Draw Pile + Silky Directional Played Cards Showcase */}
          <div className="relative flex flex-1 min-w-0 flex-col items-center justify-center gap-2">
            {/* Silky Deck-to-Hand Deal Flight Animation */}
            <AnimatePresence>
              {dealFlightKey > 0 && dealFlightCount > 0 && (
                <div
                  key={`deal-burst-${dealFlightKey}`}
                  className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2"
                >
                  {Array.from({ length: dealFlightCount }).map((_, idx) => (
                    <motion.img
                      key={idx}
                      src={CARD_BACKS.game}
                      alt=""
                      initial={{ opacity: 0.95, x: -90, y: -12, scale: 0.52, rotate: -14 + idx * 6 }}
                      animate={{ opacity: 0, x: (idx - (dealFlightCount - 1) / 2) * 34, y: 230, scale: 0.85, rotate: 0 }}
                      transition={{ duration: 0.52, delay: idx * 0.065, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute h-24 w-16 rounded-lg border border-[#f5cc68] shadow-xl"
                    />
                  ))}
                </div>
              )}
            </AnimatePresence>

            <div className="flex items-center justify-center gap-4 xl:gap-6">
              {/* Draw Pile Stack */}
              <div className="flex shrink-0 flex-col items-center gap-1">
                <div className="relative">
                  <Card3D frontImage="" backImage={CARD_BACKS.game} faceDown size="sm" />
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#f5cc68] bg-[#2a170c] px-2.5 py-0.5 text-[11px] font-black text-[#ffe6a3] shadow">
                    牌堆 {view.drawPileCount}
                  </div>
                </div>
              </div>

              {/* Active Played Cards Showcase (Directional Silky Flight + Conversion Explainer Tags!) */}
              <div className="flex min-h-[168px] lg:min-h-[192px] xl:min-h-[222px] min-w-[280px] lg:min-w-[360px] xl:min-w-[440px] items-center justify-center rounded-3xl border border-[#f5cc68]/30 bg-[#1e1008]/50 px-5 py-2.5 backdrop-blur-xs shadow-inner">
                {view.recentPlayed.length === 0 ? (
                  <div className="text-center text-xs text-[#d6b47e]/85">
                    <div className="font-storybook text-lg xl:text-xl text-[#f3cf87]">阿狸梦之城牌桌</div>
                    <div className="mt-1 text-xs">
                      摸牌堆 {view.drawPileCount} 张 · 弃牌堆 {view.discardPileCount} 张
                    </div>
                    <div className="mt-1 text-[10px] text-[#c7a16b]/85">
                      提示：右键任意对手卡片可记录仅自己可见的身份猜测标记
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center -space-x-3 xl:-space-x-2">
                    <AnimatePresence mode="popLayout">
                      {view.recentPlayed.slice(-4).map((item, idx) => {
                        const origin = getCardFlightOrigin(item.actorId);
                        return (
                          <motion.div
                            key={item.id}
                            initial={{
                              opacity: 0,
                              x: origin.x,
                              y: origin.y,
                              scale: 0.72,
                              rotate: origin.x < 0 ? -16 : origin.x > 0 ? 16 : -8,
                            }}
                            animate={{
                              opacity: 1,
                              x: 0,
                              y: 0,
                              scale: 1,
                              rotate: (idx - 1.5) * 2.5,
                            }}
                            exit={{ opacity: 0, scale: 0.72, y: -24 }}
                            transition={{ type: 'spring', stiffness: 210, damping: 23, mass: 0.85 }}
                            className="relative flex flex-col items-center"
                          >
                            <Card3D
                              frontImage={item.card.frontImage}
                              gameCard={item.card}
                              haopaiAsWanjian={view.settings.haopaiAsWanjian}
                              size="sm"
                              badgeText={item.label}
                              onZoom={() =>
                                setZoomItem({
                                  title: `${item.card.name}（${item.card.suitSymbol}${item.card.rank}）`,
                                  subtitle: `${item.actorName}${item.targetName ? ` → ${item.targetName}` : ''}${item.label ? ` · ${item.label}` : ''}`,
                                  image: getEffectiveCardImage(item.card, view.settings.haopaiAsWanjian),
                                  desc: getEffectiveCardDescription(item.card, view.settings.haopaiAsWanjian),
                                  gameCard: item.card,
                                })
                              }
                            />
                            <span className="mt-1 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-bold text-[#ffe6a3] whitespace-nowrap">
                              {item.actorName}
                              {item.targetName && item.targetName !== item.actorName
                                ? ` → ${item.targetName}`
                                : ''}
                            </span>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </div>

            {/* Last Judge / Peek / Waiting / Optional Hint Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {view.lastJudgeDisplay && Date.now() - view.lastJudgeDisplay.timestamp < 5500 && (
                <div className="flex items-center gap-1.5 rounded-full border border-[#f5cc68] bg-[#2a170c]/92 px-3 py-0.5 text-xs font-bold text-[#ffe7a8]">
                  <Zap className="h-3.5 w-3.5 text-[#f7cf60]" />
                  {view.lastJudgeDisplay.playerName}「{view.lastJudgeDisplay.reason}」判定：
                  {view.lastJudgeDisplay.card.suitSymbol}
                  {view.lastJudgeDisplay.card.rank} {view.lastJudgeDisplay.card.name}
                </div>
              )}

              {view.peekedCards && view.peekedCards.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-sky-300/60 bg-sky-950/92 px-3 py-0.5 text-xs">
                  <Eye className="h-3.5 w-3.5 text-sky-300" />
                  {view.peekedCards.map((pk, idx) => (
                    <span key={idx} className="font-bold text-sky-100">
                      {pk.targetName}: 【{pk.card.name} {pk.card.suitSymbol}
                      {pk.card.rank}】
                    </span>
                  ))}
                </div>
              )}

              {view.waitingMessage && !view.prompt && (
                <div className="animate-pulse rounded-full border border-[#f5cc68]/50 bg-[#3a2212]/90 px-3.5 py-0.5 text-xs font-bold text-[#ffe59e]">
                  ⏳ {view.waitingMessage}
                </div>
              )}

              {showPlayHints && hints.tip && (
                <div className="flex items-center gap-1.5 rounded-full border border-[#f7cf60] bg-[#4a2b10]/92 px-3 py-0.5 text-xs font-semibold text-[#fff1c2]">
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#f7cf60]" />
                  <span>{hints.tip}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Wing (clockwise before me: bottom-right is immediate 上家!) */}
          {ringSeats.rightCol.length > 0 && (
            <div className="flex shrink-0 flex-col justify-center gap-2.5">
              {ringSeats.rightCol.map((opp) => {
                const dist = me ? calcDistance(view.players, me.playerId, opp.playerId) : 1;
                const isSelectable = targetConfig.validIds.has(opp.playerId);
                const isSelected = selectedTargetIds.includes(opp.playerId);
                return (
                  <PlayerSeat
                    key={opp.playerId}
                    player={opp}
                    distance={dist}
                    compact={opponents.length >= 4}
                    isCurrentTurn={view.currentTurnPlayerId === opp.playerId}
                    isWaiting={view.waitingForPlayerId === opp.playerId}
                    selectable={isSelectable}
                    selected={isSelected}
                    justDamaged={damagedIds.includes(opp.playerId)}
                    privateNote={privateNotes[opp.playerId]}
                    onSelect={() => toggleTargetSelection(opp.playerId)}
                    onInspectCard={(card, ownerName) => inspectGameCard(card, ownerName)}
                    onRightClick={(e) => openPrivateNoteMenu(opp, e)}
                    onInspect={() => {
                      if (opp.character) {
                        onPlaySound('click');
                        setZoomItem({
                          title: `${opp.name} · ${opp.character.name}`,
                          subtitle: `体力 ${opp.hp}/${opp.maxHp} · 距离 ${dist >= 99 ? '—' : dist} · 手牌 ${opp.handCount}`,
                          image: opp.character.frontImage,
                          desc: opp.character.skillDescription,
                        });
                      }
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* 3. BOTTOM 2-BLOCK SPLIT DOCK: [Left: Live Narrator + Compact Self Box] | [Right: Action Bar + Silky Hand Fan] */}
        {me && (
          <section className="z-20 flex shrink-0 items-stretch gap-3">
            {/* LEFT BLOCK: Fixed Snug 4-Line Live Narrator + Compact Self Identity/HP/Equip Card */}
            <div className="flex w-[274px] xl:w-[318px] shrink-0 flex-col justify-end gap-2">
              {/* Fixed-height snug 4-line Play-by-Play Narrator (zero wasted top/bottom gap!) */}
              <button
                type="button"
                onClick={() => {
                  onPlaySound('click');
                  setShowChatDrawer(false);
                  setShowLogDrawer(true);
                }}
                title="点击展开整场完整对局战报"
                className="flex shrink-0 flex-col rounded-2xl border border-[#f5cc68]/45 bg-[#231209]/92 px-3 py-2 text-left shadow-lg backdrop-blur-sm transition hover:border-[#ffd45c]"
              >
                <div className="mb-1.5 flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#cc3628]/90 px-2 py-0.5 text-[10px] font-black text-white">
                    <Mic className="h-3 w-3" />
                    旁白解说
                  </span>
                  <span className="text-[10px] font-bold text-[#c7a16b]">完整战报 ({view.logs.length})</span>
                </div>
                <div className="space-y-1 text-[11px] leading-[1.35] min-h-[4.6rem]">
                  {liveNarrations.map((evt, idx) => {
                    const isNewest = idx === liveNarrations.length - 1;
                    return (
                      <div
                        key={evt.id}
                        className={`truncate ${
                          isNewest ? 'font-bold text-[#fff3cc]' : 'text-[#cbb082]'
                        }`}
                        title={evt.text}
                      >
                        {evt.text}
                      </div>
                    );
                  })}
                </div>
              </button>

              {/* Compact Self Identity + Character + Physical HP + Clickable Equips */}
              <motion.div
                data-player-id={me.playerId}
                animate={
                  damagedIds.includes(me.playerId)
                    ? { x: [0, -7, 7, -4, 4, 0] }
                    : { x: 0 }
                }
                transition={{ duration: 0.36 }}
                className={`flex shrink-0 items-center gap-2.5 rounded-2xl border-2 p-2 shadow-lg transition-colors ${
                  damagedIds.includes(me.playerId)
                    ? 'border-rose-400 bg-rose-950/90 ring-2 ring-rose-500/80'
                    : 'border-[#d79c3a]/65 bg-[#26140b]/94'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (me.character) {
                      onPlaySound('click');
                      setZoomItem({
                        title: `${me.character.name}（我的武将）`,
                        subtitle: `体力 ${me.hp}/${me.maxHp} · 身份：${myRole?.name ?? ''}`,
                        image: me.character.frontImage,
                        desc: me.character.skillDescription,
                      });
                    }
                  }}
                  title="点击放大查看我的武将技能"
                  className="relative h-24 w-[68px] shrink-0 overflow-hidden rounded-xl border-2 border-[#f5cc68] shadow-md transition hover:scale-105"
                >
                  <img
                    src={me.character ? me.character.frontImage : CARD_BACKS.character}
                    alt={me.character?.name ?? '武将'}
                    className="h-full w-full object-cover"
                  />
                  {myRole && (
                    <span className="absolute bottom-0 inset-x-0 bg-[#cc3628]/92 py-0.5 text-center text-[10px] font-black text-white">
                      {myRole.name}
                    </span>
                  )}
                </button>

                <HpCardStack hp={me.hp} maxHp={me.maxHp} />

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-[#1a0e07] px-1 py-0.5 text-[9px] font-black text-[#e5be72]">
                      #{me.seatIndex + 1}
                    </span>
                    <span className="font-storybook truncate text-base xl:text-lg text-[#ffe5a0]">
                      {me.character?.name ?? me.name}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#c8a774]">
                    攻击范围 {getAttackRange(me)} · 手牌 {myHand.length}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {me.equipment.weapon && (
                      <button
                        type="button"
                        onClick={(e) => handleOwnEquipClick(me.equipment.weapon!, e)}
                        title={
                          canSelectOwnEquip(me.equipment.weapon)
                            ? '点击选中此装备牌用于当前技能/效果'
                            : '点击放大查看装备卡面与被动效果'
                        }
                        className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                          selectedCardIds.includes(me.equipment.weapon.id)
                            ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-2 ring-[#ffe17d]'
                            : canSelectOwnEquip(me.equipment.weapon)
                            ? 'border-[#ffd45c] bg-rose-900 text-rose-100 hover:brightness-110'
                            : 'border-rose-500/50 bg-rose-950 text-rose-200 hover:border-rose-300 hover:bg-rose-900'
                        }`}
                      >
                        <Swords className="h-2.5 w-2.5" />
                        {me.equipment.weapon.name}({me.equipment.weapon.attackRange ?? 1})
                      </button>
                    )}
                    {me.equipment.armor && (
                      <button
                        type="button"
                        onClick={(e) => handleOwnEquipClick(me.equipment.armor!, e)}
                        title={
                          canSelectOwnEquip(me.equipment.armor)
                            ? '点击选中此装备牌用于当前技能/效果'
                            : '点击放大查看防具卡面与被动效果'
                        }
                        className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                          selectedCardIds.includes(me.equipment.armor.id)
                            ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-2 ring-[#ffe17d]'
                            : canSelectOwnEquip(me.equipment.armor)
                            ? 'border-[#ffd45c] bg-sky-900 text-sky-100 hover:brightness-110'
                            : 'border-sky-400/50 bg-sky-950 text-sky-200 hover:border-sky-300 hover:bg-sky-900'
                        }`}
                      >
                        <Shield className="h-2.5 w-2.5" />
                        {me.equipment.armor.name}
                      </button>
                    )}
                    {me.equipment.horse_plus && (
                      <button
                        type="button"
                        onClick={(e) => handleOwnEquipClick(me.equipment.horse_plus!, e)}
                        title={
                          canSelectOwnEquip(me.equipment.horse_plus)
                            ? '点击选中此装备牌用于当前技能/效果'
                            : '点击放大查看 +1 道具卡面'
                        }
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                          selectedCardIds.includes(me.equipment.horse_plus.id)
                            ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-2 ring-[#ffe17d]'
                            : canSelectOwnEquip(me.equipment.horse_plus)
                            ? 'border-[#ffd45c] bg-emerald-900 text-emerald-100 hover:brightness-110'
                            : 'border-emerald-400/50 bg-emerald-950 text-emerald-200 hover:border-emerald-300 hover:bg-emerald-900'
                        }`}
                      >
                        +1 {me.equipment.horse_plus.name}
                      </button>
                    )}
                    {me.equipment.horse_minus && (
                      <button
                        type="button"
                        onClick={(e) => handleOwnEquipClick(me.equipment.horse_minus!, e)}
                        title={
                          canSelectOwnEquip(me.equipment.horse_minus)
                            ? '点击选中此装备牌用于当前技能/效果'
                            : '点击放大查看 -1 道具卡面'
                        }
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold transition ${
                          selectedCardIds.includes(me.equipment.horse_minus.id)
                            ? 'border-[#ffe17d] bg-[#cc3628] text-white ring-2 ring-[#ffe17d]'
                            : canSelectOwnEquip(me.equipment.horse_minus)
                            ? 'border-[#ffd45c] bg-amber-900 text-amber-100 hover:brightness-110'
                            : 'border-amber-400/50 bg-amber-950 text-amber-200 hover:border-amber-300 hover:bg-amber-900'
                        }`}
                      >
                        -1 {me.equipment.horse_minus.name}
                      </button>
                    )}
                    {me.judgeZone.map((j, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => inspectJudgeCard(j, '我的判定区')}
                        title="点击查看判定牌效果与放置者"
                        className="rounded border border-purple-400/60 bg-purple-950 px-1.5 py-0.5 text-[10px] font-bold text-purple-200 hover:border-purple-300 hover:bg-purple-900"
                      >
                        ⚡{j.asType === 'skill_nvshen' ? '女神' : '时光旅行'}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </div>

            {/* RIGHT BLOCK: Click-Safe Action Strip (z-30, clean divider!) + Silky Fanned Hand Cards */}
            <div className="flex flex-1 min-w-0 flex-col justify-between rounded-t-3xl border-t-2 border-x border-[#e5b357]/60 bg-gradient-to-b from-[#331c10]/96 to-[#1f1008]/98 px-4 pt-2.5 pb-2 shadow-[0_-10px_30px_rgba(0,0,0,0.55)]">
              {/* Inline Action / Prompt Control Strip (strictly separated by bottom border, zero card overlap!) */}
              <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e5b357]/20 pb-2">
                {inlinePrompt ? (
                  <div
                    className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 ${
                      inlinePrompt.type === 'respond_mofa'
                        ? isMofaThreatToMe
                          ? 'border-rose-400 bg-gradient-to-r from-[#5b102f] via-[#4a1463] to-[#5b102f] shadow-[0_0_26px_rgba(244,63,94,0.5)]'
                          : 'border-purple-400 bg-[#331747] shadow-[0_0_20px_rgba(168,85,247,0.35)]'
                        : 'border-[#f5cc68] bg-[#522414]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs sm:text-sm xl:text-base font-black text-[#fff0c2]">
                        {inlinePrompt.type === 'respond_mofa'
                          ? isMofaThreatToMe
                            ? '🚨 负面效果预警！'
                            : '✨ 魔法抵消询问：'
                          : '⚡ '}
                        {inlinePrompt.message}
                      </span>
                      <CountdownBar
                        deadlineAt={inlinePrompt.timeoutAt ?? view.actionDeadlineAt}
                        durationMs={view.actionDurationMs ?? 25000}
                        compact
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          selectedCardIds.length === 0 ||
                          (inlinePrompt.type === 'choose_discard' &&
                            selectedCardIds.length < (inlinePrompt.requiredCount ?? 1)) ||
                          (inlinePrompt.type === 'choose_weapon_effect' &&
                            inlinePrompt.weaponName === '金斧头' &&
                            selectedCardIds.length < 2) ||
                          (inlinePrompt.type === 'choose_feixiang_redirect' &&
                            selectedTargetIds.length < 1)
                        }
                        onClick={() => {
                          onPlaySound('cardPlay');
                          onRespondPrompt({
                            promptId: inlinePrompt.id,
                            accept: true,
                            cardIds: selectedCardIds,
                            targetIds: selectedTargetIds,
                          });
                        }}
                        className="ali-btn-primary flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs xl:text-sm font-black"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {inlinePrompt.type === 'respond_mofa'
                          ? `打出魔法抵消（${selectedCardIds.length}）`
                          : `确认打出（${selectedCardIds.length}）`}
                      </button>
                      {inlinePrompt.optional && (
                        <button
                          type="button"
                          onClick={() => {
                            onPlaySound('click');
                            onRespondPrompt({ promptId: inlinePrompt.id, accept: false });
                          }}
                          className={
                            inlinePrompt.type === 'respond_mofa'
                              ? 'ali-btn-gold flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs xl:text-sm font-black'
                              : 'flex items-center gap-1 rounded-xl border border-[#f5cc68]/60 bg-[#2d170c] px-3.5 py-1.5 text-xs font-bold text-[#f3d49b] hover:bg-[#462514]'
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                          {inlinePrompt.type === 'respond_mofa' ? '不抵消（跳过）' : '放弃响应'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : isMyPlayPhase ? (
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    {/* Character Active & Passive Skills Strip */}
                    <div className="flex flex-wrap items-center gap-2">
                      {activeSkillButtons.map((btn) => {
                        const active = btn.mode !== null && specialMode === btn.mode;
                        return (
                          <button
                            key={btn.label}
                            type="button"
                            title={btn.desc}
                            onClick={() => {
                              onPlaySound('skill');
                              if (btn.instant) {
                                btn.instant();
                              } else {
                                setSelectedCardIds([]);
                                setSelectedTargetIds([]);
                                setSpecialMode(active ? null : btn.mode);
                              }
                            }}
                            className={`flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-xs xl:text-sm font-black shadow-lg transition ${
                              active
                                ? 'border-[#fff2a6] bg-[#e03828] text-white ring-2 ring-[#ffe17d]/80 scale-[1.03]'
                                : 'border-[#ffd45c] bg-gradient-to-r from-[#8f2d18] to-[#b5481a] text-[#fff6cf] hover:brightness-110 hover:scale-[1.02]'
                            }`}
                          >
                            <Sparkles className="h-4 w-4 text-[#ffe27a]" />
                            发动技能：{btn.label}
                          </button>
                        );
                      })}
                      {activeSkillButtons.length === 0 && me.character && (
                        <button
                          type="button"
                          onClick={() => {
                            onPlaySound('click');
                            setZoomItem({
                              title: `${me.character!.name}（我的武将技能）`,
                              subtitle: `体力 ${me.hp}/${me.maxHp} · 身份：${myRole?.name ?? ''}`,
                              image: me.character!.frontImage,
                              desc: me.character!.skillDescription,
                            });
                          }}
                          className="flex items-center gap-1.5 rounded-xl border border-[#f7cf60]/75 bg-[#4a2614]/95 px-3 py-1.5 text-xs font-black text-[#ffe7a3] hover:bg-[#61331b]"
                        >
                          <Zap className="h-3.5 w-3.5 text-[#ffd45c]" />
                          我的被动技：【{me.character.name}】· 点此查看
                        </button>
                      )}
                      {specialMode && (
                        <span className="text-xs font-bold text-[#ffd873]">
                          👉 {activeSkillButtons.find((b) => b.mode === specialMode)?.desc}
                        </span>
                      )}
                      {!specialMode && primarySelectedCard && targetConfig.needed > 0 && (
                        <span className="text-xs font-bold text-[#ffd873]">
                          👉 请点击周围高亮的对手选择目标（已选 {selectedTargetIds.length}/{targetConfig.needed}）
                        </span>
                      )}
                      {!specialMode &&
                        primarySelectedCard &&
                        primarySelectedCard.designId === 'basic_sha' &&
                        targetConfig.validIds.size === 0 && (
                          <span className="text-xs font-bold text-rose-300">
                            ⚠️ 当前攻击范围（{getAttackRange(me)}）内没有可攻击目标，可先装备武器或-1道具！
                          </span>
                        )}
                    </div>

                    {/* Play Confirm & End Turn Buttons + Live Turn Countdown */}
                    <div className="ml-auto flex items-center gap-2">
                      <CountdownBar
                        deadlineAt={view.actionDeadlineAt}
                        durationMs={view.actionDurationMs ?? 60000}
                        compact
                      />
                      {(selectedCardIds.length > 0 || specialMode) && (
                        <>
                          <button
                            type="button"
                            disabled={!canConfirmPlay}
                            onClick={handleConfirmPlay}
                            className="ali-btn-primary flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs sm:text-sm font-black"
                          >
                            <Check className="h-4 w-4" />
                            确认出牌
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onPlaySound('click');
                              setSelectedCardIds([]);
                              setSelectedTargetIds([]);
                              setSpecialMode(null);
                            }}
                            className="rounded-xl border border-[#c99542]/60 bg-[#2a170c] px-2.5 py-1.5 text-xs font-bold text-[#e7ca96] hover:bg-[#3f2313]"
                          >
                            取消
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySound('click');
                          onEndPlayPhase();
                        }}
                        className="ali-btn-gold rounded-xl px-4 py-1.5 text-xs sm:text-sm font-black"
                      >
                        结束出牌
                      </button>
                    </div>
                  </div>
                ) : me.aiTakeover ? (
                  <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-400/70 bg-amber-950/85 px-3 py-1.5 text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-amber-100">
                      <Bot className="h-4 w-4" />
                      当前处于 AI 自动托管状态，AI 正在替你出牌
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySound('click');
                        onToggleAiTakeover(false);
                      }}
                      className="ali-btn-gold rounded-xl px-3.5 py-1 text-xs font-black"
                    >
                      取消托管 · 恢复手动操作
                    </button>
                  </div>
                ) : (
                  <div className="flex w-full items-center justify-between gap-2 text-xs text-[#e5c998]">
                    <span>
                      {me.alive
                        ? `当前为 ${currentActor?.name ?? ''} 的回合（${PHASE_LABELS[view.phase] ?? ''}）`
                        : '你已阵亡，正在观战中...'}
                    </span>
                    {!me.alive ? (
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySound('click');
                          onLeave();
                        }}
                        className="ali-btn-gold rounded-xl px-4 py-1 text-xs font-black"
                      >
                        退出观战 · 返回大厅
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#c8a774]">
                        右键对手卡片可记录仅自己可见的身份猜测
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Fanned Hand Cards (generous pt-9 clearance below divider — lifted/hovered cards NEVER overlap top text row!) */}
              <div className="ali-scroll relative z-10 flex flex-1 items-end overflow-x-auto overflow-y-hidden pb-1 pt-9 px-3">
                <div className="mx-auto flex items-end -space-x-5 sm:-space-x-6 md:-space-x-7">
                  <AnimatePresence initial={false}>
                    {myHand.map((card, idx) => {
                      const isSel = selectedCardIds.includes(card.id);
                      const isHinted = showPlayHints && hints.playableCardIds.includes(card.id);
                      const meta = getHandCardMeta(card);
                      const mid = (myHand.length - 1) / 2;
                      const fanAngle = Math.max(-7, Math.min(7, (idx - mid) * 1.6));
                      const fanOffsetY = Math.abs(idx - mid) * 1.6;
                      return (
                        <motion.div
                          key={card.id}
                          initial={{ opacity: 0, y: -115, scale: 0.62, rotate: -10 }}
                          animate={{
                            opacity: 1,
                            y: isSel ? -16 : fanOffsetY,
                            rotate: isSel ? 0 : fanAngle,
                            scale: 1,
                            zIndex: isSel ? 25 : idx + 1,
                          }}
                          exit={{
                            opacity: 0,
                            y: -155,
                            scale: 0.7,
                            rotate: 0,
                            transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                          }}
                          whileHover={
                            meta.disabled ? undefined : { y: -16, rotate: 0, scale: 1.04, zIndex: 28 }
                          }
                          transition={{ type: 'spring', stiffness: 250, damping: 23 }}
                          className="shrink-0"
                        >
                          <Card3D
                            frontImage={card.frontImage}
                            gameCard={card}
                            haopaiAsWanjian={view.settings.haopaiAsWanjian}
                            size="md"
                            selected={isSel}
                            highlighted={isHinted}
                            disabled={meta.disabled}
                            badgeText={meta.badge}
                            onHoverSound={() => onPlaySound('cardHover')}
                            onClick={() => toggleCardSelection(card.id)}
                            onZoom={() => {
                              onPlaySound('click');
                              setZoomItem({
                                title: `${card.name}（${card.suitSymbol}${card.rank}${card.isEx ? ' EX' : ''}）`,
                                subtitle:
                                  card.type === 'basic'
                                    ? '基本牌'
                                    : card.type === 'equipment'
                                    ? '装备牌'
                                    : '技能牌',
                                image: getEffectiveCardImage(card, view.settings.haopaiAsWanjian),
                                desc: getEffectiveCardDescription(card, view.settings.haopaiAsWanjian),
                                gameCard: card,
                              });
                            }}
                          />
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                  {myHand.length === 0 && (
                    <div className="py-10 text-xs font-semibold text-[#b8976a]">当前手牌为空</div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {!me && view.isSpectator && (
          <section className="z-20 shrink-0 rounded-t-3xl border-t-2 border-sky-400/60 bg-gradient-to-b from-[#1e2736]/96 to-[#131924]/98 px-6 py-4 shadow-[0_-10px_30px_rgba(0,0,0,0.55)]">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sky-400/60 bg-sky-950/90 text-sky-300">
                  <Eye className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-storybook text-lg text-sky-200">
                    实时观战席 · 正在观看第 {view.roundNumber} 轮对局
                  </div>
                  <div className="text-xs text-sky-100/75">
                    公平防窥视：观战视角自动隐藏各玩家手牌与暗置身份；点击任意玩家卡或装备徽章可放大查阅技能详情。
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onPlaySound('click');
                  onLeave();
                }}
                className="ali-btn-gold shrink-0 rounded-xl px-5 py-2 text-xs font-black"
              >
                退出观战 · 返回大厅
              </button>
            </div>
          </section>
        )}
      </main>

      {/* ==================== SLIDE-OVER BATTLE LOG DRAWER (WITH 1-CLICK COPY) ==================== */}
      <AnimatePresence>
        {showLogDrawer && (
          <motion.aside
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            className="fixed right-2 top-14 bottom-4 z-40 flex w-80 sm:w-96 flex-col rounded-2xl border-2 border-[#d79c3a] bg-[#2a170d]/95 p-3 shadow-2xl backdrop-blur-md"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[#d79c3a]/40 pb-2">
              <span className="font-storybook text-base text-[#f7cf73]">📜 对局完整战报</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyMatchLogs}
                  className="flex items-center gap-1 rounded-lg border border-[#f5cc68]/50 bg-[#462614] px-2 py-1 text-[11px] font-bold text-[#ffe6a3] hover:bg-[#5c321b]"
                >
                  {copiedLogs ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedLogs ? '已复制' : '复制日志'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowLogDrawer(false)}
                  className="rounded p-1 text-[#e8c68b] hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="ali-scroll flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {[...view.logs].reverse().map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg bg-[#3a2214]/85 px-2.5 py-1.5 leading-relaxed text-[#f7e5c2]"
                >
                  {log.text}
                </div>
              ))}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ==================== CARD DETAIL ZOOM MODAL ==================== */}
      <AnimatePresence>
        {zoomItem && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={() => setZoomItem(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.88 }}
              onClick={(e) => e.stopPropagation()}
              className="ali-parchment flex w-full max-w-sm flex-col items-center rounded-3xl p-5 text-center"
            >
              <Card3D
                frontImage={zoomItem.image}
                gameCard={zoomItem.gameCard}
                haopaiAsWanjian={view.settings.haopaiAsWanjian}
                size="xl"
              />
              <h3 className="font-storybook mt-3 text-2xl text-[#4a2612]">{zoomItem.title}</h3>
              {zoomItem.subtitle && (
                <div className="mt-0.5 text-xs font-bold text-[#a44528]">{zoomItem.subtitle}</div>
              )}
              <p className="mt-2 rounded-xl bg-[#fffaf0] p-3 text-left text-xs leading-relaxed text-[#4a301a]">
                {zoomItem.desc}
              </p>
              <button
                type="button"
                onClick={() => setZoomItem(null)}
                className="ali-btn-gold mt-4 rounded-xl px-6 py-1.5 text-xs font-black"
              >
                关闭预览
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== CHARACTER SELECTION MODAL ==================== */}
      {(view.phase === 'setup_char_ali' || view.phase === 'setup_char_others') && (
        <CharacterSelectModal
          view={view}
          onPick={onPickCharacter}
          onFlipSound={() => onPlaySound('cardFlip')}
        />
      )}

      {/* ==================== NON-HAND INTERACTIVE PROMPT OVERLAY ==================== */}
      {view.prompt && (
        <ActionOverlay
          view={view}
          prompt={view.prompt}
          onRespond={onRespondPrompt}
          onSound={() => onPlaySound('cardPlay')}
        />
      )}

      {/* ==================== CONFIRM EXIT MODAL ==================== */}
      <AnimatePresence>
        {confirmExitOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
            onClick={() => setConfirmExitOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              onClick={(e) => e.stopPropagation()}
              className="ali-parchment w-full max-w-sm rounded-3xl p-5 text-center text-[#3a2618]"
            >
              <h3 className="font-storybook text-2xl text-[#4a2612]">退出当前房间？</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#6e4b2c]">
                如果房间内还有其他真人好友，退出后将由 <strong>AI 自动托管</strong> 你的座位，你随时可以通过房间号{' '}
                <strong className="text-[#cc3628]">{view.roomCode}</strong> 回来恢复操作；若只剩你一人，对局将直接结束。
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmExitOpen(false);
                    onLeave();
                  }}
                  className="ali-btn-primary rounded-xl px-5 py-2 text-xs font-black"
                >
                  确认退出返回大厅
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(false)}
                  className="rounded-xl border border-[#c99542] bg-[#fffaf0] px-4 py-2 text-xs font-bold text-[#5a3518]"
                >
                  继续游玩
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== RIGHT-CLICK / MOBILE LONG-PRESS INTERACT & NOTE POPOVER ==================== */}
      <AnimatePresence>
        {noteMenu && (
          <div
            className="fixed inset-0 z-50 bg-black/35 sm:bg-transparent"
            onPointerDown={() => {
              // Only close on a NEW press outside the popover (never on the release/click of the long-press itself!)
              if (Date.now() - noteMenuOpenedAtRef.current < 260) return;
              setNoteMenu(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              // Ignore trailing mobile native contextmenu fired while finger is still held after 450ms!
              if (Date.now() - noteMenuOpenedAtRef.current < 650) return;
              setNoteMenu(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.14 }}
              style={{
                left: Math.max(12, Math.min(noteMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 360) - 316)),
                top: Math.max(16, Math.min(noteMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 720) - 340)),
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="ali-parchment fixed w-[304px] max-w-[calc(100vw-24px)] rounded-2xl p-3.5 text-[#3a2618] shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between border-b border-[#d79c3a]/40 pb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#4a2612]">
                  <Lock className="h-3.5 w-3.5 text-[#cc3628]" />
                  标记 &amp; 互动「{noteMenu.playerName}」
                </div>
                <button
                  type="button"
                  onClick={() => setNoteMenu(null)}
                  className="rounded p-0.5 text-[#7c5938] hover:bg-[#ebd3a6]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Quick Interactive Throwable Props directly aimed at this player! */}
              <div className="mb-2.5 rounded-xl border border-[#d79c3a]/45 bg-[#fff9e8] p-2">
                <div className="mb-1.5 text-[10px] font-black text-[#8a5220]">
                  🎯 快捷互动丢道具（向 {noteMenu.playerName} 精准抛投）
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {CHAT_PROPS.map((prop) => (
                    <button
                      key={prop.type}
                      type="button"
                      onClick={() => {
                        onPlaySound('cardFlip');
                        onSendChat({
                          kind: 'throw',
                          text: prop.verb,
                          targetId: noteMenu.playerId,
                          propType: prop.type,
                        });
                        setNoteMenu(null);
                      }}
                      className="flex flex-col items-center justify-center rounded-lg border border-[#d79c3a]/60 bg-white py-1.5 text-[10px] font-black text-[#4a2612] shadow-2xs transition hover:scale-105 hover:border-[#cc3628] hover:bg-[#fff2cf]"
                    >
                      <span className="text-base leading-none">{prop.emoji}</span>
                      <span className="mt-1 leading-none">{prop.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black text-[#7c5938]">
                <span>身份猜测标记</span>
                <span className="rounded bg-[#f1dfb9] px-1.5 py-0.5 text-[9px] font-bold text-[#7c5938]">
                  仅我可见
                </span>
              </div>

              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {QUICK_PRIVATE_TAGS.map((tag) => {
                  const active = (privateNotes[noteMenu.playerId]?.tags ?? []).includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => togglePrivateTag(noteMenu.playerId, tag)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-black transition ${
                        active
                          ? 'border-[#cc3628] bg-[#cc3628] text-white shadow-xs'
                          : 'border-[#d79c3a]/60 bg-[#fffaf0] text-[#5a3518] hover:bg-[#f4ddb0]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {tag}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                maxLength={24}
                value={privateNotes[noteMenu.playerId]?.customText ?? ''}
                onChange={(e) => setPrivateCustomText(noteMenu.playerId, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setNoteMenu(null);
                }}
                placeholder="自定义备注（如：第1轮杀了阿狸）"
                className="w-full rounded-xl border border-[#d79c3a] bg-[#fffcf4] px-2.5 py-1.5 text-xs font-bold text-[#3a2618] outline-none focus:border-[#cc3628]"
              />

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => clearPrivateNote(noteMenu.playerId)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  清空标记
                </button>
                <button
                  type="button"
                  onClick={() => setNoteMenu(null)}
                  className="ali-btn-gold rounded-lg px-3.5 py-1 text-xs font-black"
                >
                  完成
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==================== VICTORY / GAME OVER MODAL ==================== */}
      {view.phase === 'game_over' && view.winner && (
        <VictoryModal
          view={view}
          isHost={isHost}
          onPlayAgain={onPlayAgain}
          onBackToRoom={onBackToRoom}
          onOpenReview={() => {
            onPlaySound('click');
            setReviewOpen(true);
          }}
          onLeave={onLeave}
        />
      )}

      {/* ==================== PUBLIC TABLE CHAT & INTERACTIVE PROP EFFECTS ==================== */}
      <TableChatEffects
        messages={chatMessages}
        onPropImpact={(propType) => {
          if (propType === 'flower') onPlaySound('heal');
          else if (propType === 'hurry') onPlaySound('skill');
          else onPlaySound('cardPlay');
        }}
      />
      <TableChatDrawer
        open={showChatDrawer}
        messages={chatMessages}
        viewerId={view.viewerId}
        targets={view.players.map((p) => ({ playerId: p.playerId, name: p.name }))}
        onClose={() => setShowChatDrawer(false)}
        onSend={onSendChat}
        onSound={() => onPlaySound('click')}
      />

      {/* ==================== POST-GAME MATCH REVIEW / REPLAY MODAL ==================== */}
      <MatchReviewModal
        open={reviewOpen}
        view={view}
        onClose={() => setReviewOpen(false)}
        onSound={() => onPlaySound('click')}
      />
    </div>
  );
}
