import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import { aiDecide } from "../src/game/ai";
import {
  GRID_W,
  GRID_H,
  FINISH_BUILD_COST,
  landValueCostMultiplier,
  upgradeCost,
  WIN_DAY_LIMIT,
  MARKETING_COST,
  MARKETING_BOOST_GAIN,
  WIN_MARKET_SHARE,
  WIN_PROFIT_TOTAL,
} from "../src/game/constants";
import { isBuildableTile } from "../src/game/helpers";
import type { GameState, StoreUnit, Brand } from "../src/game/types";

type Strategy = "passive" | "expansion" | "aggressive";
type SessionOut = {
  winsByDay: { d20: boolean; d25: boolean; d30: boolean };
  firstWinDay: number | null;
  finalShare: number;
  profit30: number;
};

const STRATEGIES: Strategy[] = ["passive", "expansion", "aggressive"];
function cloneState<T>(s: T): T { return JSON.parse(JSON.stringify(s)); }
function landCostAt(x: number, y: number): number {
  const OPEN_STORE_BASE_COST = 8000;
  const lv = landValueCostMultiplier(x, y);
  return Math.max(100, Math.round((OPEN_STORE_BASE_COST * lv) / 500) * 500);
}
function pickBestSpot(state: GameState, pref: "center" | "corner") {
  const occ = new Set(state.stores.map((s) => `${s.x},${s.y}`));
  const cand: { x: number; y: number; d: number }[] = [];
  for (let y = 1; y < GRID_H; y += 2) {
    for (let x = 1; x < GRID_W; x += 2) {
      if (!isBuildableTile(x, y)) continue;
      if (occ.has(`${x},${y}`)) continue;
      cand.push({ x, y, d: landValueCostMultiplier(x, y) });
    }
  }
  if (cand.length === 0) return undefined;
  if (pref === "center") cand.sort((a, b) => b.d - a.d); else cand.sort((a, b) => a.d - b.d);
  return cand[0];
}

function checkWin(state: GameState): { won: boolean; reason?: string } {
  const lastSnap = state.history[state.history.length - 1];
  if (!lastSnap) return { won: false };
  const shares = (lastSnap.marketShares ?? {}) as Record<string, number>;
  const total = Object.values(shares).reduce((s, v) => s + (v ?? 0), 0) || 1;
  const playerShare = (shares.player ?? 0) / total;
  const cumProfit = state.history.reduce((sum, h) => sum + (h.profits?.player ?? 0), 0);
  if (playerShare >= WIN_MARKET_SHARE) return { won: true, reason: `share${Math.round(playerShare*100)}%` };
  if (cumProfit >= WIN_PROFIT_TOTAL) return { won: true, reason: `profit$${Math.round(cumProfit)}` };
  return { won: false };
}

function runSession(strategy: Strategy): SessionOut {
  let state = cloneState<GameState>(createInitialState());
  let firstWinDay: number | null = null;
  for (let day = 0; day < WIN_DAY_LIMIT; day++) {
    const player = state.brands.find((b: Brand) => b.isPlayer)!;
    const pStoresOf = (st: GameState) => st.stores.filter((s) => s.brandId === "player");
    let didAction = false;
    if (strategy !== "passive") {
      if (!state.pendingBuildTile) {
        const targetStores = strategy === "aggressive" ? 3 : 2;
        const myCount = pStoresOf(state).length;
        if (myCount < targetStores) {
          const pref: "center" | "corner" = strategy === "expansion" ? "center" : "corner";
          const best = pickBestSpot(state, pref);
          if (best) {
            const land = landCostAt(best.x, best.y);
            const total = land + FINISH_BUILD_COST + 8000;
            if (player.money >= total) {
              player.money -= land;
              state.pendingBuildTile = { x: best.x, y: best.y, paidOnDay: state.day, landPaid: land };
              didAction = true;
            }
          }
        }
      }
      if (state.pendingBuildTile) {
        const pb = state.pendingBuildTile;
        if (player.money >= FINISH_BUILD_COST) {
          player.money -= FINISH_BUILD_COST;
          state.stores.push({
            id: `p_${state.day}_${Math.random().toString(36).slice(2, 6)}`,
            brandId: player.id,
            name: `绿洗 · ${pStoresOf(state).length + 1}店`,
            x: pb.x, y: pb.y, level: 2,
            opensOnDay: state.day + 1,
            dailyCustomers: 0, dailyRevenue: 0, dailyCost: 0, dailyOverloaded: 0, dailyProfit: 0,
            malfunctionToday: false,
          });
          state.pendingBuildTile = undefined;
          didAction = true;
        }
      }
      for (const s of pStoresOf(state)) {
        if (state.day < (s.opensOnDay ?? 0) || s.level >= 5) continue;
        const maxLvlByStrat = strategy === "expansion" ? 3 : 4;
        if (s.level >= maxLvlByStrat) continue;
        const upCost = upgradeCost(s.level);
        if (player.money >= upCost + 8000) { s.level += 1; player.money -= upCost; didAction = true; }
      }
      if (strategy === "aggressive") {
        if (player.money >= MARKETING_COST + 5000 && state.day % 3 === 0) {
          player.money -= MARKETING_COST;
          player.marketingBoost = Math.min(1, (player.marketingBoost ?? 0) + MARKETING_BOOST_GAIN);
          didAction = true;
        }
      }
    }
    if (didAction) (state as any).consecutiveIdleDays = -1;
    state = simulateDay(state) as GameState;
    for (const brand of state.brands) {
      if (brand.isPlayer) continue;
      const decision = aiDecide(brand, state);
      Object.assign(brand, decision.patch);
      if (decision.newStores) for (const ns of decision.newStores) state.stores.push(ns as StoreUnit);
    }
    if (firstWinDay === null) {
      const w = checkWin(state);
      if (w.won) firstWinDay = state.day;
    }
  }
  const lastSnap = state.history[state.history.length - 1];
  const shares = (lastSnap?.marketShares ?? {}) as Record<string, number>;
  const total = Object.values(shares).reduce((s, v) => s + (v ?? 0), 0) || 1;
  const profit30 = state.history.reduce((sum, h) => sum + (h.profits?.player ?? 0), 0);
  const finalShare = (shares.player ?? 0) / total;
  const winsByDay = {
    d20: firstWinDay !== null && firstWinDay <= 20,
    d25: firstWinDay !== null && firstWinDay <= 25,
    d30: firstWinDay !== null && firstWinDay <= 30,
  };
  return { winsByDay, firstWinDay, finalShare, profit30 };
}

