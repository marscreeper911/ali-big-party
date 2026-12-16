import manifestData from '../cards_manifest.json' with { type: 'json' };
import type {
  CharacterDef,
  GameCardCategory,
  GameCardInstance,
  GameCardSubtype,
  PlayerPublicView,
  Rank,
  RoleDef,
  RoleId,
  RulebookPage,
  Suit,
} from './types.js';

interface RawManifest {
  processed_card_backs: {
    role: string;
    game: string;
    character: string;
  };
  processed_hp_faces: Record<string, string>;
  processed_rulebook_pages: Array<{
    page_num: number;
    label: string;
    content: string;
    image: string;
  }>;
  roles: Array<{
    id: string;
    name: string;
    alias: string;
    processed_front_image: string;
    processed_back_image: string;
    quantity: number;
    victory_condition: string;
  }>;
  characters: Array<{
    id: string;
    name: string;
    max_hp: number;
    processed_front_image: string;
    processed_back_image: string;
    skill_description: string;
  }>;
  game_card_designs: Array<{
    id: string;
    name: string;
    type: string;
    subtype: string;
    description: string;
    processed_front_image: string;
    processed_back_image: string;
    attack_range?: number;
    distance_modifier?: number;
    alt_variant_wanjian?: {
      processed_front_image: string;
      description: string;
    };
  }>;
  game_card_instances: Array<{
    id: string;
    design_id: string;
    name: string;
    type: string;
    subtype: string;
    processed_front_image: string;
    alt_wanjian_front_image?: string;
    processed_back_image: string;
    suit: string;
    suit_symbol: string;
    suit_zh: string;
    color: string;
    rank: string;
    is_ex: boolean;
    attack_range?: number;
    distance_modifier?: number;
  }>;
}

const manifest = manifestData as unknown as RawManifest;

function toAssetUrl(relPath: string): string {
  return '/' + relPath.replace(/^\/+/, '');
}

export const CARD_BACKS = {
  role: toAssetUrl(manifest.processed_card_backs.role),
  game: toAssetUrl(manifest.processed_card_backs.game),
  character: toAssetUrl(manifest.processed_card_backs.character),
};

export const HP_CARD_IMAGES: Record<number, string> = {
  0: toAssetUrl(manifest.processed_hp_faces['0']),
  1: toAssetUrl(manifest.processed_hp_faces['1']),
  2: toAssetUrl(manifest.processed_hp_faces['2']),
  3: toAssetUrl(manifest.processed_hp_faces['3']),
  4: toAssetUrl(manifest.processed_hp_faces['4']),
  5: toAssetUrl(manifest.processed_hp_faces['5']),
};

export const RULEBOOK_PAGES: RulebookPage[] = manifest.processed_rulebook_pages.map((p) => ({
  pageNum: p.page_num,
  label: p.label,
  content: p.content,
  image: toAssetUrl(p.image),
}));

export const ROLES: Record<RoleId, RoleDef> = Object.fromEntries(
  manifest.roles.map((r) => [
    r.id,
    {
      id: r.id as RoleId,
      name: r.name,
      alias: r.alias,
      frontImage: toAssetUrl(r.processed_front_image),
      backImage: toAssetUrl(r.processed_back_image),
      victoryCondition: r.victory_condition,
    },
  ])
) as Record<RoleId, RoleDef>;

export const CHARACTERS: CharacterDef[] = manifest.characters.map((c) => ({
  id: c.id,
  name: c.name,
  maxHp: c.max_hp,
  frontImage: toAssetUrl(c.processed_front_image),
  backImage: toAssetUrl(c.processed_back_image),
  skillDescription: c.skill_description,
}));

export const CHARACTER_MAP: Record<string, CharacterDef> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c])
);

const designMap = Object.fromEntries(manifest.game_card_designs.map((d) => [d.id, d]));

export const FULL_GAME_DECK: GameCardInstance[] = manifest.game_card_instances.map((inst) => {
  const design = designMap[inst.design_id];
  return {
    id: inst.id,
    designId: inst.design_id,
    name: inst.name,
    type: inst.type as GameCardCategory,
    subtype: inst.subtype as GameCardSubtype,
    frontImage: toAssetUrl(inst.processed_front_image),
    altWanjianFrontImage: inst.alt_wanjian_front_image
      ? toAssetUrl(inst.alt_wanjian_front_image)
      : undefined,
    backImage: toAssetUrl(inst.processed_back_image),
    suit: inst.suit as Suit,
    suitSymbol: inst.suit_symbol,
    suitZh: inst.suit_zh,
    color: inst.color as 'red' | 'black',
    rank: inst.rank as Rank,
    isEx: inst.is_ex,
    attackRange: inst.attack_range,
    distanceModifier: inst.distance_modifier,
    description: design?.description ?? '',
    wanjianDescription: design?.alt_variant_wanjian?.description,
  };
});

