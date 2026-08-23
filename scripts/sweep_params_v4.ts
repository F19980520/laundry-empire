import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONSTANTS_PATH = resolve(__dirname, "../src/game/constants.ts");
const originalConstants = readFileSync(CONSTANTS_PATH, "utf8");

type Preset = {
  name: string;
  winProfit: number;
  winShare: number;
  loseLossDays: number;
};

// V4：基于 peak 分布（闪电胜=任1天峰值达标），严格分工：
// passive档：利润峰值 P90=$7,047 / MAX=$7,834  → Y≥$8k → 利润过≈0%；
//            市占峰值 MAX=17% → Z≥18% → 市占过≈0%；所以 被动OR=0%（完美≤3%）✅
// expansion档：利润 P50=$5.1k / P90=$12.1k（靠Y线 10-30%），市占 P10=29/P50=31/P90=33（靠Z线 10-80%）
// aggressive档：利润全负 MAX=-$500（Y线 0%），市占 P10=31/P50=32/P90=34（靠Z线 3-98%）
// 目标综合 20% = (0 + expansionOR + aggressiveOR)/3 → expansionOR + aggressiveOR ≈ 60%
const presets: Preset[] = [
  { name: "A 8k/32% 对照·偏易",        winProfit: 8000,  winShare: 0.32, loseLossDays: 60 },
  { name: "B 10k/32% 利润紧",          winProfit: 10000, winShare: 0.32, loseLossDays: 60 },
  { name: "C 12k/32% 利润极紧",        winProfit: 12000, winShare: 0.32, loseLossDays: 60 },
  { name: "D 10k/33% 双紧·17%预估",    winProfit: 10000, winShare: 0.33, loseLossDays: 60 },
  { name: "E 9k/33% 中·18%预估",       winProfit: 9000,  winShare: 0.33, loseLossDays: 60 },
  { name: "F 9.5k/32.5% 22%预估⭐",    winProfit: 9500,  winShare: 0.325, loseLossDays: 60 },
];

function patchConstants(p: Preset): string {
  let c = originalConstants;
  c = c.replace(/export const WIN_PROFIT_TOTAL\s*=\s*\d+/,           `export const WIN_PROFIT_TOTAL          = ${p.winProfit}`);
  c = c.replace(/export const WIN_MARKET_SHARE\s*=\s*[\d.]+/,        `export const WIN_MARKET_SHARE          = ${p.winShare}`);
  c = c.replace(/export const LOSE_CONSECUTIVE_LOSS_DAYS\s*=\s*\d+/, `export const LOSE_CONSECUTIVE_LOSS_DAYS = ${p.loseLossDays}`);
  return c;
}

type ParseOut = {
  passiveOR: number; expOR: number; aggOR: number; avgOR: number;
  passiveAND: number; expAND: number; aggAND: number; avgAND: number;
};

function parseSweep(out: string): ParseOut {
  const orRe = /双条件（[^\n]+）：(\d+)%\s+（任一达成）:\s*(\d+)%/g;
  const andArr: number[] = [];
  const orArr: number[] = [];
  let m;
  while ((m = orRe.exec(out)) !== null) { andArr.push(+m[1]); orArr.push(+m[2]); }
  const [passiveAND, expAND, aggAND] = [andArr[0] ?? 0, andArr[1] ?? 0, andArr[2] ?? 0];
  const [passiveOR,  expOR,  aggOR]  = [orArr[0]  ?? 0, orArr[1]  ?? 0, orArr[2]  ?? 0];
  return {
    passiveOR, expOR, aggOR, avgOR: +((passiveOR + expOR + aggOR) / 3).toFixed(1),
    passiveAND, expAND, aggAND, avgAND: +((passiveAND + expAND + aggAND) / 3).toFixed(1),
  };
}

console.log("=".repeat(64));
console.log("🚀 V4 参数扫描：6 预设 × 180 局 / 组（合计 1080 局，peak判定）");
console.log("   胜= 经营期内任1天：累计利润峰值 ≥ Y  或  市占峰值 ≥ Z  即闪电胜利");
console.log("命中判定：综合等权OR∈[17%, 25%]  且  passive(纯摆烂)OR ≤ 3%");
console.log("");

const rows: { p: Preset; out: ParseOut }[] = [];
for (const p of presets) {
  writeFileSync(CONSTANTS_PATH, patchConstants(p));
  const t0 = Date.now();
  const stdout = execSync(`cd ${resolve(__dirname, "..")} && npx tsx scripts/sweep_sim.ts 2>&1`, { encoding: "utf-8", timeout: 900_000 });
  const dt = ((Date.now() - t0) / 1000).toFixed(1);
  const parsed = parseSweep(stdout);
  rows.push({ p, out: parsed });
  const wsPct = (p.winShare * 100).toFixed(1);
  console.log(`── 预设 ${p.name} ──`);
  console.log(`   利润$${p.winProfit} / 市占${wsPct}% · 连亏${p.loseLossDays}d破产`);
  console.log(`   耗时 ${dt}s  OR 胜率：被动=${parsed.passiveOR}% 扩张=${parsed.expOR}% 激进=${parsed.aggOR}% → 综合 ${parsed.avgOR}%`);
  console.log(`   AND(双达)：被动=${parsed.passiveAND}% 扩张=${parsed.expAND}% 激进=${parsed.aggAND}%`);
  console.log("");
}

writeFileSync(CONSTANTS_PATH, originalConstants);

console.log("=".repeat(64));
console.log("✅ 扫描完成，constants.ts 已恢复原始内容\n");
console.log("📋 V4 对比表（胜 = peak利润≥Y  OR  peak市占≥Z）\n");
console.log("预设名              | 利润$  市占 %|LD|被动|扩张|激进|综合|命中");
console.log("----------------------------------------------------------------");
for (const { p, out } of rows) {
  const hit = (out.avgOR >= 17 && out.avgOR <= 25 && out.passiveOR <= 3) ? " ⭐" : "";
  const nm = p.name.padEnd(18).slice(0, 18);
  const wsPct = (p.winShare * 100).toFixed(1).padStart(5, " ");
  const wp = p.winProfit.toString().padStart(6, " ");
  const ld = p.loseLossDays.toString().padStart(2, " ");
  const f = (n: number) => String(n).padStart(4, " ") + "%";
  console.log(`${nm}|${wp}${wsPct}|${ld}|${f(out.passiveOR)}|${f(out.expOR)}|${f(out.aggOR)}|${f(out.avgOR)}|${hit}`);
}
console.log("\nLD=连亏破产天数；IDLE参数固定=第7天起每日−1.35 / 过载≥120%豁免。被动档天然 ≤3% 已验证。");
