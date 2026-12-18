import fs from 'node:fs';
import path from 'node:path';
import {
  CHARACTERS,
  FULL_GAME_DECK,
  ROLES,
  calcDistance,
  getAttackRange,
  getRolesForPlayerCount,
  inAttackRange,
} from '../shared/cards.js';
import type {
  ActivateSkillAction,
  CharacterDef,
  EquipSlot,
  EquipmentState,
  GameCardInstance,
  GameView,
  JudgeCardEntry,
  PeekedCardInfo,
  PendingPrompt,
  PlayCardAction,
  PlayedCardDisplay,
  PlayerPublicView,
  RespondPromptAction,
  RoleId,
  RoomSeat,
  RoomSettings,
  Suit,
  TableEvent,
  TurnPhase,
} from '../shared/types.js';

export interface InternalPlayer {
  playerId: string;
  seatIndex: number;
  name: string;
  isAi: boolean;
  aiTakeover: boolean;
  connected: boolean;
  alive: boolean;
  role: RoleId;
  roleRevealed: boolean;
  character: CharacterDef | null;
  characterRevealed: boolean;
  charCandidates: CharacterDef[];
  hasPickedChar: boolean;
  hp: number;
  maxHp: number;
  hand: GameCardInstance[];
  equipment: EquipmentState;
  judgeZone: JudgeCardEntry[];
  shaUsedThisTurn: number;
  usedSkillsThisTurn: Set<string>;
  dying: boolean;
  rendedCountThisTurn: number;
  rendedHealedThisTurn: boolean;
}

