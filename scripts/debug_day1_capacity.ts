import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import type { GameState } from "../src/game/types";
import { storeCapacity } from "../src/store/gameStore";
import { STORE_CAPACITY } from "../src/game/constants";

const cloneState = <T,>(s: T): T => JSON.parse(JSON.stringify(s));

let state = cloneState<GameState>(createInitialState());
console.log("初始容量表:", STORE_CAPACITY);
console.log("初始 1 号店:", state.stores[0]);
console.log("初始总需求?", "BASE_DAILY_DEMAND = 2700");

state = simulateDay(state) as GameState;
const day1 = state.day;
console.log(`\n=== D${day1} 客流分配 ===`);
let sumServed = 0;
let sumOverloaded = 0;
const playerStore = state.stores.find((s) => s.brandId === "player")!;
const capacity = storeCapacity(playerStore.level, playerStore.malfunctionToday);
const occ = capacity > 0 ? (playerStore.dailyCustomers / capacity) * 100 : 0;
console.log(
  `绿洗 Lv.${playerStore.level}: served=${playerStore.dailyCustomers}/${capacity}  利用率=${occ.toFixed(1)}%  overflow=${playerStore.dailyOverloaded}`
);
sumServed += playerStore.dailyCustomers;
sumOverloaded += playerStore.dailyOverloaded;
for (const aiS of state.stores.filter((s) => s.brandId !== "player")) {
  const c = storeCapacity(aiS.level, aiS.malfunctionToday);
  console.log(
    `${aiS.name} Lv.${aiS.level}: served=${aiS.dailyCustomers}/${c}  util=${((aiS.dailyCustomers / c) * 100).toFixed(1)}%  overflow=${aiS.dailyOverloaded}`
  );
  sumServed += aiS.dailyCustomers;
  sumOverloaded += aiS.dailyOverloaded;
}
console.log(`\n全城总 served=${sumServed}  overflow=${sumOverloaded}`);
