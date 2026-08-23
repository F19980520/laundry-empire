import { readFileSync, writeFileSync, existsSync } from "node:fs";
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
  idleTrigger: number;
  idlePenalty: number;
  overloadRatio: number;
};

// V3：idle 死锁已修复 + sweep_sim 5 天巡检豁免真实玩家，所以：
// - 反挂机固定为温和值（IDLE_TRIGGER=7 / IDP=1.35 / OVERLOAD=1.2）——这个组合下 passive 档 P90 利润才 $5.1k，完美 ≤3% 胜率安全
// - 只调 WIN_PROFIT_TOTAL / WIN_MARKET_SHARE 两个胜败门槛，让 expansion 靠利润 + aggressive 靠市占互补达 20% 等权平均
// - 另外加两组带「连亏破产收紧」的对照（连亏 15 天 对比 60 天，看对 passive 档额外惩罚是否需要）
const presets: Preset[] = [
  { name: "A 7k/25%（对照·全30%左右）",  winProfit: 7000,  winShare: 0.25, loseLossDays: 60, idleTrigger: 7, idlePenalty: 1.35, overloadRatio: 1.2 },
  { name: "B 8k/26%（22%预估）",         winProfit: 8000,  winShare: 0.26, loseLossDays: 60, idleTrigger: 7, idlePenalty: 1.35, overloadRatio: 1.2 },
  { name: "C 8.5k/26%（20%最佳预估⭐）", winProfit: 8500,  winShare: 0.26, loseLossDays: 60, idleTrigger: 7, idlePenalty: 1.35, overloadRatio: 1.2 },
  { name: "D 9k/25%（22%预估·激进高）", winProfit: 9000,  winShare: 0.25, loseLossDays: 60, idleTrigger: 7, idlePenalty: 1.35, overloadRatio: 1.2 },
  { name: "E 10k/24%（24%预估）",        winProfit: 10000, winShare: 0.24, loseLossDays: 60, idleTrigger: 7, idlePenalty: 1.35, overloadRatio: 1.2 },
  { name: "F 8.5k/26%+LD15（紧连亏）",   winProfit: 8500,  winShare: 0.26, loseLossDays: 15, idleTrigger: 7, idlePenalty: 1.35, overloadRatio: 1.2 },
];

function patchConstants(p: Preset): string {
  let c = originalConstants;
  c = c.replace(/export const WIN_PROFIT_TOTAL\s*=\s*\d+/,           `export const WIN_PROFIT_TOTAL          = ${p.winProfit}`);
  c = c.replace(/export const WIN_MARKET_SHARE\s*=\s*[\d.]+/,        `export const WIN_MARKET_SHARE          = ${p.winShare}`);
  c = c.replace(/export const LOSE_CONSECUTIVE_LOSS_DAYS\s*=\s*\d+/, `export const LOSE_CONSECUTIVE_LOSS_DAYS = ${p.loseLossDays}`);
  c = c.replace(/export const IDLE_TRIGGER_DAYS\s*=\s*\d+/,          `export const IDLE_TRIGGER_DAYS         = ${p.idleTrigger}`);
  c = c.replace(/export const IDLE_REP_PENALTY_PER_DAY\s*=\s*[\d.]+/,`export const IDLE_REP_PENALTY_PER_DAY  = ${p.idlePenalty}`);
  c = c.replace(/export const OVERLOAD_LOAD_RATIO\s*=\s*[\d.]+/,     `export const OVERLOAD_LOAD_RATIO       = ${p.overloadRatio}`);
  return c;
}

type ParseOut = {
  passiveOR: number; expOR: number; aggOR: number; avgOR: number;
  passiveAND: number; expAND: number; aggAND: number; avgAND: number;
};

