import { createInitialState } from "../src/game/initialState";
import { simulateDay } from "../src/game/simulate";
import { aiDecide } from "../src/game/ai";
import * as C from "../src/game/constants";
import { isBuildableTile } from "../src/game/helpers";
import { storeCapacity } from "../src/store/gameStore";
import type { GameState, Brand, StoreUnit, ClothType } from "../src/game/types";
import { GRID_W, GRID_H } from "../src/game/constants";

function clone<T>(s: T): T { return JSON.parse(JSON.stringify(s)); }
function uid(): string { return Math.random().toString(36).slice(2, 10); }

function landCostAt(x: number, y: number): number {
  const lv = C.landValueCostMultiplier(x, y);
  const raw = C.OPEN_STORE_BASE_COST * lv;
  return Math.max(100, Math.round(raw / 500) * 500);
}

function pickCenter(state: GameState) {
  const occ = new Set(state.stores.map(s => `${s.x},${s.y}`));
  let best: {x:number;y:number;d:number}|undefined;
  let bestD=-1;
  for(let y=1;y<GRID_H;y+=2) for(let x=1;x<GRID_W;x+=2) {
    if(!isBuildableTile(x,y))continue;
    if(occ.has(`${x},${y}`))continue;
    const d=C.landValueCostMultiplier(x,y);
    if(d>bestD){bestD=d;best={x,y,d};}
  }
  return best;
}