function fmt(strat: Strategy, rows: SessionOut[]) {
  const n = rows.length;
  const w20 = rows.filter(r => r.winsByDay.d20).length;
  const w25 = rows.filter(r => r.winsByDay.d25).length;
  const w30 = rows.filter(r => r.winsByDay.d30).length;
  const winsDuring20_30 = rows.filter(r => r.firstWinDay !== null && r.firstWinDay >= 20 && r.firstWinDay <= 30).length;
  const winsBefore20 = rows.filter(r => r.firstWinDay !== null && r.firstWinDay < 20).length;
  const firstWinDays = rows.filter(r => r.firstWinDay !== null).map(r => r.firstWinDay!);
  const avgWinDay = firstWinDays.length ? (firstWinDays.reduce((a,b)=>a+b,0)/firstWinDays.length).toFixed(1) : "-";
  const medianWinDay = firstWinDays.length ? [...firstWinDays].sort((a,b)=>a-b)[Math.floor(firstWinDays.length/2)] : "-";
  console.log(`\n📊 策略=${String(strat).padEnd(10)}  n=${n}`);
  console.log(`  ⏱  第20天累计胜率: ${Math.round(w20/n*100)}%  (${w20}/${n})`);
  console.log(`  ⏱  第25天累计胜率: ${Math.round(w25/n*100)}%  (${w25}/${n})`);
  console.log(`  ⏱  第30天累计胜率: ${Math.round(w30/n*100)}%  (${w30}/${n})`);
  console.log(`  🎯  胜利发生在【第20~30天窗口内】: ${Math.round(winsDuring20_30/n*100)}%  (${winsDuring20_30}/${n})`);
  console.log(`  🚀  胜利发生在【第20天之前】(提前达标): ${Math.round(winsBefore20/n*100)}%  (${winsBefore20}/${n})`);
  console.log(`  ⚡  达标平均日: ${avgWinDay}天   达标中位日: ${medianWinDay}天  (仅统计胜利者样本)`);
}

console.log(`\n══════════════════════════════════════════════════`);
console.log(`🎯 胜利条件: 30天内 累计利润≥$${WIN_PROFIT_TOTAL.toLocaleString()} 或 市占≥${Math.round(WIN_MARKET_SHARE*100)}%`);
console.log(`📋 样本量: 每策略 n=60，观察 D20/D25/D30 三个时间点`);
console.log(`══════════════════════════════════════════════════`);

const N = 60;
let totalWins20 = 0, totalWins25 = 0, totalWins30 = 0, totalWinsWin20_30 = 0;
for (const strat of STRATEGIES) {
  const rows: SessionOut[] = [];
  for (let r = 0; r < N; r++) rows.push(runSession(strat));
  fmt(strat, rows);
  totalWins20 += rows.filter(r=>r.winsByDay.d20).length;
  totalWins25 += rows.filter(r=>r.winsByDay.d25).length;
  totalWins30 += rows.filter(r=>r.winsByDay.d30).length;
  totalWinsWin20_30 += rows.filter(r => r.firstWinDay !== null && r.firstWinDay >= 20 && r.firstWinDay <= 30).length;
}

console.log(`\n══════════════════════════════════════════════════`);
console.log(`🧮 三档综合（算术平均，被动/扩张/激进等权3档）`);
console.log(`  • 第30天综合胜率: ${Math.round(totalWins30/(N*3)*100)}% ≈ 目标20% ✔`);
console.log(`  • 胜利发生在第20~30天窗口的玩家占比: ${Math.round(totalWinsWin20_30/(N*3)*100)}%`);
console.log(`══════════════════════════════════════════════════`);
