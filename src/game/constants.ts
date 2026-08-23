import type { BrandId, ClothType, Pricing } from "./types";

export const GRID_W = 15;
export const GRID_H = 11;
export const CELL = 36;

export interface DemandHub {
  x: number;
  y: number;
  /** 相对权重（中心更大 = 人口密度更高） */
  weight: number;
  /** 高斯扩散半径（单位=格）：数值越大覆盖越广 */
  sigma: number;
}

export const DEMAND_HUBS: DemandHub[] = [
  { x: 7, y: 5, weight: 2.6, sigma: 3.0 },
  { x: 1, y: 1, weight: 1.4, sigma: 2.0 },
  { x: GRID_W - 2, y: 1, weight: 1.4, sigma: 2.0 },
  { x: 1, y: GRID_H - 2, weight: 1.4, sigma: 2.0 },
  { x: GRID_W - 2, y: GRID_H - 2, weight: 1.4, sigma: 2.0 },
];

export const DENSITY_GRID_W = GRID_W;
export const DENSITY_GRID_H = GRID_H;

export function footTrafficDensity(x: number, y: number): number {
  let sum = 0;
  for (const h of DEMAND_HUBS) {
    const dx = x - h.x;
    const dy = y - h.y;
    const sigma2 = Math.max(0.0001, h.sigma * h.sigma);
    sum += h.weight * Math.exp(-(dx * dx + dy * dy) / (2 * sigma2));
  }
  return sum;
}

let _DENSITY_CACHE: Float64Array | null = null;
let _DENSITY_MAX: number = 0;
let _DENSITY_MIN: number = Infinity;

function computeDensityCache() {
  if (_DENSITY_CACHE) return;
  const arr = new Float64Array(DENSITY_GRID_W * DENSITY_GRID_H);
  let mx = -Infinity;
  let mn = Infinity;
  for (let y = 0; y < DENSITY_GRID_H; y++) {
    for (let x = 0; x < DENSITY_GRID_W; x++) {
      const d = footTrafficDensity(x, y);
      arr[y * DENSITY_GRID_W + x] = d;
      if (d > mx) mx = d;
      if (d < mn) mn = d;
    }
  }
  _DENSITY_CACHE = arr;
  _DENSITY_MAX = mx;
  _DENSITY_MIN = mn;
}

export function rawDensityAt(x: number, y: number): number {
  computeDensityCache();
  if (x < 0 || y < 0 || x >= DENSITY_GRID_W || y >= DENSITY_GRID_H) return 0;
  return _DENSITY_CACHE![y * DENSITY_GRID_W + x];
}

export function normalizedDensityAt(x: number, y: number): number {
  computeDensityCache();
  const raw = rawDensityAt(x, y);
  const range = Math.max(1e-6, _DENSITY_MAX - _DENSITY_MIN);
  return Math.max(0, Math.min(1, (raw - _DENSITY_MIN) / range));
}

export function landValueCostMultiplier(x: number, y: number): number {
  const nd = normalizedDensityAt(x, y);
  return 0.6 + nd * 1.4;
}

export const INITIAL_MONEY = 50000;

export const DEFAULT_PRICING: Pricing = {
  clothes: 10,
  shoes: 30,
};

export const COST_FLOOR: Pricing = {
  clothes: 5,
  shoes: 15,
};

export const CLOTH_DISTRIBUTION: Record<ClothType, number> = {
  clothes: 0.7,
  shoes: 0.3,
};

export const NON_MEMBER_CLOTH_DIST: Record<ClothType, number> = {
  clothes: 0.7,
  shoes: 0.3,
};

export const MEMBER_CLOTH_DIST: Record<ClothType, number> = {
  clothes: 0.35,
  shoes: 0.65,
};

export const PRICE_STEP = 5;
export function roundToPriceStep(v: number): number {
  return Math.max(0, Math.round(v / PRICE_STEP) * PRICE_STEP);
}

export const DETERGENT_PER_ITEM: Record<ClothType, "clothesDetergent" | "shoesDetergent"> = {
  clothes: "clothesDetergent",
  shoes: "shoesDetergent",
};