type S = "passive"|"balanced"|"aggressive";
function run(strategy:S):{profit:number;share:number}{
  let state = clone<GameState>(createInitialState());
  let lastMkt=-10;
  let cumProfit=0;
  let maxShare=0;
  for(let day=0;day<C.WIN_DAY_LIMIT;day++){
    state.consecutiveIdleDays=-1;
    const player=state.brands.find((b:Brand)=>b.isPlayer)!;
    const pStores=state.stores.filter(s=>s.brandId==="player");
    const openStores=pStores.filter(s=>state.day>=(s.opensOnDay??0));
    const mrent=openStores.reduce((s,st)=>s+C.storeDailyCost(st.level)*30,0);
    const safety=Math.max(8000,mrent*0.25);

    if(strategy==="balanced"){
      // 平衡策略：根据口碑智能定价（离散$5档位），定期营销，不扩张，谨慎升级
      // 衣服：口碑高(≥75)才提价到$15，否则$10赚口碑
      // 鞋子：口碑≥65提到$35（低于1.3×均价$39，安全），否则$30
      if(state.day>=2){
        const rep=player.reputation;
        // 衣服定价：$5步进，低于均价赚口碑，超过1.3×才罚
        if(rep>=75){
          player.pricing.clothes=15;
        }else{
          player.pricing.clothes=10;
        }
        // 鞋子定价：$35 < $30*1.3=$39，不会触发高价惩罚
        if(rep>=65){
          player.pricing.shoes=35;
        }else{
          player.pricing.shoes=30;
        }
        player.memberPricing.clothes=Math.max(C.COST_FLOOR.clothes,C.roundToPriceStep(player.pricing.clothes*C.MEMBER_DISCOUNT));
        player.memberPricing.shoes=Math.max(C.COST_FLOOR.shoes,C.roundToPriceStep(player.pricing.shoes*C.MEMBER_DISCOUNT));
      }
      // 营销：每7天一次，$2500/次
      if(state.day>=4&&state.day-lastMkt>=7&&player.money>=C.MARKETING_COST+safety){
        player.money-=C.MARKETING_COST;
        player.marketingBoost=Math.min(1,player.marketingBoost+C.MARKETING_BOOST_GAIN);
        player.reputation=Math.min(100,player.reputation+1);
        lastMkt=state.day;
      }
      // 不扩张！目标始终1家店
      // 升级：极其保守——连续多日满载+现金极其充裕才升Lv3
      for(const s of openStores){
        if(s.level>=3)continue; // 平衡派最多到Lv3
        if(s.level!==2)continue;
        const cost=C.upgradeCost(s.level);
        const cap=storeCapacity(s.level, false, s.capacityBonus||0);
        const util=s.dailyCustomers/cap;
        // 利用率>95%且过载>30%且现金>cost+30000安全垫 才升级
        if(util>0.95&&s.dailyOverloaded>s.dailyCustomers*0.3&&player.money>=cost+30000){
          s.level=(s.level+1)as 2|3|4|5;
          player.money-=cost;
        }
      }
    }else if(strategy==="aggressive"){
      // 激进策略：高溢价+高频营销+快速扩张+低安全垫（高风险高回报）
      if(state.day>=2){
        player.pricing.clothes=15;
        player.pricing.shoes=35;
        player.memberPricing.clothes=Math.max(C.COST_FLOOR.clothes,C.roundToPriceStep(player.pricing.clothes*C.MEMBER_DISCOUNT));
        player.memberPricing.shoes=Math.max(C.COST_FLOOR.shoes,C.roundToPriceStep(player.pricing.shoes*C.MEMBER_DISCOUNT));
      }
      // 每4天营销（更频繁）
      if(state.day>=3&&state.day-lastMkt>=4&&player.money>=C.MARKETING_COST+8000){
        player.money-=C.MARKETING_COST;
        player.marketingBoost=Math.min(1,player.marketingBoost+C.MARKETING_BOOST_GAIN);
        player.reputation=Math.min(100,player.reputation+1);
        lastMkt=state.day;
      }
      // 扩张：D8就开2店，D18开3店（更早、更激进）
      const tgt=state.day<8?1:state.day<18?2:3;
      if(openStores.length<tgt){
        const spot=pickCenter(state);
        if(spot){
          const total=landCostAt(spot.x,spot.y)+C.FINISH_BUILD_COST;
          if(player.money>=total+12000){ // 低安全垫，容易资金链断裂
            player.money-=total;
            state.stores.push({
              id:`p_${day}_${uid()}`,brandId:"player",name:`绿洗·${pStores.length+1}店`,level:2,
              x:spot.x,y:spot.y,opensOnDay:state.day+1,
              dailyCustomers:0,dailyRevenue:0,dailyCost:0,dailyOverloaded:0,dailyProfit:0,
              malfunctionToday:false,capacityBonus:0,
            });
          }
        }
      }
      // 升级：积极升级
      for(const s of openStores){
        if(s.level>=4)continue;
        const cost=C.upgradeCost(s.level);
        const cap=storeCapacity(s.level, false, s.capacityBonus||0);
        const util=s.dailyCustomers/cap;
        if(util>0.8&&player.money>=cost+10000){ // 低门槛就升级
          s.level=(s.level+1)as 2|3|4|5;
          player.money-=cost;
        }
      }
    }
    // passive: 完全不操作（不调价、不营销、不升级、不开店）

    // 补货逻辑（所有策略都补货）
    for(const kind of ["clothes","shoes"]as ClothType[]){
      const sk=kind==="clothes"?"clothesDetergent":"shoesDetergent";
      const pk=kind==="clothes"?"priceClothes":"priceShoes";
      if(player.supplies[sk]<30){
        const buy=strategy==="aggressive"?200:(strategy==="balanced"?100:120);
        const c=Math.round(buy*player.supplies[pk]);
        if(player.money>=c+2000){player.supplies[sk]+=buy;player.money-=c;}
        else{
          const sb=50;const sc=Math.round(sb*player.supplies[pk]);
          if(player.money>=sc+1500){player.supplies[sk]+=sb;player.money-=sc;}
        }
      }
    }
    state=simulateDay(state)as GameState;
    const bankrupt = state.gameOver && !state.gameOver.win;
    if(state.gameOver)(state as any).gameOver=undefined;
    for(const b of state.brands){
      if(b.isPlayer)continue;
      const d=aiDecide(b,state);
      Object.assign(b,d.patch);
      if(d.newStores)for(const ns of d.newStores)state.stores.push(ns as StoreUnit);
    }
    const lh=state.history?.[state.history.length-1];
    if(lh){
      cumProfit+=lh.profits?.player??0;
      const ms=lh.marketShares?.player??0;
      if(ms>maxShare)maxShare=ms;
    }
    if(bankrupt)break;
  }
  return {profit: Math.round(cumProfit), share: Math.round(maxShare*1000)/10};
}

