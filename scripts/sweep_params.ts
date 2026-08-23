import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = resolve(__dirname, "..");
const CONSTANTS_PATH = resolve(PROJECT_DIR, "src/game/constants.ts");
const originalConstants = readFileSync(CONSTANTS_PATH, "utf-8");

type Preset = {
  name: string;
  profit: number;        // WIN_PROFIT_TOTAL
  share: number;         // WIN_MARKET_SHARE
  lossDays: number;      // LOSE_CONSECUTIVE_LOSS_DAYS
  idleTrigger: number;   // IDLE_TRIGGER_DAYS
  idlePenalty: number;   // IDLE_REP_PENALTY_PER_DAY
};

const PRESETS: Preset[] = [
  { name: "① Baseline(现状)"     , profit: 24000, share: 0.45, lossDays: 60, idleTrigger: 7, idlePenalty: 1.35 },
  { name: "② Balanced(20%目标A)" , profit: 11000, share: 0.26, lossDays: 18, idleTrigger: 5, idlePenalty: 2.0 },
  { name: "③ Share-Heavy(市占松)", profit: 14000, share: 0.23, lossDays: 18, idleTrigger: 5, idlePenalty: 2.0 },
  { name: "④ Profit-Easy(利润松)", profit: 9000 , share: 0.27, lossDays: 18, idleTrigger: 5, idlePenalty: 2.0 },
  { name: "⑤ Idle-Strict(严惩挂机)", profit: 11000, share: 0.25, lossDays: 15, idleTrigger: 4, idlePenalty: 2.2 },
  { name: "⑥ Wild-Card(宽松冲)",   profit: 8000 , share: 0.22, lossDays: 20, idleTrigger: 5, idlePenalty: 1.8 },
];

function applyPreset(src: string, p: Preset): string {
  const replacers: [RegExp, string][] = [
    [/export const WIN_PROFIT_TOTAL\s*=\s*\d+\s*;/,          `export const WIN_PROFIT_TOTAL = ${p.profit};`],
    [/export const WIN_MARKET_SHARE\s*=\s*[0-9.]+\s*;/,      `export const WIN_MARKET_SHARE = ${p.share};`],
    [/export const LOSE_CONSECUTIVE_LOSS_DAYS\s*=\s*\d+\s*;/,`export const LOSE_CONSECUTIVE_LOSS_DAYS = ${p.lossDays};`],
    [/export const IDLE_TRIGGER_DAYS\s*=\s*\d+\s*;/,         `export const IDLE_TRIGGER_DAYS = ${p.idleTrigger};`],
    [/export const IDLE_REP_PENALTY_PER_DAY\s*=\s*[0-9.]+\s*;/, `export const IDLE_REP_PENALTY_PER_DAY = ${p.idlePenalty};`],
  ];
  let out = src;
  for (const [re, sub] of replacers) {
    if (!re.test(out)) { console.error(`  ⚠️  没匹配到正则: ${re}`); process.exit(1); }
    out = out.replace(re, sub);
  }
  return out;
}

type Row = { passiveOr: number; expansionOr: number; aggressiveOr: number; avgOr: number;
             passiveAnd: number; expansionAnd: number; aggressiveAnd: number; avgAnd: number; };

function parseOutput(stdout: string): Row {
  const stratRe = (name: string) => new RegExp(
    `策略=${name}[\\s\\S]*?双条件\\（[\\s\\S]*?\\）：(\\d+)%\\s*（任一达成）:\\s*(\\d+)%`,
    "m"
  );
  const find = (n: string) => {
    const m = stdout.match(stratRe(n));
    if (!m) { console.error(`⚠️  解析失败 strategy=${n}`); process.exit(1); }
    return { and: Number(m[1]), or: Number(m[2]) };
  };
  const p = find("passive");
  const e = find("expansion");
  const a = find("aggressive");
  return {
    passiveAnd: p.and, passiveOr: p.or,
    expansionAnd: e.and, expansionOr: e.or,
    aggressiveAnd: a.and, aggressiveOr: a.or,
    avgAnd: Math.round((p.and + e.and + a.and) / 3),
    avgOr: Math.round((p.or + e.or + a.or) / 3),
  };
}

