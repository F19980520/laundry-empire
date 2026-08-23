import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import type { GameState } from "../src/game/types";

const cloneState = <T,>(s: T): T => JSON.parse(JSON.stringify(s));

for (let run = 1; run <= 5; run++) {
  let state = cloneState<GameState>(createInitialState());
  for (let d = 0; d < 60; d++) {
    state = simulateDay(state) as GameState;
    if (state.gameOver) {
      console.log(
        `Run${run}  结局于 D${String(state.day).padStart(2, "0")}  win=${state.gameOver.win ? "🎉" : "❌"}  reason: ${state.gameOver.reason.slice(0, 80)}`
      );
      break;
    }
  }
}
