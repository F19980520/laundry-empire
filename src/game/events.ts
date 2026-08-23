import type { CityEvent, GameState } from "./types";

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

type EventGen = (s: GameState) => CityEvent | null;

const EVENT_WEIGHTED: Array<{ weight: number; gen: EventGen }> = [
  {
    weight: 8,
    gen: (s) => ({
      id: uid(),
      day: s.day,
      type: "rain",
      title: "阴雨连绵",
      description: "雨天洗衣需求 +15%",
      effect: { demandMultiplier: 1.15 },
    }),
  },
  {
    weight: 6,
    gen: (s) => ({
      id: uid(),
      day: s.day,
      type: "storm",
      title: "暴风雨来袭",
      description: "极端天气，洗衣需求 +40%，但交通受阻",
      effect: { demandMultiplier: 1.4 },
    }),
  },
  {
    weight: 6,
    gen: (s) => ({
      id: uid(),
      day: s.day,
      type: "holiday",
      title: "周末节假日",
      description: "居民时间充裕，需求 +50%",
      effect: { demandMultiplier: 1.5 },
    }),
  },
  {
    weight: 5,
    gen: (s) => {
      const playerStores = s.stores.filter((x) => x.brandId === "player");
      if (playerStores.length === 0) return null;
      const target = playerStores[Math.floor(Math.random() * playerStores.length)];
      return {
        id: uid(),
        day: s.day,
        type: "malfunction",
        title: `${target.name} 设备故障`,
        description: "洗涤机组检修，今日容量下降 40%",
        effect: { capacityDropStoreId: target.id },
      };
    },
  },
  {
    weight: 5,
    gen: (s) => {
      const floor = 5 + Math.floor(Math.random() * 3) * 5;
      return {
        id: uid(),
        day: s.day,
        type: "policy",
        title: "价格管制",
        description: `政府设定最低限价 $${floor}/件，低于限价将被警告`,
        effect: { priceFloor: floor },
      };
    },
  },
  {
    weight: 4,
    gen: (s) => ({
      id: uid(),
      day: s.day,
      type: "supplyShock",
      title: "化工原料涨价",
      description: "石油/化工原料涨价，采购价 +30%",
      effect: { supplyPriceMul: 1.3 },
    }),
  },
  {
    weight: 3,
    gen: (s) => ({
      id: uid(),
      day: s.day,
      type: "supplyShock",
      title: "供应链利好",
      description: "国产洗涤剂降价，采购价 -15%",
      effect: { supplyPriceMul: 0.85 },
    }),
  },
  {
    weight: 4,
    gen: (s) => {
      const candidates = s.brands.filter((b) => b.reputation > 55);
      if (candidates.length === 0) {
        return {
          id: uid(),
          day: s.day,
          type: "celebrity",
          title: "知名博主洗衣测评",
          description: "博主深度测评各家洗衣效果，全行业关注度提升（需求 +10%）",
          effect: { demandMultiplier: 1.1 },
        };
      }
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      return {
        id: uid(),
        day: s.day,
        type: "celebrity",
        title: `网红探店 · ${target.name}`,
        description: "生活类博主探店，该品牌客流 +10%，口碑 +3",
        effect: {
          demandMultiplier: 1.1,
          reputationBoost: { brandId: target.id, amount: 3 },
        },
      };
    },
  },
  {
    weight: 3,
    gen: (s) => {
      const candidates = s.brands.filter((b) => b.id !== "player");
      if (candidates.length === 0) return null;
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      const loss = 0.08 + Math.random() * 0.12;
      return {
        id: uid(),
        day: s.day,
        type: "newCompetitor",
        title: `${target.name} 低价促销`,
        description: `${target.name} 开展 ${Math.round(loss * 100)}% 折扣促销，分流客人至该品牌`,
        effect: { demandShift: { brandId: target.id, amount: loss }, supplyPriceMul: 1 },
      };
    },
  },
  {
    weight: 3,
    gen: (s) => {
      const playerStores = s.stores.filter((x) => x.brandId === "player");
      if (playerStores.length > 0) {
        const store = playerStores[Math.floor(Math.random() * playerStores.length)];
        return {
          id: uid(),
          day: s.day,
          type: "equipmentUpgrade",
          title: `${store.name} 获赠新设备`,
          description: "设备商赞助一台新洗衣机，该店容量永久 +20",
          effect: { freeEquipment: { storeId: store.id } },
        };
      }
      const aiStores = s.stores.filter((st) => st.brandId !== "player");
      if (aiStores.length === 0) return null;
      const store = aiStores[Math.floor(Math.random() * aiStores.length)];
      return {
        id: uid(),
        day: s.day,
        type: "equipmentUpgrade",
        title: `${store.name} 获赠新设备`,
        description: "设备商赞助一台新洗衣机，该店容量永久 +20",
        effect: { freeEquipment: { storeId: store.id } },
      };
    },
  },
  {
    weight: 2,
    gen: (s) => {
      const candidates = s.brands.filter((b) => b.id !== "player");
      if (candidates.length === 0) return null;
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      const amount = 4 + Math.floor(Math.random() * 8);
      return {
        id: uid(),
        day: s.day,
        type: "regulatoryInspection",
        title: `${target.name} 卫生检查不达标`,
        description: `${target.name} 因卫生问题被处罚，口碑 -${amount}`,
        effect: { reputationDrop: { brandId: target.id, amount } },
      };
    },
  },
  {
    weight: 3,
    gen: (s) => {
      const gain = 1 + Math.floor(Math.random() * 3);
      return {
        id: uid(),
        day: s.day,
        type: "customerTrend",
        title: "环保意识兴起",
        description: `消费者偏好环保洗衣，全行业口碑 +${gain}，价格敏感度降低`,
        effect: { reputationGainAll: gain },
      };
    },
  },
  {
    weight: 2,
    gen: (s) => {
      const allStores = s.stores;
      if (allStores.length === 0) return null;
      const store = allStores[Math.floor(Math.random() * allStores.length)];
      return {
        id: uid(),
        day: s.day,
        type: "brandCollaboration",
        title: `${store.name} 获跨界合作`,
        description: "本地咖啡店联名洗衣服务，该品牌客流 +15%",
        effect: { demandBoost: 0.15 },
      };
    },
  },
  {
    weight: 2,
    gen: (s) => {
      let topId: "player" | "ai1" | "ai2" | "ai3" = "player";
      let topShare = 0;
      const last = s.history[s.history.length - 1];
      if (last) {
        (Object.keys(last.marketShares) as (keyof typeof last.marketShares)[]).forEach((k) => {
          if (last.marketShares[k] > topShare) {
            topShare = last.marketShares[k];
            topId = k;
          }
        });
      }
      const brand = s.brands.find((b) => b.id === topId);
      const fine = topShare >= 0.5 && brand ? Math.round(brand.money * 0.06) : 1500;
      const name = brand ? brand.name : "某品牌";
      return {
        id: uid(),
        day: s.day,
        type: "antitrust",
        title: topShare >= 0.5
          ? `反垄断调查 · ${name} 被罚`
          : `市场整治 · ${name} 被约谈`,
        description: topShare >= 0.5
          ? `市场份额 ${Math.round(topShare * 100)}%，罚款 $${fine}`
          : `监管部门抽查经营合规性，${name} 合规整改罚款 $${fine}`,
        effect: { antitrustFine: { brandId: topId, amount: fine } },
      };
    },
  },
  {
    weight: 4,
    gen: (s) => {
      const r = Math.random();
      if (r < 0.35) {
        return {
          id: uid(),
          day: s.day,
          type: "rain",
          title: "多云转小雨",
          description: "居民积压衣物清洗，洗衣需求 +10%",
          effect: { demandMultiplier: 1.1 },
        };
      }
      if (r < 0.6) {
        const gain = 1 + Math.floor(Math.random() * 2);
        return {
          id: uid(),
          day: s.day,
          type: "customerTrend",
          title: "洗衣团购风潮",
          description: `社群拼团带来关注度，全行业口碑 +${gain}`,
          effect: { reputationGainAll: gain },
        };
      }
      if (r < 0.82) {
        return {
          id: uid(),
          day: s.day,
          type: "supplyShock",
          title: "物流配送波动",
          description: "洗涤剂到货节奏波动，采购价 +8%",
          effect: { supplyPriceMul: 1.08 },
        };
      }
      return {
        id: uid(),
        day: s.day,
        type: "policy",
        title: "行业协会抽检",
        description: "行业协会抽检合规门店，合规品牌口碑 +1",
        effect: { reputationGainAll: 1 },
      };
    },
  },
];

export function rollDailyEvent(state: GameState): CityEvent | undefined {
  const candidates: Array<{ idx: number; cumulativeWeight: number }> = [];
  let total = 0;
  for (let i = 0; i < EVENT_WEIGHTED.length; i++) {
    total += EVENT_WEIGHTED[i].weight;
    candidates.push({ idx: i, cumulativeWeight: total });
  }
  if (total <= 0) return undefined;

  for (let attempt = 0; attempt < 200; attempt++) {
    const r = Math.random() * total;
    let pick = 0;
    for (let k = 0; k < candidates.length; k++) {
      if (candidates[k].cumulativeWeight >= r) {
        pick = candidates[k].idx;
        break;
      }
    }
    const e = EVENT_WEIGHTED[pick].gen(state);
    if (e) return e;
  }

  return {
    id: uid(),
    day: state.day,
    type: "customerTrend",
    title: "日常经营波动",
    description: "消费者洗衣节奏平稳略升，全行业口碑 +1",
    effect: { reputationGainAll: 1 },
  };
}
