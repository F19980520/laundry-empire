import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import { aiDecide } from "../src/game/ai";
import {
  GRID_W,
  GRID_H,
  FINISH_BUILD_COST,
  IDLE_TRIGGER_DAYS,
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
  cumulativeProfit: number;
  peakCumulativeProfit: number;
  finalShare: number;
  peakShare: number;
  playerStoreCount: number;
  avgStoreLevel: number;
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
      const lv = landValueCostMultiplier(x, y);
      cand.push({ x, y, d: lv });
    }
  }
  if (cand.length === 0) return undefined;
  if (pref === "center") cand.sort((a, b) => b.d - a.d); else cand.sort((a, b) => a.d - b.d);
  return cand[0];
}

function runSession(strategy: Strategy): SessionOut {
  let state = cloneState<GameState>(createInitialState());

  for (let day = 0; day < WIN_DAY_LIMIT; day++) {
    const player = state.brands.find((b: Brand) => b.isPlayer)!;
    const pStoresOf = (st: GameState) => st.stores.filter((s) => s.brandId === "player");

    if (strategy !== "passive") {
      let didAction = false;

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
          const ns: StoreUnit = {
            id: `p_${state.day}_${Math.random().toString(36).slice(2, 6)}`,
            brandId: player.id,
            name: `绿洗 · ${pStoresOf(state).length + 1}店`,
            x: pb.x, y: pb.y, level: 2,
            opensOnDay: state.day + 1,
            dailyCustomers: 0,
            dailyRevenue: 0,
            dailyCost: 0,
            dailyOverloaded: 0,
            dailyProfit: 0,
            malfunctionToday: false,
            capacityBonus: 0,
          };
          state.stores.push(ns);
          state.pendingBuildTile = undefined;
          didAction = true;
        }
      }

      for (const s of pStoresOf(state)) {
        if (state.day < (s.opensOnDay ?? 0)) continue;
        if (s.level >= 5) continue;
        const upCost = upgradeCost(s.level);
        const maxLvlByStrat = strategy === "expansion" ? 3 : 4;
        if (s.level >= maxLvlByStrat) continue;
        if (player.money >= upCost + 8000) {
          s.level += 1;
          player.money -= upCost;
          didAction = true;
        }
      }

      if (strategy === "aggressive") {
        if (player.money >= MARKETING_COST + 5000 && state.day % 3 === 0) {
          player.money -= MARKETING_COST;
          player.marketingBoost = Math.min(1, (player.marketingBoost ?? 0) + MARKETING_BOOST_GAIN);
          didAction = true;
        }
      }

      if (didAction) (state as any).consecutiveIdleDays = -1;
      else {
        // 非被动策略：每 5 天「巡检」一次，或 idle 天累积到触发惩罚前 1 天时自动触发「巡检」
        // （模拟真实玩家不会连续 7+ 天完全不看店，避免被反挂机机制误伤）
        const curIdle = Math.max(0, (state as any).consecutiveIdleDays ?? 0);
        if (state.day % 5 === 0 || curIdle >= IDLE_TRIGGER_DAYS - 1) {
          (state as any).consecutiveIdleDays = -1;
        }
      }
    } else {
      // passive 策略：故意不做任何操作，保持 consecutiveIdleDays ≥ 0，触发挂机口碑惩罚
    }

    state = simulateDay(state) as GameState;
    // sweep 模拟强制跑满 30 天：忽略闪电胜败的 gameOver 冻结，
    //   否则提前达标会导致后续 15+ 天竞争/成本/会员增长全停下，D30 的利润/市占分布完全被门槛扭曲。
    if (state.gameOver) (state as any).gameOver = undefined;
    for (const brand of state.brands) {
      if (brand.isPlayer) continue;
      const decision = aiDecide(brand, state);
      Object.assign(brand, decision.patch);
      if (decision.newStores && decision.newStores.length > 0) {
        for (const ns of decision.newStores) state.stores.push(ns as StoreUnit);
      }
    }
  }

  const pStores = state.stores.filter((s) => s.brandId === "player");
  // 计算 D1..D30 每一天的「截至当日累计利润」和「当日市占」，取 peak 值
  // （真实游戏中「Day<30 闪电胜利」= 峰值只要跨过门槛就赢，不需要撑到 D30 期末）
  let cumRun = 0;
  let peakCum = -Infinity;
  let peakShare = 0;
  for (const h of state.history ?? []) {
    cumRun += h.profits?.player ?? 0;
    if (cumRun > peakCum) peakCum = cumRun;
    const shares = (h.marketShares ?? {}) as Record<string, number>;
    const total = Object.values(shares).reduce((s, v) => s + (v ?? 0), 0) || 1;
    const pShare = (shares["player"] ?? 0) / total;
    if (pShare > peakShare) peakShare = pShare;
  }
  const lastSnap = state.history[state.history.length - 1];
  const lastShares = (lastSnap?.marketShares ?? {}) as Record<string, number>;
  const lastTotal = Object.values(lastShares).reduce((s, v) => s + (v ?? 0), 0) || 1;
  const finalShare = (lastShares["player"] ?? 0) / lastTotal;
  return {
    cumulativeProfit: Math.round(cumRun),
    peakCumulativeProfit: Math.round(peakCum === -Infinity ? 0 : peakCum),
    finalShare: Math.round(finalShare * 1000) / 1000,
    peakShare: Math.round(peakShare * 1000) / 1000,
    playerStoreCount: pStores.length,
    avgStoreLevel: Math.round(
      (pStores.reduce((s: number, x: StoreUnit) => s + x.level, 0) / Math.max(1, pStores.length)) * 10
    ) / 10,
  };
}

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const i = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[i];
}

