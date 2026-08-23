import { useGameStore } from "../store/gameStore";

const EVENT_COLORS: Record<string, string> = {
  rain: "#3b82f6",
  holiday: "#f59e0b",
  malfunction: "#ef4444",
  policy: "#8b5cf6",
  supplyShock: "#f97316",
  antitrust: "#dc2626",
  celebrity: "#22c55e",
};

const EVENT_ICONS: Record<string, string> = {
  rain: "🌧",
  holiday: "🎉",
  malfunction: "🔧",
  policy: "📜",
  supplyShock: "📦",
  antitrust: "⚖",
  celebrity: "⭐",
};

export default function EventToast() {
  const { lastEvent, day } = useGameStore();
  if (!lastEvent) return null;

  const color = EVENT_COLORS[lastEvent.type] || "#64748b";

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-md">
      <div
        className="bg-white border-4 border-slate-900 shadow-pixel p-3"
        style={{ borderTopColor: color, borderTopWidth: "8px" }}
      >
        <div className="flex items-start gap-3">
          <div className="text-2xl">{EVENT_ICONS[lastEvent.type] || "📰"}</div>
          <div className="flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-slate-600">第 {day} 天</span>
            </div>
            <div className="font-bold text-slate-900 text-sm">
              {lastEvent.title}
            </div>
            <div className="text-xs text-slate-700 mt-1">
              {lastEvent.description}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
