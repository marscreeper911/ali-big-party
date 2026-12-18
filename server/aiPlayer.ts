import { calcDistance, inAttackRange } from '../shared/cards.js';
import type {
  ActivateSkillAction,
  CharacterDef,
  EquipSlot,
  GameCardInstance,
  PendingPrompt,
  PlayCardAction,
  RespondPromptAction,
  Suit,
} from '../shared/types.js';
import type { AiAdapter, GameEngine, InternalPlayer } from './gameEngine.js';

const CHAR_TIER_SCORE: Record<string, number> = {
  char_xunlongji: 98,
  char_shuguang: 94,
  char_yaowang: 92,
  char_yutian: 90,
  char_xiangcai: 89,
  char_fangxiang: 88,
  char_huiyi: 87,
  char_dengdai: 86,
  char_yangwang: 85,
  char_yuyanzhilong: 84,
  char_feixiang: 83,
  char_gudanzhan: 82,
  char_yangguang: 81,
  char_yongshi: 80,
  char_zhiwen: 79,
  char_zhongta: 78,
  char_mengxiangdechibang: 77,
  char_jiwang: 76,
  char_woxiangxin: 75,
  char_tongnian: 74,
};

export class SmartAiPlayer implements AiAdapter {
  private getDifficulty(engine: GameEngine): 'easy' | 'normal' | 'hard' {
    return engine.settings.aiDifficulty ?? 'normal';
  }

  /** Estimate hostility of candidate target from perspective of `me` */
  private scoreEnemyTarget(engine: GameEngine, me: InternalPlayer, target: InternalPlayer): number {
    if (target.playerId === me.playerId || !target.alive) return -999;

    const diff = this.getDifficulty(engine);
    const ali = engine.players.find((p) => p.role === 'role_ali');
    const aliveCount = engine.getAlivePlayers().length;

    // Analyze public logs for who damaged/healed Ali to infer hidden allegiances (zero cheating!)
    let attackedAliScore = 0;
    let helpedAliScore = 0;
    if (ali) {
      for (const log of engine.logs) {
        if (log.actorId === target.playerId && log.targetId === ali.playerId) {
          if (log.kind === 'damage') attackedAliScore += diff === 'hard' ? 42 : 30;
          if (log.kind === 'heal') helpedAliScore += diff === 'hard' ? 38 : 30;
          if (log.kind === 'play_card' && log.card?.designId === 'basic_sha') {
            attackedAliScore += diff === 'hard' ? 16 : 8;
          }
        }
      }
    }

    let score = 10;
    if (me.role === 'role_wizard') {
      // Wizards focus Ali hard!
      if (target.role === 'role_ali') score += diff === 'hard' ? 115 : diff === 'easy' ? 55 : 90;
      else if (helpedAliScore > 0) score += diff === 'hard' ? 48 : 35;
      else if (attackedAliScore > 0) score -= diff === 'hard' ? 40 : 25;
    } else if (me.role === 'role_ali' || me.role === 'role_dream_city') {
      // Never attack Ali!
      if (target.role === 'role_ali') return -500;
      score += attackedAliScore * (diff === 'hard' ? 1.8 : 1.5) - helpedAliScore;
      // Prefer low HP enemies to finish off
      score += (4 - target.hp) * (diff === 'hard' ? 12 : 8);
    } else if (me.role === 'role_seal') {
      // Seal wants to eliminate non-Ali first, then 1v1 Ali!
      if (target.role === 'role_ali') {
        if (aliveCount <= 2) score += 120;
        else if (target.hp <= 1) score -= 95; // Keep Ali alive until 1v1!
        else score -= 18;
      } else {
        score += 35 + (4 - target.hp) * (diff === 'hard' ? 12 : 8);
      }
    }

    // Slightly prefer targets with fewer hand cards (easier to hit)
    score += Math.max(0, 4 - target.hand.length) * (diff === 'hard' ? 6 : 4);
    if (target.character?.id === 'char_yuyanzhilong' && target.hand.length === 0) {
      score -= 45;
    }
    // Easy AI adds playful variance so newcomers have more breathing room
    if (diff === 'easy') {
      score += (Math.random() - 0.5) * 45;
    }
    return score;
  }