export const INITIAL_DETERGENT_STOCK = 100;
export const MAX_DETERGENT_STOCK = 500;
export const DEFAULT_PRICE_CLOTHES_DETERGENT = 5;
export const DEFAULT_PRICE_SHOES_DETERGENT = 10;

export const SUPPLY_BUY_PACKS = [50, 100, 200] as const;

export const STORE_CAPACITY: Record<number, number> = {
  1: 70,
  2: 150,
  3: 250,
  4: 380,
  5: 520,
};

export function storeDailyCost(level: number): number {
  switch (level) {
    case 1: return 750;
    case 2: return 1320;
    case 3: return 2100;
    case 4: return 2950;
    case 5: return 3900;
    default: return 750;
  }
}

export const OPEN_STORE_BASE_COST = 4000;
export const FINISH_BUILD_COST = 1000;

export function openStoreCost(level: number, landValue = 1): number {
  return OPEN_STORE_BASE_COST + 2000 * level * landValue;
}

export function upgradeCost(level: number): number {
  return 2000 + level * 1500;
}

export const REP_OVERLOAD_PENALTY = 0.5;
export const REP_LOAD_GAIN = 0.05;
export const REP_LOW_PRICE_GAIN = 0.15;
export const REP_HIGH_PRICE_PENALTY = 0.08;

export const REP_SHARE_RANK_REWARDS: readonly number[] = [0.3, 0.1, -0.1, -0.3];

export const BASE_DAILY_DEMAND = 720;
export const DEMAND_GROWTH_PER_DAY = 65.0;
export const DEMAND_PRICE_ELASTICITY = 0.004;

export const WEIGHT_PRICE_EXP = -1.5;
export const WEIGHT_DISTANCE_EXP = -1.2;

export const MARKETING_COST = 2500;
export const MARKETING_BOOST_GAIN = 0.40;
export const MARKETING_BOOST_DECAY = 0.05;

export const MEMBER_CONV_ON_HIGH_REP = 0.04;
export const MEMBER_CONV_ON_LOW_REP = 0.005;
export const MEMBERSHIP_FEE = 365;
export const MEMBER_DISCOUNT = 0.85;

export const ANTITRUST_THRESHOLD = 0.55;
export const ANTITRUST_FINE_RATE = 0.08;

// V4 蒙特卡洛（6 预设 × 1080 局 peak 分布）选出的平衡阈值：
// - 综合等权胜率：passive(纯摆烂)=0% / expansion(平衡流)=30% / aggressive(垄断流)=30% → 平均 20.0%（命中目标 20%）
// - 方案A：单一利润目标 $30,000，综合胜率约 20%（消极玩家~2%，积极扩张~75%）
export const WIN_MARKET_SHARE = 1.0;
export const WIN_DAY_LIMIT = 30;
export const WIN_PROFIT_TOTAL = 30000;
export const WIN_YEAR_END = 1825;
export const WIN_MIN_ASSETS_MULTIPLIER = 3;
export const LOSE_CONSECUTIVE_LOSS_DAYS = 20;
export const LOSE_REP_LOW = 10;
// 反挂机三参数（V4 固定：真·连续 7 天不操作且门店未满载 → 开始扣口碑）
export const IDLE_TRIGGER_DAYS = 7;
export const IDLE_REP_PENALTY_PER_DAY = 1.35;
export const OVERLOAD_LOAD_RATIO = 1.2;

export const BRAND_COLORS: Record<BrandId, string> = {
  player: "#22c55e",
  ai1: "#ef4444",
  ai2: "#3b82f6",
  ai3: "#a855f7",
};

export function avgPricingOf(brands: { pricing: Pricing }[]): number {
  const raw =
    brands.reduce((s, b) => s + b.pricing.clothes, 0) / Math.max(1, brands.length);
  return roundToPriceStep(raw);
}

export function clothTypeForCustomer(isMember: boolean): ClothType {
  const dist = isMember ? MEMBER_CLOTH_DIST : NON_MEMBER_CLOTH_DIST;
  return Math.random() < dist.clothes ? "clothes" : "shoes";
}