export interface AiAdapter {
  pickCharacter(engine: GameEngine, playerId: string, candidates: CharacterDef[]): Promise<string>;
  decidePlayAction(
    engine: GameEngine,
    playerId: string
  ): Promise<
    | { kind: 'play'; action: PlayCardAction }
    | { kind: 'skill'; action: ActivateSkillAction }
    | { kind: 'end' }
  >;
  decidePrompt(engine: GameEngine, prompt: PendingPrompt): Promise<RespondPromptAction>;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

let uidSeq = 1;
function nextId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${uidSeq++}`;
}

export class GameEngine {
  public readonly roomCode: string;
  public readonly settings: RoomSettings;
  public phase: TurnPhase = 'setup_char_ali';
  public roundNumber = 1;
  public players: InternalPlayer[] = [];
  public currentTurnIndex = 0;
  public drawPile: GameCardInstance[] = [];
  public discardPile: GameCardInstance[] = [];
  public recentPlayed: PlayedCardDisplay[] = [];
  public logs: TableEvent[] = [];
  public pendingPrompt: PendingPrompt | null = null;
  public actionDeadlineAt: number | null = null;
  public actionDurationMs: number | null = null;
  private waitingDetail: string | null = null;
  public winner: GameView['winner'] = undefined;
  public lastJudgeDisplay: GameView['lastJudgeDisplay'] = undefined;
  public destroyed = false;

  // Per-viewer temporary peek info (e.g. 吹泡泡)
  private peekMap = new Map<string, PeekedCardInfo[]>();

  // Disconnect grace timers (15s grace so quick refresh never triggers AI takeover)
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // Coroutine resolvers
  private promptResolver: ((res: RespondPromptAction) => void) | null = null;
  private promptTimer: ReturnType<typeof setTimeout> | null = null;

  private playActionResolver:
    | ((
        res:
          | { kind: 'play'; action: PlayCardAction }
          | { kind: 'skill'; action: ActivateSkillAction }
          | { kind: 'end' }
      ) => void)
    | null = null;
  private playTimer: ReturnType<typeof setTimeout> | null = null;

  private charSelectResolvers = new Map<string, (charId: string) => void>();

  private readonly onStateChange: () => void;
  private readonly ai: AiAdapter;
  public readonly fastTestMode: boolean;

  constructor(
    roomCode: string,
    seats: RoomSeat[],
    settings: RoomSettings,
    ai: AiAdapter,
    onStateChange: () => void,
    fastTestMode = false
  ) {
    this.roomCode = roomCode;
    this.settings = { ...settings };
    this.ai = ai;
    this.onStateChange = onStateChange;
    this.fastTestMode = fastTestMode;

    // Assign shuffled roles
    const roles = shuffle(getRolesForPlayerCount(seats.length, settings.doubleSealVariant));
    this.players = seats.map((s, idx) => {
      const role = roles[idx];
      return {
        playerId: s.playerId,
        seatIndex: idx,
        name: s.name,
        isAi: s.isAi,
        aiTakeover: false,
        connected: s.connected,
        alive: true,
        role,
        roleRevealed: role === 'role_ali',
        character: null,
        characterRevealed: false,
        charCandidates: [],
        hasPickedChar: false,
        hp: 4,
        maxHp: 4,
        hand: [],
        equipment: { weapon: null, armor: null, horse_plus: null, horse_minus: null },
        judgeZone: [],
        shaUsedThisTurn: 0,
        usedSkillsThisTurn: new Set<string>(),
        dying: false,
        rendedCountThisTurn: 0,
        rendedHealedThisTurn: false,
      };
    });

    // Ali always starts first
    this.currentTurnIndex = Math.max(
      0,
      this.players.findIndex((p) => p.role === 'role_ali')
    );

    // Shuffle 108-card deck
    this.drawPile = shuffle(FULL_GAME_DECK.map((c) => ({ ...c })));
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.promptTimer) clearTimeout(this.promptTimer);
    if (this.playTimer) clearTimeout(this.playTimer);
    for (const t of this.disconnectTimers.values()) clearTimeout(t);
    this.disconnectTimers.clear();
    if (this.promptResolver) {
      const r = this.promptResolver;
      this.promptResolver = null;
      r({ promptId: this.pendingPrompt?.id ?? '', accept: false });
    }
    if (this.playActionResolver) {
      const r = this.playActionResolver;
      this.playActionResolver = null;
      r({ kind: 'end' });
    }
    for (const [pid, res] of this.charSelectResolvers.entries()) {
      const p = this.getPlayer(pid);
      res(p?.charCandidates[0]?.id ?? CHARACTERS[0].id);
    }
    this.charSelectResolvers.clear();
  }

  public getPlayer(playerId: string): InternalPlayer | undefined {
    return this.players.find((p) => p.playerId === playerId);
  }

  public getAlivePlayers(): InternalPlayer[] {
    return this.players.filter((p) => p.alive);
  }

  /** Counter-clockwise order starting from startPlayerId (inclusive) */
  public getTurnOrderFrom(startPlayerId: string): InternalPlayer[] {
    const startIdx = this.players.findIndex((p) => p.playerId === startPlayerId);
    if (startIdx === -1) return this.getAlivePlayers();
    const res: InternalPlayer[] = [];
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[(startIdx + i) % this.players.length];
      if (p.alive) res.push(p);
    }
    return res;
  }

  public getNextAlivePlayer(fromId: string): InternalPlayer | undefined {
    const order = this.getTurnOrderFrom(fromId);
    return order.length > 1 ? order[1] : undefined;
  }

  public setConnection(playerId: string, connected: boolean): void {
    const p = this.getPlayer(playerId);
    if (!p || p.isAi) return;
    p.connected = connected;

    const existingTimer = this.disconnectTimers.get(playerId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.disconnectTimers.delete(playerId);
    }

    if (connected) {
      // Human returned! Automatically cancel AI takeover and hand back control!
      if (p.aiTakeover) {
        p.aiTakeover = false;
        this.addLog('system', `🎉 ${p.name} 已重返牌桌，自动取消 AI 托管，恢复真人操作！`, {
          actorId: p.playerId,
        });
      }
      this.emitUpdate();
    } else {
      // Grace period (15s) before auto AI takeover so a normal page refresh never loses control
      this.emitUpdate();
      if (!p.aiTakeover && !this.destroyed && !this.winner) {
        const t = setTimeout(() => {
          this.disconnectTimers.delete(playerId);
          if (!this.destroyed && !this.winner && !p.connected && !p.aiTakeover) {
            this.setAiTakeover(playerId, true, '断线超时');
          }
        }, 15000);
        this.disconnectTimers.set(playerId, t);
      }
    }
  }

  public setAiTakeover(playerId: string, enabled: boolean, reason?: string): void {
    const p = this.getPlayer(playerId);
    if (!p || p.isAi || this.destroyed || this.winner) return;
    if (p.aiTakeover === enabled) return;

    p.aiTakeover = enabled;
    if (enabled) {
      this.addLog(
        'system',
        `🤖 ${p.name}${reason ? `（${reason}）` : ''}已切换为 AI 自动托管！回来后可随时恢复操控。`,
        { actorId: p.playerId }
      );
      this.emitUpdate();
      this.kickAiIfWaitingFor(p);
    } else {
      this.addLog('system', `🎮 ${p.name} 已取消 AI 托管，恢复真人操作！`, {
        actorId: p.playerId,
      });
      this.emitUpdate();
    }
  }

  private isBotControlled(p: InternalPlayer): boolean {
    return p.isAi || p.aiTakeover;
  }

  /** If engine is currently waiting on this player (char pick / play phase / prompt), immediately wake AI */
  private kickAiIfWaitingFor(p: InternalPlayer): void {
    if (!this.isBotControlled(p) || this.destroyed || this.winner) return;

    // 1. Waiting on character selection
    if (this.charSelectResolvers.has(p.playerId)) {
      void (async () => {
        await this.delay(600);
        if (!this.charSelectResolvers.has(p.playerId) || !this.isBotControlled(p)) return;
        const picked = await this.ai.pickCharacter(this, p.playerId, p.charCandidates);
        this.submitCharacterPick(p.playerId, picked);
      })();
      return;
    }

    // 2. Waiting on pending prompt
    if (this.pendingPrompt && this.pendingPrompt.targetPlayerId === p.playerId && this.promptResolver) {
      const prompt = this.pendingPrompt;
      const resolverRef = this.promptResolver;
      void (async () => {
        await this.delay(900);
        if (this.promptResolver !== resolverRef || !this.isBotControlled(p)) return;
        const aiResp = await this.ai.decidePrompt(this, prompt);
        this.submitPromptResponse(p.playerId, aiResp);
      })();
      return;
    }

    // 3. Waiting on play phase action
    const actor = this.players[this.currentTurnIndex];
    if (this.phase === 'play' && actor?.playerId === p.playerId && this.playActionResolver) {
      const resolverRef = this.playActionResolver;
      void (async () => {
        await this.delay(1000);
        if (this.playActionResolver !== resolverRef || !this.isBotControlled(p)) return;
        const decision = await this.ai.decidePlayAction(this, p.playerId);
        if (this.playActionResolver === resolverRef && this.isBotControlled(p)) {
          if (this.playTimer) {
            clearTimeout(this.playTimer);
            this.playTimer = null;
          }
          this.playActionResolver = null;
          this.actionDeadlineAt = null;
          this.actionDurationMs = null;
          resolverRef(decision);
        }
      })();
    }
  }

  public addLog(
    kind: TableEvent['kind'],
    text: string,
    extra?: Partial<Pick<TableEvent, 'actorId' | 'targetId' | 'card' | 'amount'>>
  ): void {
    const evt: TableEvent = {
      id: nextId('evt'),
      timestamp: Date.now(),
      round: this.roundNumber,
      kind,
      text,
      ...extra,
    };
    this.logs.push(evt);
    if (this.logs.length > 3000) {
      this.logs = this.logs.slice(-2500);
    }
    // Persist match transcript to disk (skip during fast unit tests)
    if (!this.fastTestMode) {
      try {
        const logDir = path.resolve(process.cwd(), 'logs');
        fs.mkdirSync(logDir, { recursive: true });
        const ts = new Date(evt.timestamp).toLocaleTimeString('zh-CN', { hour12: false });
        fs.appendFile(
          path.join(logDir, `game_${this.roomCode}.log`),
          `[${ts}] [${kind}] ${text}\n`,
          () => {}
        );
      } catch {
        // Ignore non-fatal file log errors
      }
    }
  }

  private recordPlayedCard(
    actor: InternalPlayer,
    card: GameCardInstance,
    target?: InternalPlayer,
    label?: string
  ): void {
    this.recentPlayed.push({
      id: nextId('play'),
      card,
      actorId: actor.playerId,
      actorName: actor.name,
      targetId: target?.playerId,
      targetName: target?.name,
      label,
      timestamp: Date.now(),
    });
    if (this.recentPlayed.length > 6) {
      this.recentPlayed = this.recentPlayed.slice(-6);
    }
  }

  private emitUpdate(): void {
    if (!this.destroyed) {
      this.onStateChange();
    }
  }

  private async delay(ms: number): Promise<void> {
    if (this.fastTestMode || this.destroyed) return;
    const mult =
      this.settings.aiSpeed === 'fast'
        ? 0.65
        : this.settings.aiSpeed === 'relaxed'
        ? 1.85
        : 1.15;
    await new Promise((resolve) => setTimeout(resolve, Math.round(ms * mult)));
  }

  // ==================== START & MAIN LOOP ====================

  public async start(): Promise<void> {
    try {
      const ali = this.players[this.currentTurnIndex];
      this.addLog('reveal', `身份分发完毕！${ali.name} 亮出身份「阿狸」，率先挑选武将。`, {
        actorId: ali.playerId,
      });

      // Phase 1: Ali selects from 5 characters
      this.phase = 'setup_char_ali';
      const charPool = shuffle([...CHARACTERS]);
      ali.charCandidates = charPool.splice(0, 5);
      this.actionDurationMs = 60000;
      this.actionDeadlineAt = Date.now() + 60000;
      this.emitUpdate();

      const aliCharId = await this.waitForCharacterPick(ali);
      if (this.destroyed) return;
      const aliChar = ali.charCandidates.find((c) => c.id === aliCharId) ?? ali.charCandidates[0];
      ali.character = aliChar;
      ali.characterRevealed = true;
      ali.hasPickedChar = true;
      // Return unchosen 4 back to pool & reshuffle
      const unchosenAli = ali.charCandidates.filter((c) => c.id !== aliChar.id);
      ali.charCandidates = [];
      const remainingPool = shuffle([...charPool, ...unchosenAli]);

      this.addLog('reveal', `阿狸（${ali.name}）选择了武将「${aliChar.name}」！`, {
        actorId: ali.playerId,
      });

      // Phase 2: Other players simultaneously secret-pick from 3 characters
      this.phase = 'setup_char_others';
      const others = this.players.filter((p) => p.playerId !== ali.playerId);
      for (const p of others) {
        p.charCandidates = remainingPool.splice(0, 3);
      }
      this.actionDurationMs = 60000;
      this.actionDeadlineAt = Date.now() + 60000;
      this.emitUpdate();

      await Promise.all(
        others.map(async (p) => {
          const cid = await this.waitForCharacterPick(p);
          if (this.destroyed) return;
          const chosen = p.charCandidates.find((c) => c.id === cid) ?? p.charCandidates[0];
          p.character = chosen;
          p.hasPickedChar = true;
          this.emitUpdate();
        })
      );
      this.actionDeadlineAt = null;
      this.actionDurationMs = null;
      if (this.destroyed) return;

      // Reveal all characters simultaneously & assign HP cards
      const aliBonusHp = this.players.length >= 5 ? 1 : 0;
      for (const p of this.players) {
        p.characterRevealed = true;
        p.charCandidates = [];
        const baseHp = p.character?.maxHp ?? 4;
        p.maxHp = baseHp + (p.role === 'role_ali' ? aliBonusHp : 0);
        p.hp = p.maxHp;
      }
      this.addLog(
        'reveal',
        `全员亮将完成！${aliBonusHp > 0 ? '（5人及以上局，阿狸体力上限 +1）' : '（4人及以下局，阿狸无额外血量加成）'}`
      );
      this.emitUpdate();
      await this.delay(900);

      // Deal 4 starting hand cards to each player
      for (const p of this.players) {
        const cards = this.drawFromDeck(4);
        p.hand.push(...cards);
      }
      this.addLog('draw', '已向每位玩家分发 4 张起始手牌，阿狸大聚会正式开始！');
      this.emitUpdate();
      await this.delay(700);

      // Main Turn Loop
      let safetyTurns = 0;
      const maxTurns = this.fastTestMode ? 350 : 9999;

      while (!this.destroyed && !this.winner && safetyTurns < maxTurns) {
        safetyTurns++;
        const actor = this.players[this.currentTurnIndex];
        if (actor && actor.alive) {
          await this.runTurn(actor);
        }
        if (this.destroyed || this.winner) break;

        // Advance counter-clockwise to next alive player
        const prevIdx = this.currentTurnIndex;
        let nextIdx = (this.currentTurnIndex + 1) % this.players.length;
        while (!this.players[nextIdx].alive && nextIdx !== this.currentTurnIndex) {
          nextIdx = (nextIdx + 1) % this.players.length;
        }
        if (nextIdx <= prevIdx) {
          this.roundNumber++;
        }
        this.currentTurnIndex = nextIdx;
      }

      if (!this.winner && safetyTurns >= maxTurns) {
        // Safety fallback in fast test simulation
        const alive = this.getAlivePlayers();
        this.winner = {
          faction: 'ali_dream',
          title: '平局 / 回合上限',
          description: '对局达到模拟回合上限。',
          winnerIds: alive.map((p) => p.playerId),
        };
        this.phase = 'game_over';
        this.emitUpdate();
      }
    } catch (err) {
      console.error('[GameEngine] Fatal error:', err);
    }
  }

  private waitForCharacterPick(player: InternalPlayer): Promise<string> {
    return new Promise((resolve) => {
      if (this.destroyed) {
        resolve(player.charCandidates[0]?.id ?? CHARACTERS[0].id);
        return;
      }
      this.charSelectResolvers.set(player.playerId, resolve);

      if (this.isBotControlled(player)) {
        (async () => {
          await this.delay(900 + Math.random() * 600);
          if (!this.charSelectResolvers.has(player.playerId) || !this.isBotControlled(player)) return;
          const picked = await this.ai.pickCharacter(this, player.playerId, player.charCandidates);
          this.submitCharacterPick(player.playerId, picked);
        })();
      } else {
        // 60s safety auto-pick
        const timer = setTimeout(() => {
          if (this.charSelectResolvers.has(player.playerId)) {
            this.submitCharacterPick(player.playerId, player.charCandidates[0]?.id ?? '');
          }
        }, 60000);
        const orig = resolve;
        this.charSelectResolvers.set(player.playerId, (cid) => {
          clearTimeout(timer);
          orig(cid);
        });
      }
    });
  }

  public submitCharacterPick(playerId: string, charId: string): boolean {
    const resolver = this.charSelectResolvers.get(playerId);
    const player = this.getPlayer(playerId);
    if (!resolver || !player) return false;
    const valid = player.charCandidates.some((c) => c.id === charId);
    const finalId = valid ? charId : player.charCandidates[0]?.id ?? CHARACTERS[0].id;
    this.charSelectResolvers.delete(playerId);
    resolver(finalId);
    return true;
  }

  // ==================== TURN SIX PHASES ====================

  private async runTurn(actor: InternalPlayer): Promise<void> {
    actor.shaUsedThisTurn = 0;
    actor.usedSkillsThisTurn.clear();
    actor.rendedCountThisTurn = 0;
    actor.rendedHealedThisTurn = false;

    this.addLog('system', `━━ 第 ${this.roundNumber} 轮 · ${actor.name}（${actor.character?.name}）的回合 ━━`, {
      actorId: actor.playerId,
    });

    // 1. Start Phase (预言之龙 观星)
    this.phase = 'start';
    this.emitUpdate();
    if (actor.character?.id === 'char_yuyanzhilong' && actor.alive) {
      await this.triggerGuanxing(actor);
    }
    if (this.checkEnd()) return;

    // 2. Judge Phase (LIFO)
    this.phase = 'judge';
    this.emitUpdate();
    let skipPlayPhase = false;
    while (actor.alive && actor.judgeZone.length > 0 && !this.checkEnd()) {
      // LIFO: last placed is judged first
      const entry = actor.judgeZone.pop()!;
      this.emitUpdate();

      const nullified = await this.askMofaChain(
        entry.card,
        actor,
        `${actor.name} 判定区的「${entry.asType === 'skill_nvshen' ? '女神' : '时光旅行'}」`
      );
      if (this.checkEnd()) return;

      if (nullified) {
        if (entry.asType === 'skill_shiguanglvxing') {
          // Nullified lightning passes to next alive player without judging
          this.passLightningToNext(actor, entry);
        } else {
          this.discardCards([entry.card]);
        }
        continue;
      }

      const judgeCard = await this.performJudge(
        actor,
        entry.asType === 'skill_nvshen' ? '女神（红桃免跳过）' : '时光旅行（黑桃2~9受3伤）'
      );
      if (this.checkEnd()) return;

      if (entry.asType === 'skill_nvshen') {
        const passed = judgeCard.suit === 'heart';
        this.lastJudgeDisplay = {
          playerId: actor.playerId,
          playerName: actor.name,
          reason: '女神',
          card: judgeCard,
          success: passed,
          timestamp: Date.now(),
        };
        if (!passed) {
          skipPlayPhase = true;
          this.addLog('judge', `${actor.name}「女神」判定为 ${judgeCard.suitSymbol}${judgeCard.rank}（非红桃），跳过出牌阶段！`, {
            actorId: actor.playerId,
            card: judgeCard,
          });
        } else {
          this.addLog('judge', `${actor.name}「女神」判定为 ${judgeCard.suitSymbol}${judgeCard.rank}（红桃），安然无恙！`, {
            actorId: actor.playerId,
            card: judgeCard,
          });
        }
        this.discardCards([entry.card]);
      } else {
        const hitRanks = new Set(['2', '3', '4', '5', '6', '7', '8', '9']);
        const boom = judgeCard.suit === 'spade' && hitRanks.has(judgeCard.rank);
        this.lastJudgeDisplay = {
          playerId: actor.playerId,
          playerName: actor.name,
          reason: '时光旅行',
          card: judgeCard,
          success: !boom,
          timestamp: Date.now(),
        };
        if (boom) {
          this.addLog('judge', `⚡ ${actor.name}「时光旅行」判定为 ${judgeCard.suitSymbol}${judgeCard.rank}！受到 3 点雷电伤害！`, {
            actorId: actor.playerId,
            card: judgeCard,
          });
          this.discardCards([entry.card]);
          await this.dealDamage(null, actor, 3, entry.card);
        } else {
          this.addLog('judge', `${actor.name}「时光旅行」判定为 ${judgeCard.suitSymbol}${judgeCard.rank}，平安移至下家！`, {
            actorId: actor.playerId,
            card: judgeCard,
          });
          this.passLightningToNext(actor, entry);
        }
      }
      this.emitUpdate();
      await this.delay(950);
    }
    if (!actor.alive || this.checkEnd()) return;

    // 3. Draw Phase
    this.phase = 'draw';
    this.emitUpdate();
    let skippedNormalDraw = false;
    if (actor.character?.id === 'char_gudanzhan') {
      const validTargets = this.getAlivePlayers().filter(
        (p) => p.playerId !== actor.playerId && p.hand.length > 0
      );
      if (validTargets.length > 0) {
        const res = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_gudanzhan_targets',
          targetPlayerId: actor.playerId,
          message: '发动【孤单站】放弃摸牌，从至多 2 名其他角色处各抽 1 张手牌？',
          optional: true,
          availableTargetIds: validTargets.map((p) => p.playerId),
        });
        if (res.accept && res.targetIds && res.targetIds.length > 0) {
          skippedNormalDraw = true;
          const uniqueTargets = [...new Set(res.targetIds)].slice(0, 2);
          for (const tid of uniqueTargets) {
            const victim = this.getPlayer(tid);
            if (victim && victim.alive && victim.hand.length > 0) {
              const idx = Math.floor(Math.random() * victim.hand.length);
              const stolen = victim.hand.splice(idx, 1)[0];
              actor.hand.push(stolen);
              await this.onLoseLastHandCard(victim);
            }
          }
          this.addLog(
            'skill',
            `${actor.name} 发动【孤单站】从 ${uniqueTargets.map((id) => this.getPlayer(id)?.name).join('、')} 手中各抽取了 1 张牌！`,
            { actorId: actor.playerId }
          );
        }
      }
    }

    if (!skippedNormalDraw) {
      let drawCount = 2;
      if (actor.character?.id === 'char_yutian' || actor.character?.id === 'char_huiyi') {
        drawCount = 3;
        this.addLog('skill', `${actor.name} 发动【${actor.character.name}】，摸牌阶段摸 3 张牌！`, {
          actorId: actor.playerId,
        });
      }
      const drawn = this.drawFromDeck(drawCount);
      actor.hand.push(...drawn);
      this.addLog('draw', `${actor.name} 摸了 ${drawn.length} 张牌。`, {
        actorId: actor.playerId,
        amount: drawn.length,
      });
    }
    this.emitUpdate();
    await this.delay(850);

    // 4. Play Phase
    if (!skipPlayPhase && actor.alive && !this.checkEnd()) {
      this.phase = 'play';
      this.emitUpdate();
      let safetyPlayOps = 0;
      while (actor.alive && !this.checkEnd() && safetyPlayOps < 40) {
        safetyPlayOps++;
        const op = await this.waitForPlayAction(actor);
        if (this.checkEnd() || !actor.alive) break;
        if (op.kind === 'end') break;
        if (op.kind === 'play') {
          await this.executePlayCard(actor, op.action);
        } else if (op.kind === 'skill') {
          await this.executeActiveSkill(actor, op.action);
        }
        this.emitUpdate();
        // Give human players breathing room to read AI's played card & narrator!
        if (this.isBotControlled(actor)) {
          await this.delay(850);
        }
      }
    }
    if (!actor.alive || this.checkEnd()) return;

    // 5. Discard Phase
    this.phase = 'discard';
    const skipDiscard = actor.character?.id === 'char_qidai' && actor.shaUsedThisTurn > 0;
    if (skipDiscard) {
      this.addLog('skill', `${actor.name} 发动【期待】（本回合使用过杀），跳过弃牌阶段！`, {
        actorId: actor.playerId,
      });
    } else {
      const limit = Math.max(0, actor.hp + (actor.character?.id === 'char_yangwang' ? 2 : 0));
      const excess = actor.hand.length - limit;
      if (excess > 0) {
        this.emitUpdate();
        const res = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_discard',
          targetPlayerId: actor.playerId,
          message: `手牌超出上限（上限 ${limit} 张），请选择弃置 ${excess} 张手牌`,
          requiredCount: excess,
          optional: false,
        });
        const toDiscardIds = (res.cardIds ?? []).filter((id) =>
          actor.hand.some((c) => c.id === id)
        );
        while (toDiscardIds.length < excess) {
          const fallback = actor.hand.find((c) => !toDiscardIds.includes(c.id));
          if (!fallback) break;
          toDiscardIds.push(fallback.id);
        }
        const dropped: GameCardInstance[] = [];
        for (const id of toDiscardIds.slice(0, excess)) {
          const c = this.removeHandCard(actor, id);
          if (c) dropped.push(c);
        }
        if (dropped.length > 0) {
          this.discardCards(dropped);
          this.addLog('discard', `${actor.name} 弃置了 ${dropped.length} 张手牌。`, {
            actorId: actor.playerId,
            amount: dropped.length,
          });
          await this.onLoseLastHandCard(actor);
        }
      }
    }
    if (!actor.alive || this.checkEnd()) return;

    // 6. End Phase (指纹 闭月)
    this.phase = 'end';
    if (actor.character?.id === 'char_zhiwen') {
      const drawn = this.drawFromDeck(1);
      actor.hand.push(...drawn);
      this.addLog('skill', `${actor.name} 发动【指纹】，回合结束时摸了 1 张牌！`, {
        actorId: actor.playerId,
        amount: 1,
      });
    }
    this.emitUpdate();
    await this.delay(700);
  }

  private passLightningToNext(from: InternalPlayer, entry: JudgeCardEntry): void {
    const order = this.getTurnOrderFrom(from.playerId);
    for (let i = 1; i < order.length; i++) {
      const cand = order[i];
      if (!cand.judgeZone.some((j) => j.asType === 'skill_shiguanglvxing')) {
        cand.judgeZone.push(entry);
        return;
      }
    }
    // If everyone else already has lightning, put back on current player
    if (from.alive && !from.judgeZone.some((j) => j.asType === 'skill_shiguanglvxing')) {
      from.judgeZone.push(entry);
    } else {
      this.discardCards([entry.card]);
    }
  }

  // ==================== PLAY PHASE ACTIONS ====================

  private waitForPlayAction(
    actor: InternalPlayer
  ): Promise<
    | { kind: 'play'; action: PlayCardAction }
    | { kind: 'skill'; action: ActivateSkillAction }
    | { kind: 'end' }
  > {
    return new Promise((resolve) => {
      if (this.destroyed || !actor.alive || this.winner) {
        resolve({ kind: 'end' });
        return;
      }
      this.playActionResolver = resolve;

      if (this.isBotControlled(actor)) {
        this.actionDeadlineAt = null;
        this.actionDurationMs = null;
        this.emitUpdate();
        (async () => {
          await this.delay(1450 + Math.random() * 650);
          if (this.playActionResolver !== resolve || !this.isBotControlled(actor)) return;
          const decision = await this.ai.decidePlayAction(this, actor.playerId);
          if (this.playActionResolver === resolve && this.isBotControlled(actor)) {
            this.playActionResolver = null;
            resolve(decision);
          }
        })();
      } else {
        // 60s human play timer (even if refreshing browser, keeps seat alive!)
        const playLimitMs = 60000;
        this.actionDurationMs = playLimitMs;
        this.actionDeadlineAt = Date.now() + playLimitMs;
        this.emitUpdate();
        this.playTimer = setTimeout(() => {
          if (this.playActionResolver === resolve) {
            this.playActionResolver = null;
            this.actionDeadlineAt = null;
            this.actionDurationMs = null;
            this.addLog('system', `${actor.name} 出牌超时，自动结束出牌阶段。`);
            resolve({ kind: 'end' });
          }
        }, playLimitMs);
      }
    });
  }

  public submitPlayCard(playerId: string, action: PlayCardAction): boolean {
    const actor = this.players[this.currentTurnIndex];
    if (!actor || actor.playerId !== playerId || this.phase !== 'play' || !this.playActionResolver) {
      return false;
    }
    if (this.playTimer) {
      clearTimeout(this.playTimer);
      this.playTimer = null;
    }
    const r = this.playActionResolver;
    this.playActionResolver = null;
    this.actionDeadlineAt = null;
    this.actionDurationMs = null;
    r({ kind: 'play', action });
    return true;
  }

  public submitActivateSkill(playerId: string, action: ActivateSkillAction): boolean {
    const actor = this.players[this.currentTurnIndex];
    if (!actor || actor.playerId !== playerId || this.phase !== 'play' || !this.playActionResolver) {
      return false;
    }
    if (this.playTimer) {
      clearTimeout(this.playTimer);
      this.playTimer = null;
    }
    const r = this.playActionResolver;
    this.playActionResolver = null;
    this.actionDeadlineAt = null;
    this.actionDurationMs = null;
    r({ kind: 'skill', action });
    return true;
  }

  public submitEndPlayPhase(playerId: string): boolean {
    const actor = this.players[this.currentTurnIndex];
    if (!actor || actor.playerId !== playerId || this.phase !== 'play' || !this.playActionResolver) {
      return false;
    }
    if (this.playTimer) {
      clearTimeout(this.playTimer);
      this.playTimer = null;
    }
    const r = this.playActionResolver;
    this.playActionResolver = null;
    this.actionDeadlineAt = null;
    this.actionDurationMs = null;
    r({ kind: 'end' });
    return true;
  }

  // ==================== PROMPT INFRASTRUCTURE ====================

  public askPrompt(prompt: PendingPrompt): Promise<RespondPromptAction> {
    return new Promise((resolve) => {
      if (this.destroyed || this.winner) {
        resolve({ promptId: prompt.id, accept: false });
        return;
      }
      const target = this.getPlayer(prompt.targetPlayerId);
      if (!target || !target.alive) {
        resolve({ promptId: prompt.id, accept: false });
        return;
      }

      const timeoutMs = prompt.optional ? 25000 : 35000;
      prompt.timeoutAt = Date.now() + timeoutMs;
      this.pendingPrompt = prompt;
      this.promptResolver = resolve;
      if (!target.isAi && target.connected) {
        this.actionDeadlineAt = prompt.timeoutAt;
        this.actionDurationMs = timeoutMs;
      }
      this.emitUpdate();

      if (this.isBotControlled(target)) {
        (async () => {
          await this.delay(1150 + Math.random() * 550);
          if (this.promptResolver !== resolve || !this.isBotControlled(target)) return;
          const aiResp = await this.ai.decidePrompt(this, prompt);
          this.submitPromptResponse(target.playerId, aiResp);
        })();
      } else {
        this.promptTimer = setTimeout(() => {
          if (this.promptResolver === resolve) {
            this.submitPromptResponse(target.playerId, {
              promptId: prompt.id,
              accept: false,
            });
          }
        }, timeoutMs);
      }
    });
  }

  public submitPromptResponse(playerId: string, response: RespondPromptAction): boolean {
    if (!this.pendingPrompt || !this.promptResolver) return false;
    if (this.pendingPrompt.targetPlayerId !== playerId) return false;
    if (response.promptId && response.promptId !== this.pendingPrompt.id) return false;

    // Validate card-response prompts when player clicks accept so invalid selection never silently fails as decline!
    if (response.accept) {
      const p = this.getPlayer(playerId);
      if (p) {
        if (this.pendingPrompt.type === 'respond_shan' && !this.extractValidShanFromResponse(p, response)) {
          return false;
        }
        if (
          (this.pendingPrompt.type === 'respond_sha' || this.pendingPrompt.type === 'choose_liwu_sha') &&
          this.extractValidShaFromResponse(p, response).length === 0
        ) {
          return false;
        }
        if (this.pendingPrompt.type === 'respond_mofa' && !this.extractValidMofaFromResponse(p, response)) {
          return false;
        }
        if (this.pendingPrompt.type === 'respond_qiu') {
          const cid = response.cardIds?.[0];
          if (!cid || !p.hand.some((c) => c.id === cid && c.designId === 'basic_qiu')) {
            return false;
          }
        }
        if (this.pendingPrompt.type === 'choose_weapon_effect' && this.pendingPrompt.weaponName === '金斧头') {
          const unique = [...new Set(response.cardIds ?? [])].filter(
            (id) => id !== p.equipment.weapon?.id && Boolean(this.findCardOnPlayer(p, id))
          );
          if (unique.length < 2) return false;
        }
      }
    }

    if (this.promptTimer) {
      clearTimeout(this.promptTimer);
      this.promptTimer = null;
    }
    const resolver = this.promptResolver;
    this.promptResolver = null;
    this.pendingPrompt = null;
    this.actionDeadlineAt = null;
    this.actionDurationMs = null;
    this.emitUpdate();
    resolver(response);
    return true;
  }

  // ==================== EXECUTE PLAY CARD ====================

  private canUseUnlimitedSha(actor: InternalPlayer): boolean {
    return (
      actor.equipment.weapon?.designId === 'equip_chunjie' ||
      actor.character?.id === 'char_xiangcai' ||
      actor.character?.id === 'char_zhongta'
    );
  }

  private async executePlayCard(actor: InternalPlayer, action: PlayCardAction): Promise<void> {
    const cards: GameCardInstance[] = [];
    for (const cid of action.cardIds) {
      const fromHand = actor.hand.find((c) => c.id === cid);
      if (fromHand) {
        cards.push(fromHand);
        continue;
      }
      // Allow equipment card conversion for 仰望/飞翔/旋转木马/曙光
      const eq = Object.values(actor.equipment).find((e) => e && e.id === cid);
      if (eq) cards.push(eq);
    }
    if (cards.length === 0) return;

    const primary = cards[0];
    const effectiveDesign = action.asDesignId || primary.designId;

    // Validate special conversions
    if (effectiveDesign === 'basic_sha' && action.skillId === 'char_mojing') {
      // 魔镜: simultaneously use 2 杀 ignoring distance, requires 2 闪
      if (
        actor.character?.id !== 'char_mojing' ||
        cards.length !== 2 ||
        !cards.every((c) => c.designId === 'basic_sha')
      ) {
        return;
      }
      if (!this.canUseUnlimitedSha(actor) && actor.shaUsedThisTurn >= 1) return;
      const target = this.getPlayer(action.targetIds?.[0] ?? '');
      if (!target || !target.alive || target.playerId === actor.playerId) return;
      if (target.character?.id === 'char_yuyanzhilong' && target.hand.length === 0) return;

      for (const c of cards) this.removeCardFromPlayer(actor, c.id);
      actor.shaUsedThisTurn++;
      this.recordPlayedCard(actor, cards[0], target, '魔镜双杀');
      this.addLog('skill', `${actor.name} 发动【魔镜】同时打出两张「杀」无视距离攻击 ${target.name}（需 2 张闪）！`, {
        actorId: actor.playerId,
        targetId: target.playerId,
        card: cards[0],
      });
      await this.onLoseLastHandCard(actor);
      await this.resolveSingleShaHit(actor, target, cards, true);
      this.discardCards(cards);
      return;
    }

    // 1. Equipment cards (unless being converted as virtual trick/sha)
    if (primary.type === 'equipment' && !action.asDesignId) {
      const slot = primary.subtype as EquipSlot;
      this.removeHandCard(actor, primary.id);
      const oldEquip = actor.equipment[slot];
      actor.equipment[slot] = primary;
      this.recordPlayedCard(actor, primary, actor, '装备');
      this.addLog('equip', `${actor.name} 装备了「${primary.name}」`, {
        actorId: actor.playerId,
        card: primary,
      });
      if (oldEquip) {
        this.discardCards([oldEquip]);
        await this.onLoseEquip(actor);
      }
      await this.onLoseLastHandCard(actor);
      return;
    }

    // 2. Basic: 球！ (heal self)
    if (effectiveDesign === 'basic_qiu') {
      if (actor.hp >= actor.maxHp) return;
      this.removeCardFromPlayer(actor, primary.id);
      this.recordPlayedCard(actor, primary, actor);
      this.discardCards([primary]);
      actor.hp = Math.min(actor.maxHp, actor.hp + 1);
      this.addLog('heal', `${actor.name} 使用「球！」回复了 1 点体力（${actor.hp}/${actor.maxHp}）。`, {
        actorId: actor.playerId,
        card: primary,
        amount: 1,
      });
      await this.onLoseLastHandCard(actor);
      return;
    }

    // 3. Basic: 杀 (including 摩天轮/阳光/相伴/芬芳的原野/旋转木马/曙光)
    if (effectiveDesign === 'basic_sha') {
      if (!this.canUseUnlimitedSha(actor) && actor.shaUsedThisTurn >= 1) return;

      // Validate conversion legality
      if (action.asDesignId === 'basic_sha' && primary.designId !== 'basic_sha') {
        const isMotianlun =
          actor.equipment.weapon?.designId === 'equip_motianlun' &&
          cards.length === 2 &&
          cards.every((c) => actor.hand.some((h) => h.id === c.id));
        const isYangguang =
          actor.character?.id === 'char_yangguang' && primary.designId === 'basic_shan';
        const isRedSha =
          (actor.character?.id === 'char_xiangban' ||
            actor.character?.id === 'char_xuanzhuanmuma' ||
            actor.character?.id === 'char_shuguang') &&
          primary.color === 'red';
        const isBlackSha =
          actor.character?.id === 'char_fenfangdeyuanye' && primary.color === 'black';
        if (!isMotianlun && !isYangguang && !isRedSha && !isBlackSha) return;
      }

      const isLastHandSha =
        actor.equipment.weapon?.designId === 'equip_lansefengche' &&
        actor.hand.length === cards.length &&
        cards.every((c) => actor.hand.some((h) => h.id === c.id));
      const maxTargets = isLastHandSha ? 3 : 1;

      const rawTargetIds = [...new Set(action.targetIds ?? [])].slice(0, maxTargets);
      const targets = rawTargetIds
        .map((id) => this.getPlayer(id))
        .filter(
          (t): t is InternalPlayer =>
            Boolean(t) &&
            t!.alive &&
            t!.playerId !== actor.playerId &&
            inAttackRange(this.players, actor.playerId, t!.playerId) &&
            !(t!.character?.id === 'char_yuyanzhilong' && t!.hand.length === 0)
        );
      if (targets.length === 0) return;

      // Remove used cards
      let lostEquip = false;
      for (const c of cards) {
        const res = this.removeCardFromPlayer(actor, c.id);
        if (res === 'equip') lostEquip = true;
      }
      actor.shaUsedThisTurn++;

      let label: string | undefined;
      let narration = `${actor.name} 对 ${targets.map((t) => t.name).join('、')} 打出「${cards[0].suitSymbol}${cards[0].rank} 杀」！`;
      if (action.asDesignId && primary.designId !== 'basic_sha') {
        if (actor.equipment.weapon?.designId === 'equip_motianlun' && cards.length === 2) {
          label = '摩天轮·两牌当【杀】';
          narration = `${actor.name} 发动武器【摩天轮】，将「${cards[0].suitSymbol}${cards[0].rank} ${cards[0].name} + ${cards[1].suitSymbol}${cards[1].rank} ${cards[1].name}」合当作【杀】打向 ${targets.map((t) => t.name).join('、')}！`;
        } else {
          const skName = actor.character?.name ?? '技能';
          label = `${skName}·当【杀】`;
          narration = `${actor.name}（${skName}）发动技能，将「${primary.suitSymbol}${primary.rank} ${primary.name}」当作【杀】打向 ${targets.map((t) => t.name).join('、')}！`;
        }
      } else if (isLastHandSha && targets.length > 1) {
        label = '蓝色风车·多目标【杀】';
        narration = `${actor.name} 触发武器【蓝色风车】（最后手牌），一张「杀」同时指定 ${targets.map((t) => t.name).join('、')}！`;
      }
      this.recordPlayedCard(actor, cards[0], targets[0], label);
      this.addLog('play_card', narration, {
        actorId: actor.playerId,
        targetId: targets[0].playerId,
        card: cards[0],
      });
      if (lostEquip) await this.onLoseEquip(actor);
      await this.onLoseLastHandCard(actor);

      // Resolve sequentially for each target
      let cardsClaimed = false;
      for (const t of targets) {
        if (!actor.alive || this.checkEnd()) break;
        if (!t.alive) continue;
        const claimed = await this.resolveSingleShaHit(actor, t, cards, false);
        if (claimed) cardsClaimed = true;
      }
      if (!cardsClaimed) {
        this.discardCards(cards);
      }
      return;
    }

    // 4. Delayed Tricks: 女神 & 时光旅行
    if (effectiveDesign === 'skill_nvshen') {
      if (
        action.asDesignId === 'skill_nvshen' &&
        primary.designId !== 'skill_nvshen' &&
        !(actor.character?.id === 'char_feixiang' && primary.suit === 'diamond')
      ) {
        return;
      }
      const target = this.getPlayer(action.targetIds?.[0] ?? '');
      if (
        !target ||
        !target.alive ||
        target.playerId === actor.playerId ||
        target.character?.id === 'char_mengxiangdechibang' ||
        target.character?.id === 'char_aishangni' ||
        target.judgeZone.some((j) => j.asType === 'skill_nvshen')
      ) {
        return;
      }
      const zone = this.removeCardFromPlayer(actor, primary.id);
      target.judgeZone.push({
        card: primary,
        asType: 'skill_nvshen',
        sourcePlayerId: actor.playerId,
      });
      const isConvertNvshen = primary.designId !== 'skill_nvshen';
      this.recordPlayedCard(actor, primary, target, isConvertNvshen ? '飞翔·方块当【女神】' : '延时·女神');
      this.addLog(
        'play_card',
        isConvertNvshen
          ? `${actor.name}（飞翔）将方块牌「${primary.suitSymbol}${primary.rank} ${primary.name}」当作【女神】横置于 ${target.name} 判定区！`
          : `${actor.name} 将「${primary.suitSymbol}${primary.rank} 女神」横置于 ${target.name} 的判定区。`,
        {
          actorId: actor.playerId,
          targetId: target.playerId,
          card: primary,
        }
      );
      if (zone === 'equip') await this.onLoseEquip(actor);
      await this.onLoseLastHandCard(actor);
      return;
    }

    if (effectiveDesign === 'skill_shiguanglvxing') {
      if (actor.judgeZone.some((j) => j.asType === 'skill_shiguanglvxing')) return;
      this.removeCardFromPlayer(actor, primary.id);
      actor.judgeZone.push({
        card: primary,
        asType: 'skill_shiguanglvxing',
        sourcePlayerId: actor.playerId,
      });
      this.recordPlayedCard(actor, primary, actor);
      this.addLog('play_card', `${actor.name} 将「时光旅行」横置于自己判定区！`, {
        actorId: actor.playerId,
        card: primary,
      });
      await this.onLoseLastHandCard(actor);
      return;
    }

    // 5. Immediate Skill / Trick Cards
    await this.executeTrickCard(actor, primary, effectiveDesign, action.targetIds ?? []);
  }

  private async executeTrickCard(
    actor: InternalPlayer,
    card: GameCardInstance,
    effectiveDesign: string,
    targetIds: string[]
  ): Promise<void> {
    // 仰望: black card as 圣诞快乐
    if (
      effectiveDesign === 'skill_shengdankuaile' &&
      card.designId !== 'skill_shengdankuaile' &&
      !(actor.character?.id === 'char_yangwang' && card.color === 'black')
    ) {
      return;
    }

    // Validate targets before consuming card
    if (effectiveDesign === 'skill_beiwo') {
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card, actor);
      this.discardCards([card]);
      this.addLog('play_card', `${actor.name} 使用「被窝」。`, { actorId: actor.playerId, card });
      await this.onLoseLastHandCard(actor);
      const nullified = await this.askMofaChain(card, actor, `${actor.name} 的「被窝」`);
      if (!nullified && actor.alive) {
        const drawn = this.drawFromDeck(2);
        actor.hand.push(...drawn);
        this.addLog('draw', `${actor.name} 通过「被窝」摸了 2 张牌！`, { actorId: actor.playerId, amount: 2 });
      }
      return;
    }

    if (effectiveDesign === 'skill_shengdankuaile' || effectiveDesign === 'skill_lansemengxiang') {
      const target = this.getPlayer(targetIds[0] ?? '');
      if (!target || !target.alive || target.playerId === actor.playerId) return;
      const isSteal = effectiveDesign === 'skill_lansemengxiang';
      if (isSteal) {
        if (calcDistance(this.players, actor.playerId, target.playerId) > 1) return;
        if (target.character?.id === 'char_aishangni') return;
      }
      if (!this.hasAnyCard(target)) return;

      const zone = this.removeCardFromPlayer(actor, card.id);
      const cardLabel = isSteal ? '蓝色梦想' : '圣诞快乐';
      const isConvertShengdan = card.designId !== effectiveDesign;
      this.recordPlayedCard(
        actor,
        card,
        target,
        isConvertShengdan ? '仰望·黑牌当【圣诞快乐】' : cardLabel
      );
      this.discardCards([card]);
      this.addLog(
        'play_card',
        isConvertShengdan
          ? `${actor.name}（仰望）将黑色牌「${card.suitSymbol}${card.rank} ${card.name}」当作【圣诞快乐】对 ${target.name} 使用！`
          : `${actor.name} 对 ${target.name} 使用「${card.suitSymbol}${card.rank} ${cardLabel}」！`,
        {
          actorId: actor.playerId,
          targetId: target.playerId,
          card,
        }
      );
      if (zone === 'equip') await this.onLoseEquip(actor);
      await this.onLoseLastHandCard(actor);

      const nullified = await this.askMofaChain(card, target, `对 ${target.name} 的「${cardLabel}」`);
      if (!nullified && actor.alive && target.alive && this.hasAnyCard(target)) {
        await this.pickAndTakeOrDiscardCard(actor, target, isSteal ? 'steal' : 'discard', true);
      }
      return;
    }

    if (effectiveDesign === 'skill_libairi') {
      const target = this.getPlayer(targetIds[0] ?? '');
      if (!target || !target.alive || target.playerId === actor.playerId) return;
      if (target.character?.id === 'char_yuyanzhilong' && target.hand.length === 0) return;
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card, target);
      this.discardCards([card]);
      this.addLog('play_card', `${actor.name} 对 ${target.name} 使用「礼拜日」（决斗）！`, {
        actorId: actor.playerId,
        targetId: target.playerId,
        card,
      });
      await this.onLoseLastHandCard(actor);

      const nullified = await this.askMofaChain(card, target, `对 ${target.name} 的「礼拜日」`);
      if (!nullified && actor.alive && target.alive) {
        await this.resolveDuel(actor, target, card);
      }
      return;
    }

    if (effectiveDesign === 'skill_mimi') {
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card);
      this.discardCards([card]);
      this.addLog('play_card', `${actor.name} 使用「秘密」（全员出杀）！`, { actorId: actor.playerId, card });
      await this.onLoseLastHandCard(actor);

      const order = this.getTurnOrderFrom(actor.playerId).slice(1);
      for (const target of order) {
        if (!target.alive || this.checkEnd()) continue;
        const nullified = await this.askMofaChain(card, target, `对 ${target.name} 的「秘密」`);
        if (nullified || !target.alive || this.checkEnd()) continue;
        const played = await this.askPlayShaResponse(target, `响应「秘密」：请打出一张「杀」，否则受 1 点伤害`);
        if (!played) {
          await this.dealDamage(actor, target, 1, card);
        }
      }
      return;
    }

    if (effectiveDesign === 'skill_haopai' && this.settings.haopaiAsWanjian) {
      // Classic 万箭齐发 mode!
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card, undefined, '万箭齐发');
      this.discardCards([card]);
      this.addLog('play_card', `${actor.name} 使用「好牌（万箭齐发）」（除你外全员出闪）！`, {
        actorId: actor.playerId,
        card,
      });
      await this.onLoseLastHandCard(actor);

      const order = this.getTurnOrderFrom(actor.playerId).slice(1);
      for (const target of order) {
        if (!target.alive || this.checkEnd()) continue;
        const nullified = await this.askMofaChain(card, target, `对 ${target.name} 的「好牌（万箭齐发）」`);
        if (nullified || !target.alive || this.checkEnd()) continue;
        const dodged = await this.askDodgeResponse(target, 1, false, `响应「好牌（万箭齐发）」：请打出一张「闪！」，否则受 1 点伤害`);
        if (!dodged) {
          await this.dealDamage(actor, target, 1, card);
        }
      }
      return;
    }

    if (effectiveDesign === 'skill_jiatingjucan' || effectiveDesign === 'skill_haopai') {
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card);
      this.discardCards([card]);
      this.addLog('play_card', `${actor.name} 使用「${card.name}」（全体回复 1 点体力）！`, {
        actorId: actor.playerId,
        card,
      });
      await this.onLoseLastHandCard(actor);

      const order = this.getTurnOrderFrom(actor.playerId);
      for (const target of order) {
        if (!target.alive || target.hp >= target.maxHp || this.checkEnd()) continue;
        const nullified = await this.askMofaChain(card, target, `对 ${target.name} 的「${card.name}」`);
        if (!nullified && target.alive && target.hp < target.maxHp) {
          target.hp = Math.min(target.maxHp, target.hp + 1);
          this.addLog('heal', `${target.name} 回复了 1 点体力（${target.hp}/${target.maxHp}）。`, {
            actorId: target.playerId,
            amount: 1,
          });
          this.emitUpdate();
        }
      }
      return;
    }

    if (effectiveDesign === 'skill_gongke') {
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card);
      this.discardCards([card]);
      const order = this.getTurnOrderFrom(actor.playerId);
      const revealed = this.drawFromDeck(order.length);
      this.addLog('play_card', `${actor.name} 使用「功课」（亮出 ${revealed.length} 张牌依次挑选）！`, {
        actorId: actor.playerId,
        card,
      });
      await this.onLoseLastHandCard(actor);

      const pool = [...revealed];
      const totalPickers = order.length;
      for (let i = 0; i < order.length; i++) {
        const target = order[i];
        if (!target.alive || pool.length === 0 || this.checkEnd()) continue;
        this.waitingDetail = `「功课」分牌中（第 ${i + 1}/${totalPickers} 位）：等待 ${target.name} 响应（剩余 ${pool.length} 张）`;
        const nullified = await this.askMofaChain(card, target, `对 ${target.name} 的「功课」`);
        if (nullified || !target.alive) continue;
        this.waitingDetail = `「功课」分牌中（第 ${i + 1}/${totalPickers} 位）：等待 ${target.name} 挑牌（剩余 ${pool.length} 张）`;
        const res = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_gongke',
          targetPlayerId: target.playerId,
          message: `「功课」（第 ${i + 1}/${totalPickers} 位）：请选择获得其中 1 张牌`,
          gongkeCards: [...pool],
          optional: false,
        });
        const idx = pool.findIndex((c) => c.id === res.selectedCardId);
        const chosen = pool.splice(idx >= 0 ? idx : 0, 1)[0];
        if (chosen) {
          target.hand.push(chosen);
          this.addLog('draw', `${target.name} 从「功课」中拿走了 ${chosen.name}（${chosen.suitSymbol}${chosen.rank}）。`, {
            actorId: target.playerId,
            card: chosen,
          });
        }
      }
      this.waitingDetail = null;
      if (pool.length > 0) this.discardCards(pool);
      if (actor.alive && !this.checkEnd()) {
        this.addLog('system', `✅ 「功课」全员拿牌完毕！轮到 ${actor.name} 继续出牌或结束回合。`, {
          actorId: actor.playerId,
        });
      }
      return;
    }

    if (effectiveDesign === 'skill_liwu') {
      const weaponHolder = this.getPlayer(targetIds[0] ?? '');
      const shaTarget = this.getPlayer(targetIds[1] ?? '');
      if (
        !weaponHolder ||
        !weaponHolder.alive ||
        weaponHolder.playerId === actor.playerId ||
        !weaponHolder.equipment.weapon ||
        !shaTarget ||
        !shaTarget.alive ||
        shaTarget.playerId === weaponHolder.playerId ||
        !inAttackRange(this.players, weaponHolder.playerId, shaTarget.playerId)
      ) {
        return;
      }
      this.removeCardFromPlayer(actor, card.id);
      this.recordPlayedCard(actor, card, weaponHolder);
      this.discardCards([card]);
      this.addLog(
        'play_card',
        `${actor.name} 对 ${weaponHolder.name} 使用「礼物」，指定其对 ${shaTarget.name} 使用「杀」！`,
        { actorId: actor.playerId, targetId: weaponHolder.playerId, card }
      );
      await this.onLoseLastHandCard(actor);

      const nullified = await this.askMofaChain(card, weaponHolder, `对 ${weaponHolder.name} 的「礼物」`);
      if (nullified || !weaponHolder.alive || !actor.alive) return;

      const shaRes = await this.askPrompt({
        id: nextId('prm'),
        type: 'choose_liwu_sha',
        targetPlayerId: weaponHolder.playerId,
        sourcePlayerId: actor.playerId,
        liwuTargetId: shaTarget.playerId,
        message: `「礼物」：请对 ${shaTarget.name} 使用一张「杀」，否则将武器交给 ${actor.name}`,
        optional: true,
      });

      const usedShaCards = this.extractValidShaFromResponse(weaponHolder, shaRes);
      if (shaRes.accept && usedShaCards.length > 0 && shaTarget.alive) {
        let lostEquip = false;
        for (const c of usedShaCards) {
          if (this.removeCardFromPlayer(weaponHolder, c.id) === 'equip') lostEquip = true;
        }
        this.recordPlayedCard(weaponHolder, usedShaCards[0], shaTarget, '借刀出杀');
        this.addLog('play_card', `${weaponHolder.name} 响应「礼物」，对 ${shaTarget.name} 使用了「杀」！`, {
          actorId: weaponHolder.playerId,
          targetId: shaTarget.playerId,
          card: usedShaCards[0],
        });
        if (lostEquip) await this.onLoseEquip(weaponHolder);
        await this.onLoseLastHandCard(weaponHolder);
        const claimed = await this.resolveSingleShaHit(weaponHolder, shaTarget, usedShaCards, false);
        if (!claimed) this.discardCards(usedShaCards);
      } else if (weaponHolder.equipment.weapon) {
        const w = weaponHolder.equipment.weapon;
        weaponHolder.equipment.weapon = null;
        actor.hand.push(w);
        this.addLog('equip', `${weaponHolder.name} 未出杀，将武器「${w.name}」交给了 ${actor.name}！`, {
          actorId: actor.playerId,
          targetId: weaponHolder.playerId,
          card: w,
        });
        await this.onLoseEquip(weaponHolder);
      }
      return;
    }
  }

  // ==================== SHA RESOLUTION ====================

  private async resolveSingleShaHit(
    attacker: InternalPlayer,
    initialTarget: InternalPlayer,
    shaCards: GameCardInstance[],
    forceDoubleShan: boolean
  ): Promise<boolean> {
    let target = initialTarget;
    const mainCard = shaCards[0];

    // 飞翔 (流离): redirect 杀 by discarding 1 card
    if (target.character?.id === 'char_feixiang' && this.hasAnyCard(target)) {
      const redirectTargets = this.getAlivePlayers().filter(
        (p) =>
          p.playerId !== target.playerId &&
          p.playerId !== attacker.playerId &&
          inAttackRange(this.players, target.playerId, p.playerId)
      );
      if (redirectTargets.length > 0) {
        const res = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_feixiang_redirect',
          targetPlayerId: target.playerId,
          sourcePlayerId: attacker.playerId,
          message: '发动【飞翔】弃置 1 张牌，将此「杀」转移给攻击范围内的另一名角色？',
          optional: true,
          availableTargetIds: redirectTargets.map((p) => p.playerId),
        });
        if (res.accept && res.cardIds?.[0] && res.targetIds?.[0]) {
          const newTarget = this.getPlayer(res.targetIds[0]);
          const dropCard = this.findCardOnPlayer(target, res.cardIds[0]);
          if (newTarget && newTarget.alive && dropCard) {
            const zone = this.removeCardFromPlayer(target, dropCard.id);
            this.discardCards([dropCard]);
            this.addLog('skill', `${target.name} 发动【飞翔】将「杀」转移给了 ${newTarget.name}！`, {
              actorId: target.playerId,
              targetId: newTarget.playerId,
            });
            if (zone === 'equip') await this.onLoseEquip(target);
            await this.onLoseLastHandCard(target);
            target = newTarget;
          }
        }
      }
    }

    // 打电话 (雌雄双股剑): attacker can let target choose discard 1 hand or attacker draw 1
    if (attacker.equipment.weapon?.designId === 'equip_dadianhua' && attacker.alive && target.alive) {
      const useRes = await this.askPrompt({
        id: nextId('prm'),
        type: 'choose_weapon_effect',
        targetPlayerId: attacker.playerId,
        weaponName: '打电话',
        message: `发动武器【打电话】令 ${target.name} 选择弃 1 张手牌或让你摸 1 张牌？`,
        optional: true,
      });
      if (useRes.accept) {
        const tChoice = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_dadianhua',
          targetPlayerId: target.playerId,
          sourcePlayerId: attacker.playerId,
          message: `${attacker.name} 发动【打电话】：请选择弃置 1 张手牌，或让对方摸 1 张牌`,
          optional: true,
        });
        if (tChoice.choice === 'discard' && tChoice.cardIds?.[0] && target.hand.some((c) => c.id === tChoice.cardIds![0])) {
          const c = this.removeHandCard(target, tChoice.cardIds[0]);
          if (c) {
            this.discardCards([c]);
            this.addLog('discard', `${target.name} 响应【打电话】弃置了 1 张手牌。`, { actorId: target.playerId });
            await this.onLoseLastHandCard(target);
          }
        } else {
          const drawn = this.drawFromDeck(1);
          attacker.hand.push(...drawn);
          this.addLog('draw', `${attacker.name} 通过【打电话】摸了 1 张牌。`, { actorId: attacker.playerId });
        }
      }
    }

    const ignoreArmor = attacker.equipment.weapon?.designId === 'equip_yuji';
    // Determine effective color of 杀 (if 摩天轮 used 2 cards of different color, it is colorless -> neither black nor red)
    const effectiveColor =
      shaCards.length === 1
        ? mainCard.color
        : shaCards.every((c) => c.color === shaCards[0].color)
        ? shaCards[0].color
        : null;

    // 种子 (仁王盾): black 杀 is nullified unless 雨季
    if (!ignoreArmor && target.equipment.armor?.designId === 'equip_zhongzi' && effectiveColor === 'black') {
      this.addLog('skill', `${target.name} 的防具【种子】生效，黑色的「杀」无效！`, {
        actorId: target.playerId,
      });
      return false;
    }

    // Required 闪 count: 2 if 驯龙记 or 魔镜
    const reqShan = forceDoubleShan || attacker.character?.id === 'char_xunlongji' ? 2 : 1;
    let dodged = await this.askDodgeResponse(
      target,
      reqShan,
      ignoreArmor,
      `${attacker.name} 对你使用了「杀」，请打出 ${reqShan} 张「闪！」抵消`
    );

    // If dodged, check 金斧头 (贯石斧) & 诗 (青龙偃月刀)
    if (dodged && attacker.alive && target.alive) {
      if (attacker.equipment.weapon?.designId === 'equip_jinfutou') {
        const availableCards = this.getAllHandAndEquipCards(attacker).filter(
          (c) => c.id !== attacker.equipment.weapon?.id
        );
        if (availableCards.length >= 2) {
          const axeRes = await this.askPrompt({
            id: nextId('prm'),
            type: 'choose_weapon_effect',
            targetPlayerId: attacker.playerId,
            weaponName: '金斧头',
            message: `「杀」被闪避！是否发动【金斧头】弃置 2 张牌强行造成伤害？`,
            requiredCount: 2,
            optional: true,
          });
          if (axeRes.accept && axeRes.cardIds && axeRes.cardIds.length === 2) {
            let lostEq = false;
            const dropped: GameCardInstance[] = [];
            for (const cid of axeRes.cardIds) {
              if (cid === attacker.equipment.weapon?.id) continue;
              const c = this.findCardOnPlayer(attacker, cid);
              if (c) {
                if (this.removeCardFromPlayer(attacker, cid) === 'equip') lostEq = true;
                dropped.push(c);
              }
            }
            if (dropped.length === 2) {
              this.discardCards(dropped);
              this.addLog('skill', `${attacker.name} 发动【金斧头】弃置 2 张牌，强行命中 ${target.name}！`, {
                actorId: attacker.playerId,
                targetId: target.playerId,
              });
              if (lostEq) await this.onLoseEquip(attacker);
              await this.onLoseLastHandCard(attacker);
              dodged = false;
            }
          }
        }
      }

      if (dodged && attacker.equipment.weapon?.designId === 'equip_shi') {
        // 诗 (青龙偃月刀): can use another 杀 on same target
        const hasMoreSha = this.canProduceSha(attacker);
        if (hasMoreSha) {
          const bladeRes = await this.askPrompt({
            id: nextId('prm'),
            type: 'respond_sha',
            targetPlayerId: attacker.playerId,
            message: `「杀」被闪避！是否发动【诗】立即对 ${target.name} 再使用一张「杀」？`,
            optional: true,
          });
          const followUp = this.extractValidShaFromResponse(attacker, bladeRes);
          if (bladeRes.accept && followUp.length > 0) {
            let lostEq = false;
            for (const c of followUp) {
              if (this.removeCardFromPlayer(attacker, c.id) === 'equip') lostEq = true;
            }
            this.recordPlayedCard(attacker, followUp[0], target, '诗·追杀');
            this.addLog('skill', `${attacker.name} 发动【诗】对 ${target.name} 追击一「杀」！`, {
              actorId: attacker.playerId,
              targetId: target.playerId,
              card: followUp[0],
            });
            if (lostEq) await this.onLoseEquip(attacker);
            await this.onLoseLastHandCard(attacker);
            const claimed2 = await this.resolveSingleShaHit(attacker, target, followUp, false);
            if (!claimed2) this.discardCards(followUp);
          }
        }
      }
    }

    if (dodged || !target.alive || this.checkEnd()) return false;

    // 狮子座 (寒冰剑): prevent damage and discard 2 cards from target
    if (
      attacker.equipment.weapon?.designId === 'equip_shizizuo' &&
      this.hasHandOrEquip(target)
    ) {
      const iceRes = await this.askPrompt({
        id: nextId('prm'),
        type: 'choose_weapon_effect',
        targetPlayerId: attacker.playerId,
        weaponName: '狮子座',
        message: `发动【狮子座】防止对 ${target.name} 的伤害，改为弃置其至多 2 张牌？`,
        optional: true,
      });
      if (iceRes.accept) {
        this.addLog('skill', `${attacker.name} 发动【狮子座】防止伤害，改为弃置 ${target.name} 的牌！`, {
          actorId: attacker.playerId,
          targetId: target.playerId,
        });
        for (let k = 0; k < 2; k++) {
          if (!target.alive || !this.hasHandOrEquip(target)) break;
          await this.pickAndTakeOrDiscardCard(attacker, target, 'discard', false);
        }
        return false;
      }
    }

    // Deal 1 damage!
    const claimed = await this.dealDamage(attacker, target, 1, mainCard, shaCards);

    // 寄出我的爱 (麒麟弓): discard target's +1/-1 horse after dealing damage
    if (
      attacker.alive &&
      target.alive &&
      attacker.equipment.weapon?.designId === 'equip_jichuwodeai' &&
      (target.equipment.horse_plus || target.equipment.horse_minus)
    ) {
      const bowRes = await this.askPrompt({
        id: nextId('prm'),
        type: 'choose_weapon_effect',
        targetPlayerId: attacker.playerId,
        weaponName: '寄出我的爱',
        message: `发动【寄出我的爱】弃置 ${target.name} 装备区的一件距离道具？`,
        optional: true,
      });
      if (bowRes.accept) {
        const slot: EquipSlot = target.equipment.horse_plus ? 'horse_plus' : 'horse_minus';
        const dropped = target.equipment[slot]!;
        target.equipment[slot] = null;
        this.discardCards([dropped]);
        this.addLog('skill', `${attacker.name} 发动【寄出我的爱】弃置了 ${target.name} 的「${dropped.name}」！`, {
          actorId: attacker.playerId,
          targetId: target.playerId,
          card: dropped,
        });
        await this.onLoseEquip(target);
      }
    }

    return claimed;
  }

  private async resolveDuel(
    attacker: InternalPlayer,
    target: InternalPlayer,
    duelCard: GameCardInstance
  ): Promise<void> {
    let currentResponder = target;
    let other = attacker;

    while (attacker.alive && target.alive && !this.checkEnd()) {
      const reqCount = other.character?.id === 'char_xunlongji' ? 2 : 1;
      let paid = 0;
      for (let i = 0; i < reqCount; i++) {
        const ok = await this.askPlayShaResponse(
          currentResponder,
          `「礼拜日」决斗：请打出第 ${i + 1}/${reqCount} 张「杀」，否则受 1 点伤害`
        );
        if (!ok) break;
        paid++;
      }
      if (paid < reqCount) {
        await this.dealDamage(other, currentResponder, 1, duelCard);
        return;
      }
      [currentResponder, other] = [other, currentResponder];
    }
  }

  // ==================== DODGE / SHA / MOFA RESPONSES ====================

  private async askDodgeResponse(
    target: InternalPlayer,
    requiredCount: number,
    ignoreArmor: boolean,
    message: string
  ): Promise<boolean> {
    let satisfied = 0;

    while (satisfied < requiredCount && target.alive && !this.checkEnd()) {
      // 1. 兔子星球 (八卦阵)
      if (!ignoreArmor && target.equipment.armor?.designId === 'equip_tuzixingqiu') {
        const baguaRes = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_tuzi_bagua',
          targetPlayerId: target.playerId,
          message: '是否发动防具【兔子星球】进行判定（红色视为打出闪）？',
          optional: true,
        });
        if (baguaRes.accept) {
          const jCard = await this.performJudge(target, '兔子星球（红=闪）');
          const ok = jCard.color === 'red';
          this.lastJudgeDisplay = {
            playerId: target.playerId,
            playerName: target.name,
            reason: '兔子星球',
            card: jCard,
            success: ok,
            timestamp: Date.now(),
          };
          if (ok) {
            satisfied++;
            this.addLog('judge', `${target.name}【兔子星球】判定为 ${jCard.suitSymbol}${jCard.rank}（红色），视为打出「闪！」`, {
              actorId: target.playerId,
              card: jCard,
            });
            await this.onPlayShanOutsideTurn(target);
            continue;
          } else {
            this.addLog('judge', `${target.name}【兔子星球】判定为 ${jCard.suitSymbol}${jCard.rank}（黑色），判定失败。`, {
              actorId: target.playerId,
              card: jCard,
            });
          }
        }
      }

      // 2. 方向 (锁定技：其他角色可以替你出[闪])
      if (target.character?.id === 'char_fangxiang') {
        let helped = false;
        for (const ally of this.getTurnOrderFrom(target.playerId).slice(1)) {
          if (!this.canProduceShan(ally)) continue;
          const helpRes = await this.askPrompt({
            id: nextId('prm'),
            type: 'respond_shan',
            targetPlayerId: ally.playerId,
            sourcePlayerId: target.playerId,
            message: `【方向】响应：是否替 ${target.name} 打出一张「闪！」？`,
            optional: true,
          });
          const shanCard = this.extractValidShanFromResponse(ally, helpRes);
          if (helpRes.accept && shanCard) {
            this.removeHandCard(ally, shanCard.id);
            this.recordPlayedCard(ally, shanCard, target, '替出闪');
            this.discardCards([shanCard]);
            this.addLog('skill', `${ally.name} 响应【方向】，替 ${target.name} 打出了一张「闪！」`, {
              actorId: ally.playerId,
              targetId: target.playerId,
              card: shanCard,
            });
            await this.onLoseLastHandCard(ally);
            await this.onPlayShanOutsideTurn(ally);
            satisfied++;
            helped = true;
            break;
          }
        }
        if (helped) continue;
      }

      // 3. Target's own 闪 (or 阳光 杀当闪 / 时钟 黑牌当闪)
      if (!this.canProduceShan(target)) return false;

      const res = await this.askPrompt({
        id: nextId('prm'),
        type: 'respond_shan',
        targetPlayerId: target.playerId,
        message: requiredCount > 1 ? `${message}（第 ${satisfied + 1}/${requiredCount} 张）` : message,
        optional: true,
      });
      const shanCard = this.extractValidShanFromResponse(target, res);
      if (!res.accept || !shanCard) return false;

      const isConvertShan = shanCard.designId !== 'basic_shan';
      const shanSkill = target.character?.name ?? '技能';
      this.removeHandCard(target, shanCard.id);
      this.recordPlayedCard(target, shanCard, target, isConvertShan ? `${shanSkill}·当【闪！】` : '闪避');
      this.discardCards([shanCard]);
      this.addLog(
        'play_card',
        isConvertShan
          ? `${target.name}（${shanSkill}）将「${shanCard.suitSymbol}${shanCard.rank} ${shanCard.name}」当作【闪！】抵消了攻击！`
          : `${target.name} 打出了「${shanCard.suitSymbol}${shanCard.rank} 闪！」抵消攻击！`,
        {
          actorId: target.playerId,
          card: shanCard,
        }
      );
      await this.onLoseLastHandCard(target);
      await this.onPlayShanOutsideTurn(target);
      satisfied++;
    }

    return satisfied >= requiredCount;
  }

  private async askPlayShaResponse(target: InternalPlayer, message: string): Promise<boolean> {
    if (!this.canProduceSha(target)) return false;
    const res = await this.askPrompt({
      id: nextId('prm'),
      type: 'respond_sha',
      targetPlayerId: target.playerId,
      message,
      optional: true,
    });
    const used = this.extractValidShaFromResponse(target, res);
    if (!res.accept || used.length === 0) return false;

    let lostEq = false;
    for (const c of used) {
      if (this.removeCardFromPlayer(target, c.id) === 'equip') lostEq = true;
    }
    const isConvertShaResp = used[0].designId !== 'basic_sha';
    const shaRespSkill =
      used.length === 2 ? '摩天轮' : target.character?.name ?? '技能';
    this.recordPlayedCard(
      target,
      used[0],
      target,
      isConvertShaResp ? `${shaRespSkill}·当【杀】` : '打出【杀】'
    );
    this.discardCards(used);
    this.addLog(
      'play_card',
      isConvertShaResp
        ? `${target.name} 发动【${shaRespSkill}】，将「${used.map((c) => `${c.suitSymbol}${c.rank} ${c.name}`).join(' + ')}」当作【杀】打出！`
        : `${target.name} 打出了「${used[0].suitSymbol}${used[0].rank} 杀」！`,
      {
        actorId: target.playerId,
        card: used[0],
      }
    );
    if (lostEq) await this.onLoseEquip(target);
    await this.onLoseLastHandCard(target);
    return true;
  }

  private async askMofaChain(
    trickCard: GameCardInstance,
    target: InternalPlayer,
    desc: string,
    depth = 0,
    skipPlayerId?: string
  ): Promise<boolean> {
    if (depth >= 6 || this.checkEnd()) return false;
    // Skip prompting the player who JUST played the top-most 魔法 (avoids awkward self-cancellation),
    // and skip prompting a player to cancel their own beneficial 被窝 draw.
    const autoSkipId =
      skipPlayerId ??
      (depth === 0 && trickCard.designId === 'skill_beiwo' ? target.playerId : undefined);
    const candidates = this.getTurnOrderFrom(this.players[this.currentTurnIndex].playerId).filter(
      (p) => this.canProduceMofa(p) && p.playerId !== autoSkipId
    );
    if (candidates.length === 0) return false;

    for (const p of candidates) {
      const res = await this.askPrompt({
        id: nextId('prm'),
        type: 'respond_mofa',
        targetPlayerId: p.playerId,
        sourcePlayerId: target.playerId,
        triggerCard: trickCard,
        triggerCardName: desc,
        message: `是否使用「魔法」抵消 ${desc}？`,
        optional: true,
      });
      const mofaCard = this.extractValidMofaFromResponse(p, res);
      if (res.accept && mofaCard) {
        const isConvertMofa = mofaCard.designId !== 'skill_mofa';
        const mofaSkill = p.character?.name ?? '技能';
        this.removeHandCard(p, mofaCard.id);
        this.recordPlayedCard(
          p,
          mofaCard,
          target,
          isConvertMofa ? `${mofaSkill}·当【魔法】` : '魔法抵消'
        );
        this.discardCards([mofaCard]);
        this.addLog(
          'play_card',
          isConvertMofa
            ? `✨ ${p.name}（${mofaSkill}）将「${mofaCard.suitSymbol}${mofaCard.rank} ${mofaCard.name}」当作【魔法】抵消了 ${desc}！`
            : `✨ ${p.name} 使用「${mofaCard.suitSymbol}${mofaCard.rank} 魔法」抵消了 ${desc}！`,
          {
            actorId: p.playerId,
            targetId: target.playerId,
            card: mofaCard,
          }
        );
        await this.onLoseLastHandCard(p);
        // Can another player's 魔法 counter this 魔法? (skip p themselves!)
        const countered = await this.askMofaChain(
          mofaCard,
          p,
          `${p.name} 的「魔法」`,
          depth + 1,
          p.playerId
        );
        return !countered;
      }
    }
    return false;
  }

  // ==================== JUDGE & RETRIAL ====================

  private async performJudge(target: InternalPlayer, reason: string): Promise<GameCardInstance> {
    let judgeCard = this.drawFromDeck(1)[0];
    this.addLog('judge', `${target.name} 翻开判定牌（${reason}）：${judgeCard.name}（${judgeCard.suitSymbol}${judgeCard.rank}）`, {
      actorId: target.playerId,
      card: judgeCard,
    });
    this.emitUpdate();

    // Ask 图书馆 (hand card) or 寄望 (hand or equip card) to modify judge
    const modifiers = this.getTurnOrderFrom(this.players[this.currentTurnIndex].playerId).filter(
      (p) =>
        (p.character?.id === 'char_tushuguan' && p.hand.length > 0) ||
        (p.character?.id === 'char_jiwang' && this.hasHandOrEquip(p))
    );

    for (const mod of modifiers) {
      const res = await this.askPrompt({
        id: nextId('prm'),
        type: 'choose_judge_modify',
        targetPlayerId: mod.playerId,
        judgeCard,
        judgeReason: `${target.name} 的 ${reason}`,
        message: `发动【${mod.character?.name}】打出 1 张${mod.character?.id === 'char_jiwang' ? '手牌或装备' : '手牌'}替换判定牌 ${judgeCard.suitSymbol}${judgeCard.rank}（${reason}）？`,
        optional: true,
      });
      if (res.accept && res.cardIds?.[0]) {
        const rep =
          mod.character?.id === 'char_jiwang'
            ? this.findCardOnPlayer(mod, res.cardIds[0])
            : mod.hand.find((c) => c.id === res.cardIds![0]);
        if (rep) {
          const zone = this.removeCardFromPlayer(mod, rep.id);
          this.discardCards([judgeCard]);
          judgeCard = rep;
          this.addLog(
            'skill',
            `🔮 ${mod.name} 发动【${mod.character?.name}】将判定牌改为 ${judgeCard.suitSymbol}${judgeCard.rank}！`,
            { actorId: mod.playerId, card: judgeCard }
          );
          if (zone === 'equip') await this.onLoseEquip(mod);
          await this.onLoseLastHandCard(mod);
        }
      }
    }

    // 转角 (天妒): immediately obtain your own judge card!
    if (target.alive && target.character?.id === 'char_zhuanjiao') {
      target.hand.push(judgeCard);
      this.addLog('skill', `${target.name} 发动【转角】，获得了判定牌 ${judgeCard.name}（${judgeCard.suitSymbol}${judgeCard.rank}）！`, {
        actorId: target.playerId,
        card: judgeCard,
      });
    } else {
      this.discardCards([judgeCard]);
    }
    return judgeCard;
  }

  // ==================== DAMAGE, DYING & DEATH ====================

  private async dealDamage(
    source: InternalPlayer | null,
    target: InternalPlayer,
    amount: number,
    card?: GameCardInstance,
    damageCards?: GameCardInstance[]
  ): Promise<boolean> {
    if (!target.alive || amount <= 0 || this.checkEnd()) return false;
    target.hp -= amount;
    this.addLog(
      'damage',
      `💥 ${target.name} 受到 ${source ? `${source.name} 造成的 ` : ''}${amount} 点伤害（当前体力 ${target.hp}/${target.maxHp}）！`,
      { actorId: source?.playerId, targetId: target.playerId, amount }
    );
    this.emitUpdate();
    await this.delay(850);

    if (target.hp <= 0) {
      await this.handleDying(target, source);
    }

    if (!target.alive || this.checkEnd()) return false;

    let claimedCards = false;
    // 香菜 (奸雄): obtain damaging card(s)
    if (target.character?.id === 'char_xiangcai') {
      const toTake = damageCards && damageCards.length > 0 ? damageCards : card ? [card] : [];
      if (toTake.length > 0) {
        // Remove from discardPile if already placed there
        for (const c of toTake) {
          const di = this.discardPile.findIndex((x) => x.id === c.id);
          if (di >= 0) this.discardPile.splice(di, 1);
          target.hand.push(c);
        }
        claimedCards = true;
        this.addLog('skill', `${target.name} 发动【香菜】获得了对其造成伤害的牌！`, {
          actorId: target.playerId,
        });
      }
    }

    // 勇士 (反馈): take 1 card from damage source
    if (
      target.character?.id === 'char_yongshi' &&
      source &&
      source.alive &&
      source.playerId !== target.playerId &&
      this.hasHandOrEquip(source)
    ) {
      await this.pickAndTakeOrDiscardCard(target, source, 'steal', false);
      this.addLog('skill', `${target.name} 发动【勇士】从 ${source.name} 处获得了 1 张牌！`, {
        actorId: target.playerId,
        targetId: source.playerId,
      });
    }

    // 等待 (遗计): per 1 damage draw 2 and distribute
    if (target.character?.id === 'char_dengdai' && target.alive) {
      for (let d = 0; d < amount; d++) {
        const two = this.drawFromDeck(2);
        const distRes = await this.askPrompt({
          id: nextId('prm'),
          type: 'choose_yiji_distribute',
          targetPlayerId: target.playerId,
          yijiCards: two,
          message: '发动【等待】：摸了 2 张牌，请分配给任意角色（默认归自己）',
          optional: true,
        });
        const assigned = new Set<string>();
        if (distRes.distribution) {
          for (const [pid, cids] of Object.entries(distRes.distribution)) {
            const rec = this.getPlayer(pid);
            if (!rec || !rec.alive) continue;
            for (const cid of cids) {
              const found = two.find((c) => c.id === cid && !assigned.has(c.id));
              if (found) {
                rec.hand.push(found);
                assigned.add(found.id);
              }
            }
          }
        }
        for (const c of two) {
          if (!assigned.has(c.id)) target.hand.push(c);
        }
        this.addLog('skill', `${target.name} 发动【等待】摸取并分配了 2 张牌！`, {
          actorId: target.playerId,
        });
      }
    }

    this.emitUpdate();
    return claimedCards;
  }

  private async handleDying(victim: InternalPlayer, killer: InternalPlayer | null): Promise<void> {
    victim.dying = true;
    this.addLog('damage', `🆘 ${victim.name} 进入濒死状态（体力 ${victim.hp}），向全场求「球！」！`, {
      targetId: victim.playerId,
    });
    this.emitUpdate();

    const order = this.getTurnOrderFrom(this.players[this.currentTurnIndex].playerId);
    let idx = 0;
    let rescueLoopGuard = 0;

    while (victim.hp <= 0 && rescueLoopGuard < 20 && !this.destroyed) {
      rescueLoopGuard++;
      let someoneSaved = false;
      for (let i = 0; i < order.length && victim.hp <= 0; i++) {
        const helper = order[(idx + i) % order.length];
        if (!helper.alive) continue;
        const hasQiu = helper.hand.some((c) => c.designId === 'basic_qiu');
        if (!hasQiu) continue;

        const res = await this.askPrompt({
          id: nextId('prm'),
          type: 'respond_qiu',
          targetPlayerId: helper.playerId,
          targetVictimId: victim.playerId,
          message: `${victim.name} 濒死（体力 ${victim.hp}），是否对其使用「球！」救援？`,
          optional: true,
        });
        const qiu = res.cardIds?.[0]
          ? helper.hand.find((c) => c.id === res.cardIds![0] && c.designId === 'basic_qiu')
          : undefined;
        if (res.accept && qiu) {
          this.removeHandCard(helper, qiu.id);
          this.recordPlayedCard(helper, qiu, victim, '救援');
          this.discardCards([qiu]);
          let healAmt = 1;
          // 遥望 (救援): extra +1 HP when rescued by another player!
          if (victim.character?.id === 'char_yaowang' && helper.playerId !== victim.playerId) {
            healAmt = 2;
          }
          victim.hp = Math.min(victim.maxHp, victim.hp + healAmt);
          this.addLog(
            'heal',
            `💖 ${helper.name} 对 ${victim.name} 使用「球！」回复 ${healAmt} 点体力（当前 ${victim.hp}/${victim.maxHp}）！`,
            { actorId: helper.playerId, targetId: victim.playerId, card: qiu, amount: healAmt }
          );
          await this.onLoseLastHandCard(helper);
          someoneSaved = true;
          idx = (idx + i) % order.length;
          break;
        }
      }
      if (!someoneSaved) break;
    }

    victim.dying = false;
    if (victim.hp > 0) {
      this.addLog('heal', `${victim.name} 脱离濒死状态！`, { actorId: victim.playerId });
      this.emitUpdate();
      return;
    }

    // Victim dies!
    victim.alive = false;
    victim.hp = 0;
    victim.roleRevealed = true;
    const allVictimCards: GameCardInstance[] = [
      ...victim.hand,
      ...(Object.values(victim.equipment).filter(Boolean) as GameCardInstance[]),
      ...victim.judgeZone.map((j) => j.card),
    ];
    victim.hand = [];
    victim.equipment = { weapon: null, armor: null, horse_plus: null, horse_minus: null };
    victim.judgeZone = [];
    this.discardCards(allVictimCards);

    const roleName = ROLES[victim.role].name;
    this.addLog('death', `💀 ${victim.name} 阵亡！亮出身份：【${roleName}】！`, {
      actorId: killer?.playerId,
      targetId: victim.playerId,
    });
    this.emitUpdate();

    // Check game end FIRST (per official rulebook page 8-9)
    if (this.checkVictory()) {
      return;
    }

    // Death rewards & penalties
    if (killer && killer.alive) {
      if (victim.role === 'role_wizard') {
        const reward = this.drawFromDeck(3);
        killer.hand.push(...reward);
        this.addLog('draw', `🎁 ${killer.name} 击杀了「巫师」，获得奖励摸 3 张牌！`, {
          actorId: killer.playerId,
          amount: 3,
        });
      } else if (victim.role === 'role_dream_city' && killer.role === 'role_ali') {
        const lostCards: GameCardInstance[] = [
          ...killer.hand,
          ...(Object.values(killer.equipment).filter(Boolean) as GameCardInstance[]),
        ];
        killer.hand = [];
        killer.equipment = { weapon: null, armor: null, horse_plus: null, horse_minus: null };
        this.discardCards(lostCards);
        this.addLog('discard', `⚠️ 阿狸（${killer.name}）误杀「梦之城」，弃置所有手牌与装备！`, {
          actorId: killer.playerId,
        });
      }
    }
    this.emitUpdate();
  }

  private checkVictory(): boolean {
    if (this.winner) return true;
    const alive = this.getAlivePlayers();
    const ali = this.players.find((p) => p.role === 'role_ali');
    const aliveWizards = alive.filter((p) => p.role === 'role_wizard');
    const aliveSeals = alive.filter((p) => p.role === 'role_seal');

    // 1. Ali died
    if (ali && !ali.alive) {
      if (alive.length === 1 && alive[0].role === 'role_seal') {
        this.winner = {
          faction: 'seal',
          title: '封印获胜！',
          description: `${alive[0].name} 运筹帷幄，成为最后的生还者！`,
          winnerIds: [alive[0].playerId],
        };
      } else {
        this.winner = {
          faction: 'wizard',
          title: '巫师阵营获胜！',
          description: '阿狸已倒下，巫师们占领了梦之城！',
          winnerIds: this.players.filter((p) => p.role === 'role_wizard').map((p) => p.playerId),
        };
      }
    } else if (aliveWizards.length === 0 && aliveSeals.length === 0) {
      // 2. All wizards and seals dead
      this.winner = {
        faction: 'ali_dream',
        title: '阿狸与梦之城获胜！',
        description: '所有巫师和封印已被消灭，三界重归和平！',
        winnerIds: this.players
          .filter((p) => p.role === 'role_ali' || p.role === 'role_dream_city')
          .map((p) => p.playerId),
      };
    }

    if (this.winner) {
      this.phase = 'game_over';
      for (const p of this.players) {
        p.roleRevealed = true;
      }
      this.addLog('reveal', `🏆 游戏结束：${this.winner.title} ${this.winner.description}`);
      this.emitUpdate();
      return true;
    }
    return false;
  }

  private checkEnd(): boolean {
    return this.destroyed || Boolean(this.winner) || this.checkVictory();
  }

  // ==================== ACTIVE CHARACTER SKILLS ====================

  private async executeActiveSkill(actor: InternalPlayer, action: ActivateSkillAction): Promise<void> {
    const sid = action.skillId;
    if (!actor.character || actor.character.id !== sid) return;

    // 1. 遗忘: discard 2 hand cards, target wounded player, both heal 1 HP (once/turn)
    if (sid === 'char_yiwang') {
      if (actor.usedSkillsThisTurn.has(sid)) return;
      const cids = [...new Set(action.cardIds ?? [])].slice(0, 2);
      if (cids.length !== 2 || !cids.every((id) => actor.hand.some((c) => c.id === id))) return;
      const target = this.getPlayer(action.targetIds?.[0] ?? '');
      if (!target || !target.alive || target.hp >= target.maxHp) return;

      const dropped = cids.map((id) => this.removeHandCard(actor, id)!).filter(Boolean);
      this.discardCards(dropped);
      actor.usedSkillsThisTurn.add(sid);
      target.hp = Math.min(target.maxHp, target.hp + 1);
      if (target.playerId !== actor.playerId && actor.hp < actor.maxHp) {
        actor.hp = Math.min(actor.maxHp, actor.hp + 1);
      }
      this.addLog('skill', `${actor.name} 发动【遗忘】弃 2 牌，与 ${target.name} 各回复 1 点体力！`, {
        actorId: actor.playerId,
        targetId: target.playerId,
      });
      await this.onLoseLastHandCard(actor);
      return;
    }

    // 2. 我相信 (离间): discard 1 card, pick 2 targets, target[0] duels target[1] (un-nullifiable, once/turn)
    if (sid === 'char_woxiangxin') {
      if (actor.usedSkillsThisTurn.has(sid)) return;
      const cid = action.cardIds?.[0];
      const drop = cid ? this.findCardOnPlayer(actor, cid) : undefined;
      const t1 = this.getPlayer(action.targetIds?.[0] ?? '');
      const t2 = this.getPlayer(action.targetIds?.[1] ?? '');
      if (!drop || !t1 || !t2 || !t1.alive || !t2.alive || t1.playerId === t2.playerId) return;
      // 预言之龙 空城：无手牌时不能成为[礼拜日]的目标
      if (t2.character?.id === 'char_yuyanzhilong' && t2.hand.length === 0) return;

      const zone = this.removeCardFromPlayer(actor, drop.id);
      this.discardCards([drop]);
      actor.usedSkillsThisTurn.add(sid);
      this.addLog('skill', `${actor.name} 发动【我相信】，令 ${t1.name} 对 ${t2.name} 发起不可抵消的「礼拜日」决斗！`, {
        actorId: actor.playerId,
        targetId: t2.playerId,
      });
      if (zone === 'equip') await this.onLoseEquip(actor);
      await this.onLoseLastHandCard(actor);
      await this.resolveDuel(t1, t2, drop);
      return;
    }

    // 3. 吹泡泡: peek 1 hand card of up to 2 targets (once/turn)
    if (sid === 'char_chuipaopao') {
      if (actor.usedSkillsThisTurn.has(sid)) return;
      const tids = [...new Set(action.targetIds ?? [])].slice(0, 2);
      const valid = tids
        .map((id) => this.getPlayer(id))
        .filter((p): p is InternalPlayer => Boolean(p) && p!.alive && p!.playerId !== actor.playerId && p!.hand.length > 0);
      if (valid.length === 0) return;

      actor.usedSkillsThisTurn.add(sid);
      const peeks: PeekedCardInfo[] = valid.map((p) => {
        const card = p.hand[Math.floor(Math.random() * p.hand.length)];
        return {
          targetPlayerId: p.playerId,
          targetName: p.name,
          card,
          expiresAt: Date.now() + 12000,
        };
      });
      this.peekMap.set(actor.playerId, peeks);
      this.addLog('peek', `${actor.name} 发动【吹泡泡】偷看了 ${valid.map((p) => p.name).join('、')} 各 1 张手牌！`, {
        actorId: actor.playerId,
      });
      return;
    }

    // 4. 雨天 (反间): target picks suit, takes 1 random card from actor; mismatch -> 1 dmg (once/turn)
    if (sid === 'char_yutian') {
      if (actor.usedSkillsThisTurn.has(sid) || actor.hand.length === 0) return;
      const target = this.getPlayer(action.targetIds?.[0] ?? '');
      if (!target || !target.alive || target.playerId === actor.playerId) return;

      actor.usedSkillsThisTurn.add(sid);
      const suitRes = await this.askPrompt({
        id: nextId('prm'),
        type: 'choose_yutian_suit',
        targetPlayerId: target.playerId,
        sourcePlayerId: actor.playerId,
        message: `${actor.name} 对你发动【雨天】：请猜测一种花色，若抽出的牌不吻合将受 1 点伤害！`,
        optional: false,
      });
      const guessed: Suit = suitRes.suit ?? 'heart';
      if (actor.hand.length === 0) return;
      const picked = actor.hand.splice(Math.floor(Math.random() * actor.hand.length), 1)[0];
      target.hand.push(picked);
      await this.onLoseLastHandCard(actor);
      const match = picked.suit === guessed;
      const suitZhMap: Record<Suit, string> = {
        spade: '♠黑桃',
        heart: '♥红桃',
        club: '♣梅花',
        diamond: '♦方块',
      };
      this.addLog(
        'skill',
        `${actor.name} 发动【雨天】：${target.name} 猜测 ${suitZhMap[guessed]}，抽到 ${picked.name}（${picked.suitSymbol}${picked.rank}）— ${match ? '猜中免伤！' : '猜错受 1 点伤害！'}`,
        { actorId: actor.playerId, targetId: target.playerId, card: picked }
      );
      if (!match) {
        await this.dealDamage(actor, target, 1, picked);
      }
      return;
    }

    // 5. 勇士 (苦肉): lose 1 HP, draw 2 cards (unlimited/turn)
    if (sid === 'char_yongshi') {
      actor.hp -= 1;
      this.addLog('skill', `${actor.name} 发动【勇士】失去 1 点体力（${actor.hp}/${actor.maxHp}），摸 2 张牌！`, {
        actorId: actor.playerId,
      });
      if (actor.hp <= 0) {
        await this.handleDying(actor, null);
      }
      if (actor.alive && !this.checkEnd()) {
        const drawn = this.drawFromDeck(2);
        actor.hand.push(...drawn);
      }
      return;
    }

    // 6. 方向 / 日光 (仁德): give hand cards to other players; >= 2 total heals 1 HP (max 1/turn)
    if (sid === 'char_fangxiang' || sid === 'char_riguang') {
      const target = this.getPlayer(action.targetIds?.[0] ?? '');
      const cids = [...new Set(action.cardIds ?? [])];
      if (!target || !target.alive || target.playerId === actor.playerId || cids.length === 0) return;
      const moved: GameCardInstance[] = [];
      for (const cid of cids) {
        const c = this.removeHandCard(actor, cid);
        if (c) moved.push(c);
      }
      if (moved.length === 0) return;
      target.hand.push(...moved);
      actor.rendedCountThisTurn += moved.length;
      this.addLog('skill', `${actor.name} 发动【${actor.character.name}】将 ${moved.length} 张手牌交给了 ${target.name}。`, {
        actorId: actor.playerId,
        targetId: target.playerId,
      });
      if (actor.rendedCountThisTurn >= 2 && !actor.rendedHealedThisTurn && actor.hp < actor.maxHp) {
        actor.rendedHealedThisTurn = true;
        actor.hp = Math.min(actor.maxHp, actor.hp + 1);
        this.addLog('heal', `${actor.name} 累计给出 ≥2 张牌，回复 1 点体力（${actor.hp}/${actor.maxHp}）！`, {
          actorId: actor.playerId,
          amount: 1,
        });
      }
      await this.onLoseLastHandCard(actor);
      return;
    }

    // 7. 遥望 (制衡): discard any number of hand/equip cards, draw equal (once/turn)
    if (sid === 'char_yaowang') {
      if (actor.usedSkillsThisTurn.has(sid)) return;
      const cids = [...new Set(action.cardIds ?? [])];
      if (cids.length === 0) return;
      const dropped: GameCardInstance[] = [];
      let lostEq = false;
      for (const cid of cids) {
        const c = this.findCardOnPlayer(actor, cid);
        if (c) {
          if (this.removeCardFromPlayer(actor, cid) === 'equip') lostEq = true;
          dropped.push(c);
        }
      }
      if (dropped.length === 0) return;
      this.discardCards(dropped);
      actor.usedSkillsThisTurn.add(sid);
      const drawn = this.drawFromDeck(dropped.length);
      actor.hand.push(...drawn);
      this.addLog('skill', `${actor.name} 发动【遥望】重铸了 ${dropped.length} 张牌！`, {
        actorId: actor.playerId,
        amount: dropped.length,
      });
      if (lostEq) await this.onLoseEquip(actor);
      return;
    }
  }

  private async triggerGuanxing(actor: InternalPlayer): Promise<void> {
    const x = Math.min(5, this.getAlivePlayers().length);
    const topCards = this.drawFromDeck(x);
    if (topCards.length === 0) return;
    const res = await this.askPrompt({
      id: nextId('prm'),
      type: 'choose_guanxing',
      targetPlayerId: actor.playerId,
      guanxingCards: topCards,
      message: `【预言之龙】观星：查看牌堆顶 ${topCards.length} 张牌，调整放回牌堆顶或牌堆底`,
      optional: true,
    });

    const byId = new Map(topCards.map((c) => [c.id, c]));
    const placed = new Set<string>();
    const topOut: GameCardInstance[] = [];
    const bottomOut: GameCardInstance[] = [];

    for (const id of res.topCardIds ?? []) {
      const c = byId.get(id);
      if (c && !placed.has(id)) {
        topOut.push(c);
        placed.add(id);
      }
    }
    for (const id of res.bottomCardIds ?? []) {
      const c = byId.get(id);
      if (c && !placed.has(id)) {
        bottomOut.push(c);
        placed.add(id);
      }
    }
    for (const c of topCards) {
      if (!placed.has(c.id)) topOut.push(c);
    }

    // Place topOut at top of drawPile (topOut[0] is next drawn) and bottomOut at bottom
    this.drawPile = [...topOut, ...this.drawPile, ...bottomOut];
    this.addLog(
      'skill',
      `${actor.name} 发动【预言之龙】观星：${topOut.length} 张置顶，${bottomOut.length} 张置底。`,
      { actorId: actor.playerId }
    );
  }

  // ==================== HELPERS & PASSIVE TRIGGERS ====================

  private async pickAndTakeOrDiscardCard(
    actor: InternalPlayer,
    victim: InternalPlayer,
    mode: 'steal' | 'discard',
    includeJudge: boolean
  ): Promise<void> {
    const res = await this.askPrompt({
      id: nextId('prm'),
      type: 'choose_target_card',
      targetPlayerId: actor.playerId,
      targetVictimId: victim.playerId,
      includeHand: victim.hand.length > 0,
      includeEquip: Object.values(victim.equipment).some(Boolean),
      includeJudge: includeJudge && victim.judgeZone.length > 0,
      message: `请选择${mode === 'steal' ? '获得' : '弃置'} ${victim.name} 的 1 张牌`,
      optional: false,
    });

    let picked: GameCardInstance | null = null;
    let lostEquip = false;

    const zone = res.selectedZone;
    if (zone === 'hand' && victim.hand.length > 0) {
      const idx = Math.floor(Math.random() * victim.hand.length);
      picked = victim.hand.splice(idx, 1)[0];
    } else if (
      (zone === 'weapon' || zone === 'armor' || zone === 'horse_plus' || zone === 'horse_minus') &&
      victim.equipment[zone]
    ) {
      picked = victim.equipment[zone];
      victim.equipment[zone] = null;
      lostEquip = true;
    } else if (zone === 'judge' && includeJudge && victim.judgeZone.length > 0) {
      const jIdx = Math.min(res.selectedIndex ?? 0, victim.judgeZone.length - 1);
      picked = victim.judgeZone.splice(Math.max(0, jIdx), 1)[0].card;
    }

    // Fallback if invalid zone selected
    if (!picked) {
      if (victim.hand.length > 0) {
        picked = victim.hand.splice(Math.floor(Math.random() * victim.hand.length), 1)[0];
      } else {
        for (const s of ['weapon', 'armor', 'horse_plus', 'horse_minus'] as EquipSlot[]) {
          if (victim.equipment[s]) {
            picked = victim.equipment[s];
            victim.equipment[s] = null;
            lostEquip = true;
            break;
          }
        }
        if (!picked && includeJudge && victim.judgeZone.length > 0) {
          picked = victim.judgeZone.pop()!.card;
        }
      }
    }

    if (!picked) return;

    if (mode === 'steal') {
      actor.hand.push(picked);
      this.addLog('draw', `${actor.name} 获得了 ${victim.name} 的 1 张牌。`, {
        actorId: actor.playerId,
        targetId: victim.playerId,
      });
    } else {
      this.discardCards([picked]);
      this.addLog('discard', `${actor.name} 弃置了 ${victim.name} 的「${picked.name}」。`, {
        actorId: actor.playerId,
        targetId: victim.playerId,
        card: picked,
      });
    }

    if (lostEquip) await this.onLoseEquip(victim);
    await this.onLoseLastHandCard(victim);
  }

  private async onLoseLastHandCard(player: InternalPlayer): Promise<void> {
    if (player.alive && player.character?.id === 'char_tongnian' && player.hand.length === 0) {
      const drawn = this.drawFromDeck(1);
      player.hand.push(...drawn);
      this.addLog('skill', `${player.name} 发动【童年】（连营），失去最后手牌摸 1 张牌！`, {
        actorId: player.playerId,
      });
    }
  }

  private async onLoseEquip(player: InternalPlayer): Promise<void> {
    if (player.alive && player.character?.id === 'char_shuguang') {
      const drawn = this.drawFromDeck(2);
      player.hand.push(...drawn);
      this.addLog('skill', `${player.name} 发动【曙光】（枭姬），失去装备摸 2 张牌！`, {
        actorId: player.playerId,
        amount: 2,
      });
    }
  }

  private async onPlayShanOutsideTurn(player: InternalPlayer): Promise<void> {
    const turnActor = this.players[this.currentTurnIndex];
    if (
      player.alive &&
      player.character?.id === 'char_yongzhe' &&
      turnActor?.playerId !== player.playerId
    ) {
      const drawn = this.drawFromDeck(1);
      player.hand.push(...drawn);
      this.addLog('skill', `${player.name} 发动【勇者】，回合外打出「闪！」摸 1 张牌！`, {
        actorId: player.playerId,
        amount: 1,
      });
    }
  }

  public canProduceShan(p: InternalPlayer): boolean {
    return p.hand.some(
      (c) =>
        c.designId === 'basic_shan' ||
        (p.character?.id === 'char_yangguang' && c.designId === 'basic_sha') ||
        (p.character?.id === 'char_shizhong' && c.color === 'black')
    );
  }

  public canProduceSha(p: InternalPlayer): boolean {
    if (p.equipment.weapon?.designId === 'equip_motianlun' && p.hand.length >= 2) return true;
    const allCards = this.getAllHandAndEquipCards(p);
    return allCards.some((c) => {
      const inHand = p.hand.some((h) => h.id === c.id);
      if (inHand && c.designId === 'basic_sha') return true;
      if (inHand && p.character?.id === 'char_yangguang' && c.designId === 'basic_shan') return true;
      if ((p.character?.id === 'char_xuanzhuanmuma' || p.character?.id === 'char_shuguang') && c.color === 'red')
        return true;
      return false;
    });
  }

  public canProduceMofa(p: InternalPlayer): boolean {
    return p.hand.some(
      (c) =>
        c.designId === 'skill_mofa' ||
        (p.character?.id === 'char_mengxiangdechibang' && c.suit === 'club') ||
        p.character?.id === 'char_xunlongji'
    );
  }

  private extractValidShanFromResponse(
    p: InternalPlayer,
    res: RespondPromptAction
  ): GameCardInstance | null {
    const cid = res.cardIds?.[0];
    if (!cid) return null;
    const c = p.hand.find((h) => h.id === cid);
    if (!c) return null;
    if (
      c.designId === 'basic_shan' ||
      (p.character?.id === 'char_yangguang' && c.designId === 'basic_sha') ||
      (p.character?.id === 'char_shizhong' && c.color === 'black')
    ) {
      return c;
    }
    return null;
  }

  private extractValidShaFromResponse(
    p: InternalPlayer,
    res: RespondPromptAction
  ): GameCardInstance[] {
    const cids = [...new Set(res.cardIds ?? [])];
    if (cids.length === 0) return [];
    // 摩天轮: 2 hand cards as 杀
    if (p.equipment.weapon?.designId === 'equip_motianlun' && cids.length === 2) {
      const hCards = cids.map((id) => p.hand.find((h) => h.id === id)).filter(Boolean) as GameCardInstance[];
      if (hCards.length === 2) return hCards;
    }
    const c = this.findCardOnPlayer(p, cids[0]);
    if (!c) return [];
    const inHand = p.hand.some((h) => h.id === c.id);
    if (
      (inHand && c.designId === 'basic_sha') ||
      (inHand && p.character?.id === 'char_yangguang' && c.designId === 'basic_shan') ||
      ((p.character?.id === 'char_xuanzhuanmuma' || p.character?.id === 'char_shuguang') && c.color === 'red')
    ) {
      return [c];
    }
    return [];
  }

  private extractValidMofaFromResponse(
    p: InternalPlayer,
    res: RespondPromptAction
  ): GameCardInstance | null {
    const cid = res.cardIds?.[0];
    if (!cid) return null;
    const c = p.hand.find((h) => h.id === cid);
    if (!c) return null;
    if (
      c.designId === 'skill_mofa' ||
      (p.character?.id === 'char_mengxiangdechibang' && c.suit === 'club') ||
      p.character?.id === 'char_xunlongji'
    ) {
      return c;
    }
    return null;
  }

  private drawFromDeck(count: number): GameCardInstance[] {
    const out: GameCardInstance[] = [];
    for (let i = 0; i < count; i++) {
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) break;
        this.drawPile = shuffle(this.discardPile);
        this.discardPile = [];
        this.addLog('system', '🔄 摸牌堆耗尽，已将弃牌堆重新洗混组成新牌堆！');
      }
      const c = this.drawPile.shift();
      if (c) out.push(c);
    }
    return out;
  }

  private discardCards(cards: GameCardInstance[]): void {
    for (const c of cards) {
      if (!this.discardPile.some((d) => d.id === c.id)) {
        this.discardPile.push(c);
      }
    }
  }

  private removeHandCard(p: InternalPlayer, cardId: string): GameCardInstance | null {
    const idx = p.hand.findIndex((c) => c.id === cardId);
    if (idx === -1) return null;
    return p.hand.splice(idx, 1)[0];
  }

  private removeCardFromPlayer(p: InternalPlayer, cardId: string): 'hand' | 'equip' | null {
    const hi = p.hand.findIndex((c) => c.id === cardId);
    if (hi >= 0) {
      p.hand.splice(hi, 1);
      return 'hand';
    }
    for (const s of ['weapon', 'armor', 'horse_plus', 'horse_minus'] as EquipSlot[]) {
      if (p.equipment[s]?.id === cardId) {
        p.equipment[s] = null;
        return 'equip';
      }
    }
    return null;
  }

  private findCardOnPlayer(p: InternalPlayer, cardId: string): GameCardInstance | undefined {
    const h = p.hand.find((c) => c.id === cardId);
    if (h) return h;
    for (const s of ['weapon', 'armor', 'horse_plus', 'horse_minus'] as EquipSlot[]) {
      if (p.equipment[s]?.id === cardId) return p.equipment[s]!;
    }
    return undefined;
  }

  private getAllHandAndEquipCards(p: InternalPlayer): GameCardInstance[] {
    return [
      ...p.hand,
      ...(Object.values(p.equipment).filter(Boolean) as GameCardInstance[]),
    ];
  }

  private hasHandOrEquip(p: InternalPlayer): boolean {
    return p.hand.length > 0 || Object.values(p.equipment).some(Boolean);
  }

  private hasAnyCard(p: InternalPlayer): boolean {
    return this.hasHandOrEquip(p) || p.judgeZone.length > 0;
  }

  // ==================== FOG-OF-WAR SANITIZED VIEW ====================

  public getViewFor(viewerId: string, spectatorCount = 0): GameView {
    const now = Date.now();
    const rawPeeks = this.peekMap.get(viewerId)?.filter((p) => p.expiresAt > now) ?? [];
    if (rawPeeks.length === 0) this.peekMap.delete(viewerId);
    const isSpectator = !this.players.some((p) => p.playerId === viewerId);

    const playersView: PlayerPublicView[] = this.players.map((p) => {
      const isSelf = p.playerId === viewerId;
      const showRole = isSelf || p.roleRevealed || this.phase === 'game_over';
      const showChar = isSelf || p.characterRevealed;
      return {
        playerId: p.playerId,
        seatIndex: p.seatIndex,
        name: p.name,
        isAi: p.isAi,
        aiTakeover: p.aiTakeover,
        connected: p.connected,
        alive: p.alive,
        role: showRole ? p.role : null,
        roleRevealed: p.roleRevealed,
        character: showChar ? p.character : null,
        characterRevealed: p.characterRevealed,
        hp: p.hp,
        maxHp: p.maxHp,
        handCount: p.hand.length,
        hand: isSelf ? p.hand : undefined,
        equipment: p.equipment,
        judgeZone: p.judgeZone,
        shaUsedThisTurn: p.shaUsedThisTurn,
        usedSkillsThisTurn: [...p.usedSkillsThisTurn],
        dying: p.dying,
        charCandidates: isSelf ? p.charCandidates : undefined,
        hasPickedChar: p.hasPickedChar,
      };
    });

    const promptForViewer =
      this.pendingPrompt && this.pendingPrompt.targetPlayerId === viewerId
        ? this.pendingPrompt
        : null;

    const waitingPlayer = this.pendingPrompt
      ? this.getPlayer(this.pendingPrompt.targetPlayerId)
      : null;

    return {
      roomCode: this.roomCode,
      settings: this.settings,
      phase: this.phase,
      roundNumber: this.roundNumber,
      currentTurnPlayerId: this.players[this.currentTurnIndex]?.playerId ?? '',
      viewerId,
      isSpectator,
      spectatorCount,
      drawPileCount: this.drawPile.length,
      discardPileCount: this.discardPile.length,
      topDiscardCard: this.discardPile[this.discardPile.length - 1] ?? null,
      recentPlayed: this.recentPlayed,
      players: playersView,
      prompt: promptForViewer,
      waitingForPlayerId: waitingPlayer?.playerId ?? null,
      waitingMessage:
        this.waitingDetail ?? (waitingPlayer ? `等待 ${waitingPlayer.name} 响应...` : null),
      actionDeadlineAt: this.actionDeadlineAt,
      actionDurationMs: this.actionDurationMs,
      logs: [...this.logs],
      peekedCards: rawPeeks.length > 0 ? rawPeeks : undefined,
      winner: this.winner,
      lastJudgeDisplay: this.lastJudgeDisplay,
    };
  }
}
