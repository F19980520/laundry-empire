import { useState } from "react";
import { useGameStore } from "../store/gameStore";
import PixelButton from "./PixelButton";
import {
  LOSE_CONSECUTIVE_LOSS_DAYS,
  WIN_PROFIT_TOTAL,
  MEMBERSHIP_FEE,
  MEMBER_DISCOUNT,
  IDLE_TRIGGER_DAYS,
  IDLE_REP_PENALTY_PER_DAY,
  MARKETING_COST,
  MARKETING_BOOST_GAIN,
  MARKETING_BOOST_DECAY,
  storeDailyCost,
} from "../game/constants";

const WIN_PROFIT_FMT = `$${WIN_PROFIT_TOTAL.toLocaleString()}`;
const MEMBER_FEE_FMT = `$${MEMBERSHIP_FEE}`;
const MEMBER_DISC_PCT = Math.round(MEMBER_DISCOUNT * 100);
const MKT_GAIN_PCT = Math.round(MARKETING_BOOST_GAIN * 100);
const MKT_DECAY_PCT = Math.round(MARKETING_BOOST_DECAY * 100);
const RENT_LV2 = storeDailyCost(2);
const RENT_LV3 = storeDailyCost(3);

interface Step {
  title: string;
  emoji: string;
  subtitle: string;
  body: { heading?: string; bullets: string[]; hint?: string }[];
  color: string;
  colorDark: string;
}

const STEPS: Step[] = [
  {
    title: "基础玩法 & 游戏目标",
    emoji: "🧺",
    subtitle: "洗衣帝国 · 30天经营挑战",
    color: "bg-emerald-100",
    colorDark: "bg-emerald-600",
    body: [
      {
        heading: "🎮 基础玩法",
        bullets: [
          "你是 <b>绿洗</b>（绿色方块）的老板，与 3 家 AI（红海/蓝致/紫金）争夺城市洗衣市场。",
          "点击 <b>「下一日」</b>推进时间；每天系统按「价格 · 口碑 · 距离 · 营销 · 会员偏好」分配全城顾客。",
          "<b>定价</b>：衣服/鞋子两条价格轴，$5 为步进；定价影响客流与口碑（低价赚口碑，高价赚利润）。",
          "<b>营销</b>：每次 <b>$" + MARKETING_COST + "</b> 获得选店加成 +" + MKT_GAIN_PCT + "%，衰减 " + MKT_DECAY_PCT + "%/天，定期续投维持效果。",
          "<b>门店</b>：可开店/升级/降级/关店；Lv2 容量 150 人/天，日租金 <b>$" + RENT_LV2 + "</b>；Lv3 容量 250 人，日租金 <b>$" + RENT_LV3 + "</b>。",
          "<b>物料</b>：清洁剂库存不足时自动采购，单价每日波动；库存低于 30 份会强制补货。",
          `<b>会员</b>：年费 ${MEMBER_FEE_FMT}/人 · 折扣 ${MEMBER_DISC_PCT}%；会员 65% 洗鞋(高客单)，且有 ×1.6 选店偏好。`,
        ],
      },
      {
        heading: "🏆 胜利条件（30 天内）",
        bullets: [
          `累计净利润 <b>≥ ${WIN_PROFIT_FMT}</b>（收入 − 租金 − 采购 − 营销的纯利累加，会员费计入）`,
        ],
      },
      {
        heading: "💀 失败条件（任一即 Game Over）",
        bullets: [
          "现金 <b>&lt; $2,000</b>（资金链断裂）",
          `连续亏损 <b>≥ ${LOSE_CONSECUTIVE_LOSS_DAYS} 天</b>（经营模式不可持续）`,
          "口碑 <b>≤ 10</b>（品牌崩盘，无人上门）",
        ],
        hint: "硬核难度：仅补货的消极玩法约 18% 胜率，合理经营的平衡玩法约 20% 胜率，激进扩张风险极高。",
      },
    ],
  },
  {
    title: "注意事项 & 取胜策略",
    emoji: "💡",
    subtitle: "少走弯路的核心要点",
    color: "bg-amber-100",
    colorDark: "bg-amber-600",
    body: [
      {
        heading: "⚠️ 关键注意事项",
        bullets: [
          `<b>反挂机</b>：连续 ${IDLE_TRIGGER_DAYS} 天无操作且门店未满载，每天扣 ${IDLE_REP_PENALTY_PER_DAY} 口碑（口碑≤10 直接失败），记得偶尔操作。`,
          "<b>溢出=流失</b>：门店容量不足时顾客会被推走，溢出每 1 人扣 0.005 口碑；溢出多时升级或开新店。",
          "<b>口碑是命门</b>：口碑 ≥70 时会员转化率 4%（&lt;70 仅 0.5%，差 8 倍），会员费是重要被动收入。",
          "<b>定价边界</b>：低于全市均价每天 +0.15 口碑；高于均价 130% 每天 −0.08 口碑并流失客流。",
          "<b>反垄断</b>：市占 ≥30% 开始出现顾客回避，市占过高口碑会断崖下跌；独大反而会翻车。",
          "<b>随机事件</b>：每天约 55% 概率触发事件（暴雨/节假日/设备故障/供应链波动/网红探店等），效果直接写入当日结报，无弹窗。",
        ],
      },
      {
        heading: "🚀 建议取胜策略",
        bullets: [
          "<b>① 定价起步</b>：衣服 $10–$15、鞋子 $30–$35；初始口碑 65 可支撑适度溢价，别一开始就卖最便宜。",
          "<b>② 营销节奏</b>：D3 起每 5–7 天投一次营销，保持 +30% 左右加成，对抗 AI 的门店数量优势。",
          "<b>③ 口碑优先</b>：前 10 天关注口碑（低价+不溢出+定期营销），冲到 70 以上后会员飞轮会自然启动。",
          "<b>④ 谨慎扩张</b>：单店 Lv2 日净利约 $900–$1,200；开新店一次性投入约 $5k–$7k，30 天周期内回本期偏长，确认现金充裕再扩张。",
          "<b>⑤ 升级时机</b>：利用率连续多日 >85% 且溢出比例高时再升 Lv3，过早升级租金跳涨会拖垮现金流。",
          "<b>⑥ 盯紧指标</b>：每日关注「当日利润、溢出人数、口碑变化」三个核心指标，及时调整。",
        ],
        hint: "🎯 最优路线：先用定价+营销把口碑拉到 70+ → 会员池滚起来形成被动收入 → 视现金流决定是否扩张，稳扎稳打即可在 D25–D30 达标。",
      },
    ],
  },
];

