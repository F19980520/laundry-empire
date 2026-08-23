import {
  COST_FLOOR,
  FINISH_BUILD_COST,
  MARKETING_BOOST_DECAY,
  MEMBER_DISCOUNT,
  GRID_W,
  GRID_H,
  landValueCostMultiplier,
  OPEN_STORE_BASE_COST,
  roundToPriceStep,
} from "./constants";
import { isBuildableTile } from "./helpers";
import type { Brand, GameState, Pricing, StoreUnit } from "./types";

function scalePricing(p: Pricing, factor: number): Pricing {
  return {
    clothes: Math.max(COST_FLOOR.clothes, roundToPriceStep(p.clothes * factor)),
    shoes: Math.max(COST_FLOOR.shoes, roundToPriceStep(p.shoes * factor)),
  };
}

function landCostAt(x: number, y: number): number {
  const lv = landValueCostMultiplier(x, y);
  return Math.max(100, Math.round((OPEN_STORE_BASE_COST * lv) / 500) * 500);
}

function findEmptySpot(
  state: GameState,
  bias: "center" | "corner" = "corner"
): { x: number; y: number } | undefined {
  const occupied = new Set(state.stores.map((s) => `${s.x},${s.y}`));
  const candidates: { x: number; y: number; density: number }[] = [];
  for (let y = 1; y < GRID_H; y += 2) {
    for (let x = 1; x < GRID_W; x += 2) {
      if (isBuildableTile(x, y) && !occupied.has(`${x},${y}`)) {
        const d = landValueCostMultiplier(x, y);
        candidates.push({ x, y, density: d });
      }
    }
  }
  if (candidates.length === 0) return undefined;
  if (bias === "center") {
    candidates.sort((a, b) => b.density - a.density);
    return candidates[0];
  }
  candidates.sort((a, b) => a.density - b.density);
  return candidates[0];
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function aiDecide(
  brand: Brand,
  state: GameState
): { patch: Partial<Brand>; newStores?: StoreUnit[] } {
  if (brand.isPlayer) return { patch: {} };
  const player = state.brands.find((b) => b.id === "player");
  if (!player) return { patch: {} };

  const boost = Math.max(0, brand.marketingBoost - MARKETING_BOOST_DECAY);
  const newStores: StoreUnit[] = [];

  const avgClothes =
    state.brands.reduce((s, b) => s + b.pricing.clothes, 0) / state.brands.length;

  if (brand.aiProfile === "lowPrice") {
    const factor = brand.pricing.clothes > avgClothes ? 0.9 : 1.0;
    const newPricing = scalePricing(brand.pricing, factor > 1 ? 1 : factor === 1 ? 0.95 : factor);
    const patch: Partial<Brand> = {
      pricing: newPricing,
      marketingBoost: boost,
      memberPricing: {
        clothes: Math.max(COST_FLOOR.clothes, roundToPriceStep(newPricing.clothes * MEMBER_DISCOUNT)),
        shoes: Math.max(COST_FLOOR.shoes, roundToPriceStep(newPricing.shoes * MEMBER_DISCOUNT)),
      },
    };
    if (state.day > 3 && state.day % 4 === 0) {
      const spot = findEmptySpot(state, "corner");
      if (spot) {
        const total = landCostAt(spot.x, spot.y) + FINISH_BUILD_COST + 500;
        if (brand.money > total) {
          const newStore: StoreUnit = {
            id: uid(),
            brandId: brand.id,
            name: `${brand.name} ${["分店", "社区店", "便利站", "形象店"][Math.floor(Math.random() * 4)]}`,
            level: 2,
            x: spot.x,
            y: spot.y,
            opensOnDay: state.day + 1,
            dailyCustomers: 0,
            dailyRevenue: 0,
            dailyCost: 0,
            dailyOverloaded: 0,
            dailyProfit: 0,
            malfunctionToday: false,
            capacityBonus: 0,
          };
          newStores.push(newStore);
          patch.money = (patch.money ?? brand.money) - total;
        }
      }
    }
    return { patch, newStores };
  }

  if (brand.aiProfile === "quality") {
    const newPricing = scalePricing(
      {
        clothes: avgClothes,
        shoes: player.pricing.shoes,
      },
      1.15
    );
    const patch: Partial<Brand> = {
      pricing: newPricing,
      memberPricing: {
        clothes: Math.max(COST_FLOOR.clothes, roundToPriceStep(newPricing.clothes * MEMBER_DISCOUNT)),
        shoes: Math.max(COST_FLOOR.shoes, roundToPriceStep(newPricing.shoes * MEMBER_DISCOUNT)),
      },
      marketingBoost: boost,
    };
    if (state.day % 7 === 0 && brand.money > 8000) {
      patch.money = (patch.money ?? brand.money) - 3500;
      patch.reputation = Math.min(100, (patch.reputation ?? brand.reputation) + 4);
    }
    if (state.day > 5 && state.day % 8 === 0) {
      const spot = findEmptySpot(state, "center");
      if (spot) {
        const total = landCostAt(spot.x, spot.y) + FINISH_BUILD_COST + 1000;
        if (brand.money > total) {
          const newStore: StoreUnit = {
            id: uid(),
            brandId: brand.id,
            name: `${brand.name} ${["旗舰店", "精品店", "形象店", "旗舰店"][Math.floor(Math.random() * 4)]}`,
            level: 2,
            x: spot.x,
            y: spot.y,
            opensOnDay: state.day + 1,
            dailyCustomers: 0,
            dailyRevenue: 0,
            dailyCost: 0,
            dailyOverloaded: 0,
            dailyProfit: 0,
            malfunctionToday: false,
            capacityBonus: 0,
          };
          newStores.push(newStore);
          patch.money = (patch.money ?? brand.money) - total;
        }
      }
    }
    return { patch, newStores };
  }

  if (brand.aiProfile === "expansion") {
    const newPricing = scalePricing(player.pricing, 0.95);
    const patch: Partial<Brand> = {
      pricing: newPricing,
      memberPricing: {
        clothes: Math.max(COST_FLOOR.clothes, roundToPriceStep(newPricing.clothes * MEMBER_DISCOUNT)),
        shoes: Math.max(COST_FLOOR.shoes, roundToPriceStep(newPricing.shoes * MEMBER_DISCOUNT)),
      },
      marketingBoost: boost,
    };
    if (state.day > 2 && state.day % 3 === 0) {
      const spot = findEmptySpot(state, "corner");
      if (spot) {
        const total = landCostAt(spot.x, spot.y) + FINISH_BUILD_COST + 500;
        if (brand.money > total) {
          const newStore: StoreUnit = {
            id: uid(),
            brandId: brand.id,
            name: `${brand.name} ${["扩张店", "分号", "新店", "社区店"][Math.floor(Math.random() * 4)]}`,
            level: 2,
            x: spot.x,
            y: spot.y,
            opensOnDay: state.day + 1,
            dailyCustomers: 0,
            dailyRevenue: 0,
            dailyCost: 0,
            dailyOverloaded: 0,
            dailyProfit: 0,
            malfunctionToday: false,
            capacityBonus: 0,
          };
          newStores.push(newStore);
          patch.money = (patch.money ?? brand.money) - total;
        }
      }
    }
    return { patch, newStores };
  }

  return { patch: { marketingBoost: boost } };
}