/** Official role distribution table (Rulebook Page 4 + 2-3p quick mode extension) */
export function getRolesForPlayerCount(count: number, doubleSeal = false): RoleId[] {
  const mk = (ali: number, dream: number, wizard: number, seal: number): RoleId[] => [
    ...Array(ali).fill('role_ali'),
    ...Array(dream).fill('role_dream_city'),
    ...Array(wizard).fill('role_wizard'),
    ...Array(seal).fill('role_seal'),
  ];
  switch (count) {
    case 2:
      return mk(1, 0, 1, 0);
    case 3:
      return mk(1, 0, 1, 1);
    case 4:
      return mk(1, 1, 1, 1);
    case 5:
      return mk(1, 1, 2, 1);
    case 6:
      return doubleSeal ? mk(1, 1, 2, 2) : mk(1, 1, 3, 1);
    case 7:
      return mk(1, 2, 3, 1);
    case 8:
      return doubleSeal ? mk(1, 2, 3, 2) : mk(1, 2, 4, 1);
    case 9:
      return mk(1, 3, 4, 1);
    case 10:
    default:
      return mk(1, 3, 4, 2);
  }
}

/** Calculate distance from player A to player B among living players */
export function calcDistance(
  players: Array<Pick<PlayerPublicView, 'playerId' | 'alive' | 'equipment' | 'character'>>,
  fromId: string,
  toId: string
): number {
  if (fromId === toId) return 0;
  const alive = players.filter((p) => p.alive);
  const idxA = alive.findIndex((p) => p.playerId === fromId);
  const idxB = alive.findIndex((p) => p.playerId === toId);
  if (idxA === -1 || idxB === -1) return 99;
  const n = alive.length;
  const cw = (idxB - idxA + n) % n;
  const ccw = (idxA - idxB + n) % n;
  let dist = Math.min(cw, ccw);

  const fromP = alive[idxA];
  const toP = alive[idxB];
  // -1 offensive distance modifiers
  if (fromP.equipment.horse_minus) dist -= 1;
  if (fromP.character?.id === 'char_xuehui') dist -= 1; // 学会: 距离始终 -1
  // +1 defensive distance modifiers
  if (toP.equipment.horse_plus) dist += 1;

  return Math.max(1, dist);
}

/** Calculate player's current attack range (default 1, or weapon range) */
export function getAttackRange(
  player: Pick<PlayerPublicView, 'equipment'>
): number {
  return player.equipment.weapon?.attackRange ?? 1;
}

/** Check if player A can attack player B with [杀] */
export function inAttackRange(
  players: Array<Pick<PlayerPublicView, 'playerId' | 'alive' | 'equipment' | 'character'>>,
  fromId: string,
  toId: string
): boolean {
  if (fromId === toId) return false;
  const fromP = players.find((p) => p.playerId === fromId);
  if (!fromP || !fromP.alive) return false;
  return calcDistance(players, fromId, toId) <= getAttackRange(fromP);
}

/** Resolve active card front image considering 好牌 万箭齐发 toggle */
export function getEffectiveCardImage(
  card: Pick<GameCardInstance, 'designId' | 'frontImage' | 'altWanjianFrontImage'>,
  haopaiAsWanjian: boolean
): string {
  if (card.designId === 'skill_haopai' && haopaiAsWanjian && card.altWanjianFrontImage) {
    return card.altWanjianFrontImage;
  }
  return card.frontImage;
}

/** Resolve active card description considering 好牌 万箭齐发 toggle */
export function getEffectiveCardDescription(
  card: Pick<GameCardInstance, 'designId' | 'description' | 'wanjianDescription'>,
  haopaiAsWanjian: boolean
): string {
  if (card.designId === 'skill_haopai' && haopaiAsWanjian && card.wanjianDescription) {
    return card.wanjianDescription;
  }
  return card.description;
}

/** Compute optional play hints for the viewer (only shown when user explicitly turns hints ON) */
export interface PlayHintResult {
  playableCardIds: string[];
  tip: string;
}

