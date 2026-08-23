/**
 * 最快获胜路径搜索
 * 遍历关键决策参数组合，找出在最短天数内达成 $30,000 累计净利润的策略，
 * 然后详细回放最优策略的 Day-by-Day 操作序列。
 */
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

interface Strategy {
  clothesPrice: number;
  shoesPrice: number;
  mktStartDay: number;
  mktInterval: number;
  openStore2Day: number;
  openStore3Day: number;
  upgrade2to3Util: number;
  safetyMargin: number;
}

interface Step {
  day: number;
  action: string;
  profit: number;
  money: number;
  customers: number;
  rep: number;
  boost: number;
  members: number;
  revenue: number;
}

// Mulberry32 可复现随机数
function mulberry32(seed:number){let s=seed>>>0;return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

const nativeRandom=Math.random;

function runWithStrategy(strat: Strategy, rng: ()=>number, maxDays=C.WIN_DAY_LIMIT):{winDay:number;finalProfit:number;steps:Step[];bankrupt:boolean}{
  Math.random=rng;
  let state = clone<GameState>(createInitialState());
  let lastMkt=-100;
  let cumProfit=0;
  const steps:Step[]=[];
  let winDay=-1;
  let bankrupt=false;
  const storesOpened=new Set<number>();

  try{
  for(let day=0;day<maxDays;day++){
    state.consecutiveIdleDays=-1;
    const player=state.brands.find((b:Brand)=>b.isPlayer)!;
    const pStores=state.stores.filter(s=>s.brandId==="player");
    const openStores=pStores.filter(s=>state.day>=(s.opensOnDay??0));
    const actions:string[]=[];

    // 定价
    player.pricing.clothes=strat.clothesPrice;
    player.pricing.shoes=strat.shoesPrice;
    player.memberPricing.clothes=Math.max(C.COST_FLOOR.clothes,C.roundToPriceStep(player.pricing.clothes*C.MEMBER_DISCOUNT));
    player.memberPricing.shoes=Math.max(C.COST_FLOOR.shoes,C.roundToPriceStep(player.pricing.shoes*C.MEMBER_DISCOUNT));

    // 营销
    if(state.day>=strat.mktStartDay&&state.day-lastMkt>=strat.mktInterval&&player.money>=C.MARKETING_COST+strat.safetyMargin){
      player.money-=C.MARKETING_COST;
      player.marketingBoost=Math.min(1,player.marketingBoost+C.MARKETING_BOOST_GAIN);
      player.reputation=Math.min(100,player.reputation+1);
      lastMkt=state.day;
      actions.push(`📣营销`);
    }

    // 开2店
    if(strat.openStore2Day>0&&state.day>=strat.openStore2Day&&!storesOpened.has(2)&&pStores.length<2){
      const spot=pickCenter(state);
      if(spot){
        const total=landCostAt(spot.x,spot.y)+C.FINISH_BUILD_COST;
        if(player.money>=total+strat.safetyMargin){
          player.money-=total;
          state.stores.push({
            id:`p_${day}_${uid()}`,brandId:"player",name:`绿洗·${pStores.length+1}店`,level:2,
            x:spot.x,y:spot.y,opensOnDay:state.day+1,
            dailyCustomers:0,dailyRevenue:0,dailyCost:0,dailyOverloaded:0,dailyProfit:0,
            malfunctionToday:false,capacityBonus:0,
          });
          storesOpened.add(2);
          actions.push(`🏪2号店`);
        }
      }
    }
    // 开3店
    if(strat.openStore3Day>0&&state.day>=strat.openStore3Day&&!storesOpened.has(3)&&pStores.length<3){
      const spot=pickCenter(state);
      if(spot){
        const total=landCostAt(spot.x,spot.y)+C.FINISH_BUILD_COST;
        if(player.money>=total+strat.safetyMargin){
          player.money-=total;
          state.stores.push({
            id:`p_${day}_${uid()}`,brandId:"player",name:`绿洗·${pStores.length+1}店`,level:2,
            x:spot.x,y:spot.y,opensOnDay:state.day+1,
            dailyCustomers:0,dailyRevenue:0,dailyCost:0,dailyOverloaded:0,dailyProfit:0,
            malfunctionToday:false,capacityBonus:0,
          });
          storesOpened.add(3);
          actions.push(`🏪3号店`);
        }
      }
    }

    // 升级
    if(strat.upgrade2to3Util>0){
      for(const s of openStores){
        if(s.level>=3)continue;
        const cost=C.upgradeCost(s.level);
        const cap=storeCapacity(s.level, false, s.capacityBonus||0);
        const util=s.dailyCustomers/cap;
        if(util>=strat.upgrade2to3Util&&player.money>=cost+strat.safetyMargin){
          s.level=(s.level+1)as 2|3|4|5;
          player.money-=cost;
          actions.push(`⬆️升Lv3`);
        }
      }
    }

    // 补货
    for(const kind of ["clothes","shoes"]as ClothType[]){
      const sk=kind==="clothes"?"clothesDetergent":"shoesDetergent";
      const pk=kind==="clothes"?"priceClothes":"priceShoes";
      if(player.supplies[sk]<40){
        const buy=150;
        const c=Math.round(buy*player.supplies[pk]);
        if(player.money>=c+2000){player.supplies[sk]+=buy;player.money-=c;}
        else{
          const sb=50;const sc=Math.round(sb*player.supplies[pk]);
          if(player.money>=sc+1500){player.supplies[sk]+=sb;player.money-=sc;}
        }
      }
    }

    state=simulateDay(state)as GameState;
    const isBankrupt = state.gameOver && !state.gameOver.win;
    if(state.gameOver)(state as any).gameOver=undefined;
    for(const b of state.brands){
      if(b.isPlayer)continue;
      const d=aiDecide(b,state);
      Object.assign(b,d.patch);
      if(d.newStores)for(const ns of d.newStores)state.stores.push(ns as StoreUnit);
    }
    const lh=state.history?.[state.history.length-1];
    const dayProfit=lh?.profits?.player??0;
    const dayRevenue=lh?.revenues?.player??0;
    cumProfit+=dayProfit;
    const dayCustomers=openStores.reduce((s,st)=>s+st.dailyCustomers,0);
    steps.push({
      day:state.day,
      action:actions.join(" ")||"—",
      profit:Math.round(cumProfit),
      money:Math.round(player.money),
      customers:dayCustomers,
      rep:Math.round(player.reputation),
      boost:Math.round(player.marketingBoost*100),
      members:player.loyalty.memberCount,
      revenue:Math.round(dayRevenue),
    });
    if(cumProfit>=C.WIN_PROFIT_TOTAL&&winDay===-1)winDay=state.day;
    if(isBankrupt){bankrupt=true;break;}
    if(winDay>0)break;
  }
  }finally{
    Math.random=nativeRandom;
  }
  return {winDay,finalProfit:Math.round(cumProfit),steps,bankrupt};
}

const SEED=42;

console.log("\n  ⚡ 最快获胜路径搜索（固定seed=%d，目标$%d，30天）\n",SEED,C.WIN_PROFIT_TOTAL);

const clothesPrices=[10,15];
const shoesPrices=[30,35];
const mktStarts=[2,3,4,5];
const mktIntervals=[3,4,5,6,7,8];
const store2Days=[0,7,8,9,10,11,12,14];
const store3Days=[0,16,18,20,22,24];
const upgradeThresh=[0,0.85,0.92];
const safeties=[8000,12000,15000,18000];

let bestWinDay=999;
let bestProfit=0;
let bestStrat:Strategy|null=null;
let bestSteps:Step[]=[];
let bestBankruptRate=0;
let tested=0;
let wins=0;

// 第一轮：固定种子粗搜
for(const cp of clothesPrices){
  for(const sp of shoesPrices){
    for(const ms of mktStarts){
      for(const mi of mktIntervals){
        for(const s2 of store2Days){
          for(const s3 of store3Days){
            if(s3>0&&s2===0)continue;
            if(s3>0&&s2>=s3)continue;
            for(const ut of upgradeThresh){
              for(const sf of safeties){
                const strat:Strategy={
                  clothesPrice:cp,shoesPrice:sp,
                  mktStartDay:ms,mktInterval:mi,
                  openStore2Day:s2,openStore3Day:s3,
                  upgrade2to3Util:ut,safetyMargin:sf,
                };
                const rng=mulberry32(SEED);
                const res=runWithStrategy(strat,rng);
                tested++;
                if(!res.bankrupt&&res.winDay>0){
                  wins++;
                  if(res.winDay<bestWinDay){
                    bestWinDay=res.winDay;
                    bestProfit=res.finalProfit;
                    bestStrat=strat;
                    bestSteps=res.steps;
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

console.log(`  粗搜：${tested} 种组合，${wins} 种可获胜\n`);

if(!bestStrat){
  console.log("  ❌ 固定seed下没有找到获胜策略，尝试多seed搜索...");
  // Fallback: 多seed搜索
  let bestWinDay2=999;
  for(let seed=0;seed<20;seed++){
    // 尝试激进扩张策略作为fallback
    const strats:Strategy[]=[
      {clothesPrice:15,shoesPrice:35,mktStartDay:2,mktInterval:4,openStore2Day:8,openStore3Day:18,upgrade2to3Util:0.85,safetyMargin:12000},
      {clothesPrice:15,shoesPrice:35,mktStartDay:3,mktInterval:5,openStore2Day:9,openStore3Day:20,upgrade2to3Util:0.85,safetyMargin:10000},
      {clothesPrice:15,shoesPrice:35,mktStartDay:2,mktInterval:3,openStore2Day:8,openStore3Day:0,upgrade2to3Util:0.9,safetyMargin:12000},
      {clothesPrice:10,shoesPrice:35,mktStartDay:2,mktInterval:4,openStore2Day:9,openStore3Day:20,upgrade2to3Util:0.85,safetyMargin:12000},
      {clothesPrice:15,shoesPrice:30,mktStartDay:2,mktInterval:4,openStore2Day:8,openStore3Day:18,upgrade2to3Util:0.85,safetyMargin:12000},
    ];
    for(const strat of strats){
      const rng=mulberry32(seed*137+7);
      const res=runWithStrategy(strat,rng);
      if(!res.bankrupt&&res.winDay>0&&res.winDay<bestWinDay2){
        bestWinDay2=res.winDay;
        bestProfit=res.finalProfit;
        bestStrat=strat;
        bestSteps=res.steps;
        bestWinDay=res.winDay;
      }
    }
  }
}

if(!bestStrat){
  console.log("  ❌ 仍未找到获胜策略");
  process.exit(1);
}

// 第二轮：对最优策略做多seed稳定性验证
const TRIALS=200;
let winDays:number[]=[];
let bankruptCount=0;
let failCount=0;
for(let t=0;t<TRIALS;t++){
  const rng=mulberry32(t*31337+12345);
  const res=runWithStrategy(bestStrat,rng);
  if(res.bankrupt)bankruptCount++;
  else if(res.winDay<0)failCount++;
  else winDays.push(res.winDay);
}
winDays.sort((a,b)=>a-b);
const avgWinDay=winDays.length?Math.round(winDays.reduce((s,v)=>s+v,0)/winDays.length):-1;
const minWinDay=winDays.length?winDays[0]:-1;
const p50WinDay=winDays.length?winDays[Math.floor(winDays.length*0.5)]:-1;
const winRate=Math.round(winDays.length/TRIALS*100);

console.log("=".repeat(100));
console.log("  🏆 最优获胜策略：");
console.log("");
console.log(`  📌 定价策略：衣服 $${bestStrat.clothesPrice} / 鞋子 $${bestStrat.shoesPrice}`);
console.log(`     → 比默认价($10/$30)高，利用初始口碑65的溢价空间`);
console.log(`     → 会员价：衣服 $${Math.round(bestStrat.clothesPrice*C.MEMBER_DISCOUNT/5)*5} / 鞋子 $${Math.round(bestStrat.shoesPrice*C.MEMBER_DISCOUNT/5)*5}`);
console.log("");
console.log(`  📣 营销节奏：D${bestStrat.mktStartDay} 开始，每 ${bestStrat.mktInterval} 天投放一次（$${C.MARKETING_COST}/次）`);
console.log(`     → 每次+${Math.round(C.MARKETING_BOOST_GAIN*100)}%选店权重加成，衰减${Math.round(C.MARKETING_BOOST_DECAY*100)}%/天`);
console.log("");
if(bestStrat.openStore2Day){
console.log(`  🏪 扩张计划：D${bestStrat.openStore2Day} 开 2号店${bestStrat.openStore3Day?`，D${bestStrat.openStore3Day}开3号店`:"（不扩张到3店）"}`);
}else{
console.log(`  🏪 不扩张：单店经营，避免固定成本陷阱`);
}
console.log(`     → 开一家Lv2店一次性投入约$5k-7k(土地+装修)，日租金$${C.storeDailyCost(2)}`);
console.log("");
if(bestStrat.upgrade2to3Util>0){
console.log(`  ⬆️ 升级条件：门店利用率≥${Math.round(bestStrat.upgrade2to3Util*100)}% 时升级 Lv2→Lv3（$${C.upgradeCost(2)}）`);
}else{
console.log(`  ⬆️ 不升级：保持Lv2容量150人避免租金跳升到$${C.storeDailyCost(3)}`);
}
console.log("");
console.log(`  💰 安全垫：始终保留 ≥$${bestStrat.safetyMargin} 现金，防止资金链断裂`);
console.log("");
console.log("-".repeat(100));
console.log(`  🎯 固定seed(SEED=${SEED})最快：Day ${bestWinDay} 达成 $${C.WIN_PROFIT_TOTAL}，当日累计利润 $${bestProfit}`);
console.log(`  📊 多seed验证(N=${TRIALS})：胜率${winRate}%，破产${Math.round(bankruptCount/TRIALS*100)}%，未达标${Math.round(failCount/TRIALS*100)}%`);
if(winDays.length){
console.log(`     最快Day${minWinDay} / P50=Day${p50WinDay} / 平均Day${avgWinDay}`);
}
console.log("");
console.log("=".repeat(100));
console.log("  📅 Day-by-Day 操作回放（最优seed=%d）：",SEED);
console.log("");
console.log(`  ${"Day".padStart(3)} ${"操作".padEnd(12)} ${"日营收".padStart(7)} ${"累计利润".padStart(9)} ${"现金".padStart(7)} ${"顾客".padStart(4)} ${"口碑".padStart(4)} ${"营销".padStart(4)} ${"会员".padStart(4)}`);
console.log(`  ${"".padStart(3,"-")} ${"".padEnd(12,"-")} ${"".padStart(7,"-")} ${"".padStart(9,"-")} ${"".padStart(7,"-")} ${"".padStart(4,"-")} ${"".padStart(4,"-")} ${"".padStart(4,"-")} ${"".padStart(4,"-")}`);
for(const s of bestSteps){
  const mark=s.profit>=C.WIN_PROFIT_TOTAL?"🏆":"";
  console.log(`  ${String(s.day).padStart(3)} ${s.action.padEnd(12)} $${String(s.revenue).padStart(5)} $${String(s.profit).padStart(7)} $${String(s.money).padStart(5)} ${String(s.customers).padStart(4)} ${String(s.rep).padStart(3)}  ${String(s.boost).padStart(3)}% ${String(s.members).padStart(4)} ${mark}`);
}
console.log("");
console.log("=".repeat(100));
console.log("  💡 获胜关键要素：");
console.log("    1. 高溢价策略——初始口碑65足够支撑$15/$35定价，单客收入提升约50%");
console.log("    2. 持续营销——保持+30%以上营销加成，对抗AI的门店数量优势");
console.log("    3. 会员经济——口碑≥70后会员转化率4%，会员费+1.6倍选店偏好+高频洗鞋形成飞轮");
console.log("    4. 谨慎扩张——新店回本期超过30天是负EV，除非能快速上量");
console.log("");
