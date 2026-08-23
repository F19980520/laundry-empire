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
  idleLoad: number;      // MIN_IDLE_LOAD_RATIO
};

// 设计原则：让 passive(纯摆烂) 只有 ≤3% 胜率（靠严反挂机+利润门槛>P90）
// expansion(平衡流) 靠利润线 30-40% 胜率；aggressive(垄断流) 靠市占线 20% 胜率
// 三档等权平均 ≈ 20%
const PRESETS: Preset[] = [
  { name: "A 严罚·8k/27%" , profit: 8000, share: 0.27, lossDays: 12, idleTrigger: 3, idlePenalty: 2.5, idleLoad: 0.50 },
  { name: "B 严罚·9k/26%" , profit: 9000, share: 0.26, lossDays: 12, idleTrigger: 3, idlePenalty: 2.5, idleLoad: 0.50 },
  { name: "C 极严·7k/28%" , profit: 7000, share: 0.28, lossDays: 10, idleTrigger: 2, idlePenalty: 3.0, idleLoad: 0.55 },
  { name: "D 中·8k/26%"   , profit: 8000, share: 0.26, lossDays: 15, idleTrigger: 3, idlePenalty: 2.2, idleLoad: 0.50 },
  { name: "E 中·7.5k/27%" , profit: 7500, share: 0.27, lossDays: 12, idleTrigger: 3, idlePenalty: 2.4, idleLoad: 0.50 },
  { name: "F 松·10k/24%"  , profit: 10000,share: 0.24, lossDays: 12, idleTrigger: 3, idlePenalty: 2.5, idleLoad: 0.55 },
];

function applyPreset(src: string, p: Preset): string {
  const replacers: [RegExp, string][] = [
    [/export const WIN_PROFIT_TOTAL\s*=\s*\d+\s*;/,                `export const WIN_PROFIT_TOTAL = ${p.profit};`],
    [/export const WIN_MARKET_SHARE\s*=\s*[0-9.]+\s*;/,            `export const WIN_MARKET_SHARE = ${p.share};`],
    [/export const LOSE_CONSECUTIVE_LOSS_DAYS\s*=\s*\d+\s*;/,      `export const LOSE_CONSECUTIVE_LOSS_DAYS = ${p.lossDays};`],
    [/export const IDLE_TRIGGER_DAYS\s*=\s*\d+\s*;/,               `export const IDLE_TRIGGER_DAYS = ${p.idleTrigger};`],
    [/export const IDLE_REP_PENALTY_PER_DAY\s*=\s*[0-9.]+\s*;/,    `export const IDLE_REP_PENALTY_PER_DAY = ${p.idlePenalty};`],
    [/export const MIN_IDLE_LOAD_RATIO\s*=\s*[0-9.]+\s*;/,         `export const MIN_IDLE_LOAD_RATIO = ${p.idleLoad};`],
  ];
  let out = src;
  for (const [re, sub] of replacers) {
    if (!re.test(out)) { console.error(`  ⚠️  没匹配到正则: ${re}`); process.exit(1); }
    out = out.replace(re, sub);
  }
  return out;
}

type Row = { pOR: number; eOR: number; aOR: number; avgOR: number; pAND: number; eAND: number; aAND: number; avgAND: number; };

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
  const p = find("passive"), e = find("expansion"), a = find("aggressive");
  return {
    pAND: p.and, pOR: p.or,
    eAND: e.and, eOR: e.or,
    aAND: a.and, aOR: a.or,
    avgAND: Math.round((p.and + e.and + a.and) / 3),
    avgOR: Math.round((p.or + e.or + a.or) / 3),
  };
}

const results: { preset: Preset; row: Row }[] = [];

console.log("\n============================================================");
console.log("🚀 V2 参数扫描：6 预设 × 180 局 / 组（合计 1080 局）");
console.log("命中判定：综合OR∈[17%,25%]  且  passive(纯摆烂)OR≤3%\n");

for (let i = 0; i < PRESETS.length; i++) {
  const p = PRESETS[i];
  console.log(`\n── 预设 ${p.name} ──`);
  console.log(`   利润$${p.profit} / 市占${Math.round(p.share*100)}% · 连亏${p.lossDays}d败 · ` +
              `IDLE第${p.idleTrigger}d起每天−${p.idlePenalty} · 空转门槛=容量×${p.idleLoad}`);
  writeFileSync(CONSTANTS_PATH, applyPreset(originalConstants, p));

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
  const row = parseOutput(stdout);
  results.push({ preset: p, row });
  const hit = (row.avgOR >= 17 && row.avgOR <= 25 && row.pOR <= 3) ? " ⭐⭐ 命中目标" : "";
  console.log(`   耗时 ${((Date.now()-startMs)/1000).toFixed(1)}s`);
  console.log(`   OR 胜率：被动=${row.pOR}% 扩张=${row.eOR}% 激进=${row.aOR}% → 综合 ${row.avgOR}%${hit}`);
  console.log(`   AND(双都达)：被动=${row.pAND}% 扩张=${row.eAND}% 激进=${row.aAND}% → 综合 ${row.avgAND}%`);
}

writeFileSync(CONSTANTS_PATH, originalConstants);
console.log("\n\n============================================================");
console.log("✅ 扫描完成，constants.ts 已恢复原始内容");
console.log("\n📋 V2 对比表（胜= 利润≥Y  或  市占≥Z  任一达成）\n");

const header =
  "预设名             | 利润$  市占%|LD|IDT|IDP|LOAD|被动OR|扩张OR|激进OR|综合OR|命中";
console.log(header);
console.log("-".repeat(header.length));
for (const { preset: p, row } of results) {
  const hit = (row.avgOR >= 17 && row.avgOR <= 25 && row.pOR <= 3) ? "✅" : "";
  const short = p.name.replace(/^[A-F]\s*/, "").slice(0, 16).padEnd(16);
  console.log(
    short.padEnd(18) + "|" +
    String(p.profit).padStart(6) + "  " +
    String(Math.round(p.share*100)).padStart(3) + "%|" +
    String(p.lossDays).padStart(2) + "|" +
    String(p.idleTrigger).padStart(3) + "|" +
    String(p.idlePenalty.toFixed(1)).padStart(4) + "|" +
    p.idleLoad.toFixed(2) + "|" +
    String(row.pOR).padStart(5) + "%|" +
    String(row.eOR).padStart(5) + "%|" +
    String(row.aOR).padStart(5) + "%|" +
    String(row.avgOR).padStart(5) + "%|" +
    hit
  );
}
console.log("\nLD=连亏破产天数 / IDT=IDLE启动天数 / IDP=IDLE口碑扣/天 / LOAD=空转阈值");
