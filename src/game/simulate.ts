import {
  BASE_DAILY_DEMAND,
  COST_FLOOR,
  DENSITY_GRID_H,
  DENSITY_GRID_W,
  DEMAND_GROWTH_PER_DAY,
  DEMAND_PRICE_ELASTICITY,
  IDLE_REP_PENALTY_PER_DAY,
  IDLE_TRIGGER_DAYS,
  LOSE_CONSECUTIVE_LOSS_DAYS,
  LOSE_REP_LOW,
  OVERLOAD_LOAD_RATIO,
  MEMBER_CONV_ON_HIGH_REP,
  MEMBER_CONV_ON_LOW_REP,
  MARKETING_BOOST_DECAY,
  MEMBER_DISCOUNT,
  MEMBERSHIP_FEE,
  REP_HIGH_PRICE_PENALTY,
  REP_LOAD_GAIN,
  REP_LOW_PRICE_GAIN,
  REP_OVERLOAD_PENALTY,
  REP_SHARE_RANK_REWARDS,
  rawDensityAt,
  WIN_DAY_LIMIT,
  WIN_MARKET_SHARE,
  WIN_MIN_ASSETS_MULTIPLIER,
  WIN_PROFIT_TOTAL,
  WIN_YEAR_END,
  avgPricingOf,
  clothTypeForCustomer,
  roundToPriceStep,
} from "./constants";
import { rollDailyEvent } from "./events";
import {
  countCustomersByType,
  storeDailyTotalCost,
  storeEffectiveCapacity,
} from "./helpers";
import type {
  Brand,
  BrandId,
  ClothType,
  DailySnapshot,
  GameState,
  StoreUnit,
} from "./types";

interface AllocationPlan {
  storeId: string;
  isMember: boolean;
  clothType: ClothType;
  price: number;
}

function pickStoreForCustomer(
  stores: StoreUnit[],
  brands: Brand[],
  customerPos: { x: number; y: number },
  clothType: ClothType,
  customerIsMember: boolean,
  memberBrandId: BrandId | null,
  shareShunFactor: Record<string, number>
): { store: StoreUnit; price: number } | null {
  const weights: { store: StoreUnit; w: number; price: number }[] = [];
  for (const store of stores) {
    const brand = brands.find((b) => b.id === store.brandId)!;
    let price: number;
    if (customerIsMember && memberBrandId === store.brandId) {
      price = Math.max(COST_FLOOR[clothType], roundToPriceStep(brand.pricing[clothType] * MEMBER_DISCOUNT));
    } else {
      price = brand.pricing[clothType];
    }
    const dx = customerPos.x - store.x;
    const dy = customerPos.y - store.y;
    const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    const priceFactor = Math.pow(Math.max(1, price), -1.5);
    const repFactor = Math.max(5, brand.reputation) / 50;
    const marketingFactor = 1 + brand.marketingBoost;
    const distFactor = Math.pow(dist, -1.2);
    const memberBias =
      customerIsMember && memberBrandId === store.brandId ? 1.6 : 1;
    const shun = shareShunFactor[brand.id] ?? 1;
    const w = priceFactor * repFactor * marketingFactor * distFactor * memberBias * shun;
    weights.push({ store, w, price });
  }
  const total = weights.reduce((s, x) => s + x.w, 0);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (const item of weights) {
    r -= item.w;
    if (r <= 0) return { store: item.store, price: item.price };
  }
  return { store: weights[weights.length - 1].store, price: weights[weights.length - 1].price };
}

