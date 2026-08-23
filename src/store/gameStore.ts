import { create } from "zustand";
import { createInitialState } from "../game/initialState";
import { simulateDay } from "../game/simulate";
import { aiDecide } from "../game/ai";
import {
  COST_FLOOR,
  FINISH_BUILD_COST,
  MARKETING_BOOST_GAIN,
  MARKETING_COST,
  MEMBER_DISCOUNT,
  OPEN_STORE_BASE_COST,
  STORE_CAPACITY,
  MAX_DETERGENT_STOCK,
  landValueCostMultiplier,
  roundToPriceStep,
  upgradeCost,
} from "../game/constants";
import { loadGame, resetGame, saveGame } from "../game/save";
import { isBuildableTile, uid } from "../game/helpers";
import type { BrandId, ClothType, DailyLog, EventType, GameState, StoreUnit } from "../game/types";

export function startBuildLandCost(x: number, y: number): number {
  const lv = landValueCostMultiplier(x, y);
  const raw = OPEN_STORE_BASE_COST * lv;
  return Math.max(100, Math.round(raw / 500) * 500);
}

export function closeStoreRefund(store: { level: number }): number {
  return Math.round(3000 + 2500 * store.level * 0.3);
}


interface GameActions {
  nextDay: () => DailyLog[];
  toggleAutoPlay: () => void;
  drainOneLog: () => void;
  setSpeed: (s: 1 | 2 | 4) => void;
  setPricing: (cloth: ClothType, value: number, type: "normal" | "member") => void;
  upgradeStore: (storeId: string) => boolean;
  downgradeStore: (storeId: string) => boolean;
  openNewStore: (x: number, y: number, level?: 1 | 2 | 3 | 4 | 5) => boolean;
  buildStoreAt: (x: number, y: number) => boolean;
  undoBuild: () => boolean;
  closeStore: (storeId: string) => void;
  buySupplies: (kind: "clothes" | "shoes", amount: number) => boolean;
  runMarketing: () => boolean;
  selectStore: (id?: string) => void;
  doReset: () => void;
  dismissGameOverModal: () => void;
  loadFromSave: () => boolean;
  markTutorialSeen: () => void;
  resetTutorial: () => void;
}

function applyAIDecisions(state: GameState): GameState {
  let newState: GameState = {
    ...state,
    brands: state.brands.map((b) => ({ ...b })),
    stores: [...state.stores],
  };

  for (const brand of newState.brands) {
    if (brand.isPlayer) continue;
    const decision = aiDecide(brand, newState);
    Object.assign(brand, decision.patch);
    if (decision.newStores && decision.newStores.length > 0) {
      for (const newStore of decision.newStores) {
        newState.stores.push(newStore);
      }
    }
  }
  return newState;
}

