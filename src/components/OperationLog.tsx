import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";

const KIND_STYLE: Record<
  string,
  { color: string; icon: string; label: string }
> = {
  income: { color: "#16a34a", icon: "💰", label: "收入" },
  cost: { color: "#dc2626", icon: "💸", label: "支出" },
  marketing: { color: "#7c3aed", icon: "📣", label: "营销" },
  supply: { color: "#0891b2", icon: "🧪", label: "供应链" },
  upgrade: { color: "#ea580c", icon: "🏗", label: "扩张" },
  event: { color: "#ca8a04", icon: "⚡", label: "事件" },
  hire: { color: "#2563eb", icon: "👥", label: "人力" },
  close: { color: "#525252", icon: "🔒", label: "关店" },
  default: { color: "#64748b", icon: "•", label: "日志" },
};

const PLAY_INTERVAL_MS = 520;

export default function OperationLog() {
  const dailyLogs = useGameStore((s) => s.dailyLogs);
  const pendingDailyLogs = useGameStore((s) => s.pendingDailyLogs);
  const brands = useGameStore((s) => s.brands);
  const day = useGameStore((s) => s.day);
  const lastSeenIdRef = useRef<string | null>(null);

  // 逐条播放待播日志
  useEffect(() => {
    if (pendingDailyLogs.length === 0) return;
    const id = window.setInterval(() => {
      const s = useGameStore.getState();
      if (s.pendingDailyLogs.length === 0) {
        window.clearInterval(id);
        return;
      }
      s.drainOneLog();
    }, PLAY_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [pendingDailyLogs.length]);

  // 新日志高亮
  const [freshId, setFreshId] = useState<string | null>(null);
  useEffect(() => {
    if (dailyLogs.length === 0) return;
    const first = dailyLogs[0];
    if (first.id !== lastSeenIdRef.current) {
      lastSeenIdRef.current = first.id;
      setFreshId(first.id);
      const t = window.setTimeout(() => setFreshId(null), 800);
      return () => window.clearTimeout(t);
    }
  }, [dailyLogs]);

  const pendingCount = pendingDailyLogs.length;
  const totalShown = dailyLogs.length;

  return (
    <section className="panel-card overflow-hidden h-full flex flex-col min-h-0">
      <div className="panel-header flex items-center justify-between gap-2 px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-[9px] border-2 border-white/30 bg-white/90 text-sm shadow-md"
            aria-hidden
          >
            📜
          </span>
          <span className="truncate text-[12px] font-bold tracking-wide text-white drop-shadow-sm">
            运营日志
          </span>
          {pendingCount > 0 && (
            <span className="town-badge town-badge-yellow">
              待播 {pendingCount}
            </span>
          )}
          <span className="text-[10.5px] text-white/80 font-semibold">Day {day}</span>
        </div>
        <span className="text-[10.5px] text-white/70 font-semibold">共 {totalShown} 条</span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto bg-[#FFF9E7] pixel-scroll">
        {totalShown === 0 && pendingCount === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 py-6 text-center text-[11px] text-slate-500 leading-relaxed">
            <div className="mb-1.5 text-xl">📭</div>
            <div>暂无日志 · 点击「开始运营」观察市场动态</div>
          </div>
        ) : (
          <div className="divide-y divide-amber-200/60">
            {dailyLogs.map((log) => {
              const style = KIND_STYLE[log.kind] || KIND_STYLE.default;
              const brand = brands.find((b) => b.id === log.brandId);
              const isFresh = log.id === freshId;
              return (
                <div
                  key={log.id}
                  className="flex items-start gap-2 px-3 py-2 transition-colors duration-300"
                  style={{
                    background: isFresh
                      ? "rgba(253, 224, 71, 0.25)"
                      : "transparent",
                  }}
                >
                  <span
                    className="shrink-0 pt-0.5 font-mono text-[10px] font-bold text-slate-500 tabular-nums"
                    style={{ minWidth: 32 }}
                  >
                    D{log.day}
                  </span>
                  <span
                    className="shrink-0 pt-0.5 text-[10px] font-black truncate"
                    style={{ color: brand?.color || style.color, minWidth: 48, maxWidth: 64 }}
                    title={brand?.name}
                  >
                    {brand?.name?.slice(0, 4) || "—"}
                  </span>
                  <span
                    className="shrink-0 text-[13px] leading-5"
                    style={{ color: style.color, minWidth: 18 }}
                  >
                    {style.icon}
                  </span>
                  <div className="flex-1 text-[11px] leading-snug text-slate-700 min-w-0">
                    <div>{log.text}</div>
                    {log.impact ? (
                      <div className="text-[9.5px] text-slate-400 mt-0.5 leading-tight">💡 {log.impact}</div>
                    ) : null}
                  </div>
                  {typeof log.amount === "number" && log.amount !== 0 && (
                    <span
                      className="shrink-0 text-[10px] font-black tabular-nums self-center"
                      style={{ color: log.amount >= 0 ? "#16a34a" : "#dc2626" }}
                    >
                      {log.amount >= 0 ? "+" : ""}${Math.round(log.amount).toLocaleString()}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
