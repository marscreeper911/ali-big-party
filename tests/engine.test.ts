import assert from 'node:assert/strict';
import { CHARACTERS, FULL_GAME_DECK, RULEBOOK_PAGES, getRolesForPlayerCount } from '../shared/cards.js';
import type { RoomSeat, RoomSettings } from '../shared/types.js';
import { SmartAiPlayer } from '../server/aiPlayer.js';
import { GameEngine } from '../server/gameEngine.js';

async function runSimulation(playerCount: number, haopaiAsWanjian: boolean, doubleSealVariant = false) {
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

  // 2. Run multi-configuration full AI-vs-AI simulations
  await runSimulation(2, false);
  await runSimulation(4, false);
  await runSimulation(5, false);
  await runSimulation(5, true); // Test 好牌 万箭齐发 mode!
  await runSimulation(6, true, true); // 6p Scheme B double-seal!
  await runSimulation(8, false, false);

  console.log('🎉 全部权威状态机与牌库守恒测试 100% 通过！');
}

main().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
