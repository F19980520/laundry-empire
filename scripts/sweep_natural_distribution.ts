import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import { aiDecide } from "../src/game/ai";
import {
  WIN_DAY_LIMIT,
  GRID_W,
  GRID_H,
  FINISH_BUILD_COST,
  OPEN_STORE_BASE_COST,
  MARKETING_COST,
  MARKETING_BOOST_GAIN,
  COST_FLOOR,
  roundToPriceStep,
  upgradeCost,
  MEMBER_DISCOUNT,
  landValueCostMultiplier,
  storeDailyCost,
} from "../src/game/constants";
import { isBuildableTile } from "../src/game/helpers";
import type { GameState, Brand, StoreUnit, BrandId, ClothType } from "../src/game/types";

function cloneState<T>(s: T): T {
  return JSON.parse(JSON.stringify(s));
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function landCostAt(x: number, y: number): number {
  const lv = landValueCostMultiplier(x, y);
  return Math.max(100, Math.round((OPEN_STORE_BASE_COST * lv) / 500) * 500);
}

function pickBestSpot(state: GameState, pref: "center" | "corner" = "center") {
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
  if (pref === "center") cand.sort((a, b) => b.d - a.d);
  else cand.sort((a, b) => a.d - b.d);
  return cand[0];
}

interface BrandResult {
  id: BrandId;
  name: string;
  profile: string;
  cumulativeProfit: number;
  finalShare: number;
  peakShare: number;
  finalMoney: number;
  finalReputation: number;
  finalStores: number;
  finalMembers: number;
  totalRevenue30d: number;
  marketingCount: number;
  newStoresBuilt: number;
}

interface RunResult {
  brands: BrandResult[];
  profitWinner: BrandId;
  shareWinner: BrandId;
  sameWinner: boolean;
  hhi: number;
}

function playerDecide(state: GameState, lastMarketingDay: number): { marketingUsed: boolean; builtStore: boolean } {
  const player = state.brands.find((b: Brand) => b.isPlayer)!;
  const pStores = state.stores.filter((s) => s.brandId === "player");
  const openStores = pStores.filter((s) => state.day >= (s.opensOnDay ?? 0));
  const monthlyRent = openStores.reduce((s, st) => s + storeDailyCost(st.level) * 30, 0);
  let marketingUsed = false;
  let builtStore = false;

  const avgClothesPrice =
    state.brands.reduce((s, b) => s + b.pricing.clothes, 0) / state.brands.length;
  const avgShoesPrice =
    state.brands.reduce((s, b) => s + b.pricing.shoes, 0) / state.brands.length;

  if (state.day >= 2) {
    const targetClothes = roundToPriceStep(avgClothesPrice * 0.95);
    const targetShoes = roundToPriceStep(avgShoesPrice * 0.95);
    player.pricing.clothes = Math.max(COST_FLOOR.clothes, targetClothes);
    player.pricing.shoes = Math.max(COST_FLOOR.shoes, targetShoes);
    player.memberPricing.clothes = Math.max(
      COST_FLOOR.clothes,
      roundToPriceStep(player.pricing.clothes * MEMBER_DISCOUNT)
    );
    player.memberPricing.shoes = Math.max(
      COST_FLOOR.shoes,
      roundToPriceStep(player.pricing.shoes * MEMBER_DISCOUNT)
    );
  }

  const safetyReserve = Math.max(10000, monthlyRent * 0.4);

  if (
    state.day >= 4 &&
    state.day - lastMarketingDay >= 5 &&
    player.money >= MARKETING_COST + safetyReserve
  ) {
    player.money -= MARKETING_COST;
    player.marketingBoost = Math.min(1, player.marketingBoost + MARKETING_BOOST_GAIN);
    player.reputation = Math.min(100, player.reputation + 1);
    marketingUsed = true;
  }

  const myStoreCount = openStores.length;
  let targetCount = 1;
  if (state.day >= 6 && player.money > 25000) targetCount = 2;
  if (state.day >= 14 && player.money > 35000) targetCount = 3;
  if (state.day >= 22 && player.money > 45000) targetCount = 4;

  if (myStoreCount < targetCount) {
    const pref: "center" | "corner" = myStoreCount < 2 ? "corner" : "corner";
    const best = pickBestSpot(state, pref);
    if (best) {
      const land = landCostAt(best.x, best.y);
      const total = land + FINISH_BUILD_COST;
      if (player.money >= total + safetyReserve + 2000) {
        player.money -= total;
        const ns: StoreUnit = {
          id: `p_${state.day}_${uid()}`,
          brandId: "player",
          name: `绿洗 · 第${pStores.length + 1}店`,
          x: best.x,
          y: best.y,
          level: 2,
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
        builtStore = true;
      }
    }
  }

  for (const s of openStores) {
    if (s.level >= 3) continue;
    const cost = upgradeCost(s.level);
    const consistentlyOverloaded = s.dailyOverloaded > s.dailyCustomers * 0.4 && s.dailyCustomers > 100;
    if (consistentlyOverloaded && player.money >= cost + safetyReserve + 5000) {
      s.level = (s.level + 1) as 2 | 3 | 4 | 5;
      player.money -= cost;
    }
  }

  for (const kind of ["clothes", "shoes"] as ClothType[]) {
    const stockKey = kind === "clothes" ? "clothesDetergent" : "shoesDetergent";
    const priceKey = kind === "clothes" ? "priceClothes" : "priceShoes";
    if (player.supplies[stockKey] < 50) {
      const buy = 120;
      const cost = Math.round(buy * player.supplies[priceKey]);
      if (player.money >= cost + 3000) {
        player.supplies[stockKey] += buy;
        player.money -= cost;
      } else if (player.money >= cost / 2 + 2000) {
        const smallBuy = 50;
        const smallCost = Math.round(smallBuy * player.supplies[priceKey]);
        player.supplies[stockKey] += smallBuy;
        player.money -= smallCost;
      }
    }
  }

  return { marketingUsed, builtStore };
}

function runOnce(): RunResult {
  let state = cloneState<GameState>(createInitialState());

  let playerMarketingCount = 0;
  let playerStoresBuilt = 0;
  let lastMarketingDay = -10;

  for (let day = 0; day < WIN_DAY_LIMIT; day++) {
    state.consecutiveIdleDays = -1;

    const decisions = playerDecide(state, lastMarketingDay);
    if (decisions.marketingUsed) {
      playerMarketingCount++;
      lastMarketingDay = state.day;
    }
    if (decisions.builtStore) playerStoresBuilt++;

    state = simulateDay(state) as GameState;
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

  const brandResults: BrandResult[] = state.brands.map((b) => {
    const snapshots = state.history ?? [];
    let cumProfit = 0;
    let peakShare = 0;
    let totalRev = 0;
    for (const h of snapshots) {
      cumProfit += h.profits?.[b.id] ?? 0;
      totalRev += h.revenues?.[b.id] ?? 0;
      const shares = h.marketShares ?? {};
      const total = Object.values(shares).reduce((s, v) => s + (v ?? 0), 0) || 1;
      const sh = (shares[b.id] ?? 0) / total;
      if (sh > peakShare) peakShare = sh;
    }
    const lastSnap = snapshots[snapshots.length - 1];
    const lastShares = lastSnap?.marketShares ?? {};
    const lastTotal = Object.values(lastShares).reduce((s, v) => s + (v ?? 0), 0) || 1;
    const finalShare = (lastShares[b.id] ?? 0) / lastTotal;

    return {
      id: b.id,
      name: b.name,
      profile: b.aiProfile ?? "player",
      cumulativeProfit: Math.round(cumProfit),
      finalShare: Math.round(finalShare * 1000) / 1000,
      peakShare: Math.round(peakShare * 1000) / 1000,
      finalMoney: Math.round(b.money),
      finalReputation: Math.round(b.reputation),
      finalStores: state.stores.filter((s) => s.brandId === b.id).length,
      finalMembers: b.loyalty.memberCount,
      totalRevenue30d: Math.round(totalRev),
      marketingCount: b.isPlayer ? playerMarketingCount : 0,
      newStoresBuilt: b.isPlayer ? playerStoresBuilt : 0,
    };
  });

  let profitWinner: BrandId = brandResults[0].id;
  let shareWinner: BrandId = brandResults[0].id;
  for (const br of brandResults) {
    if (br.cumulativeProfit > brandResults.find((x) => x.id === profitWinner)!.cumulativeProfit)
      profitWinner = br.id;
    if (br.finalShare > brandResults.find((x) => x.id === shareWinner)!.finalShare)
      shareWinner = br.id;
  }

  const lastShares = brandResults.map((b) => b.finalShare);
  const hhi = lastShares.reduce((s, v) => s + v * v, 0);

  return {
    brands: brandResults,
    profitWinner,
    shareWinner,
    sameWinner: profitWinner === shareWinner,
    hhi: Math.round(hhi * 1000) / 1000,
  };
}

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const i = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[i];
}

function avg(arr: number[]): number {
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function stddev(arr: number[]): number {
  const m = avg(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length);
}

const N = 2000;
const all: RunResult[] = [];
const t0 = Date.now();
for (let i = 0; i < N; i++) all.push(runOnce());
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

const BRAND_IDS: BrandId[] = ["player", "ai1", "ai2", "ai3"];
const PROFILE_MAP: Record<string, string> = {
  player: "玩家(积极经营)",
  ai1: "红海(低价流)",
  ai2: "蓝致(品质流)",
  ai3: "紫金(扩张流)",
};

console.log("\n" + "=".repeat(78));
console.log(`  蒙特卡洛模拟 · 30天积极经营 · ${N} 局 · 耗时 ${elapsed}s`);
console.log("  玩家策略：D2+随市调价(均价×0.95) + D4+每5天营销 + D6+/$25k开2店/D14+/$35k开3店/D22+/$45k开4店 + 过载升级 + 自动补货");
console.log("=".repeat(78));

for (const bid of BRAND_IDS) {
  const rows = all.map((r) => r.brands.find((b) => b.id === bid)!);
  const profits = rows.map((r) => r.cumulativeProfit);
  const shares = rows.map((r) => r.finalShare * 100);
  const peakShares = rows.map((r) => r.peakShare * 100);
  const monies = rows.map((r) => r.finalMoney);
  const reps = rows.map((r) => r.finalReputation);
  const stores = rows.map((r) => r.finalStores);
  const members = rows.map((r) => r.finalMembers);
  const revs = rows.map((r) => r.totalRevenue30d);

  console.log(`\n▌ ${PROFILE_MAP[bid]}  [${bid}]`);
  console.log("  ──────────────────────────────────────────────────────────────");
  console.log(
    `  累计利润($)  P10=${String(Math.round(percentile(profits, 0.1))).padStart(7)}  ` +
    `P25=${String(Math.round(percentile(profits, 0.25))).padStart(7)}  ` +
    `P50=${String(Math.round(percentile(profits, 0.5))).padStart(7)}  ` +
    `P75=${String(Math.round(percentile(profits, 0.75))).padStart(7)}  ` +
    `P90=${String(Math.round(percentile(profits, 0.9))).padStart(7)}  ` +
    `MAX=${String(Math.round(Math.max(...profits))).padStart(7)}`
  );
  console.log(
    `  利润均值/σ  ${String(Math.round(avg(profits))).padStart(7)} / ${String(Math.round(stddev(profits))).padStart(6)}  ` +
    `亏损率=${Math.round((profits.filter((p) => p < 0).length / N) * 100)}%`
  );
  console.log(
    `  期末市占(%) P10=${(percentile(shares, 0.1)).toFixed(1).padStart(5)}  ` +
    `P50=${(percentile(shares, 0.5)).toFixed(1).padStart(5)}  ` +
    `P90=${(percentile(shares, 0.9)).toFixed(1).padStart(5)}  ` +
    `MAX=${(Math.max(...shares)).toFixed(1).padStart(5)}  ` +
    `均值=${(avg(shares)).toFixed(1)}`
  );
  console.log(
    `  峰值市占(%) P10=${(percentile(peakShares, 0.1)).toFixed(1).padStart(5)}  ` +
    `P50=${(percentile(peakShares, 0.5)).toFixed(1).padStart(5)}  ` +
    `P90=${(percentile(peakShares, 0.9)).toFixed(1).padStart(5)}  ` +
    `MAX=${(Math.max(...peakShares)).toFixed(1).padStart(5)}`
  );
  console.log(
    `  期末资金($)  P50=${String(Math.round(percentile(monies, 0.5))).padStart(7)}  ` +
    `均值=${String(Math.round(avg(monies))).padStart(7)}  ` +
    `破产率(<2000)=${Math.round((monies.filter((m) => m < 2000).length / N) * 100)}%`
  );
  console.log(
    `  口碑/门店/会员  口碑P50=${Math.round(percentile(reps, 0.5))}  ` +
    `门店均值=${avg(stores).toFixed(1)}  ` +
    `会员P50=${Math.round(percentile(members, 0.5))}  ` +
    `30天总营收P50=$${Math.round(percentile(revs, 0.5)).toLocaleString()}`
  );
  if (bid === "player") {
    const mkt = rows.map((r) => r.marketingCount);
    const built = rows.map((r) => r.newStoresBuilt);
    console.log(
      `  玩家动作统计  营销次数P50=${Math.round(percentile(mkt, 0.5))}  ` +
      `新开分店P50=${Math.round(percentile(built, 0.5))}  ` +
      `最终门店P50=${Math.round(percentile(stores, 0.5))}`
    );
  }
}

console.log("\n" + "=".repeat(78));
console.log("  胜负条件达成率（玩家视角）");
console.log("=".repeat(78));

const playerRows = all.map((r) => r.brands.find((b) => b.id === "player")!);
const WIN_PROFIT = 10000;
const WIN_SHARE = 0.30;
const profitWin = playerRows.filter((r) => r.cumulativeProfit >= WIN_PROFIT).length;
const shareWin = playerRows.filter((r) => r.peakShare >= WIN_SHARE).length;
const bothWin = playerRows.filter((r) => r.cumulativeProfit >= WIN_PROFIT && r.peakShare >= WIN_SHARE).length;
const eitherWin = playerRows.filter((r) => r.cumulativeProfit >= WIN_PROFIT || r.peakShare >= WIN_SHARE).length;
console.log(`\n  利润≥$${WIN_PROFIT.toLocaleString()} 达成率: ${Math.round((profitWin / N) * 100)}% (${profitWin}/${N})`);
console.log(`  市占≥${Math.round(WIN_SHARE * 100)}% 达成率: ${Math.round((shareWin / N) * 100)}% (${shareWin}/${N})`);
console.log(`  双条件达成率: ${Math.round((bothWin / N) * 100)}% (${bothWin}/${N})`);
console.log(`  任一胜利条件达成率: ${Math.round((eitherWin / N) * 100)}% (${eitherWin}/${N})`);

console.log("\n" + "=".repeat(78));
console.log("  策略集中度分析");
console.log("=".repeat(78));

const profitWinCount: Record<string, number> = {};
const shareWinCount: Record<string, number> = {};
for (const bid of BRAND_IDS) {
  profitWinCount[bid] = all.filter((r) => r.profitWinner === bid).length;
  shareWinCount[bid] = all.filter((r) => r.shareWinner === bid).length;
}

console.log("\n  🏆 最高利润获胜频次：");
for (const bid of BRAND_IDS) {
  const c = profitWinCount[bid];
  const pct = ((c / N) * 100).toFixed(1);
  const bar = "█".repeat(Math.round((c / N) * 40));
  console.log(`    ${PROFILE_MAP[bid].padEnd(18)} ${String(c).padStart(5)}局 (${pct.padStart(5)}%) ${bar}`);
}

console.log("\n  🏆 最高市占获胜频次：");
for (const bid of BRAND_IDS) {
  const c = shareWinCount[bid];
  const pct = ((c / N) * 100).toFixed(1);
  const bar = "█".repeat(Math.round((c / N) * 40));
  console.log(`    ${PROFILE_MAP[bid].padEnd(18)} ${String(c).padStart(5)}局 (${pct.padStart(5)}%) ${bar}`);
}

const sameWinnerCount = all.filter((r) => r.sameWinner).length;
console.log(`\n  利润王 = 市占王 的局数：${sameWinnerCount}/${N} (${((sameWinnerCount / N) * 100).toFixed(1)}%)`);

const hhiValues = all.map((r) => r.hhi);
console.log(`\n  市场集中度 HHI（0.25=均匀，1.0=独占）：`);
console.log(`    P10=${(percentile(hhiValues, 0.1)).toFixed(3)}  P50=${(percentile(hhiValues, 0.5)).toFixed(3)}  P90=${(percentile(hhiValues, 0.9)).toFixed(3)}  均值=${(avg(hhiValues)).toFixed(3)}`);

console.log("\n  📊 玩家期末排名分布（按累计利润）：");
const rankCount: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
for (const r of all) {
  const sorted = [...r.brands].sort((a, b) => b.cumulativeProfit - a.cumulativeProfit);
  const rank = sorted.findIndex((b) => b.id === "player") + 1;
  rankCount[rank]++;
}
for (let rk = 1; rk <= 4; rk++) {
  const c = rankCount[rk];
  const pct = ((c / N) * 100).toFixed(1);
  const bar = "█".repeat(Math.round((c / N) * 40));
  console.log(`    第${rk}名  ${String(c).padStart(5)}局 (${pct.padStart(5)}%) ${bar}`);
}

console.log("\n  📊 玩家期末排名分布（按市占率）：");
const rankCountShare: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
for (const r of all) {
  const sorted = [...r.brands].sort((a, b) => b.finalShare - a.finalShare);
  const rank = sorted.findIndex((b) => b.id === "player") + 1;
  rankCountShare[rank]++;
}
for (let rk = 1; rk <= 4; rk++) {
  const c = rankCountShare[rk];
  const pct = ((c / N) * 100).toFixed(1);
  const bar = "█".repeat(Math.round((c / N) * 40));
  console.log(`    第${rk}名  ${String(c).padStart(5)}局 (${pct.padStart(5)}%) ${bar}`);
}

console.log("\n" + "=".repeat(78));
console.log("  结论摘要");
console.log("=".repeat(78));

const topProfitProfile = Object.entries(profitWinCount).sort((a, b) => b[1] - a[1])[0];
const topShareProfile = Object.entries(shareWinCount).sort((a, b) => b[1] - a[1])[0];
console.log(`\n  利润最常赢家：${PROFILE_MAP[topProfitProfile[0]]} (${((topProfitProfile[1] / N) * 100).toFixed(1)}%)`);
console.log(`  市占最常赢家：${PROFILE_MAP[topShareProfile[0]]} (${((topShareProfile[1] / N) * 100).toFixed(1)}%)`);

const playerProfitP50 = percentile(all.map((r) => r.brands.find((b) => b.id === "player")!.cumulativeProfit), 0.5);
const playerShareP50 = percentile(all.map((r) => r.brands.find((b) => b.id === "player")!.finalShare * 100), 0.5);
const playerPeakShareP50 = percentile(all.map((r) => r.brands.find((b) => b.id === "player")!.peakShare * 100), 0.5);
const playerWinRate = ((profitWinCount["player"] + shareWinCount["player"]) / (2 * N)) * 100;
console.log(`  玩家利润中位数：$${Math.round(playerProfitP50).toLocaleString()}，市占中位数：${playerShareP50.toFixed(1)}%，峰值市占中位：${playerPeakShareP50.toFixed(1)}%`);
console.log(`  玩家夺王率：利润王${Math.round((profitWinCount["player"] / N) * 100)}% + 市占王${Math.round((shareWinCount["player"] / N) * 100)}% = 综合${playerWinRate.toFixed(1)}%`);
console.log(`  玩家胜率（任一胜利条件）：${Math.round((eitherWin / N) * 100)}%`);
console.log("");
