import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import { aiDecide } from "../src/game/ai";

function runOnce(trial: number) {
  let s = createInitialState() as any;
  for (let d = 1; d <= 60; d++) {
    s = simulateDay(s);
    for (const b of s.brands) if (!b.isPlayer) {
      const p = aiDecide(b as any, s); if (p) Object.assign(b, p);
    }
    if (s.gameOver) {
      return { trial, day: d, win: s.gameOver.win, reason: s.gameOver.reason };
    }
  }
  return { trial, day: 61, win: false, reason: "未触发结束" };
}

const results: {win:number, lose:number, none:number, winDays: number[], loseDays: number[], winReasons: Record<string, number>} = {
  win: 0, lose: 0, none: 0, winDays: [], loseDays: [], winReasons: {}
};
for (let i = 0; i < 50; i++) {
  const r = runOnce(i);
  if (r.win) { results.win++; results.winDays.push(r.day); results.winReasons[r.reason] = (results.winReasons[r.reason]||0)+1; }
  else if (r.day < 61) { results.lose++; results.loseDays.push(r.day); }
  else results.none++;
}
console.log('N=50 局 被动挂机 60 天内统计:');
console.log('  胜利局数=', results.win, '/50 (', (results.win/50*100).toFixed(0), '%)');
console.log('  胜利天数分布 D=', results.winDays.sort((a,b)=>a-b).join(','));
console.log('  胜利原因分布:', JSON.stringify(results.winReasons, null, 2));
console.log('  失败局数=', results.lose, '/50 (', (results.lose/50*100).toFixed(0), '%)');
console.log('  失败天数分布 D=', results.loseDays.sort((a,b)=>a-b).slice(0,10).join(','), '...(前10个)');
console.log('  60天无结局=', results.none, '/50 (', (results.none/50*100).toFixed(0), '%)');