const results: { preset: Preset; row: Row }[] = [];

console.log("\n============================================================");
console.log("🚀 6 组参数 × 180 局 参数扫描（60局/档×3档）开始");
console.log(`目标：综合 OR 胜率 ≈ 20%，且 passive（纯摆烂）OR 胜率 ≤ 3%\n`);

for (let i = 0; i < PRESETS.length; i++) {
  const p = PRESETS[i];
  console.log(`\n── 预设 ${p.name} ──`);
  console.log(`   参数：WIN_PROFIT=$${p.profit} · WIN_SHARE=${Math.round(p.share*100)}% · ` +
              `LOSE连亏${p.lossDays}天 · IDLE第${p.idleTrigger}天起每天−${p.idlePenalty}口碑`);
  const modified = applyPreset(originalConstants, p);
  writeFileSync(CONSTANTS_PATH, modified);

  const startMs = Date.now();
  let stdout = "";
  try {
    stdout = execSync("npx tsx scripts/sweep_sim.ts", {
      cwd: PROJECT_DIR, encoding: "utf-8", timeout: 15 * 60 * 1000,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err: any) {
    console.error("   ❌ sweep_sim 失败:", err?.stderr || err?.message);
    writeFileSync(CONSTANTS_PATH, originalConstants);
    process.exit(1);
  }
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  const row = parseOutput(stdout);
  results.push({ preset: p, row });

  const marker = (row.avgOr >= 17 && row.avgOr <= 25 && row.passiveOr <= 3) ? " ⭐⭐ 命中目标区间" : "";
  console.log(`   耗时 ${elapsed}s`);
  console.log(`   OR 胜率：passive=${row.passiveOr}%  expansion=${row.expansionOr}%  aggressive=${row.aggressiveOr}%  → 综合均值=${row.avgOr}%${marker}`);
  console.log(`   AND 双条件全胜：passive=${row.passiveAnd}%  expansion=${row.expansionAnd}%  aggressive=${row.aggressiveAnd}%  → 综合=${row.avgAnd}%`);
}

// 恢复 constants.ts
writeFileSync(CONSTANTS_PATH, originalConstants);
console.log("\n\n============================================================");
console.log("✅ 全部扫描完成，constants.ts 已恢复为原始内容");
console.log("\n📋 总览对比表（OR 胜率：达成 利润线 或 市占线 任一即赢）\n");

// 画一个 ASCII 表格
const header =
  "预设名".padEnd(22) + "| 利润$" + "  市占% " +
  "|L天|IDL|IDP|被动OR|扩张OR|激进OR|综合OR|综合AND|命中";
console.log(header);
console.log("-".repeat(header.length));
for (const { preset: p, row } of results) {
  const hit = (row.avgOr >= 17 && row.avgOr <= 25 && row.passiveOr <= 3) ? "✅" : "";
  const short = p.name.replace(/^[①-⑥]\s*/, "").slice(0, 18).padEnd(18);
  const line =
    short.padEnd(22) + "|" +
    String(p.profit).padStart(7) + "  " +
    String(Math.round(p.share*100)).padStart(3) + "%  |" +
    String(p.lossDays).padStart(3) + "|" +
    String(p.idleTrigger).padStart(3) + "|" +
    String(p.idlePenalty.toFixed(1)).padStart(4) + "|" +
    String(row.passiveOr).padStart(5) + "%|" +
    String(row.expansionOr).padStart(5) + "%|" +
    String(row.aggressiveOr).padStart(5) + "%|" +
    String(row.avgOr).padStart(5) + "%|" +
    String(row.avgAnd).padStart(5) + "%|" +
    hit;
  console.log(line);
}
console.log("\n说明：命中条件 = 综合OR∈[17%,25%]  且  passive(纯摆烂)OR≤3%");
