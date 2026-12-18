import assert from 'node:assert/strict';
import { CHARACTERS, FULL_GAME_DECK, RULEBOOK_PAGES, getRolesForPlayerCount } from '../shared/cards.js';
import type { RoomSeat, RoomSettings } from '../shared/types.js';
import { SmartAiPlayer } from '../server/aiPlayer.js';
import { GameEngine } from '../server/gameEngine.js';
import { RoomManager } from '../server/roomManager.js';

async function runSimulation(
  playerCount: number,
  haopaiAsWanjian: boolean,
  doubleSealVariant = false,
  aiDifficulty: 'easy' | 'normal' | 'hard' = 'normal'
) {
  const ai = new SmartAiPlayer();
  const seats: RoomSeat[] = Array.from({ length: playerCount }, (_, idx) => ({
    seatIndex: idx,
    playerId: `bot_${idx + 1}`,
    name: `测试玩家${idx + 1}`,
    isAi: true,
    isHost: idx === 0,
    connected: true,
    ready: true,
  }));
  const settings: RoomSettings = {
    maxPlayers: playerCount,
    doubleSealVariant,
    haopaiAsWanjian,
    aiSpeed: 'fast',
    aiDifficulty,
  };

  let stateUpdates = 0;
  const engine = new GameEngine(
    `TEST${playerCount}`,
    seats,
    settings,
    ai,
    () => {
      stateUpdates++;
    },
    true // fastTestMode
  );

  await engine.start();
  assert.ok(engine.winner, `Game with ${playerCount} players must finish with a winner`);
  assert.equal(engine.phase, 'game_over');

  // Verify fog-of-war view integrity
  const view = engine.getViewFor('bot_1');
  assert.equal(view.players.length, playerCount);
  assert.ok(stateUpdates > 10, 'Engine emitted state updates');

  // Verify full match logs are preserved (NOT truncated to 60!)
  assert.equal(view.logs.length, engine.logs.length, 'GameView must preserve full match logs for review');
  assert.ok(view.logs.every((l) => typeof l.round === 'number'), 'Every log event must carry its round number');

  // Verify total cards conserved (draw + discard + hands + equips + judges === 108)
  let totalCards = engine.drawPile.length + engine.discardPile.length;
  for (const p of engine.players) {
    totalCards += p.hand.length;
    totalCards += Object.values(p.equipment).filter(Boolean).length;
    totalCards += p.judgeZone.length;
  }
  assert.equal(totalCards, 108, `Card conservation failed! Got ${totalCards} instead of 108`);

  console.log(
    `  ✅ ${playerCount}人局 (好牌=${haopaiAsWanjian ? '万箭齐发' : '原版回血'}, 双封印=${doubleSealVariant}) -> 第 ${engine.roundNumber} 轮结束: ${engine.winner.title} [108张牌守恒校验通过]`
  );
}

