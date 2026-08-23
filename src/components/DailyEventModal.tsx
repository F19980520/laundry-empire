import { useMemo } from "react";
import type { DailyLog } from "../game/types";
import PixelButton from "./PixelButton";
import { formatMoney } from "./dashboard/shared";

interface DailyEventModalProps {
  open: boolean;
  logs: DailyLog[];
  day: number;
  cumulativeProfit: number;
  playerShare: number;
  todayProfit: number;
  onClose: () => void;
}

const KIND_META: Record<DailyLog["kind"], { icon: string; label: string; accent: string }> = {
  income: { icon: "💰", label: "收入", accent: "#4CAF50" },
  cost: { icon: "💸", label: "支出", accent: "#F44336" },
  marketing: { icon: "📣", label: "营销", accent: "#E91E63" },
  supply: { icon: "📦", label: "采购", accent: "#2196F3" },
  upgrade: { icon: "🏗", label: "升级/扩张", accent: "#FF9800" },
  downgrade: { icon: "⬇️", label: "降级回本", accent: "#FFC107" },
  event: { icon: "📢", label: "事件", accent: "#9C27B0" },
  close: { icon: "🛑", label: "关店", accent: "#607D8B" },
  default: { icon: "📝", label: "其他", accent: "#78909C" },
};

const CATEGORY_ORDER: { key: string; title: string; filter: (l: DailyLog) => boolean }[] = [
  { key: "event", title: "📢 当日事件", filter: (l) => l.kind === "event" },
  { key: "ai", title: "🏗 对手动向", filter: (l) => l.kind === "upgrade" && l.brandId !== "player" },
  { key: "brand", title: "💰 品牌收支", filter: (l) => l.kind === "income" || l.kind === "cost" },
  { key: "ops", title: "📣 营销/采购/门店", filter: (l) => ["marketing", "supply", "upgrade", "close"].includes(l.kind) },
  { key: "other", title: "📝 其他", filter: (l) => true },
];

export default function DailyEventModal({
  open,
  logs,
  day,
  cumulativeProfit,
  playerShare,
  todayProfit,
  onClose,
}: DailyEventModalProps) {
  const grouped = useMemo(() => {
    const result: { key: string; title: string; items: DailyLog[] }[] = [];
    const used = new Set<string>();
    for (const cat of CATEGORY_ORDER) {
      const items = logs.filter(cat.filter).filter((l) => !used.has(l.id));
      if (items.length > 0) {
        items.forEach((l) => used.add(l.id));
        result.push({ key: cat.key, title: cat.title, items });
      }
    }
    return result;
  }, [logs]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-3">
      <div className="w-full max-w-xl rounded-[24px] border-[3px] border-[rgba(0,0,0,0.12)] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-bounce-in">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 bg-gradient-to-r from-[#FF7B54] to-[#FFB74D] border-b-4 border-white/50 relative overflow-hidden shrink-0">
          <div className="absolute top-0 left-0 right-0 h-[40%] bg-gradient-to-b from-white/25 to-transparent pointer-events-none" />
          <div className="relative">
            <div className="text-[10px] uppercase tracking-wider text-white/80 font-bold drop-shadow-sm">Daily Summary</div>
            <div className="mt-1 text-xl font-black text-white drop-shadow-md">第 {day} 天 · 运营结报</div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-[12px] border-2 border-white/50 bg-white/95 p-2">
                <div className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">累计利润</div>
                <div className="mt/1 text-[15px] font-black" style={{ color: cumulativeProfit >= 0 ? '#2E7D32' : '#C62828' }}>
                  {cumulativeProfit >= 0 ? '+' : ''}{formatMoney(cumulativeProfit)}
                </div>
              </div>
              <div className="rounded-[12px] border-2 border-white/50 bg-white/95 p-2">
                <div className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">市场份额</div>
                <div className="mt/1 text-[15px] font-black text-[#1565C0]">{Math.round(playerShare * 100)}%</div>
              </div>
              <div className="rounded-[12px] border-2 border-white/50 bg-white/95 p-2">
                <div className="text-[8px] uppercase tracking-wider text-slate-500 font-semibold">当日盈亏</div>
                <div
                  className="mt/1 text-[15px] font-black"
                  style={{ color: todayProfit >= 0 ? '#2E7D32' : '#C62828' }}
                >
                  {todayProfit >= 0 ? "+" : ""}
                  {formatMoney(todayProfit)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pixel-scroll px-5 py-4 space-y-4 bg-gradient-to-b from-[#FFF9E7] to-[#FFF3E0]">
          {grouped.map((cat) => (
            <div key={cat.key}>
              <div className="mb-2 text-[12px] font-bold text-[#4A3728]">{cat.title}</div>
              <div className="space-y-2">
                {cat.items.map((log) => {
                  const meta = KIND_META[log.kind];
                  return (
                    <div
                      key={log.id}
                      className="flex items-start gap-2 rounded-[12px] border-2 border-slate-200 bg-white p-2.5 shadow-sm hover:shadow-md transition-shadow"
                    >
                      <span
                        className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base"
                        style={{ backgroundColor: meta.accent + "20" }}
                      >
                        {meta.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] leading-relaxed text-slate-800">{log.text}</div>
                        {log.impact ? (
                          <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">💡 {log.impact}</div>
                        ) : null}
                        <div className="mt-1 flex items-center gap-2 text-[10px]">
                          <span
                            className="rounded-full px-2 py-0.5 font-bold"
                            style={{ color: meta.accent, backgroundColor: meta.accent + "15" }}
                          >
                            {meta.label}
                          </span>
                          {log.storeName ? <span className="text-slate-400">· {log.storeName}</span> : null}
                        </div>
                      </div>
                      {log.amount !== undefined ? (
                        <div
                          className="shrink-0 text-[13px] font-black text-right"
                          style={{ color: log.amount >= 0 ? '#2E7D32' : '#C62828' }}
                        >
                          {log.amount >= 0 ? "+" : ""}
                          {formatMoney(log.amount)}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {grouped.length === 0 ? (
            <div className="py-8 text-center text-[12px] text-slate-500">今日暂无运营动态记录</div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t-2 border-slate-200 bg-white shrink-0">
          <div className="flex items-center justify-between text-[10px] text-slate-500 mb-3 font-semibold">
            <span>共 {logs.length} 条动态 · Day {day}</span>
            <span>复盘完毕，点击关闭继续经营</span>
          </div>
          <div className="flex justify-end">
            <PixelButton variant="primary" onClick={onClose}>
              ✓ 完成
            </PixelButton>
          </div>
        </div>
      </div>
    </div>
  );
}
