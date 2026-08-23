export type BrandId = "player" | "ai1" | "ai2" | "ai3";

export type ClothType = "clothes" | "shoes";

export type Pricing = Record<ClothType, number>;

export type AIProfile = "lowPrice" | "quality" | "expansion";

export interface Supplies {
  clothesDetergent: number;
  shoesDetergent: number;
  priceClothes: number;
  priceShoes: number;
}

export interface Loyalty {
  memberCount: number;
  memberPool: number;
  discountRate: number;
  membershipFee: number;
  activeMembers: number;
  daysSinceNewMemberOffer: number;
}

export interface Brand {
  id: BrandId;
  name: string;
  color: string;
  money: number;
  reputation: number;
  marketingBoost: number;
  pricing: Pricing;
  memberPricing: Pricing;
  aiProfile?: AIProfile;
  bankruptDays: number;
  consecutiveLossDays: number;
  consecutiveMonopolyDays: number;
  isPlayer: boolean;
  supplies: Supplies;
  loyalty: Loyalty;
  antiTrustFine: number;
}

export interface StoreUnit {
  id: string;
  brandId: BrandId;
  name: string;
  level: 1 | 2 | 3 | 4 | 5;
  x: number;
  y: number;
  opensOnDay: number;
  dailyCustomers: number;
  dailyRevenue: number;
  dailyCost: number;
  dailyOverloaded: number;
  dailyProfit: number;
  malfunctionToday: boolean;
  capacityBonus: number;
}

export type EventType =
  | "rain"
  | "holiday"
  | "malfunction"
  | "policy"
  | "supplyShock"
  | "antitrust"
  | "celebrity"
  | "storm"
  | "newCompetitor"
  | "communityEvent"
  | "equipmentUpgrade"
  | "customerTrend"
  | "regulatoryInspection"
  | "brandCollaboration";

export interface CityEvent {
  id: string;
  day: number;
  type: EventType;
  title: string;
  description: string;
  effect: {
    demandMultiplier?: number;
    capacityDropStoreId?: string;
    priceFloor?: number;
    supplyPriceMul?: number;
    antitrustFine?: { brandId: BrandId; amount: number };
    reputationBoost?: { brandId: BrandId; amount: number };
    demandBoost?: number;
    reputationDrop?: { brandId: BrandId; amount: number };
    demandShift?: { brandId: BrandId; amount: number };
    freeEquipment?: { storeId: string };
    reputationGainAll?: number;
  };
}

export interface DailySnapshot {
  day: number;
  marketShares: Record<BrandId, number>;
  revenues: Record<BrandId, number>;
  profits: Record<BrandId, number>;
  totalDemand: number;
  eventType?: EventType;
  supplyPrices?: {
    clothesDetergent: number;
    shoesDetergent: number;
  };
  memberCustomers?: Record<BrandId, number>;
  nonMemberCustomers?: Record<BrandId, number>;
}

export interface DailyLog {
  id: string;
  day: number;
  brandId: string;
  storeName?: string;
  text: string;
  impact?: string;
  amount?: number;
  kind: "income" | "cost" | "marketing" | "supply" | "upgrade" | "downgrade" | "event" | "close" | "default";
}

export interface PendingOps {
  supplyCost: number;
  marketingCost: number;
  marketingBoostQueued: boolean;
  supplyLogs: Omit<DailyLog, "id" | "day">[];
  marketingLog?: Omit<DailyLog, "id" | "day">;
}

export interface GameState {
  day: number;
  autoPlay: boolean;
  speed: 1 | 2 | 4;
  paused: boolean;
  brands: Brand[];
  stores: StoreUnit[];
  events: CityEvent[];
  history: DailySnapshot[];
  priceFloor: number;
  gameOver?: { win: boolean; reason: string };
  selectedStoreId?: string;
  lastEvent?: CityEvent;
  tutorialSeen: boolean;
  dailyLogs: DailyLog[];
  pendingDailyLogs: DailyLog[];
  pendingBuildTile?: { x: number; y: number; paidOnDay: number; landPaid: number };
  todayBuiltStore?: { storeId: string; totalCost: number };
  consecutiveIdleDays: number;
  pendingOps: PendingOps;
}