function renderBullets(items: string[]) {
  return items.map((b, i) => (
    <li
      key={i}
      className="text-[13px] leading-relaxed text-slate-800"
      dangerouslySetInnerHTML={{ __html: "• " + b }}
    />
  ));
}

export default function TutorialModal() {
  const { tutorialSeen, markTutorialSeen } = useGameStore();
  const [step, setStep] = useState(0);
  const [forceShow, setForceShow] = useState(false);

  if (typeof window !== "undefined") {
    (window as any).__laundryOpenTutorial = () => {
      setForceShow(true);
      setStep(0);
    };
  }

  if (tutorialSeen && !forceShow) return null;
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const handleClose = () => {
    markTutorialSeen();
    setForceShow(false);
  };

  const next = () => {
    if (isLast) handleClose();
    else setStep(step + 1);
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6">
      <div className="relative w-full max-w-2xl bg-slate-100 border-4 border-slate-900 shadow-pixel">
        <div className={`flex items-center justify-between p-3 border-b-4 border-slate-900 ${current.color}`}>
          <div className="flex items-baseline gap-2">
            <div className="text-2xl" aria-hidden>{current.emoji}</div>
            <div>
              <div className="text-base sm:text-lg font-bold text-slate-900 leading-tight" style={{ fontFamily: '"ZCOOL KuaiLe", sans-serif' }}>
                {current.title}
              </div>
              <div className="text-xs text-slate-700">{current.subtitle}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-xs font-bold text-slate-700">
              {step + 1} / {STEPS.length}
            </div>
            <button
              onClick={handleClose}
              className="w-9 h-9 bg-rose-500 hover:bg-rose-400 text-white border-4 border-rose-900 font-bold text-lg"
              title="关闭教程"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="w-full h-2 bg-slate-200">
          <div
            className={`h-2 ${current.colorDark} transition-all`}
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {current.body.map((block, i) => (
            <div key={i} className="bg-white border-2 border-slate-900 p-3">
              {block.heading && (
                <div className="font-bold mb-2 text-slate-900 text-[14px]">{block.heading}</div>
              )}
              <ul className="list-none space-y-1">{renderBullets(block.bullets)}</ul>
              {block.hint && (
                <div className="mt-3 bg-amber-50 border-2 border-amber-400 p-2 text-xs text-amber-900">
                  💡 {block.hint}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 p-3 border-t-4 border-slate-900 bg-slate-200">
          <div className="flex gap-1">
            <PixelButton variant="ghost" onClick={prev} disabled={step === 0}>
              ◀ 上一页
            </PixelButton>
          </div>

          <div className="flex items-center gap-1">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`w-3 h-3 border-2 border-slate-900 ${
                  i === step ? current.colorDark : "bg-white"
                }`}
              />
            ))}
          </div>

          <div className="flex gap-1">
            <PixelButton variant="ghost" onClick={handleClose}>
              跳过
            </PixelButton>
            <PixelButton variant="primary" onClick={next}>
              {isLast ? "开始经营！" : "下一页 ▶"}
            </PixelButton>
          </div>
        </div>
      </div>
    </div>
  );
}