async function main() {
  console.log('=== 《阿狸大聚会》权威规则引擎自动化测试 ===');

  // 1. Static manifest assertions
  assert.equal(FULL_GAME_DECK.length, 108, 'Deck must have 108 cards');
  assert.equal(CHARACTERS.length, 34, 'Must have all 34 characters');
  assert.equal(RULEBOOK_PAGES.length, 12, 'Must have all 12 rulebook pages');
  assert.equal(getRolesForPlayerCount(10).length, 10);
  console.log('  ✅ 静态数据校验通过：108张游戏牌、34张武将牌、12页规则书');

  // 2. Run multi-configuration full AI-vs-AI simulations (across easy / normal / hard AI tiers!)
  await runSimulation(2, false, false, 'easy');
  await runSimulation(4, false, false, 'normal');
  await runSimulation(5, false, false, 'hard');
  await runSimulation(5, true, false, 'hard'); // Test 好牌 万箭齐发 mode!
  await runSimulation(6, true, true, 'normal'); // 6p Scheme B double-seal!
  await runSimulation(8, false, false, 'hard');

  // 3. Verify multi-room concurrency, AI takeover on leave, human rejoin cancelling AI takeover, and solo cleanup
  const rm = new RoomManager(() => {}, () => {});
  const r1 = rm.createRoom('human_1', '玩家A', { maxPlayers: 2 }, false);
  const r2 = rm.createRoom('human_solo', '玩家Solo', { maxPlayers: 4 }, true);
  assert.equal(rm.getActiveRoomCount(), 2, 'Server must support multiple concurrent rooms');

  // Room 1: 2 humans start game -> human_1 leaves -> AI takes over -> human_1 rejoins -> AI takeover cancelled!
  rm.joinRoom(r1.roomCode, 'human_2', '玩家B');
  // Test spectator toggle in waiting room before game starts
  rm.joinRoom(r1.roomCode, 'spec_1', '观战好友', true);
  assert.equal(r1.spectators.length, 1, 'Explicit spectator join must enter spectator lounge');
  rm.startGame(r1.roomCode, 'human_1');
  // Latecomer joining active game enters spectator seat automatically
  rm.joinRoom(r1.roomCode, 'spec_2', '中途围观');
  assert.equal(r1.spectators.length, 2, 'Latecomer joining an active match must enter spectator seat');
  const specView = r1.engine!.getViewFor('spec_1', r1.spectators.length);
  assert.equal(specView.isSpectator, true, 'Spectator view must flag isSpectator=true');
  assert.equal(specView.spectatorCount, 2, 'Spectator view must expose spectatorCount');
  assert.ok(
    specView.players.every((p) => p.hand === undefined),
    'Spectator view must NOT leak private player hand cards'
  );
  // Leaving spectator cleans up cleanly without affecting players
  rm.leaveActiveGame(r1.roomCode, 'spec_2');
  assert.equal(r1.spectators.length, 1, 'Leaving spectator must be removed cleanly');

  rm.leaveActiveGame(r1.roomCode, 'human_1');
  assert.equal(r1.engine?.getPlayer('human_1')?.aiTakeover, true, 'Leaving player in multi-human room must enter AI takeover');
  rm.joinRoom(r1.roomCode, 'human_1', '玩家A');
  assert.equal(r1.engine?.getPlayer('human_1')?.aiTakeover, false, 'Returning player must automatically cancel AI takeover');

  // Test waiting-room seat <-> spectator switching
  const r3 = rm.createRoom('host_3', '房主C', { maxPlayers: 4 }, false);
  rm.joinRoom(r3.roomCode, 'guest_3', '好友D', false);
  assert.equal(r3.seats.length, 2);
  rm.switchRoleSeat(r3.roomCode, 'guest_3', true);
  assert.equal(r3.seats.length, 1);
  assert.equal(r3.spectators.length, 1);
  rm.switchRoleSeat(r3.roomCode, 'guest_3', false);
  assert.equal(r3.seats.length, 2);
  assert.equal(r3.spectators.length, 0);

  // Test non-host returning to waiting room after match ends (keeps seat, NEVER stuck in spectator!)
  // (Note: host transferred to human_2 when human_1 briefly left above, so human_1 is currently non-host!)
  r1.status = 'finished';
  const nonHostReturned = rm.returnToWaiting(r1.roomCode, 'human_1');
  assert.equal(nonHostReturned.ok, true, 'Seated non-host must be able to return to waiting room after match ends');
  assert.equal(nonHostReturned.hostRematchInvite, false, 'Non-host return should not trigger host rematch invite');
  assert.equal(r1.status, 'waiting');
  assert.ok(r1.seats.some((s) => s.playerId === 'human_1'), 'Non-host must remain in player seats');

  // Test host returning to waiting from finished match triggers rematch invite + inline rename works!
  r1.status = 'finished';
  const hostReturned = rm.returnToWaiting(r1.roomCode, 'human_2');
  assert.equal(hostReturned.ok, true);
  assert.equal(hostReturned.hostRematchInvite, true, 'Host returning from finished match must trigger rematch invite');
  assert.equal(rm.renamePlayer(r1.roomCode, 'human_1', '梦之城干饭王'), true, 'Players must be able to rename in room');
  assert.equal(r1.seats.find((s) => s.playerId === 'human_1')?.name, '梦之城干饭王');

  // Room 2: solo human vs 3 AIs leaves -> abandoned room destroyed cleanly!
  rm.startGame(r2.roomCode, 'human_solo');
  rm.leaveActiveGame(r2.roomCode, 'human_solo');
  assert.equal(rm.getRoom(r2.roomCode), undefined, 'Solo room must clean up when last human leaves');
  r1.engine?.destroy();
  console.log('  ✅ 多房间并发 + 观战席位防窥视 + 退出AI接管 + 回归自动取消托管 + 单人退出清理 校验通过！');

  console.log('🎉 全部权威状态机与牌库守恒测试 100% 通过！');
}

main().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
