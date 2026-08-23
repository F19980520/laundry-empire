import { useEffect, useMemo, useState } from "react";
import { useGameStore } from "../store/gameStore";
import PixelButton from "./PixelButton";
import { formatMoney } from "./dashboard/shared";
import { WIN_DAY_LIMIT } from "../game/constants";
import { resetGame } from "../game/save";

const WIN_CONFETTI = [
  { emoji: "🏆", delay: 0, size: 34 },
  { emoji: "💰", delay: 80, size: 28 },
  { emoji: "⭐", delay: 160, size: 26 },
  { emoji: "🎉", delay: 240, size: 30 },
  { emoji: "🥇", delay: 320, size: 28 },
  { emoji: "💎", delay: 400, size: 26 },
  { emoji: "🌟", delay: 480, size: 24 },
  { emoji: "🪙", delay: 560, size: 26 },
];

function formatDuration(days: number) {
  if (days <= 30) return `第 ${days} 天`;
  const years = Math.floor(days / 365);
  const rem = days - years * 365;
  return `${years} 年 ${rem} 天`;
}

export default function GameOverModal() {
  const gameOver = useGameStore((s) => s.gameOver);
  const day = useGameStore((s) => s.day);
  const history = useGameStore((s) => s.history);
  const brands = useGameStore((s) => s.brands);
  const stores = useGameStore((s) => s.stores);
  const doReset = useGameStore((s) => s.doReset);
  const dismissGameOverModal = useGameStore((s) => s.dismissGameOverModal);

  const [mounted, setMounted] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!gameOver) return;
    setMounted(false);
    const t1 = setTimeout(() => setMounted(true), 16);
    const iv = setInterval(() => setTick((x) => x + 1), 200);
    return () => {
      clearTimeout(t1);
      clearInterval(iv);
    };
  }, [gameOver]);

  const metrics = useMemo(() => {
    const player = brands.find((b) => b.isPlayer)!;
    const playerStoreCount = stores.filter((s) => s.brandId === "player").length;
    const lastSnap = history[history.length - 1];
    const shares = (lastSnap?.marketShares ?? {}) as Record<string, number>;
    const total = Object.values(shares).reduce((s, v) => s + (v ?? 0), 0) || 1;
    const finalShare = (shares.player ?? 0) / total;
    const cumulativeProfit = history.reduce((sum, h) => sum + (h.profits?.player ?? 0), 0);
    const rankList = [...brands]
      .map((b) => {
        const bs = lastSnap?.marketShares?.[b.id] ?? 0;
        const shareRaw = bs / total;
        return {
          id: b.id,
          name: b.name,
          color: b.color,
          share: shareRaw,
          money: b.money,
          rep: b.reputation,
          isPlayer: b.isPlayer,
        };
      })
      .sort((a, b) => b.share - a.share);
    const playerRank = rankList.findIndex((r) => r.isPlayer) + 1;
    const avgStoreLevel =
      playerStoreCount === 0
        ? 0
        : Math.round(
            (stores
              .filter((s) => s.brandId === "player")
              .reduce((acc, s) => acc + s.level, 0) /
              playerStoreCount) *
              10
          ) / 10;
    return {
      finalShare,
      cumulativeProfit,
      playerStoreCount,
      playerMoney: player.money,
      playerRep: player.reputation,
      playerRank,
      avgStoreLevel,
      rankList,
    };
  }, [brands, stores, history]);

  if (!gameOver) return null;

  const win = gameOver.win;

  const headerBg = win
    ? "from-[#FFB74D] via-[#FF8A65] to-[#FF7043]"
    : "from-[#78909C] via-[#546E7A] to-[#455A64]";
  const headerTitle = win ? "🏆 恭喜！成功经营帝国" : "😢 经营失败 · 下一局加油";

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 pointer-events-none">
      <div
        className="absolute inset-0 pointer-events-auto"
        style={{
          backgroundColor: "rgba(0,0,0,0.55)",
          backdropFilter: "blur(6px)",
          opacity: mounted ? 1 : 0,
          transition: "opacity 220ms ease",
        }}
      />

      <div
        className="pointer-events-auto relative w-full max-w-[560px] animate-[bounceIn_0.55s_cubic-bezier(0.34,1.56,0.64,1)_forwards]"
        style={{
          opacity: mounted ? 1 : 0,
          transform: mounted ? "translateY(0) scale(1)" : "translateY(40px) scale(0.85)",
          transition: "opacity 280ms ease, transform 280ms cubic-bezier(0.34,1.56,0.64,1)",
        }}
      >
        {/* Township风格外框：3px描边+圆角24+阴影 */}
        <div
          className="w-full rounded-[24px] overflow-hidden shadow-2xl"
          style={{
            border: "3px solid rgba(0,0,0,0.15)",
            boxShadow:
              "0 18px 50px rgba(0,0,0,0.35), 0 4px 0 rgba(0,0,0,0.08) inset",
          }}
        >
          {/* ====== 顶部渐变色Banner + 奖杯动画 ====== */}
          <div
            className={`relative bg-gradient-to-r ${headerBg} px-6 pt-6 pb-5 overflow-hidden`}
          >
            <div className="absolute top-0 left-0 right-0 h-[42%] bg-gradient-to-b from-white/25 to-transparent pointer-events-none" />
            <div className="absolute -top-6 -left-6 w-36 h-36 rounded-full bg-white/10 pointer-events-none" />
            <div className="absolute -bottom-10 -right-10 w-44 h-44 rounded-full bg-white/10 pointer-events-none" />

            {win && (
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {WIN_CONFETTI.map((c, i) => (
                  <span
                    key={i}
                    className="absolute"
                    style={{
                      left: `${8 + (i * 11) % 84}%`,
                      top: `${10 + ((i * 17) % 75)}%`,
                      fontSize: c.size,
                      animation: `floatY ${1.6 + (i % 5) * 0.2}s ease-in-out infinite alternate`,
                      animationDelay: `${c.delay}ms`,
                      filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.15))",
                    }}
                  >
                    {c.emoji}
                  </span>
                ))}
              </div>
            )}

            <div className="relative flex items-center gap-4">
              <div
                className="shrink-0 h-[92px] w-[92px] rounded-[20px] flex items-center justify-center"
                style={{
                  fontSize: 52,
                  background: win
                    ? "linear-gradient(145deg, #FFF4D6 0%, #FFE082 100%)"
                    : "linear-gradient(145deg, #ECEFF1 0%, #CFD8DC 100%)",
                  border: "3px solid rgba(255,255,255,0.85)",
                  boxShadow:
                    "0 6px 14px rgba(0,0,0,0.18), inset 0 -3px 0 rgba(0,0,0,0.08)",
                  animation: win ? `trophyShake 1.6s ease-in-out ${tick % 4 === 0 ? "0" : "200ms"} infinite` : undefined,
                }}
              >
                {win ? "🏆" : "💸"}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] uppercase tracking-[0.18em] text-white/80 font-bold drop-shadow-sm">
                  {win ? "VICTORY · LAUNDRY EMPIRE" : "GAME OVER · TRY AGAIN"}
                </div>
                <div className="mt-1 text-[24px] leading-tight font-black text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.18)]">
                  {headerTitle}
                </div>
                <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-slate-700 shadow-sm">
                  <span>{formatDuration(day)}</span>
                  <span>·</span>
                  <span>店铺 {metrics.playerStoreCount} 家</span>
                  <span>·</span>
                  <span>平均 Lv {metrics.avgStoreLevel.toFixed(1)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ====== 胜利数据卡片 ====== */}
          <div
            className="px-6 pt-5 pb-5 bg-gradient-to-b from-[#FFF8E0] to-[#FFEFD1]"
          >
            <div className="grid grid-cols-4 gap-2 mb-4">
              {[
                {
                  label: "累计利润",
                  value: (
                    <span
                      style={{
                        color: metrics.cumulativeProfit >= 0 ? "#2E7D32" : "#C62828",
                      }}
                    >
                      {metrics.cumulativeProfit >= 0 ? "+" : ""}
                      {formatMoney(metrics.cumulativeProfit)}
                    </span>
                  ),
                  icon: "💵",
                  tint: "#FFF3E0",
                  accent: "#EF6C00",
                },
                {
                  label: "市场份额",
                  value: <span className="text-[#1565C0]">{Math.round(metrics.finalShare * 100)}%</span>,
                  icon: "📊",
                  tint: "#E3F2FD",
                  accent: "#1976D2",
                },
                {
                  label: "品牌口碑",
                  value: <span className="text-[#6A1B9A]">{Math.round(metrics.playerRep)}</span>,
                  icon: "💛",
                  tint: "#F3E5F5",
                  accent: "#8E24AA",
                },
                {
                  label: "市占排名",
                  value: <span style={{ color: metrics.playerRank === 1 ? "#E65100" : "#37474F" }}>第 {metrics.playerRank} / 4</span>,
                  icon: "🥇",
                  tint: "#FFF8E1",
                  accent: "#F57F17",
                },
              ].map((k, i) => (
                <div
                  key={i}
                  className="rounded-[14px] bg-white border-2 border-slate-200 p-2.5 shadow-[0_2px_0_rgba(0,0,0,0.05)]"
                  style={{ background: "linear-gradient(180deg,#FFF 0%,#FFFAF0 100%)" }}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className="h-6 w-6 rounded-lg flex items-center justify-center text-[13px]"
                      style={{ background: k.tint }}
                    >
                      {k.icon}
                    </span>
                    <div className="text-[9px] uppercase font-bold tracking-wider text-slate-500">
                      {k.label}
                    </div>
                  </div>
                  <div className="text-[15px] font-black leading-tight" style={{ color: k.accent }}>
                    {k.value}
                  </div>
                </div>
              ))}
            </div>

            {/* ====== 结果说明卡 ====== */}
            <div
              className="rounded-[16px] border-2 p-3.5 mb-4"
              style={{
                borderColor: win ? "rgba(76,175,80,0.35)" : "rgba(239,83,80,0.35)",
                background: win
                  ? "linear-gradient(180deg,#E8F5E9 0%,#FFFFFF 100%)"
                  : "linear-gradient(180deg,#FFEBEE 0%,#FFFFFF 100%)",
              }}
            >
              <div
                className="text-[11px] uppercase tracking-wider font-black mb-1.5"
                style={{ color: win ? "#2E7D32" : "#C62828" }}
              >
                {win ? "✓ 目标达成" : "✗ 未达成目标"} · 结果说明
              </div>
              <div className="text-[13px] leading-relaxed text-slate-800 font-semibold">
                {gameOver.reason}
              </div>
              <div className="mt-2 text-[11px] text-slate-500 leading-relaxed">
                {win
                  ? `你在 ${WIN_DAY_LIMIT} 天闪电窗口内完成了目标，是那 20% 的杰出经营者之一！`
                  : "策略上可以尝试更多开店、升店、平衡口碑与价格，或优化营销节奏。"}
              </div>
            </div>

            {/* ====== 品牌排行榜 ====== */}
            <div className="rounded-[16px] border-2 border-slate-200 bg-white p-3 mb-4 shadow-[0_2px_0_rgba(0,0,0,0.04)]">
              <div className="text-[11px] uppercase font-black tracking-wider text-slate-600 mb-2">
                🏁 30天终局 · 品牌市占榜
              </div>
              <div className="space-y-1.5">
                {metrics.rankList.map((r, i) => {
                  const medals = ["🥇", "🥈", "🥉", "4️⃣"];
                  return (
                    <div
                      key={r.id}
                      className="flex items-center gap-2.5"
                    >
                      <div className="w-6 text-center text-[14px]">{medals[i]}</div>
                      <div
                        className="w-4 h-4 rounded-[6px] shrink-0 border-[2px] border-white shadow-sm"
                        style={{
                          backgroundColor: r.color,
                          boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
                        }}
                      />
                      <div className="flex-1 min-w-0 text-[12px] font-bold text-slate-800 truncate">
                        {r.name}
                        {r.isPlayer && (
                          <span className="ml-2 inline-block rounded-full px-2 py-0.5 text-[9px] font-black text-white align-middle"
                                style={{ background: r.color }}>你</span>
                        )}
                      </div>
                      <div className="w-[120px] shrink-0">
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.round(r.share * 100)}%`,
                              backgroundColor: r.color,
                              transition: "width 800ms cubic-bezier(0.34,1.56,0.64,1)",
                            }}
                          />
                        </div>
                      </div>
                      <div className="w-12 text-right text-[12px] font-black text-slate-700">
                        {Math.round(r.share * 100)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ====== 按钮 ====== */}
            <div className="grid grid-cols-2 gap-3">
              <PixelButton
                variant="ghost"
                className="w-full"
                onClick={() => {
                  dismissGameOverModal();
                }}
              >
                🔍 看看排行榜
              </PixelButton>
              <PixelButton
                variant={win ? "primary" : "warn"}
                className="w-full"
                onClick={() => {
                  if (confirm("确认重新开始新一局？当前进度将会被清除。")) {
                    resetGame();
                    window.location.reload();
                  }
                }}
              >
                🔄 再来一局
              </PixelButton>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes bounceIn {
          0%   { opacity: 0; transform: scale(0.3) translateY(60px); }
          45%  { opacity: 1; transform: scale(1.06) translateY(-4px); }
          70%  { transform: scale(0.96) translateY(3px); }
          100% { opacity: 1; transform: scale(1)    translateY(0); }
        }
        @keyframes trophyShake {
          0%, 100% { transform: rotate(-4deg); }
          50%      { transform: rotate(6deg) translateY(-2px); }
        }
        @keyframes floatY {
          0%   { transform: translateY(0) scale(1); }
          100% { transform: translateY(-14px) scale(1.08); }
        }
      `}</style>
    </div>
  );
}
