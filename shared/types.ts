export type Suit = 'spade' | 'heart' | 'club' | 'diamond';
export type CardColor = 'red' | 'black';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export type RoleId = 'role_ali' | 'role_dream_city' | 'role_wizard' | 'role_seal';
export type GameCardCategory = 'basic' | 'skill' | 'equipment';
export type GameCardSubtype =
  | 'attack'
  | 'dodge'
  | 'heal'
  | 'immediate'
  | 'delayed'
  | 'weapon'
  | 'armor'
  | 'horse_plus'
  | 'horse_minus';

export type EquipSlot = 'weapon' | 'armor' | 'horse_plus' | 'horse_minus';

export type TurnPhase =
  | 'setup_char_ali'
  | 'setup_char_others'
  | 'start'
  | 'judge'
  | 'draw'
  | 'play'
  | 'discard'
  | 'end'
  | 'game_over';

export interface RoleDef {
  id: RoleId;
  name: string;
  alias: string;
  frontImage: string;
  backImage: string;
  victoryCondition: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  maxHp: number;
  frontImage: string;
  backImage: string;
  skillDescription: string;
}

export interface GameCardInstance {
  id: string;
  designId: string;
  name: string;
  type: GameCardCategory;
  subtype: GameCardSubtype;
  frontImage: string;
  altWanjianFrontImage?: string;
  backImage: string;
  suit: Suit;
  suitSymbol: string;
  suitZh: string;
  color: CardColor;
  rank: Rank;
  isEx: boolean;
  attackRange?: number;
  distanceModifier?: number;
  description: string;
  wanjianDescription?: string;
}

export interface RulebookPage {
  pageNum: number;
  label: string;
  content: string;
  image: string;
}

export interface RoomSettings {
  maxPlayers: number; // 2..10
  doubleSealVariant: boolean; // For 6p/8p: Scheme B (2 seals) vs Scheme A (1 seal)
  haopaiAsWanjian: boolean; // Toggle #11 好牌 as classic 万箭齐发 (default: false -> printed heal 1)
  aiSpeed: 'fast' | 'normal' | 'relaxed';
  aiDifficulty: 'easy' | 'normal' | 'hard';
}

export interface RoomSeat {
  seatIndex: number;
  playerId: string;
  name: string;
  isAi: boolean;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
}

export interface RoomSpectator {
  playerId: string;
  name: string;
  connected: boolean;
}

export interface RoomInfo {
  roomCode: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  settings: RoomSettings;
  seats: RoomSeat[];
  spectators: RoomSpectator[];
}

export interface EquipmentState {
  weapon: GameCardInstance | null;
  armor: GameCardInstance | null;
  horse_plus: GameCardInstance | null;
  horse_minus: GameCardInstance | null;
}

export interface JudgeCardEntry {
  card: GameCardInstance;
  asType: 'skill_nvshen' | 'skill_shiguanglvxing';
  sourcePlayerId: string;
}

export interface PendingPrompt {
  id: string;
  type:
    | 'respond_shan'
    | 'respond_sha'
    | 'respond_qiu'
    | 'respond_mofa'
    | 'choose_target_card'
    | 'choose_gongke'
    | 'choose_guanxing'
    | 'choose_dadianhua'
    | 'choose_weapon_effect'
    | 'choose_judge_modify'
    | 'choose_yiji_distribute'
    | 'choose_yutian_suit'
    | 'choose_yutian_card'
    | 'choose_liwu_sha'
    | 'choose_feixiang_redirect'
    | 'choose_gudanzhan_targets'
    | 'choose_discard'
    | 'choose_tuzi_bagua';
  targetPlayerId: string;
  sourcePlayerId?: string;
  message: string;
  requiredCount?: number;
  optional?: boolean;
  // Contextual payloads
  targetVictimId?: string; // for choose_target_card / respond_qiu
  gongkeCards?: GameCardInstance[];
  guanxingCards?: GameCardInstance[];
  yijiCards?: GameCardInstance[];
  judgeCard?: GameCardInstance;
  judgeReason?: string;
  triggerCard?: GameCardInstance;
  triggerCardName?: string;
  weaponName?: string;
  liwuTargetId?: string;
  availableTargetIds?: string[];
  includeEquip?: boolean;
  includeJudge?: boolean;
  includeHand?: boolean;
  timeoutAt?: number;
}

