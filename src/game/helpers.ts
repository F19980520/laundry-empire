import {
  GRID_H,
  GRID_W,
  STORE_CAPACITY,
  storeDailyCost,
} from "./constants";
import type { Brand, ClothType, StoreUnit } from "./types";

export function isRoadTile(x: number, y: number): boolean {
  return x % 2 === 0 || y % 2 === 0;
}

export function isBuildableTile(x: number, y: number): boolean {
  if (x < 1 || y < 1 || x >= GRID_W - 1 || y >= GRID_H - 1) return false;
  return !isRoadTile(x, y);
}

export function storeEffectiveCapacity(store: StoreUnit): number {
  let cap = (STORE_CAPACITY[store.level] ?? 0) + (store.capacityBonus ?? 0);
  if (store.malfunctionToday) cap = Math.round(cap * 0.6);
  return cap;
}

export function storeDailyTotalCost(store: StoreUnit): number {
  return storeDailyCost(store.level);
}

export interface SupplyConsumption {
  clothes: number;
  shoes: number;
}

export function countCustomersByType(
  customersByType: Partial<Record<ClothType, number>>
): SupplyConsumption {
  return {
    clothes: customersByType.clothes ?? 0,
    shoes: customersByType.shoes ?? 0,
  };
}

export function uid(prefix = "id"): string {
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${r}${Date.now().toString(36).slice(-4)}`;
}

export function brandEffectiveCapacity(
  brand: Brand,
  state: { stores: StoreUnit[] }
): number {
  const brandStores = state.stores.filter((s) => s.brandId === brand.id);
  return brandStores.reduce(
    (s, st) => s + storeEffectiveCapacity(st),
    0
  );
}
