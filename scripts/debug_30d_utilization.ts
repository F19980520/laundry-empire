import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import type { GameState } from "../src/game/types";
import { storeCapacity } from "../src/store/gameStore";

const cloneState = <T,>(s: T): T => JSON.parse(JSON.stringify(s));

let state = cloneState<GameState>(createInitialState());
const totalCapacityAll = () => state.stores.reduce((s, st) => s + storeCapacity(st.level, st.malfunctionToday), 0);
console.log("起始总容量 = 7 家店:", totalCapacityAll());

const printUtilSummary = () => {
  const player = state.stores.find((s) => s.brandId === "player")!;
  const aiStores = state.stores.filter((s) => s.brandId !== "player");
  const pCap = storeCapacity(player.level, player.malfunctionToday);
  let pOcc = `${player.dailyCustomers}/${pCap}  ${Math.round((player.dailyCustomers / pCap) * 100)}%`;
  if (player.dailyOverloaded > 0) pOcc += `  overflow=${player.dailyOverloaded}`;
  let totalServed = player.dailyCustomers;
  let totalCap = pCap;
  let totalOverflow = player.dailyOverloaded;
  let avgAiOcc = 0;
  for (const a of aiStores) {
    const c = storeCapacity(a.level, a.malfunctionToday);
    avgAiOcc += (a.dailyCustomers / c) * 100;
    totalServed += a.dailyCustomers;
    totalCap += c;
    totalOverflow += a.dailyOverloaded;
  }
  avgAiOcc /= aiStores.length;
  console.log(
    `D${String(state.day).padStart(2, "0")}  玩家=${pOcc}   AI平均利用率=${Math.round(avgAiOcc)}%   全城=${totalServed}/${totalCap}(${Math.round(
      (totalServed / totalCap) * 100
    )}%)   overflow=${totalOverflow}`
  );
};

for (let d = 0; d < 30; d++) {
  state = simulateDay(state) as GameState;
  if (d <= 9 || (d + 1) % 5 === 0 || state.gameOver) printUtilSummary();
  if (state.gameOver) {
    console.log("  gameOver:", state.gameOver);
    break;
  }
}