export const useGameStore = create<GameState & GameActions>((set, get) => ({
  ...createInitialState(),

  _appendLog(entry: Omit<import("../game/types").DailyLog, "id" | "day">) {
    const state = get();
    const newLog: import("../game/types").DailyLog = {
      id: uid("log_"),
      day: state.day,
      ...entry,
    };
    set({ dailyLogs: [newLog, ...state.dailyLogs].slice(0, 60) });
  },

  nextDay: () => {
    const current = get();

    const pendingSupplyCost = current.pendingOps.supplyCost;
    const pendingMarketingCost = current.pendingOps.marketingCost;
    const applyMarketing = current.pendingOps.marketingBoostQueued;
    const pendingSupplyLogs = current.pendingOps.supplyLogs;
    const pendingMarketingLog = current.pendingOps.marketingLog;

    const preparedState: GameState = {
      ...current,
      brands: current.brands.map((b) => {
        if (!b.isPlayer) return { ...b, pricing: { ...b.pricing }, memberPricing: { ...b.memberPricing }, supplies: { ...b.supplies }, loyalty: { ...b.loyalty } };
        return {
          ...b,
          pricing: { ...b.pricing },
          memberPricing: { ...b.memberPricing },
          supplies: { ...b.supplies },
          loyalty: { ...b.loyalty },
          money: b.money - pendingSupplyCost - pendingMarketingCost,
          marketingBoost: applyMarketing
            ? Math.min(1, b.marketingBoost + MARKETING_BOOST_GAIN)
            : b.marketingBoost,
          reputation: applyMarketing
            ? Math.min(100, b.reputation + 1)
            : b.reputation,
        };
      }),
      pendingOps: {
        supplyCost: 0,
        marketingCost: 0,
        marketingBoostQueued: false,
        supplyLogs: [],
        marketingLog: undefined,
      },
      todayBuiltStore: undefined,
      pendingBuildTile: undefined,
    };

    let next = simulateDay(preparedState);
    next = applyAIDecisions(next);

    const storeLogs: import("../game/types").DailyLog[] = [];

    for (const brand of next.brands) {
      const brandStores = next.stores
        .filter((st) => st.brandId === brand.id)
        .sort((a, b) => b.dailyRevenue - a.dailyRevenue);

      const totalCustomers = brandStores.reduce((s, st) => s + st.dailyCustomers, 0);
      const totalRevenue = brandStores.reduce((s, st) => s + st.dailyRevenue, 0);
      const totalRent = brandStores.reduce((s, st) => s + st.dailyCost, 0);
      const totalProfit = totalRevenue - totalRent;

      if (totalCustomers > 0) {
        storeLogs.push({
          id: uid("log_"),
          day: next.day,
          brandId: brand.id,
          text: `${brand.name} 总接待 ${totalCustomers} 位，营收 $${Math.round(totalRevenue)}，经营利润 ${totalProfit >= 0 ? "+" : ""}$${Math.round(totalProfit)}`,
          kind: totalProfit >= 0 ? "income" : "cost",
          amount: totalProfit,
        });
      }
    }

    for (const entry of pendingSupplyLogs) {
      storeLogs.push({ id: uid("log_"), day: next.day, ...entry });
    }
    if (pendingMarketingLog) {
      storeLogs.push({ id: uid("log_"), day: next.day, ...pendingMarketingLog });
    }

    if (next.lastEvent && next.lastEvent.day === next.day) {
      const ev = next.lastEvent;
      const titleMap: Record<EventType, string> = {
        rain: "☔ 阴雨连绵",
        storm: "🌪 暴风雨来袭",
        holiday: "🎉 周末节假日",
        malfunction: "⚠ 设备故障",
        policy: "📜 价格管制",
        supplyShock: "📦 供应链波动",
        antitrust: "⚖ 反垄断调查",
        celebrity: "✨ 网红探店",
        newCompetitor: "🔻 竞品促销",
        communityEvent: "🏘 社区事件",
        equipmentUpgrade: "🧺 设备升级",
        customerTrend: "🌱 消费趋势变化",
        regulatoryInspection: "🔍 卫生检查",
        brandCollaboration: "🤝 跨界合作",
      };
      const eventBrand: BrandId =
        ev.effect.antitrustFine?.brandId ||
        ev.effect.reputationBoost?.brandId ||
        "player";
      storeLogs.push({
        id: uid("log_"),
        day: next.day,
        brandId: eventBrand,
        text: `${titleMap[ev.type]}：${ev.title}`,
        impact: ev.description,
        kind: "event" as const,
      });
    }

    const aiNewStores = next.stores.filter(
      (st) => st.brandId !== "player" && st.dailyCustomers === 0 && st.dailyRevenue === 0
    );
    if (next.day < 60) {
      for (const aiStore of aiNewStores.slice(0, 1)) {
        const b = next.brands.find((br) => br.id === aiStore.brandId);
        storeLogs.push({
          id: uid("log_"),
          day: next.day,
          brandId: aiStore.brandId as BrandId,
          storeName: aiStore.name,
          text: `${b?.name || "AI"}新开门店「${aiStore.name}」(Lv.${aiStore.level})`,
          kind: "upgrade" as const,
        });
      }
    }

    const pendingTotalCost = pendingSupplyCost + pendingMarketingCost;
    if (pendingTotalCost > 0 && next.history.length > 0) {
      const lastSnap = next.history[next.history.length - 1];
      lastSnap.profits = {
        ...lastSnap.profits,
        player: lastSnap.profits.player - pendingTotalCost,
      };
    }

    next = {
      ...next,
      pendingDailyLogs: [...storeLogs, ...next.pendingDailyLogs],
      dailyLogs: next.dailyLogs.slice(0, 60),
    };

    set(next);
    saveGame(next);
    return storeLogs;
  },

  toggleAutoPlay: () => set((s) => ({ autoPlay: !s.autoPlay })),

  drainOneLog: () => {
    const state = get();
    if (state.pendingDailyLogs.length === 0) return;
    const [head, ...rest] = state.pendingDailyLogs;
    set({
      pendingDailyLogs: rest,
      dailyLogs: [head, ...state.dailyLogs].slice(0, 60),
    });
  },

  setSpeed: (speed) => set({ speed }),

  setPricing: (cloth, value, type = "normal") =>
    set((s) => {
      const floor = Math.max(s.priceFloor, COST_FLOOR[cloth]);
      const v = Math.max(floor, roundToPriceStep(value));
      const player = s.brands.find((b) => b.isPlayer)!;
      const memberV = Math.max(COST_FLOOR[cloth], roundToPriceStep(v * MEMBER_DISCOUNT));
      return {
        consecutiveIdleDays: -1,
        brands: s.brands.map((b) =>
          b.isPlayer
            ? {
                ...b,
                pricing: type === "normal" ? { ...b.pricing, [cloth]: v } : b.pricing,
                memberPricing:
                  type === "normal"
                    ? { ...b.memberPricing, [cloth]: memberV }
                    : b.memberPricing,
              }
            : b
        ),
      };
    }),

  upgradeStore: (storeId) => {
    const prev = get();
    const storeBefore = prev.stores.find((x) => x.id === storeId);
    if (!storeBefore || storeBefore.brandId !== "player" || storeBefore.level >= 5) return false;
    const cost = upgradeCost(storeBefore.level);
    const playerBefore = prev.brands.find((b) => b.isPlayer)!;
    if (playerBefore.money < cost) return false;
    set((s) => {
      const store = s.stores.find((x) => x.id === storeId)!;
      const log: DailyLog = {
        id: uid("log_"),
        day: s.day,
        brandId: "player",
        storeName: store.name,
        text: `${store.name} 升级至 Lv.${store.level + 1}，投入 $${cost}`,
        kind: "upgrade",
        amount: -cost,
      };
      return {
        consecutiveIdleDays: -1,
        brands: s.brands.map((b) => (b.isPlayer ? { ...b, money: b.money - cost } : b)),
        stores: s.stores.map((x) =>
          x.id === storeId ? { ...x, level: (x.level + 1) as 2 | 3 | 4 | 5 } : x
        ),
        dailyLogs: [...s.dailyLogs, log],
      };
    });
    return true;
  },

  downgradeStore: (storeId) => {
    const prev = get();
    const store = prev.stores.find((x) => x.id === storeId);
    if (!store || store.brandId !== "player" || store.level <= 1) return false;
    const refund = Math.round(upgradeCost(store.level - 1) * 0.5);
    set((s) => ({
      consecutiveIdleDays: -1,
      brands: s.brands.map((b) => (b.isPlayer ? { ...b, money: b.money + refund } : b)),
      stores: s.stores.map((x) =>
        x.id === storeId ? { ...x, level: (x.level - 1) as 1 | 2 | 3 | 4 } : x
      ),
      dailyLogs: [
        ...s.dailyLogs,
        {
          id: uid("log_"),
          day: s.day,
          brandId: "player",
          storeName: store.name,
          text: `${store.name} 降级至 Lv.${store.level - 1}，回本 $${refund}`,
          kind: "downgrade",
          amount: refund,
        },
      ],
    }));
    return true;
  },

  openNewStore: (x, y, level = 2) => {
    const s = get();
    if (s.stores.some((st) => st.x === x && st.y === y)) return false;
    if (s.todayBuiltStore) return false;
    const player = s.brands.find((b) => b.isPlayer)!;
    const landCost = startBuildLandCost(x, y);
    const totalCost = landCost + FINISH_BUILD_COST;
    if (player.money < totalCost) return false;
    if (!isBuildableTile(x, y)) return false;
    const id = uid("s_");
    const newStore: StoreUnit = {
      id,
      brandId: "player",
      name: `绿洗 · 第${s.stores.filter((st) => st.brandId === "player").length + 1}店`,
      level: level as 1 | 2 | 3 | 4 | 5,
      x,
      y,
      opensOnDay: s.day + 1,
      dailyCustomers: 0,
      dailyRevenue: 0,
      dailyCost: 0,
      dailyOverloaded: 0,
      dailyProfit: 0,
      malfunctionToday: false,
      capacityBonus: 0,
    };
    set({
      consecutiveIdleDays: -1,
      brands: s.brands.map((b) => (b.isPlayer ? { ...b, money: b.money - totalCost } : b)),
      stores: [...s.stores, newStore],
      todayBuiltStore: { storeId: id, totalCost },
      dailyLogs: [
        {
          id: uid("log_"),
          day: s.day,
          brandId: "player",
          storeName: newStore.name,
          text: `新建「${newStore.name}」(Lv.${level})，总投资 $${totalCost}（地价 $${landCost} + 装修 $${FINISH_BUILD_COST}），次日开业`,
          kind: "upgrade" as const,
          amount: -totalCost,
        },
        ...s.dailyLogs,
      ].slice(0, 60),
    });
    saveGame(get());
    return true;
  },

  buildStoreAt: (x, y) => {
    return get().openNewStore(x, y, 2);
  },

  undoBuild: () => {
    const s = get();
    if (!s.todayBuiltStore) return false;
    const built = s.todayBuiltStore;
    const store = s.stores.find((st) => st.id === built.storeId);
    if (!store) return false;
    set({
      consecutiveIdleDays: -1,
      brands: s.brands.map((b) =>
        b.isPlayer ? { ...b, money: b.money + built.totalCost } : b
      ),
      stores: s.stores.filter((st) => st.id !== built.storeId),
      todayBuiltStore: undefined,
      dailyLogs: [
        {
          id: uid("log_"),
          day: s.day,
          brandId: "player",
          text: `撤回建造「${store.name}」，全额退款 $${built.totalCost}`,
          kind: "default" as const,
          amount: built.totalCost,
        },
        ...s.dailyLogs,
      ].slice(0, 60),
    });
    saveGame(get());
    return true;
  },

  closeStore: (storeId) =>
    set((s) => {
      const store = s.stores.find((x) => x.id === storeId);
      if (!store || store.brandId !== "player") return s;
      const playerStores = s.stores.filter((st) => st.brandId === "player");
      if (playerStores.length <= 1) return s;
      const refund = closeStoreRefund(store);
      const log: DailyLog = {
        id: uid("log_"),
        day: s.day,
        brandId: "player",
        storeName: store.name,
        text: `关闭「${store.name}」，回收 $${refund}`,
        kind: "close",
        amount: refund,
      };
      return {
        consecutiveIdleDays: -1,
        brands: s.brands.map((b) => (b.isPlayer ? { ...b, money: b.money + refund } : b)),
        stores: s.stores.filter((x) => x.id !== storeId),
        selectedStoreId: s.selectedStoreId === storeId ? undefined : s.selectedStoreId,
        dailyLogs: [log, ...s.dailyLogs].slice(0, 60),
      };
    }),

  buySupplies: (kind, amount) => {
    const s = get();
    const player = s.brands.find((b) => b.isPlayer)!;
    const stockKey = kind === "clothes" ? "clothesDetergent" : "shoesDetergent";
    const priceKey = kind === "clothes" ? "priceClothes" : "priceShoes";
    const label = kind === "clothes" ? "衣服清洁剂" : "鞋子清洁剂";
    const icon = kind === "clothes" ? "👕" : "👟";
    const curStock = player.supplies[stockKey];
    if (curStock + amount > MAX_DETERGENT_STOCK) return false;
    const pricePerUnit = player.supplies[priceKey];
    const totalCost = Math.round(amount * pricePerUnit);
    const alreadyCommitted = s.pendingOps.supplyCost + s.pendingOps.marketingCost;
    if (player.money < totalCost + alreadyCommitted) return false;
    const logEntry: Omit<DailyLog, "id" | "day"> = {
      brandId: "player",
      text: `${icon} 采购${label} ${amount} 份，合计 $${totalCost}（单价 $${pricePerUnit}）`,
      kind: "supply" as const,
      amount: -totalCost,
    };
    set({
      consecutiveIdleDays: -1,
      brands: s.brands.map((b) =>
        b.isPlayer
          ? {
              ...b,
              supplies: { ...b.supplies, [stockKey]: b.supplies[stockKey] + amount },
            }
          : b
      ),
      pendingOps: {
        ...s.pendingOps,
        supplyCost: s.pendingOps.supplyCost + totalCost,
        supplyLogs: [...s.pendingOps.supplyLogs, logEntry],
      },
    });
    saveGame(get());
    return true;
  },

  runMarketing: () => {
    const s = get();
    const player = s.brands.find((b) => b.isPlayer)!;
    const alreadyCommitted = s.pendingOps.supplyCost + s.pendingOps.marketingCost;
    if (player.money < MARKETING_COST + alreadyCommitted) return false;
    if (s.pendingOps.marketingBoostQueued) return false;
    const logEntry: Omit<DailyLog, "id" | "day"> = {
      brandId: "player",
      text: `📢 发起营销活动，花费 $${MARKETING_COST}，客流加成 +${Math.round(MARKETING_BOOST_GAIN * 100)}%，口碑 +1`,
      kind: "marketing" as const,
      amount: -MARKETING_COST,
    };
    set({
      consecutiveIdleDays: -1,
      pendingOps: {
        ...s.pendingOps,
        marketingCost: s.pendingOps.marketingCost + MARKETING_COST,
        marketingBoostQueued: true,
        marketingLog: logEntry,
      },
    });
    saveGame(get());
    return true;
  },

  selectStore: (id) => set({ selectedStoreId: id }),

  doReset: () => {
    resetGame();
    set({ ...createInitialState() });
  },

  dismissGameOverModal: () =>
    set((s) => ({
      gameOver: undefined,
    })),

  loadFromSave: () => {
    const saved = loadGame();
    if (saved) {
      set(saved);
      return true;
    }
    return false;
  },

  markTutorialSeen: () => set({ tutorialSeen: true }),
  resetTutorial: () => set({ tutorialSeen: false }),
}));

export function storeCapacity(level: number, malfunctionToday: boolean, bonus: number = 0): number {
  const base = (STORE_CAPACITY[level] ?? 0) + bonus;
  return malfunctionToday ? Math.round(base * 0.6) : base;
}