export function computePlayHints(view: {
  phase: string;
  currentTurnPlayerId: string;
  viewerId: string;
  players: PlayerPublicView[];
  prompt: { targetPlayerId: string; type: string; message: string } | null;
  settings: { haopaiAsWanjian: boolean };
}): PlayHintResult {
  const me = view.players.find((p) => p.playerId === view.viewerId);
  if (!me || !me.alive || !me.hand) return { playableCardIds: [], tip: '' };

  // During response prompt for viewer
  if (view.prompt && view.prompt.targetPlayerId === view.viewerId) {
    const ids: string[] = [];
    for (const c of me.hand) {
      if (view.prompt.type === 'respond_shan') {
        if (
          c.designId === 'basic_shan' ||
          (me.character?.id === 'char_yangguang' && c.designId === 'basic_sha') ||
          (me.character?.id === 'char_shizhong' && c.color === 'black')
        ) {
          ids.push(c.id);
        }
      } else if (view.prompt.type === 'respond_sha' || view.prompt.type === 'choose_liwu_sha') {
        if (
          c.designId === 'basic_sha' ||
          (me.character?.id === 'char_yangguang' && c.designId === 'basic_shan') ||
          ((me.character?.id === 'char_xuanzhuanmuma' || me.character?.id === 'char_shuguang') &&
            c.color === 'red')
        ) {
          ids.push(c.id);
        }
      } else if (view.prompt.type === 'respond_qiu') {
        if (c.designId === 'basic_qiu') ids.push(c.id);
      } else if (view.prompt.type === 'respond_mofa') {
        if (
          c.designId === 'skill_mofa' ||
          (me.character?.id === 'char_mengxiangdechibang' && c.suit === 'club') ||
          me.character?.id === 'char_xunlongji'
        ) {
          ids.push(c.id);
        }
      } else {
        ids.push(c.id);
      }
    }
    return {
      playableCardIds: ids,
      tip: ids.length > 0 ? `当前需要响应：${view.prompt.message}` : '当前手牌无直接响应牌，可选择放弃响应。',
    };
  }

  // Only hint during own play phase
  if (view.phase !== 'play' || view.currentTurnPlayerId !== view.viewerId) {
    return { playableCardIds: [], tip: '' };
  }

  const unlimitedSha =
    me.equipment.weapon?.designId === 'equip_chunjie' ||
    me.character?.id === 'char_xiangcai' ||
    me.character?.id === 'char_zhongta';
  const canSha = unlimitedSha || me.shaUsedThisTurn < 1;
  const others = view.players.filter((p) => p.alive && p.playerId !== me.playerId);

  const playable: string[] = [];
  let priorityTip = '';

  for (const c of me.hand) {
    if (c.type === 'equipment') {
      playable.push(c.id);
      if (!me.equipment[c.subtype as keyof typeof me.equipment] && !priorityTip) {
        priorityTip = `建议先装备「${c.name}」增强攻防或距离优势。`;
      }
    } else if (c.designId === 'basic_qiu') {
      if (me.hp < me.maxHp) {
        playable.push(c.id);
        priorityTip = '当前已损失体力，优先使用「球！」回复 1 点体力。';
      }
    } else if (c.designId === 'basic_sha') {
      const hasTarget = others.some(
        (t) =>
          inAttackRange(view.players, me.playerId, t.playerId) &&
          !(t.character?.id === 'char_yuyanzhilong' && t.handCount === 0)
      );
      if (canSha && hasTarget) {
        playable.push(c.id);
        if (!priorityTip) priorityTip = '可以对攻击范围内的对手打出「杀」施压。';
      }
    } else if (c.designId === 'skill_beiwo') {
      playable.push(c.id);
      priorityTip = '优先使用「被窝」摸两张牌扩大手牌优势！';
    } else if (c.designId === 'skill_gongke' || c.designId === 'skill_mimi') {
      playable.push(c.id);
    } else if (c.designId === 'skill_jiatingjucan') {
      if (view.players.some((p) => p.alive && p.hp < p.maxHp)) playable.push(c.id);
    } else if (c.designId === 'skill_haopai') {
      if (view.settings.haopaiAsWanjian || view.players.some((p) => p.alive && p.hp < p.maxHp)) {
        playable.push(c.id);
      }
    } else if (c.designId === 'skill_shengdankuaile') {
      if (others.some((t) => t.handCount > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0)) {
        playable.push(c.id);
      }
    } else if (c.designId === 'skill_lansemengxiang') {
      if (
        others.some(
          (t) =>
            calcDistance(view.players, me.playerId, t.playerId) <= 1 &&
            t.character?.id !== 'char_aishangni' &&
            (t.handCount > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0)
        )
      ) {
        playable.push(c.id);
      }
    } else if (c.designId === 'skill_libairi') {
      if (others.some((t) => !(t.character?.id === 'char_yuyanzhilong' && t.handCount === 0))) {
        playable.push(c.id);
      }
    } else if (c.designId === 'skill_liwu') {
      if (others.some((t) => Boolean(t.equipment.weapon))) {
        playable.push(c.id);
      }
    } else if (c.designId === 'skill_nvshen') {
      if (
        others.some(
          (t) =>
            t.character?.id !== 'char_mengxiangdechibang' &&
            t.character?.id !== 'char_aishangni' &&
            !t.judgeZone.some((j) => j.asType === 'skill_nvshen')
        )
      ) {
        playable.push(c.id);
      }
    } else if (c.designId === 'skill_shiguanglvxing') {
      if (!me.judgeZone.some((j) => j.asType === 'skill_shiguanglvxing')) {
        playable.push(c.id);
      }
    }
  }

  return {
    playableCardIds: playable,
    tip:
      priorityTip ||
      (playable.length > 0
        ? `当前有 ${playable.length} 张可用手牌，点击卡牌即可选择目标或发动。`
        : '当前暂无可主动打出的手牌，可以点击「结束出牌」进入弃牌阶段。'),
  };
}
