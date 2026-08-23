import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import { aiDecide } from "../src/game/ai";
import { WIN_PROFIT_TOTAL, WIN_MARKET_SHARE } from "../src/game/constants";

let s = createInitialState() as any;
console.log('初始 state:');
console.log('  day=', s.day);
console.log('  player.money=', s.brands.find((b:any)=>b.isPlayer).money);
console.log('  gameOver=', s.gameOver, ' (typeof ', typeof s.gameOver, ')');
console.log('  WIN_PROFIT_TOTAL=', WIN_PROFIT_TOTAL, ' WIN_MARKET_SHARE=', WIN_MARKET_SHARE);

for (let d = 1; d <= 30; d++) {
  s = simulateDay(s);
  for (const b of s.brands) {
    if (!b.isPlayer) {
      const patch = aiDecide(b as any, s);
      if (patch) {
        Object.assign(b, patch);
      }
    }
  }
  const player = s.brands.find((b: any) => b.isPlayer);
  const cumulativeProfit = s.history.reduce((a: number, h: any) => a + (h.profits?.player ?? 0), 0);
  const last = s.history[s.history.length - 1];
  const marketShares = last?.marketShares ?? {};
  const total = Object.values(marketShares).reduce((a: number, v: any) => a + (v ?? 0), 0) || 1;
  const share = (marketShares.player ?? 0) / total;
  if (s.gameOver) {
    console.log(`\nD${d} ⚠️ 触发 GAMEOVER!`);
    console.log('  win=', s.gameOver.win, ' reason=', s.gameOver.reason);
    console.log('  cumulativeProfit=$', cumulativeProfit.toLocaleString(), ' WIN=$', WIN_PROFIT_TOTAL);
    console.log('  player market share=', Math.round(share*100)+'%', ' WIN=', Math.round(WIN_MARKET_SHARE*100)+'%');
    console.log('  player.money=$', player.money.toLocaleString(), ' rep=', player.reputation, ' consecutiveLossDays=', player.consecutiveLossDays);
    console.log('  history.len=', s.history.length, ' last.profits.player=', last?.profits?.player);
    if (!s.gameOver.win) break;
  }
  if (d % 3 === 0 || d === 1) {
    console.log(`D${d}: cumProfit=$${cumulativeProfit.toLocaleString()} share=${Math.round(share*100)}% money=$${player.money.toLocaleString()} rep=${Math.round(player.reputation)} loss=${player.consecutiveLossDays}d`);
  }
}