const TARGETS = [24000, 26000, 28000, 30000, 31000, 32000, 33000, 34000];
const N = 300;
const strategies: S[] = ["passive","balanced","aggressive"];
const labels: Record<S,string> = {
  passive:"消极(仅补货不操作)",
  balanced:"平衡(口碑定价+定期营销+不扩张)",
  aggressive:"激进(高溢价+高频营销+2分店)"
};

console.log(`\n  胜率测试：N=${N}局/策略，当前参数：`);
console.log(`    租金 Lv2=$${C.storeDailyCost(2)}, Lv3=$${C.storeDailyCost(3)}`);
console.log(`    营销 $${C.MARKETING_COST}, 加成+${(C.MARKETING_BOOST_GAIN*100)}%, 衰减${(C.MARKETING_BOOST_DECAY*100)}%/天`);
console.log(`    装修费 $${C.FINISH_BUILD_COST}, 土地基准 $${C.OPEN_STORE_BASE_COST}`);
console.log(`    胜利日数 ${C.WIN_DAY_LIMIT}`);

const results: Record<S, {profits:number[], shares:number[]}> = {
  passive:{profits:[],shares:[]},balanced:{profits:[],shares:[]},aggressive:{profits:[],shares:[]}
};

const t0=Date.now();
for(const strat of strategies){
  for(let i=0;i<N;i++){
    const r=run(strat);
    results[strat].profits.push(r.profit);
    results[strat].shares.push(r.share);
  }
}

function pct(arr:number[],p:number){const s=[...arr].sort((a,b)=>a-b);const idx=Math.min(s.length-1,Math.floor(s.length*p));return s[idx];}

console.log(`\n  完成，耗时 ${((Date.now()-t0)/1000).toFixed(0)}s\n`);
console.log("=".repeat(100));
console.log("  利润分布：");
console.log(`  ${"策略".padEnd(32)} P10      P25      P50      P75      P90      MAX     亏损`);
for(const strat of strategies){
  const p=results[strat].profits;
  console.log(`  ${labels[strat].padEnd(30)} $${String(pct(p,0.1)).padStart(6)} $${String(pct(p,0.25)).padStart(6)} $${String(pct(p,0.5)).padStart(6)} $${String(pct(p,0.75)).padStart(6)} $${String(pct(p,0.9)).padStart(6)} $${String(pct(p,1)).padStart(6)} ${Math.round(p.filter(x=>x<0).length/N*100)}%`);
}
console.log("\n  市占分布：");
console.log(`  ${"策略".padEnd(32)} P50      P90      MAX`);
for(const strat of strategies){
  const s=results[strat].shares;
  console.log(`  ${labels[strat].padEnd(30)} ${String(pct(s,0.5)).padStart(5)}%  ${String(pct(s,0.9)).padStart(5)}%  ${String(pct(s,1)).padStart(5)}%`);
}

console.log("\n  胜率表（利润≥目标的比例）：");
console.log(`  ${"利润目标".padStart(10)} ${"消极".padStart(8)} ${"平衡".padStart(8)} ${"激进".padStart(8)} ${"平均".padStart(8)} ${"极差pp".padStart(8)}`);
for(const tgt of TARGETS){
  const wp=results.passive.profits.filter(p=>p>=tgt).length/N;
  const wb=results.balanced.profits.filter(p=>p>=tgt).length/N;
  const wa=results.aggressive.profits.filter(p=>p>=tgt).length/N;
  const avg=(wp+wb+wa)/3;
  const spread=Math.round((Math.max(wp,wb,wa)-Math.min(wp,wb,wa))*100);
  const star=Math.abs(wp-0.20)<0.06&&Math.abs(wb-0.20)<0.06?" ← 双20%":"";
  console.log(`  $${String(tgt).padStart(8)}  ${Math.round(wp*100).toString().padStart(6)}%  ${Math.round(wb*100).toString().padStart(6)}%  ${Math.round(wa*100).toString().padStart(6)}%  ${Math.round(avg*100).toString().padStart(6)}%  ${String(spread).padStart(6)}pp${star}`);
}
console.log("");