function fmtTable(strat: Strategy, rows: SessionOut[]) {
  const profits = rows.map((r) => r.peakCumulativeProfit);
  const shares = rows.map((r) => r.peakShare);
  const maxNum = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -1e18);
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`\n📊 策略=${String(strat).padEnd(10)}  n=${rows.length}  30天累计（闪电胜=任1天峰值达标）`);
  console.log("  累计利润峰值（$）: P10=%d  P50=%d  P90=%d  MAX=%d",
    percentile(profits, 0.1), percentile(profits, 0.5),
    percentile(profits, 0.9), maxNum(profits));
  console.log("  市占峰值    : P10=%d%  P50=%d%  P90=%d%  MAX=%d%",
    Math.round(percentile(shares, 0.1) * 100),
    Math.round(percentile(shares, 0.5) * 100),
    Math.round(percentile(shares, 0.9) * 100),
    Math.round(maxNum(shares) * 100));
  for (const t of [25, 30, 35, 40, 45, 50, 60].map((v) => v * 1000)) {
    const cnt = rows.filter((r) => r.peakCumulativeProfit >= t).length;
    console.log(`  利润峰值≥$${String(t).padStart(6)}  达成率: ${Math.round(cnt / rows.length * 100)}%`);
  }
  for (const p of [0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60]) {
    const cnt = rows.filter((r) => r.peakShare >= p).length;
    console.log(`  市占峰值≥${String(Math.round(p * 100)).padStart(2)}%     达成率: ${Math.round(cnt / rows.length * 100)}%`);
  }
  console.log(`  双条件（WIN_PROFIT=${WIN_PROFIT_TOTAL} 且 WIN_SHARE=${Math.round(WIN_MARKET_SHARE * 100)}%）：` +
    Math.round(rows.filter((r) => r.peakCumulativeProfit >= WIN_PROFIT_TOTAL && r.peakShare >= WIN_MARKET_SHARE).length / rows.length * 100) + "%  " +
    "（任一达成）: " + Math.round(rows.filter((r) => r.peakCumulativeProfit >= WIN_PROFIT_TOTAL || r.peakShare >= WIN_MARKET_SHARE).length / rows.length * 100) + "%");
  console.log("  门店数/店级均值: " +
    `${Math.round(avg(rows.map((r) => r.playerStoreCount)) * 10) / 10}店 / ` +
    `${Math.round(avg(rows.map((r) => r.avgStoreLevel)) * 10) / 10}级`);
}

const N = 60;
for (const strat of STRATEGIES) {
  const rows: SessionOut[] = [];
  for (let r = 0; r < N; r++) rows.push(runSession(strat));
  fmtTable(strat, rows);
}