  private isAlly(engine: GameEngine, me: InternalPlayer, other: InternalPlayer): boolean {
    if (me.playerId === other.playerId) return true;
    if (me.role === 'role_dream_city' && other.role === 'role_ali') return true;
    if (me.role === 'role_seal' && other.role === 'role_ali' && engine.getAlivePlayers().length > 2) {
      return true;
    }
    // Hard Ali recognizes players who publicly healed Ali as likely Dream City allies
    if (this.getDifficulty(engine) === 'hard' && me.role === 'role_ali') {
      const healedMe = engine.logs.some(
        (l) => l.actorId === other.playerId && l.targetId === me.playerId && l.kind === 'heal'
      );
      const hurtMe = engine.logs.some(
        (l) => l.actorId === other.playerId && l.targetId === me.playerId && l.kind === 'damage'
      );
      if (healedMe && !hurtMe) return true;
    }
    return false;
  }

  private pickBestEnemy(
    engine: GameEngine,
    me: InternalPlayer,
    candidates: InternalPlayer[]
  ): InternalPlayer | null {
    let best: InternalPlayer | null = null;
    let bestScore = -9999;
    for (const c of candidates) {
      const s = this.scoreEnemyTarget(engine, me, c);
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return bestScore > -100 ? best : null;
  }

  async pickCharacter(
    engine: GameEngine,
    _playerId: string,
    candidates: CharacterDef[]
  ): Promise<string> {
    const diff = this.getDifficulty(engine);
    if (diff === 'easy' && candidates.length > 1) {
      return candidates[Math.floor(Math.random() * candidates.length)]?.id ?? candidates[0]?.id ?? '';
    }
    const sorted = [...candidates].sort(
      (a, b) => (CHAR_TIER_SCORE[b.id] ?? 65) - (CHAR_TIER_SCORE[a.id] ?? 65)
    );
    if (diff === 'normal' && sorted.length >= 2 && Math.random() < 0.25) {
      return sorted[1].id;
    }
    return sorted[0]?.id ?? candidates[0]?.id ?? '';
  }

  async decidePlayAction(
    engine: GameEngine,
    playerId: string
  ): Promise<
    | { kind: 'play'; action: PlayCardAction }
    | { kind: 'skill'; action: ActivateSkillAction }
    | { kind: 'end' }
  > {
    const me = engine.getPlayer(playerId);
    if (!me || !me.alive) return { kind: 'end' };

    const others = engine.getAlivePlayers().filter((p) => p.playerId !== me.playerId);
    if (others.length === 0) return { kind: 'end' };

    // 1. Heal self with 球！ if wounded
    if (me.hp < me.maxHp) {
      const qiu = me.hand.find((c) => c.designId === 'basic_qiu');
      if (qiu) {
        return { kind: 'play', action: { cardIds: [qiu.id] } };
      }
    }

    // 2. Draw cards with 被窝
    const beiwo = me.hand.find((c) => c.designId === 'skill_beiwo');
    if (beiwo) {
      return { kind: 'play', action: { cardIds: [beiwo.id] } };
    }

    // 3. Equip missing equipment slots
    for (const c of me.hand) {
      if (c.type === 'equipment') {
        const slot = c.subtype as EquipSlot;
        const current = me.equipment[slot];
        if (!current) {
          return { kind: 'play', action: { cardIds: [c.id] } };
        }
        // Upgrade weapon if longer range or 春节 when holding >= 2 杀
        if (slot === 'weapon') {
          const shaCount = me.hand.filter((h) => h.designId === 'basic_sha').length;
          if (c.designId === 'equip_chunjie' && shaCount >= 2 && current.designId !== 'equip_chunjie') {
            return { kind: 'play', action: { cardIds: [c.id] } };
          }
          if ((c.attackRange ?? 1) > (current.attackRange ?? 1) && current.designId !== 'equip_chunjie') {
            return { kind: 'play', action: { cardIds: [c.id] } };
          }
        }
        // 曙光 actively swaps equips to draw 2!
        if (me.character?.id === 'char_shuguang') {
          return { kind: 'play', action: { cardIds: [c.id] } };
        }
      }
    }

    // 4. Active character skills (once-per-turn value skills)
    const diff = this.getDifficulty(engine);
    if (me.character && !me.usedSkillsThisTurn.has(me.character.id) && (diff !== 'easy' || Math.random() > 0.45)) {
      if (me.character.id === 'char_yaowang' && me.hand.length >= 2) {
        // 遥望 (制衡): cycle weak cards
        const toCycle = me.hand
          .filter((c) => c.designId !== 'basic_qiu' && c.designId !== 'skill_mofa')
          .slice(0, diff === 'hard' ? 4 : 3);
        if (toCycle.length > 0) {
          return { kind: 'skill', action: { skillId: 'char_yaowang', cardIds: toCycle.map((c) => c.id) } };
        }
      }
      if (me.character.id === 'char_yutian' && me.hand.length >= 2) {
        const target = this.pickBestEnemy(engine, me, others);
        if (target) {
          return { kind: 'skill', action: { skillId: 'char_yutian', targetIds: [target.playerId] } };
        }
      }
      if (me.character.id === 'char_woxiangxin' && me.hand.length >= 2 && others.length >= 2) {
        const sortedEnemies = [...others].sort(
          (a, b) => this.scoreEnemyTarget(engine, me, b) - this.scoreEnemyTarget(engine, me, a)
        );
        const drop = me.hand.find((c) => c.designId !== 'basic_qiu') ?? me.hand[0];
        if (drop && sortedEnemies.length >= 2) {
          return {
            kind: 'skill',
            action: {
              skillId: 'char_woxiangxin',
              cardIds: [drop.id],
              targetIds: [sortedEnemies[0].playerId, sortedEnemies[1].playerId],
            },
          };
        }
      }
      if (me.character.id === 'char_yiwang' && me.hand.length >= 3) {
        // Dream City / Hard AI heals wounded Ali first, otherwise heals self!
        const woundedAlly = others.find((p) => this.isAlly(engine, me, p) && p.hp < p.maxHp);
        const healTarget =
          woundedAlly && (woundedAlly.hp <= 2 || me.hp >= me.maxHp)
            ? woundedAlly
            : me.hp < me.maxHp
            ? me
            : null;
        if (healTarget) {
          const drops = me.hand.filter((c) => c.designId !== 'basic_qiu').slice(0, 2);
          if (drops.length === 2) {
            return {
              kind: 'skill',
              action: {
                skillId: 'char_yiwang',
                cardIds: drops.map((c) => c.id),
                targetIds: [healTarget.playerId],
              },
            };
          }
        }
      }
      if (me.character.id === 'char_chuipaopao') {
        const withHand = others.filter((p) => p.hand.length > 0).slice(0, 2);
        if (withHand.length > 0) {
          return {
            kind: 'skill',
            action: { skillId: 'char_chuipaopao', targetIds: withHand.map((p) => p.playerId) },
          };
        }
      }
    }

    // 勇士 (苦肉): if HP >= 3 and hand < 3, trade 1 HP for 2 cards
    if (me.character?.id === 'char_yongshi' && me.hp >= 3 && me.hand.length <= 2) {
      return { kind: 'skill', action: { skillId: 'char_yongshi' } };
    }

    // 5. Group tricks: 功课, 家庭聚餐/好牌, 秘密
    const gongke = me.hand.find((c) => c.designId === 'skill_gongke');
    if (gongke) {
      return { kind: 'play', action: { cardIds: [gongke.id] } };
    }

    const mimi = me.hand.find((c) => c.designId === 'skill_mimi');
    if (mimi) {
      return { kind: 'play', action: { cardIds: [mimi.id] } };
    }

    const haopai = me.hand.find((c) => c.designId === 'skill_haopai');
    if (haopai) {
      if (engine.settings.haopaiAsWanjian) {
        return { kind: 'play', action: { cardIds: [haopai.id] } };
      } else if (me.hp < me.maxHp) {
        return { kind: 'play', action: { cardIds: [haopai.id] } };
      }
    }

    const jucan = me.hand.find((c) => c.designId === 'skill_jiatingjucan');
    if (jucan && me.hp < me.maxHp) {
      return { kind: 'play', action: { cardIds: [jucan.id] } };
    }

    // 6. Targeted tricks: 蓝色梦想 (steal), 圣诞快乐 (discard), 女神 (lebusishu), 礼拜日 (duel), 礼物 (jiedao)
    const steal = me.hand.find((c) => c.designId === 'skill_lansemengxiang');
    if (steal) {
      const cands = others.filter(
        (t) =>
          calcDistance(engine.players, me.playerId, t.playerId) <= 1 &&
          t.character?.id !== 'char_aishangni' &&
          (t.hand.length > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0)
      );
      const best = this.pickBestEnemy(engine, me, cands);
      if (best) {
        return { kind: 'play', action: { cardIds: [steal.id], targetIds: [best.playerId] } };
      }
    }

    const dismantle = me.hand.find((c) => c.designId === 'skill_shengdankuaile');
    if (dismantle) {
      const cands = others.filter(
        (t) => t.hand.length > 0 || Object.values(t.equipment).some(Boolean) || t.judgeZone.length > 0
      );
      const best = this.pickBestEnemy(engine, me, cands);
      if (best) {
        return { kind: 'play', action: { cardIds: [dismantle.id], targetIds: [best.playerId] } };
      }
    }

    const nvshen = me.hand.find((c) => c.designId === 'skill_nvshen');
    if (nvshen) {
      const cands = others.filter(
        (t) =>
          t.character?.id !== 'char_mengxiangdechibang' &&
          t.character?.id !== 'char_aishangni' &&
          !t.judgeZone.some((j) => j.asType === 'skill_nvshen')
      );
      const best = this.pickBestEnemy(engine, me, cands);
      if (best) {
        return { kind: 'play', action: { cardIds: [nvshen.id], targetIds: [best.playerId] } };
      }
    }

    const duel = me.hand.find((c) => c.designId === 'skill_libairi');
    if (duel) {
      const shaCount = me.hand.filter((c) => c.designId === 'basic_sha').length;
      if (shaCount >= 1 || me.hp >= 3) {
        const cands = others.filter(
          (t) => !(t.character?.id === 'char_yuyanzhilong' && t.hand.length === 0)
        );
        const best = this.pickBestEnemy(engine, me, cands);
        if (best) {
          return { kind: 'play', action: { cardIds: [duel.id], targetIds: [best.playerId] } };
        }
      }
    }

    const liwu = me.hand.find((c) => c.designId === 'skill_liwu');
    if (liwu) {
      for (const holder of others) {
        if (!holder.equipment.weapon) continue;
        const targetsInRange = engine
          .getAlivePlayers()
          .filter(
            (t) => t.playerId !== holder.playerId && inAttackRange(engine.players, holder.playerId, t.playerId)
          );
        const victim = this.pickBestEnemy(engine, me, targetsInRange);
        if (victim) {
          return {
            kind: 'play',
            action: { cardIds: [liwu.id], targetIds: [holder.playerId, victim.playerId] },
          };
        }
      }
    }

    // 7. Attack with [杀] (including conversion skills)
    const unlimitedSha =
      me.equipment.weapon?.designId === 'equip_chunjie' ||
      me.character?.id === 'char_xiangcai' ||
      me.character?.id === 'char_zhongta';
    if (unlimitedSha || me.shaUsedThisTurn < 1) {
      const attackable = others.filter(
        (t) =>
          inAttackRange(engine.players, me.playerId, t.playerId) &&
          !(t.character?.id === 'char_yuyanzhilong' && t.hand.length === 0)
      );
      const target = this.pickBestEnemy(engine, me, attackable);

      if (target) {
        // Direct 杀
        const sha = me.hand.find((c) => c.designId === 'basic_sha');
        if (sha) {
          return { kind: 'play', action: { cardIds: [sha.id], targetIds: [target.playerId] } };
        }
        // Conversion 杀 (阳光 / 相伴 / 旋转木马 / 曙光 / 芬芳的原野)
        if (me.character?.id === 'char_yangguang') {
          const shan = me.hand.find((c) => c.designId === 'basic_shan');
          if (shan && me.hand.length > 2) {
            return {
              kind: 'play',
              action: { cardIds: [shan.id], targetIds: [target.playerId], asDesignId: 'basic_sha' },
            };
          }
        }
        if (
          me.character?.id === 'char_xiangban' ||
          me.character?.id === 'char_xuanzhuanmuma' ||
          me.character?.id === 'char_shuguang'
        ) {
          const red = me.hand.find((c) => c.color === 'red' && c.designId !== 'basic_qiu');
          if (red && me.hand.length > me.hp) {
            return {
              kind: 'play',
              action: { cardIds: [red.id], targetIds: [target.playerId], asDesignId: 'basic_sha' },
            };
          }
        }
        if (me.character?.id === 'char_fenfangdeyuanye') {
          const blk = me.hand.find((c) => c.color === 'black' && c.designId !== 'skill_mofa');
          if (blk && me.hand.length > me.hp) {
            return {
              kind: 'play',
              action: { cardIds: [blk.id], targetIds: [target.playerId], asDesignId: 'basic_sha' },
            };
          }
        }
        // 摩天轮: use 2 excess cards as 杀
        if (me.equipment.weapon?.designId === 'equip_motianlun' && me.hand.length > me.hp + 1) {
          const two = me.hand.filter((c) => c.designId !== 'basic_qiu').slice(0, 2);
          if (two.length === 2) {
            return {
              kind: 'play',
              action: {
                cardIds: two.map((c) => c.id),
                targetIds: [target.playerId],
                asDesignId: 'basic_sha',
              },
            };
          }
        }
      }
    }

    // 8. 方向/日光: if wounded and holding excess cards, give 2 cards to an ally to heal 1 HP
    if ((me.character?.id === 'char_fangxiang' || me.character?.id === 'char_riguang') && me.hp < me.maxHp && !me.rendedHealedThisTurn && me.hand.length >= 3) {
      const ally = others.find((p) => this.isAlly(engine, me, p));
      if (ally) {
        const give = me.hand.filter((c) => c.designId !== 'basic_qiu').slice(0, 2);
        if (give.length === 2) {
          return {
            kind: 'skill',
            action: {
              skillId: me.character.id,
              cardIds: give.map((c) => c.id),
              targetIds: [ally.playerId],
            },
          };
        }
      }
    }

    return { kind: 'end' };
  }

  async decidePrompt(engine: GameEngine, prompt: PendingPrompt): Promise<RespondPromptAction> {
    const me = engine.getPlayer(prompt.targetPlayerId);
    if (!me || !me.alive) return { promptId: prompt.id, accept: false };

    switch (prompt.type) {
      case 'choose_tuzi_bagua':
        return { promptId: prompt.id, accept: true };

      case 'respond_shan': {
        // If helping 方向, only help if ally
        if (prompt.sourcePlayerId && prompt.sourcePlayerId !== me.playerId) {
          const target = engine.getPlayer(prompt.sourcePlayerId);
          if (!target || !this.isAlly(engine, me, target)) {
            return { promptId: prompt.id, accept: false };
          }
        }
        const shan =
          me.hand.find((c) => c.designId === 'basic_shan') ??
          (me.character?.id === 'char_yangguang'
            ? me.hand.find((c) => c.designId === 'basic_sha')
            : undefined) ??
          (me.character?.id === 'char_shizhong'
            ? me.hand.find((c) => c.color === 'black')
            : undefined);
        return shan
          ? { promptId: prompt.id, accept: true, cardIds: [shan.id] }
          : { promptId: prompt.id, accept: false };
      }

      case 'respond_sha':
      case 'choose_liwu_sha': {
        const sha =
          me.hand.find((c) => c.designId === 'basic_sha') ??
          (me.character?.id === 'char_yangguang'
            ? me.hand.find((c) => c.designId === 'basic_shan')
            : undefined) ??
          (me.character?.id === 'char_xuanzhuanmuma' || me.character?.id === 'char_shuguang'
            ? me.hand.find((c) => c.color === 'red' && c.designId !== 'basic_qiu')
            : undefined);
        return sha
          ? { promptId: prompt.id, accept: true, cardIds: [sha.id] }
          : { promptId: prompt.id, accept: false };
      }

      case 'respond_qiu': {
        const victim = prompt.targetVictimId ? engine.getPlayer(prompt.targetVictimId) : null;
        const qiu = me.hand.find((c) => c.designId === 'basic_qiu');
        if (!qiu || !victim) return { promptId: prompt.id, accept: false };
        const shouldSave =
          victim.playerId === me.playerId ||
          this.isAlly(engine, me, victim) ||
          (me.role === 'role_wizard' && victim.role !== 'role_ali' && engine.getAlivePlayers().length > 2 && Math.random() < 0.25);
        return shouldSave
          ? { promptId: prompt.id, accept: true, cardIds: [qiu.id] }
          : { promptId: prompt.id, accept: false };
      }

      case 'respond_mofa': {
        const diff = this.getDifficulty(engine);
        const mofa =
          me.hand.find((c) => c.designId === 'skill_mofa') ??
          (me.character?.id === 'char_mengxiangdechibang'
            ? me.hand.find((c) => c.suit === 'club')
            : undefined);
        if (!mofa) return { promptId: prompt.id, accept: false };
        if (diff === 'easy' && Math.random() < 0.45) {
          return { promptId: prompt.id, accept: false };
        }
        const desc = prompt.triggerCardName ?? '';
        const trickTarget = prompt.sourcePlayerId ? engine.getPlayer(prompt.sourcePlayerId) : null;
        const isBeneficial = desc.includes('被窝') || desc.includes('家庭聚餐') || (desc.includes('好牌') && !engine.settings.haopaiAsWanjian);
        const threatensMe = (trickTarget?.playerId === me.playerId || desc.includes(me.name)) && !isBeneficial;
        // Dream City / Hard AI actively protects Ali from enemy tricks!
        const threatensAlly =
          diff !== 'easy' &&
          trickTarget &&
          trickTarget.playerId !== me.playerId &&
          this.isAlly(engine, me, trickTarget) &&
          !isBeneficial;
        // Hard AI also cancels an enemy's high-value 被窝 draw!
        const enemyDraw =
          diff === 'hard' &&
          desc.includes('被窝') &&
          trickTarget &&
          this.scoreEnemyTarget(engine, me, trickTarget) >= 50;
        return threatensMe || threatensAlly || enemyDraw
          ? { promptId: prompt.id, accept: true, cardIds: [mofa.id] }
          : { promptId: prompt.id, accept: false };
      }

      case 'choose_target_card': {
        const victim = prompt.targetVictimId ? engine.getPlayer(prompt.targetVictimId) : null;
        if (victim) {
          if (victim.equipment.armor) return { promptId: prompt.id, accept: true, selectedZone: 'armor' };
          if (victim.equipment.weapon) return { promptId: prompt.id, accept: true, selectedZone: 'weapon' };
          if (victim.equipment.horse_plus) return { promptId: prompt.id, accept: true, selectedZone: 'horse_plus' };
          if (victim.hand.length > 0) return { promptId: prompt.id, accept: true, selectedZone: 'hand' };
          if (victim.equipment.horse_minus) return { promptId: prompt.id, accept: true, selectedZone: 'horse_minus' };
          if (victim.judgeZone.length > 0) return { promptId: prompt.id, accept: true, selectedZone: 'judge', selectedIndex: 0 };
        }
        return { promptId: prompt.id, accept: true, selectedZone: 'hand' };
      }

      case 'choose_gongke': {
        const cards = prompt.gongkeCards ?? [];
        const score = (c: GameCardInstance) => {
          if (c.designId === 'basic_qiu') return 100;
          if (c.designId === 'skill_beiwo') return 95;
          if (c.designId === 'skill_mofa') return 85;
          if (c.designId === 'skill_lansemengxiang' || c.designId === 'skill_nvshen') return 80;
          if (c.designId === 'basic_shan') return 70;
          if (c.designId === 'basic_sha') return 65;
          return 50;
        };
        const sorted = [...cards].sort((a, b) => score(b) - score(a));
        return { promptId: prompt.id, accept: true, selectedCardId: sorted[0]?.id };
      }

      case 'choose_guanxing': {
        const cards = prompt.guanxingCards ?? [];
        // Keep high-value cards on top
        const good: string[] = [];
        const rest: string[] = [];
        for (const c of cards) {
          if (c.designId === 'basic_qiu' || c.designId === 'skill_beiwo' || c.designId === 'basic_shan' || c.designId === 'basic_sha') {
            good.push(c.id);
          } else {
            rest.push(c.id);
          }
        }
        return { promptId: prompt.id, accept: true, topCardIds: good, bottomCardIds: rest };
      }

      case 'choose_dadianhua': {
        if (me.hand.length > me.hp) {
          const drop = me.hand.find((c) => c.designId !== 'basic_qiu') ?? me.hand[0];
          return { promptId: prompt.id, accept: true, choice: 'discard', cardIds: drop ? [drop.id] : [] };
        }
        return { promptId: prompt.id, accept: true, choice: 'draw' };
      }

      case 'choose_weapon_effect': {
        if (prompt.weaponName === '金斧头') {
          const extra = me.hand.filter((c) => c.designId !== 'basic_qiu');
          if (extra.length >= 3) {
            return { promptId: prompt.id, accept: true, cardIds: extra.slice(0, 2).map((c) => c.id) };
          }
          return { promptId: prompt.id, accept: false };
        }
        return { promptId: prompt.id, accept: true };
      }

      case 'choose_judge_modify': {
        if (this.getDifficulty(engine) !== 'hard') return { promptId: prompt.id, accept: false };
        const msg = prompt.message ?? '';
        // Hard 图书馆/寄望: help ally escape 女神 (make it heart) or force enemy into 女神 (non-heart)
        const isNvshen = msg.includes('女神');
        if (isNvshen) {
          const target = prompt.sourcePlayerId ? engine.getPlayer(prompt.sourcePlayerId) : null;
          if (target && this.isAlly(engine, me, target)) {
            const heart = me.hand.find((c) => c.suit === 'heart' && c.designId !== 'basic_qiu');
            if (heart) return { promptId: prompt.id, accept: true, cardIds: [heart.id] };
          } else if (target && this.scoreEnemyTarget(engine, me, target) > 35) {
            const nonHeart = me.hand.find((c) => c.suit !== 'heart' && c.designId !== 'basic_qiu' && c.designId !== 'skill_mofa');
            if (nonHeart) return { promptId: prompt.id, accept: true, cardIds: [nonHeart.id] };
          }
        }
        return { promptId: prompt.id, accept: false };
      }

      case 'choose_yiji_distribute':
        return { promptId: prompt.id, accept: true, distribution: { [me.playerId]: (prompt.yijiCards ?? []).map((c) => c.id) } };

      case 'choose_yutian_suit': {
        const suits: Suit[] = ['spade', 'heart', 'club', 'diamond'];
        return { promptId: prompt.id, accept: true, suit: suits[Math.floor(Math.random() * 4)] };
      }

      case 'choose_feixiang_redirect': {
        const cands = (prompt.availableTargetIds ?? [])
          .map((id) => engine.getPlayer(id))
          .filter((p): p is InternalPlayer => Boolean(p));
        const enemy = this.pickBestEnemy(engine, me, cands);
        const drop = me.hand.find((c) => c.designId !== 'basic_qiu' && c.designId !== 'basic_shan');
        if (enemy && drop) {
          return { promptId: prompt.id, accept: true, cardIds: [drop.id], targetIds: [enemy.playerId] };
        }
        return { promptId: prompt.id, accept: false };
      }

      case 'choose_gudanzhan_targets': {
        const cands = (prompt.availableTargetIds ?? [])
          .map((id) => engine.getPlayer(id))
          .filter((p): p is InternalPlayer => Boolean(p));
        const enemies = [...cands]
          .sort((a, b) => this.scoreEnemyTarget(engine, me, b) - this.scoreEnemyTarget(engine, me, a))
          .slice(0, 2);
        if (enemies.length >= 2) {
          return { promptId: prompt.id, accept: true, targetIds: enemies.map((e) => e.playerId) };
        }
        return { promptId: prompt.id, accept: false };
      }

      case 'choose_discard': {
        const need = prompt.requiredCount ?? 1;
        const keepPriority = (c: GameCardInstance) => {
          if (c.designId === 'basic_qiu') return 100;
          if (c.designId === 'basic_shan') return 90;
          if (c.designId === 'skill_mofa') return 85;
          if (c.designId === 'basic_sha') return 60;
          if (c.type === 'equipment') return 30;
          return 50;
        };
        const sorted = [...me.hand].sort((a, b) => keepPriority(a) - keepPriority(b));
        return {
          promptId: prompt.id,
          accept: true,
          cardIds: sorted.slice(0, need).map((c) => c.id),
        };
      }

      default:
        return { promptId: prompt.id, accept: false };
    }
  }
}