function parseSweep(out: string): ParseOut {
  // 格式：「  双条件（WIN_PROFIT=8500 且 WIN_SHARE=26%）：30%  （任一达成）: 45%」
  //   第一个冒号是中文「：」，第二个冒号是英文「:」
  const orRe   = /双条件（[^\n]+）：(\d+)%\s+（任一达成）:\s*(\d+)%/g;
  const andArr: number[] = [];
  const orArr: number[] = [];
  let m;
  while ((m = orRe.exec(out)) !== null) { andArr.push(+m[1]); orArr.push(+m[2]); }
  // 顺序：passive / expansion / aggressive 各 run 一组，sweep_sim 跑 3 轮输出顺序
  const [passiveAND, expAND, aggAND] = [andArr[0] ?? 0, andArr[1] ?? 0, andArr[2] ?? 0];
  const [passiveOR,  expOR,  aggOR]  = [orArr[0]  ?? 0, orArr[1]  ?? 0, orArr[2]  ?? 0];
  return {
    passiveOR, expOR, aggOR, avgOR: +((passiveOR + expOR + aggOR) / 3).toFixed(1),
    passiveAND, expAND, aggAND, avgAND: +((passiveAND + expAND + aggAND) / 3).toFixed(1),
  };
}

function formatRatio(r: number) { return `${Math.round(r * 100)}%`; }

console.log("=".repeat(60));
console.log("🚀 V3 参数扫描：6 预设 × 180 局 / 组（合计 1080 局）");
console.log("命中判定：综合等权OR∈[17%, 25%]  且  passive（纯摆烂）OR ≤ 3%");
console.log("");

const rows: { p: Preset; out: ParseOut }[] = [];
for (const p of presets) {
  writeFileSync(CONSTANTS_PATH, patchConstants(p));
  console.log(`── 预设 ${p.name} ──`);
  console.log(`   利润$${p.winProfit} / 市占${formatRatio(p.winShare)} · 连亏${p.loseLossDays}d败 · IDLE第${p.idleTrigger}d起每天−${p.idlePenalty} · 客流过载≥${Math.round(p.overloadRatio * 100)}%豁免`);
  const t0 = Date.now();
  const stdout = execSync(`cd ${resolve(__dirname, "..")} && npx tsx scripts/sweep_sim.ts 2>&1`, { encoding: "utf-8", timeout: 900_000 });
  const dt = ((Date.now() - t0) / 1000).toFixed(1);
  const parsed = parseSweep(stdout);
  rows.push({ p, out: parsed });
  console.log(`   耗时 ${dt}s`);
  console.log(`   OR 胜率：被动=${parsed.passiveOR}% 扩张=${parsed.expOR}% 激进=${parsed.aggOR}% → 综合 ${parsed.avgOR}%`);
  console.log(`   AND(双都达)：被动=${parsed.passiveAND}% 扩张=${parsed.expAND}% 激进=${parsed.aggAND}% → 综合 ${parsed.avgAND}%`);
  console.log("");
}

// 恢复原始 constants
writeFileSync(CONSTANTS_PATH, originalConstants);

console.log("=".repeat(60));
console.log("✅ 扫描完成，constants.ts 已恢复原始内容");
console.log("");
console.log("📋 V3 对比表（胜= 利润≥Y  或  市占≥Z  任一达成）");
console.log("");
console.log("预设名              | 利润$  市占%|LD|被动OR|扩张OR|激进OR|综合OR|命中");
console.log("-----------------------------------------------------------------");
for (const { p, out } of rows) {
  const hit = (out.avgOR >= 17 && out.avgOR <= 25 && out.passiveOR <= 3) ? "⭐" : "";
  const nm = p.name.padEnd(17).slice(0, 17);
  const wsPct = Math.round(p.winShare * 100).toString().padStart(4, " ");
  const wp = p.winProfit.toString().padStart(6, " ");
  const ld = p.loseLossDays.toString().padStart(2, " ");
  console.log(`${nm}|${wp}${wsPct}%|${ld}|${String(out.passiveOR).padStart(5)}%|${String(out.expOR).padStart(5)}%|${String(out.aggOR).padStart(5)}%|${String(out.avgOR).padStart(5)}%|${hit}`);
}
console.log("");
console.log("LD=连亏破产天数 / IDT=IDLE启动天数（本V3固定=7） / IDP=IDLE口碑扣/天（本V3固定=1.35）");
console.log("");