export function simulateDay(state: GameState): GameState {
  if (state.gameOver) return state;

  const brands: Brand[] = state.brands.map((b) => ({
    ...b,
    pricing: { ...b.pricing },
    memberPricing: { ...b.memberPricing },
    supplies: { ...b.supplies },
    loyalty: { ...b.loyalty },
  }));
  const stores: StoreUnit[] = state.stores.map((s) => ({
    ...s,
    malfunctionToday: false,
  }));

  const newState: GameState = {
    ...state,
    brands,
    stores,
    events: [...state.events],
    history: [...state.history],
    day: state.day + 1,
    lastEvent: undefined,
  };

  // ========== 1. 事件 ==========
  const ev = rollDailyEvent(newState);
  let demandMul = 1;
  let supplyPriceMul = 1;
  if (ev) {
    newState.lastEvent = ev;
    newState.events = [...newState.events, ev].slice(-20);
    if (ev.effect.demandMultiplier) demandMul *= ev.effect.demandMultiplier;
    if (ev.effect.capacityDropStoreId) {
      const target = newState.stores.find(
        (s) => s.id === ev.effect!.capacityDropStoreId
      );
      if (target) target.malfunctionToday = true;
    }
    if (ev.effect.priceFloor !== undefined) {
      newState.priceFloor = ev.effect.priceFloor;
    }
    if (ev.effect.supplyPriceMul) supplyPriceMul = ev.effect.supplyPriceMul;
    if (ev.effect.antitrustFine) {
      const victim = newState.brands.find(
        (b) => b.id === ev.effect!.antitrustFine!.brandId
      );
      if (victim) {
        victim.money -= ev.effect.antitrustFine.amount;
        victim.antiTrustFine = ev.effect.antitrustFine.amount;
      }
    }
    if (ev.effect.reputationBoost) {
      const b = newState.brands.find(
        (x) => x.id === ev.effect!.reputationBoost!.brandId
      );
      if (b) b.reputation = Math.min(100, b.reputation + ev.effect.reputationBoost.amount);
    }
    if (ev.effect.reputationDrop) {
      const b = newState.brands.find(
        (x) => x.id === ev.effect!.reputationDrop!.brandId
      );
      if (b) b.reputation = Math.max(0, b.reputation - ev.effect.reputationDrop.amount);
    }
    if (ev.effect.demandShift) {
      const b = newState.brands.find(
        (x) => x.id === ev.effect!.demandShift!.brandId
      );
      if (b) {
        b.marketingBoost = Math.min(1, b.marketingBoost + ev.effect.demandShift.amount);
      }
    }
    if (ev.effect.demandBoost) {
      demandMul *= 1 + ev.effect.demandBoost;
    }
    if (ev.effect.freeEquipment) {
      const store = newState.stores.find(
        (s) => s.id === ev.effect!.freeEquipment!.storeId
      );
      if (store) {
        store.capacityBonus = (store.capacityBonus ?? 0) + 20;
      }
    }
    if (ev.effect.reputationGainAll) {
      for (const b of newState.brands) {
        b.reputation = Math.min(100, b.reputation + ev.effect.reputationGainAll);
      }
    }
  }

  for (const b of newState.brands) {
    const rawC = b.supplies.priceClothes * (1 + (Math.random() - 0.5) * 0.15) * supplyPriceMul;
    b.supplies.priceClothes = Math.max(3, Math.round(rawC / 5) * 5);
    const rawS = b.supplies.priceShoes * (1 + (Math.random() - 0.5) * 0.15) * supplyPriceMul;
    b.supplies.priceShoes = Math.max(10, Math.round(rawS / 5) * 5);
  }

  // ========== 2. 顾客生成（5 中心高斯发散分布；加权按密度^1.5 ∝ 更易落到中心/街角高人流点） ==========
  const avgPrice = avgPricingOf(newState.brands);
  const demandGrowth = BASE_DAILY_DEMAND + newState.day * DEMAND_GROWTH_PER_DAY;
  const priceEffect = Math.max(0.6, 1 - (avgPrice - 10) * DEMAND_PRICE_ELASTICITY);
  const totalDemand = Math.round(demandGrowth * priceEffect * demandMul);

  // 预计算 15×11 的采样权重（密度^1.5）并做前缀和，O(W*H) 构建后每位顾客 O(log W*H) 采样
  const W = DENSITY_GRID_W;
  const H = DENSITY_GRID_H;
  const cellWeights = new Float64Array(W * H);
  let totalWeight = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.max(0.01, rawDensityAt(x, y));
      const w = Math.pow(d, 1.5);
      cellWeights[y * W + x] = totalWeight + w;
      totalWeight += w;
    }
  }
  function sampleCustomerPos(): { x: number; y: number } {
    const r = Math.random() * totalWeight;
    let lo = 0, hi = W * H - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cellWeights[mid] <= r) lo = mid + 1; else hi = mid;
    }
    const idx = Math.max(0, Math.min(W * H - 1, lo));
    return { x: idx % W, y: Math.floor(idx / W) };
  }

  const brandLoyalty: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  for (const b of newState.brands) brandLoyalty[b.id] = b.loyalty.memberCount;

  const storeCaps: Record<string, number> = {};
  for (const s of newState.stores) {
    storeCaps[s.id] = storeEffectiveCapacity(s);
  }

  const lastSnap = newState.history[newState.history.length - 1];
  const lastShares = (lastSnap?.marketShares ?? {}) as Record<string, number>;
  const lastTotalShare = Object.values(lastShares).reduce((s, v) => s + (v ?? 0), 0) || 1;
  const shareShunFactor: Record<string, number> = {};
  for (const b of newState.brands) {
    const share = (lastShares[b.id] ?? 0) / lastTotalShare;
    const baseShun = Math.max(0.40, 1 - Math.max(0, share - 0.30) * 2.5);
    shareShunFactor[b.id] = baseShun * (0.92 + Math.random() * 0.16);
  }

  const storeCustomersByType: Record<string, Partial<Record<ClothType, number>>> = {};
  for (const s of newState.stores) storeCustomersByType[s.id] = {};
  const storeOverloadedCount: Record<string, number> = {};
  const storeSupplyShortage: Record<string, number> = {};
  const storeServedRevenue: Record<string, number> = {};
  const storeRevenueByType: Record<string, { clothes: number; shoes: number }> = {};
  const storeMemberCustomers: Record<string, number> = {};
  for (const s of newState.stores) {
    storeOverloadedCount[s.id] = 0;
    storeSupplyShortage[s.id] = 0;
    storeServedRevenue[s.id] = 0;
    storeRevenueByType[s.id] = { clothes: 0, shoes: 0 };
    storeMemberCustomers[s.id] = 0;
  }

  let totalServed = 0;
  for (let i = 0; i < totalDemand; i++) {
    const pos = sampleCustomerPos();
    let memberBrandId: BrandId | null = null;
    if (Math.random() < 0.12) {
      const shares = newState.brands.map((b) => ({
        id: b.id,
        w: Math.max(1, b.loyalty.memberCount),
      }));
      const wtotal = shares.reduce((s, x) => s + x.w, 0);
      let r = Math.random() * wtotal;
      for (const x of shares) {
        r -= x.w;
        if (r <= 0) {
          memberBrandId = x.id;
          break;
        }
      }
    }
    const isMember = memberBrandId !== null;
    const clothType = clothTypeForCustomer(isMember);
    const pick = pickStoreForCustomer(
      newState.stores,
      newState.brands,
      pos,
      clothType,
      isMember,
      memberBrandId,
      shareShunFactor
    );
    if (!pick) continue;
    const cap = storeCaps[pick.store.id] ?? 0;
    const current = Object.values(storeCustomersByType[pick.store.id] ?? {}).reduce(
      (s, n) => s + (n ?? 0),
      0
    );
    if (current >= cap) {
      storeOverloadedCount[pick.store.id]++;
      continue;
    }
    const bucket = storeCustomersByType[pick.store.id];
    bucket[clothType] = (bucket[clothType] ?? 0) + 1;
    storeServedRevenue[pick.store.id] += pick.price;
    storeRevenueByType[pick.store.id][clothType] += pick.price;
    if (isMember) storeMemberCustomers[pick.store.id] += 1;
    totalServed++;
  }

  // ========== 2.5 物料约束：按品牌聚合需求，若库存不足则按需求比例等比缩减每家店 ==========
  for (const brand of newState.brands) {
    const brandStores = newState.stores.filter(
      (s) => s.brandId === brand.id && newState.day >= (s.opensOnDay ?? 0)
    );
    let totalClothesDemand = 0;
    let totalShoesDemand = 0;
    for (const st of brandStores) {
      totalClothesDemand += storeCustomersByType[st.id]?.clothes ?? 0;
      totalShoesDemand += storeCustomersByType[st.id]?.shoes ?? 0;
    }
    const clothesCap = Math.floor(brand.supplies.clothesDetergent);
    const shoesCap = Math.floor(brand.supplies.shoesDetergent);
    const clothesScale = totalClothesDemand > 0 ? Math.min(1, clothesCap / totalClothesDemand) : 1;
    const shoesScale = totalShoesDemand > 0 ? Math.min(1, shoesCap / totalShoesDemand) : 1;
    for (const st of brandStores) {
      const bucket = storeCustomersByType[st.id]!;
      const origC = bucket.clothes ?? 0;
      const origS = bucket.shoes ?? 0;
      const newC = Math.floor(origC * clothesScale);
      const newS = Math.floor(origS * shoesScale);
      const lostC = origC - newC;
      const lostS = origS - newS;
      if (lostC > 0) {
        const avgCPrice = origC > 0 ? storeRevenueByType[st.id].clothes / origC : 0;
        storeRevenueByType[st.id].clothes -= Math.round(avgCPrice * lostC);
        storeSupplyShortage[st.id] += lostC;
        totalServed -= lostC;
      }
      if (lostS > 0) {
        const avgSPrice = origS > 0 ? storeRevenueByType[st.id].shoes / origS : 0;
        storeRevenueByType[st.id].shoes -= Math.round(avgSPrice * lostS);
        storeSupplyShortage[st.id] += lostS;
        totalServed -= lostS;
      }
      bucket.clothes = newC;
      bucket.shoes = newS;
      storeServedRevenue[st.id] =
        storeRevenueByType[st.id].clothes + storeRevenueByType[st.id].shoes;
      const origTotal = origC + origS;
      const newTotal = newC + newS;
      if (origTotal > 0) {
        storeMemberCustomers[st.id] = Math.floor(storeMemberCustomers[st.id] * (newTotal / origTotal));
      }
    }
  }

  // ========== 3. 结算每个门店 ==========
  const brandStats = new Map<
    BrandId,
    { revenue: number; profit: number; rent: number; overloaded: number; served: number; memberServed: number; nonMemberServed: number; memberFee: number }
  >();
  for (const b of newState.brands)
    brandStats.set(b.id, { revenue: 0, profit: 0, rent: 0, overloaded: 0, served: 0, memberServed: 0, nonMemberServed: 0, memberFee: 0 });

  for (const store of newState.stores) {
    if (newState.day < (store.opensOnDay ?? 0)) {
      store.dailyCustomers = 0;
      store.dailyRevenue = 0;
      store.dailyCost = 0;
      store.dailyOverloaded = 0;
      store.dailyProfit = 0;
      continue;
    }
    const customersByType = storeCustomersByType[store.id] ?? {};
    const served = Object.values(customersByType).reduce(
      (s: number, n) => s + (n ?? 0),
      0
    );
    const revenue = Math.round(storeServedRevenue[store.id]);
    const cons = countCustomersByType(customersByType);
    const brand = newState.brands.find((b) => b.id === store.brandId)!;
    brand.supplies.clothesDetergent = Math.max(0, brand.supplies.clothesDetergent - cons.clothes);
    brand.supplies.shoesDetergent = Math.max(0, brand.supplies.shoesDetergent - cons.shoes);

    const fixedCost = storeDailyTotalCost(store);

    store.dailyCustomers = served;
    store.dailyRevenue = revenue;
    store.dailyCost = fixedCost;
    store.dailyOverloaded = storeOverloadedCount[store.id] + storeSupplyShortage[store.id];
    store.dailyProfit = revenue;

    const bs = brandStats.get(store.brandId)!;
    bs.revenue += revenue;
    bs.profit += revenue;
    bs.rent += fixedCost;
    bs.overloaded += store.dailyOverloaded;
    bs.served += served;
    const mCust = storeMemberCustomers[store.id] ?? 0;
    bs.memberServed += mCust;
    bs.nonMemberServed += Math.max(0, served - mCust);
  }

  // ========== 4. 更新品牌状态 ==========
  // 4.1 市占率排名奖励口碑（基于今日【客户数市占率】served/totalServed，从高到低第1+0.3第2+0.1第3-0.1第4-0.3；反垄断阈值30%也对齐此口径）
  const rankedBrands = [...newState.brands].sort((a, b) => {
    const sa = brandStats.get(a.id)!.served;
    const sb = brandStats.get(b.id)!.served;
    return sb - sa;
  });
  const denomServed = Math.max(1, totalServed);

  // —— 连续无操作挂机口碑惩罚（仅限玩家）——
  // 触发纯挂机 = 「今日没做过任何主动操作」（consecutiveIdleDays ≠ -1）
  //    且「今日客流没有明显过载」（< OVERLOAD_LOAD_RATIO×总容量；如果客流都超 120% 满店溢出了说明店真的很忙，不算你摆烂，清零 idle 天）
  // 连续纯挂机 IDLE_TRIGGER_DAYS 天后，每天扣 IDLE_REP_PENALTY_PER_DAY 口碑（上限每日 −4）。
  const prevIdle = Math.max(0, newState.consecutiveIdleDays ?? 0);
  const noActionToday = (newState.consecutiveIdleDays ?? 0) !== -1;
  const playerServedToday = Math.max(0, brandStats.get("player")?.served ?? 0);
  const playerCapacitySum = newState.stores
    .filter((s) => s.brandId === "player")
    .reduce((sum, s) => sum + storeEffectiveCapacity(s), 0);
  const fullyLoaded = playerServedToday >= playerCapacitySum * OVERLOAD_LOAD_RATIO;
  const pureIdleToday = noActionToday && !fullyLoaded;
  const idleDays = pureIdleToday ? prevIdle + 1 : 0;
  newState.consecutiveIdleDays = idleDays;

  for (const brand of newState.brands) {
    const bs = brandStats.get(brand.id)!;
    const netProfit = bs.revenue - bs.rent;
    bs.profit = netProfit;
    brand.money += netProfit;
    if (netProfit < 0) brand.consecutiveLossDays += 1;
    else brand.consecutiveLossDays = 0;
    if (brand.money < 0) brand.bankruptDays += 1;
    else brand.bankruptDays = 0;

    const rank = rankedBrands.findIndex((b) => b.id === brand.id);
    const rankReward =
      rank >= 0 && rank < REP_SHARE_RANK_REWARDS.length
        ? REP_SHARE_RANK_REWARDS[rank]
        : 0;
    const todayShare = Math.max(0, Math.min(1, bs.served / denomServed));
    if (todayShare >= 0.30) {
      brand.consecutiveMonopolyDays = (brand.consecutiveMonopolyDays ?? 0) + 1;
    } else {
      brand.consecutiveMonopolyDays = 0;
    }
    const cumMul = 1 + (brand.consecutiveMonopolyDays ?? 0) * 0.15;
    const antitrustRepPenalty = Math.max(0, todayShare - 0.30) * 38 * (0.85 + Math.random() * 0.3) * cumMul;
    const idleRepPenalty = brand.isPlayer
      ? Math.min(4, Math.max(0, idleDays - (IDLE_TRIGGER_DAYS - 1)) * IDLE_REP_PENALTY_PER_DAY)
      : 0;

    brand.reputation = Math.max(
      0,
      Math.min(
        100,
        brand.reputation -
          bs.overloaded * REP_OVERLOAD_PENALTY * 0.01 +
          (bs.served > 0 ? REP_LOAD_GAIN : 0) +
          (brand.pricing.clothes < avgPrice ? REP_LOW_PRICE_GAIN : 0) -
          (brand.pricing.clothes > avgPrice * 1.3 ? REP_HIGH_PRICE_PENALTY : 0) -
          MARKETING_BOOST_DECAY * 0.2 +
          rankReward -
          antitrustRepPenalty -
          idleRepPenalty
      )
    );

    brand.marketingBoost = Math.max(0, brand.marketingBoost - MARKETING_BOOST_DECAY);

    const convRate =
      brand.reputation >= 70 ? MEMBER_CONV_ON_HIGH_REP : MEMBER_CONV_ON_LOW_REP;
    const newMembers = Math.round(bs.served * convRate);
    brand.loyalty.memberCount = brand.loyalty.memberCount + newMembers;
    brand.loyalty.activeMembers = Math.min(
      brand.loyalty.memberCount,
      brand.loyalty.activeMembers + newMembers
    );
    const memberFeeToday = Math.round((MEMBERSHIP_FEE * brand.loyalty.memberCount) / 365);
    brand.money += memberFeeToday;
    bs.memberFee = memberFeeToday;

    if (!brand.isPlayer) {
      if (brand.supplies.clothesDetergent < 30) {
        const buyC = 120;
        const costC = buyC * brand.supplies.priceClothes;
        brand.supplies.clothesDetergent += buyC;
        brand.money -= costC;
      }
      if (brand.supplies.shoesDetergent < 30) {
        const buyS = 120;
        const costS = buyS * brand.supplies.priceShoes;
        brand.supplies.shoesDetergent += buyS;
        brand.money -= costS;
      }
    }
  }

  // ========== 5. 快照 ==========
  const marketShares: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  const revenues: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  const profits: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  const memberCustomers: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  const nonMemberCustomers: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  for (const brand of newState.brands) {
    const bs = brandStats.get(brand.id)!;
    const netProfit = bs.revenue - bs.rent + bs.memberFee;
    bs.profit = netProfit;
    revenues[brand.id] = bs.revenue;
    profits[brand.id] = netProfit;
    memberCustomers[brand.id] = bs.memberServed;
    nonMemberCustomers[brand.id] = bs.nonMemberServed;
    marketShares[brand.id] = totalServed === 0 ? 1 / newState.brands.length : bs.served / totalServed;
  }
  const snapshotPlayer = newState.brands.find((b) => b.id === "player")!;
  const snapshot: DailySnapshot = {
    day: newState.day,
    marketShares,
    revenues,
    profits,
    totalDemand,
    eventType: ev?.type,
    supplyPrices: {
      clothesDetergent: snapshotPlayer.supplies.priceClothes,
      shoesDetergent: snapshotPlayer.supplies.priceShoes,
    },
    memberCustomers,
    nonMemberCustomers,
  };
  newState.history = [...newState.history, snapshot].slice(-30);

  // ========== 6. 胜负检查 ==========
  const cumulativeProfit = newState.history.reduce(
    (sum, h) => sum + (h.profits?.player ?? 0),
    0
  );
  const player = snapshotPlayer;

  // 🚩 强制 30 天经营周期到期：Day 刚好等于 WIN_DAY_LIMIT（30）结算当天，无论是否破产/口碑崩，只要没赢就直接结束
  if (newState.day >= WIN_DAY_LIMIT) {
    if (marketShares.player >= WIN_MARKET_SHARE) {
      newState.gameOver = {
        win: true,
        reason: `30 天内市场份额达到 ${Math.round(marketShares.player * 100)}%，闪电胜利！`,
      };
    } else if (cumulativeProfit >= WIN_PROFIT_TOTAL) {
      newState.gameOver = {
        win: true,
        reason: `30 天内累计利润突破 $${cumulativeProfit.toLocaleString()}，财源广进！`,
      };
    } else if (player.money < 2000 || player.consecutiveLossDays >= LOSE_CONSECUTIVE_LOSS_DAYS) {
      newState.gameOver = { win: false, reason: "30 天经营周期到期，但你此前已因连续亏损或资金见底破产！" };
    } else if (player.reputation <= LOSE_REP_LOW) {
      newState.gameOver = { win: false, reason: "30 天经营周期到期，但你此前口碑崩盘顾客流失，品牌难以为继！" };
    } else {
      // 存活到了第 30 天，但没达成利润目标 → 强制结束（未达标 = 失败）
      newState.gameOver = {
        win: false,
        reason: `30 天经营周期到期，未达成胜利条件（累计利润 $${cumulativeProfit.toLocaleString()} < $${WIN_PROFIT_TOTAL.toLocaleString()}）`,
      };
    }
    return newState;
  }

  // Day < 30：允许提前闪胜（达成任一即可赢）或提前破产/口碑崩盘（提前失败）
  if (marketShares.player >= WIN_MARKET_SHARE) {
    newState.gameOver = {
      win: true,
      reason: `提前闪电胜利：市场份额 ${Math.round(marketShares.player * 100)}%（目标 ${Math.round(WIN_MARKET_SHARE * 100)}%）！`,
    };
    return newState;
  }
  if (cumulativeProfit >= WIN_PROFIT_TOTAL) {
    newState.gameOver = {
      win: true,
      reason: `提前闪电胜利：累计利润突破 $${cumulativeProfit.toLocaleString()}（目标 $${WIN_PROFIT_TOTAL.toLocaleString()}）！`,
    };
    return newState;
  }
  if (player.money < 2000 || player.consecutiveLossDays >= LOSE_CONSECUTIVE_LOSS_DAYS) {
    newState.gameOver = { win: false, reason: "连续亏损或资金见底，品牌破产！" };
    return newState;
  }
  if (player.reputation <= LOSE_REP_LOW) {
    newState.gameOver = { win: false, reason: "口碑跌入谷底，顾客再也不回来了！" };
    return newState;
  }

  return newState;
}
