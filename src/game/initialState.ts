import { DEFAULT_PRICING, INITIAL_MONEY, MEMBERSHIP_FEE, MEMBER_DISCOUNT, DEFAULT_PRICE_CLOTHES_DETERGENT, DEFAULT_PRICE_SHOES_DETERGENT, INITIAL_DETERGENT_STOCK } from "./constants";
import { uid } from "./helpers";
import type { Brand, GameState, StoreUnit } from "./types";

function newStore(brandId: string, name: string, x: number, y: number): StoreUnit {
  return {
    id: uid("s_"),
    brandId: brandId as GameState["stores"][number]["brandId"],
    name,
    level: 2,
    x,
    y,
    opensOnDay: 0,
    dailyCustomers: 0,
    dailyRevenue: 0,
    dailyCost: 0,
    dailyOverloaded: 0,
    dailyProfit: 0,
    malfunctionToday: false,
    capacityBonus: 0,
  };
}

export function createInitialState(): GameState {
  const brands: Brand[] = [
    {
      id: "player",
      name: "绿洗（你）",
      color: "#22c55e",
      money: INITIAL_MONEY,
      reputation: 65,
      marketingBoost: 0,
      pricing: { ...DEFAULT_PRICING },
      memberPricing: { clothes: 10, shoes: 25 },
      bankruptDays: 0,
      consecutiveLossDays: 0,
      consecutiveMonopolyDays: 0,
      isPlayer: true,
      supplies: {
        clothesDetergent: INITIAL_DETERGENT_STOCK,
        shoesDetergent: INITIAL_DETERGENT_STOCK,
        priceClothes: DEFAULT_PRICE_CLOTHES_DETERGENT,
        priceShoes: DEFAULT_PRICE_SHOES_DETERGENT,
      },
      loyalty: {
        memberCount: 30,
        memberPool: 0,
        discountRate: MEMBER_DISCOUNT,
        membershipFee: MEMBERSHIP_FEE,
        activeMembers: 15,
        daysSinceNewMemberOffer: 0,
      },
      antiTrustFine: 0,
    },
    {
      id: "ai1",
      name: "红海洗衣",
      color: "#ef4444",
      money: INITIAL_MONEY + 15000,
      reputation: 55,
      marketingBoost: 0.1,
      pricing: { clothes: 10, shoes: 25 },
      memberPricing: { clothes: 10, shoes: 20 },
      aiProfile: "lowPrice",
      bankruptDays: 0,
      consecutiveLossDays: 0,
      consecutiveMonopolyDays: 0,
      isPlayer: false,
      supplies: {
        clothesDetergent: 200,
        shoesDetergent: 200,
        priceClothes: DEFAULT_PRICE_CLOTHES_DETERGENT,
        priceShoes: DEFAULT_PRICE_SHOES_DETERGENT,
      },
      loyalty: {
        memberCount: 30,
        memberPool: 0,
        discountRate: MEMBER_DISCOUNT,
        membershipFee: MEMBERSHIP_FEE,
        activeMembers: 15,
        daysSinceNewMemberOffer: 0,
      },
      antiTrustFine: 0,
    },
    {
      id: "ai2",
      name: "蓝致生活",
      color: "#3b82f6",
      money: INITIAL_MONEY + 15000,
      reputation: 72,
      marketingBoost: 0.1,
      pricing: { clothes: 15, shoes: 35 },
      memberPricing: { clothes: 15, shoes: 30 },
      aiProfile: "quality",
      bankruptDays: 0,
      consecutiveLossDays: 0,
      consecutiveMonopolyDays: 0,
      isPlayer: false,
      supplies: {
        clothesDetergent: 200,
        shoesDetergent: 200,
        priceClothes: DEFAULT_PRICE_CLOTHES_DETERGENT,
        priceShoes: DEFAULT_PRICE_SHOES_DETERGENT,
      },
      loyalty: {
        memberCount: 40,
        memberPool: 0,
        discountRate: MEMBER_DISCOUNT,
        membershipFee: MEMBERSHIP_FEE,
        activeMembers: 20,
        daysSinceNewMemberOffer: 0,
      },
      antiTrustFine: 0,
    },
    {
      id: "ai3",
      name: "紫金连锁",
      color: "#a855f7",
      money: INITIAL_MONEY + 20000,
      reputation: 62,
      marketingBoost: 0.15,
      pricing: { clothes: 10, shoes: 30 },
      memberPricing: { clothes: 10, shoes: 25 },
      aiProfile: "expansion",
      bankruptDays: 0,
      consecutiveLossDays: 0,
      consecutiveMonopolyDays: 0,
      isPlayer: false,
      supplies: {
        clothesDetergent: 200,
        shoesDetergent: 200,
        priceClothes: DEFAULT_PRICE_CLOTHES_DETERGENT,
        priceShoes: DEFAULT_PRICE_SHOES_DETERGENT,
      },
      loyalty: {
        memberCount: 30,
        memberPool: 0,
        discountRate: MEMBER_DISCOUNT,
        membershipFee: MEMBERSHIP_FEE,
        activeMembers: 15,
        daysSinceNewMemberOffer: 0,
      },
      antiTrustFine: 0,
    },
  ];

  const initialStores: { brandId: string; name: string; x: number; y: number }[] = [
    { brandId: "player", name: "绿洗 · 东南旗舰店", x: 13, y: 7 },
    { brandId: "ai1", name: "红海洗衣 · 东区1店", x: 11, y: 3 },
    { brandId: "ai1", name: "红海洗衣 · 东区2店", x: 11, y: 5 },
    { brandId: "ai2", name: "蓝致生活 · 西区1店", x: 3, y: 7 },
    { brandId: "ai2", name: "蓝致生活 · 西区2店", x: 1, y: 3 },
    { brandId: "ai3", name: "紫金连锁 · 南区店", x: 9, y: 7 },
    { brandId: "ai3", name: "紫金连锁 · 北区店", x: 3, y: 1 },
  ];

  const stores: StoreUnit[] = initialStores.map((cfg) =>
    newStore(cfg.brandId, cfg.name, cfg.x, cfg.y)
  );

  return {
    day: 0,
    autoPlay: false,
    speed: 1,
    paused: false,
    brands,
    stores,
    events: [],
    history: [],
    priceFloor: 0,
    selectedStoreId: undefined,
    tutorialSeen: false,
    dailyLogs: [],
    pendingDailyLogs: [],
    consecutiveIdleDays: 0,
    pendingOps: {
      supplyCost: 0,
      marketingCost: 0,
      marketingBoostQueued: false,
      supplyLogs: [],
    },
  };
}