export interface TableEvent {
  id: string;
  timestamp: number;
  round?: number;
  kind:
    | 'system'
    | 'play_card'
    | 'damage'
    | 'heal'
    | 'draw'
    | 'discard'
    | 'judge'
    | 'skill'
    | 'death'
    | 'equip'
    | 'reveal'
    | 'peek';
  actorId?: string;
  targetId?: string;
  card?: GameCardInstance;
  amount?: number;
  text: string;
}

export type ChatPropType = 'egg' | 'tomato' | 'flower' | 'hurry';

export interface ChatMessage {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  kind: 'text' | 'quick' | 'throw';
  text: string;
  targetId?: string;
  targetName?: string;
  propType?: ChatPropType;
  timestamp: number;
}

export interface RematchInvite {
  roomCode: string;
  hostName: string;
  timestamp: number;
}

export interface PeekedCardInfo {
  targetPlayerId: string;
  targetName: string;
  card: GameCardInstance;
  expiresAt: number;
}

export interface PlayerPublicView {
  playerId: string;
  seatIndex: number;
  name: string;
  isAi: boolean;
  aiTakeover: boolean;
  connected: boolean;
  alive: boolean;
  role: RoleId | null; // null if hidden from viewer
  roleRevealed: boolean;
  character: CharacterDef | null;
  characterRevealed: boolean;
  hp: number;
  maxHp: number;
  handCount: number;
  hand?: GameCardInstance[]; // Only populated for self!
  equipment: EquipmentState;
  judgeZone: JudgeCardEntry[];
  shaUsedThisTurn: number;
  usedSkillsThisTurn: string[];
  dying: boolean;
  // Character selection options (only visible to self during setup)
  charCandidates?: CharacterDef[];
  hasPickedChar?: boolean;
}

export interface PlayedCardDisplay {
  id: string;
  card: GameCardInstance;
  actorId: string;
  actorName: string;
  targetId?: string;
  targetName?: string;
  label?: string;
  timestamp: number;
}

export interface GameView {
  roomCode: string;
  settings: RoomSettings;
  phase: TurnPhase;
  roundNumber: number;
  currentTurnPlayerId: string;
  viewerId: string;
  isSpectator?: boolean;
  spectatorCount?: number;
  drawPileCount: number;
  discardPileCount: number;
  topDiscardCard: GameCardInstance | null;
  recentPlayed: PlayedCardDisplay[];
  players: PlayerPublicView[];
  prompt: PendingPrompt | null; // Only full details if prompt belongs to viewer, or summary for others
  waitingForPlayerId: string | null;
  waitingMessage: string | null;
  actionDeadlineAt?: number | null;
  actionDurationMs?: number | null;
  logs: TableEvent[];
  peekedCards?: PeekedCardInfo[];
  winner?: {
    faction: 'ali_dream' | 'wizard' | 'seal';
    title: string;
    description: string;
    winnerIds: string[];
  };
  lastJudgeDisplay?: {
    playerId: string;
    playerName: string;
    reason: string;
    card: GameCardInstance;
    success: boolean;
    timestamp: number;
  };
}

// Client -> Server action payloads
export interface PlayCardAction {
  cardIds: string[];
  targetIds?: string[];
  asDesignId?: string; // Virtual card conversion (e.g. 摩天轮, 阳光, 时钟, 仰望, 飞翔, 梦想的翅膀, etc.)
  skillId?: string;
}

export interface ActivateSkillAction {
  skillId: string;
  cardIds?: string[];
  targetIds?: string[];
  distribution?: Record<string, string[]>; // playerId -> cardIds (for 方向/日光)
}

export interface RespondPromptAction {
  promptId: string;
  accept?: boolean;
  cardIds?: string[];
  targetIds?: string[];
  selectedCardId?: string;
  selectedZone?: 'hand' | 'weapon' | 'armor' | 'horse_plus' | 'horse_minus' | 'judge';
  selectedIndex?: number;
  suit?: Suit;
  topCardIds?: string[]; // for 观星
  bottomCardIds?: string[]; // for 观星
  distribution?: Record<string, string[]>; // for 等待 遗计
  choice?: string; // e.g. 'discard' | 'draw' for 打电话
}

export interface ClientPreferences {
  showPlayHints: boolean; // MUST default to false!
  soundEnabled: boolean;
  volume: number; // 0..1
}
