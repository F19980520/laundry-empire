import { useEffect, useMemo, useState } from "react";
import { closeStoreRefund, startBuildLandCost, storeCapacity, useGameStore } from "../store/gameStore";
import CityCanvas from "./CityCanvas";
import OperationLog from "./OperationLog";
import PixelButton from "./PixelButton";
import DailyEventModal from "./DailyEventModal";
import type { ClothType, DailyLog } from "../game/types";
import { COST_FLOOR, FINISH_BUILD_COST, GRID_H, GRID_W, MARKETING_BOOST_DECAY, MARKETING_BOOST_GAIN, MARKETING_COST, MAX_DETERGENT_STOCK, MEMBERSHIP_FEE, MEMBER_DISCOUNT, OPEN_STORE_BASE_COST, PRICE_STEP, SUPPLY_BUY_PACKS, WIN_PROFIT_TOTAL, roundToPriceStep, storeDailyCost } from "../game/constants";
import { initBGM, toggleBGM, isBGMMuted, isBGMLoaded, tryAutoplayAfterInteraction } from "../audio/bgm";
import {
  formatMoney,
  KpiCard,
  MiniSlider,
  ProgressBar,
  WidgetBox,
} from "./dashboard/shared";

const CLOTH_META: Record<ClothType, { label: string; icon: string; color: string; floor: number }> = {
  clothes: { label: "洗衣服", icon: "👕", color: "#10b981", floor: COST_FLOOR.clothes },
  shoes: { label: "洗鞋子", icon: "👟", color: "#f59e0b", floor: COST_FLOOR.shoes },
};

const PRICE_PRESETS: Record<string, Record<ClothType, number>> = {
  稳健盈利: {
    clothes: 10,
    shoes: 30,
  },
  低价冲量: {
    clothes: 5,
    shoes: 20,
  },
  高端路线: {
    clothes: 15,
    shoes: 35,
  },
};

function lastMarketShares(history: any[]) {
  if (history.length === 0) return { player: 0, ai1: 0, ai2: 0, ai3: 0 };
  return history[history.length - 1].marketShares;
}

export default function Dashboard() {
  const day = useGameStore((s) => s.day);
  const brands = useGameStore((s) => s.brands);
  const stores = useGameStore((s) => s.stores);
  const history = useGameStore((s) => s.history);
  const gameOver = useGameStore((s) => s.gameOver);
  const priceFloor = useGameStore((s) => s.priceFloor);
  const selectedStoreId = useGameStore((s) => s.selectedStoreId);
  const todayBuiltStore = useGameStore((s) => s.todayBuiltStore);
  const dailyLogs = useGameStore((s) => s.dailyLogs);
  const pendingDailyLogs = useGameStore((s) => s.pendingDailyLogs);
  const pendingOps = useGameStore((s) => s.pendingOps);

  const nextDay = useGameStore((s) => s.nextDay);
  const setPricing = useGameStore((s) => s.setPricing);
  const runMarketing = useGameStore((s) => s.runMarketing);
  const buySupplies = useGameStore((s) => s.buySupplies);
  const upgradeStore = useGameStore((s) => s.upgradeStore);
  const downgradeStore = useGameStore((s) => s.downgradeStore);
  const closeStore = useGameStore((s) => s.closeStore);
  const buildStoreAt = useGameStore((s) => s.buildStoreAt);
  const undoBuild = useGameStore((s) => s.undoBuild);
  const selectStore = useGameStore((s) => s.selectStore);
  const doReset = useGameStore((s) => s.doReset);
  const resetTutorial = useGameStore((s) => s.resetTutorial);

  const [buildMode, setBuildMode] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [todayEventLogs, setTodayEventLogs] = useState<DailyLog[]>([]);
  const [bgmMuted, setBgmMuted] = useState(false);
  const [bgmLoaded, setBgmLoaded] = useState(false);

  useEffect(() => {
    initBGM();
    setBgmMuted(isBGMMuted());
    const checkLoaded = setInterval(() => {
      if (isBGMLoaded()) {
        setBgmLoaded(true);
        clearInterval(checkLoaded);
      }
    }, 500);
    const onFirstInteract = () => {
      tryAutoplayAfterInteraction();
      window.removeEventListener("pointerdown", onFirstInteract);
      window.removeEventListener("keydown", onFirstInteract);
    };
    window.addEventListener("pointerdown", onFirstInteract, { once: true });
    window.addEventListener("keydown", onFirstInteract, { once: true });
    return () => {
      clearInterval(checkLoaded);
      window.removeEventListener("pointerdown", onFirstInteract);
      window.removeEventListener("keydown", onFirstInteract);
    };
  }, []);

  const handleToggleBGM = () => {
    tryAutoplayAfterInteraction();
    const muted = toggleBGM();
    setBgmMuted(muted);
  };

  const player = brands.find((b) => b.isPlayer)!;
  const competitors = brands.filter((b) => !b.isPlayer);
  const myStores = stores.filter((s) => s.brandId === "player");
  const marketShares = lastMarketShares(history);
  const selectedStore = myStores.find((store) => store.id === selectedStoreId);

  const todayCustomers = myStores.reduce((sum, store) => sum + store.dailyCustomers, 0);
  const todayRevenue = myStores.reduce((sum, store) => sum + store.dailyRevenue, 0);
  const totalFixedCost = day === 0 ? 0 : myStores.reduce((s, st) => s + storeDailyCost(st.level), 0);
  const cumulativeProfit = history.reduce(
    (sum, h) => sum + (h.profits?.player ?? 0),
    0
  );

  const recentHistory = history.slice(-5);
  const shareDelta = recentHistory.length >= 2
    ? Math.round((recentHistory[recentHistory.length - 1].marketShares.player - recentHistory[0].marketShares.player) * 100)
    : 0;

  const applyPricingPreset = (presetName: string) => {
    const preset = PRICE_PRESETS[presetName];
    (Object.keys(preset) as ClothType[]).forEach((cloth) => {
      setPricing(cloth, preset[cloth], "normal");
    });
  };

  const pricingCards = useMemo(() => {
    return (Object.keys(CLOTH_META) as ClothType[]).map((type) => {
      const meta = CLOTH_META[type];
      const p = player.pricing[type];
      const memberPrice = Math.max(meta.floor, roundToPriceStep(p * MEMBER_DISCOUNT));
      const floor = Math.max(priceFloor, meta.floor);
      const avgCompRaw = competitors.reduce((sum, brand) => sum + brand.pricing[type], 0) / Math.max(1, competitors.length);
      const avgComp = roundToPriceStep(avgCompRaw);
      const priceGap = p - avgComp;
      const status = p <= floor
        ? `贴近成本底线 $${floor}`
        : priceGap <= -3
        ? `低于均价 $${avgComp}`
        : priceGap >= 5
        ? `高于均价 $${avgComp}`
        : `接近均价 $${avgComp}`;
      const trend = priceGap <= -3 ? '↗ 客流强' : priceGap >= 5 ? '↘ 客流承压' : '≈ 稳定';

      return (
        <div key={type} className="pk-battle-card p-2 flex flex-col">
          <div className="mb-1.5 flex items-center gap-1.5">
            <span className="text-base" aria-hidden>{meta.icon}</span>
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: '12px', fontWeight: 700 }} className="text-slate-800 truncate">{meta.label}</div>
              <div style={{ fontSize: '9px', fontWeight: 400 }} className="text-slate-500 truncate">{status}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[15px] leading-none font-black" style={{ color: meta.color }}>${p}</div>
              <div style={{ fontSize: '9px', fontWeight: 400 }} className="text-slate-500 mt-0.5">{trend}</div>
            </div>
          </div>
          <div className="space-y-1.5">
            <MiniSlider
              icon=""
              label="散客价"
              color={meta.color}
              value={p}
              min={meta.floor}
              max={80}
              step={PRICE_STEP}
              onChange={(v) => setPricing(type, v, "normal")}
              hint={`均价 $${avgComp}`}
            />
            <div className="flex items-center gap-1.5 rounded-md border border-violet-200 bg-violet-50/70 px-2 py-1">
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-bold text-violet-700">会员价</div>
                <div className="text-[9px] text-violet-500">×{Math.round(MEMBER_DISCOUNT * 100)}%</div>
              </div>
              <div className="text-[13px] font-black text-violet-600">${memberPrice}</div>
            </div>
          </div>
        </div>
      );
    });
  }, [competitors, player.pricing, priceFloor, setPricing]);

  const handleStartDay = () => {
    const logs = nextDay();
    setTodayEventLogs(logs);
    setModalOpen(true);
  };

  const allTodaysLogs = useMemo(
    () => [
      ...dailyLogs.filter((l) => l.day === day),
      ...pendingDailyLogs.filter((l) => l.day === day),
    ],
    [dailyLogs, pendingDailyLogs, day]
  );

  const materialCost = allTodaysLogs
    .filter((l) => l.brandId === "player" && l.kind === "supply")
    .reduce((sum, l) => sum + Math.abs(l.amount ?? 0), 0);
  const marketingSpendToday = allTodaysLogs
    .filter((l) => l.brandId === "player" && l.kind === "marketing")
    .reduce((sum, l) => sum + Math.abs(l.amount ?? 0), 0);
  const pendingCostTotal = pendingOps.supplyCost + pendingOps.marketingCost;
  const todayProfit = todayRevenue - totalFixedCost - materialCost - marketingSpendToday;

  return (
    <div className="min-h-screen text-[#4A3728] font-zh">
      {/* 背景装饰：漂浮气泡 */}
      <div aria-hidden="true">
        <div className="bubble" style={{ left: '5%', bottom: '120px', width: '22px', height: '22px', animationDuration: '14s', animationDelay: '0s' }} />
        <div className="bubble" style={{ left: '18%', bottom: '80px', width: '16px', height: '16px', animationDuration: '18s', animationDelay: '3s' }} />
        <div className="bubble" style={{ left: '32%', bottom: '160px', width: '28px', height: '28px', animationDuration: '20s', animationDelay: '6s' }} />
        <div className="bubble" style={{ left: '48%', bottom: '100px', width: '14px', height: '14px', animationDuration: '16s', animationDelay: '2s' }} />
        <div className="bubble" style={{ left: '62%', bottom: '140px', width: '20px', height: '20px', animationDuration: '22s', animationDelay: '8s' }} />
        <div className="bubble" style={{ left: '76%', bottom: '90px', width: '18px', height: '18px', animationDuration: '15s', animationDelay: '4s' }} />
        <div className="bubble" style={{ left: '88%', bottom: '130px', width: '24px', height: '24px', animationDuration: '19s', animationDelay: '10s' }} />
        <div className="bubble" style={{ left: '10%', bottom: '300px', width: '12px', height: '12px', animationDuration: '17s', animationDelay: '5s' }} />
        <div className="bubble" style={{ left: '55%', bottom: '280px', width: '18px', height: '18px', animationDuration: '21s', animationDelay: '12s' }} />
        <div className="bubble" style={{ left: '82%', bottom: '320px', width: '14px', height: '14px', animationDuration: '13s', animationDelay: '7s' }} />
      </div>

      {/* 背景装饰：两侧晾衣绳 */}
      <div aria-hidden="true">
        {/* 左侧晾衣绳 */}
        <svg className="laundry-decor" style={{ left: '-10px', top: '80px', width: '90px', height: '260px' }} viewBox="0 0 90 260">
          <line x1="2" y1="2" x2="88" y2="2" stroke="#8D6E63" strokeWidth="2" strokeDasharray="4 3" opacity="0.5" />
          <g className="laundry-sway" style={{ transformOrigin: '20px 2px' }}>
            <line x1="20" y1="2" x2="20" y2="16" stroke="#8D6E63" strokeWidth="1" />
            <path d="M 12 16 Q 20 12 28 16 L 26 70 Q 20 74 14 70 Z" fill="#FF8FA3" opacity="0.85" />
            <rect x="14" y="18" width="12" height="4" fill="#FF8FA3" opacity="0.9" />
          </g>
          <g className="laundry-sway-alt" style={{ transformOrigin: '50px 2px' }}>
            <line x1="50" y1="2" x2="50" y2="16" stroke="#8D6E63" strokeWidth="1" />
            <path d="M 42 16 Q 50 12 58 16 L 56 90 Q 50 94 44 90 Z" fill="#64B5F6" opacity="0.85" />
            <rect x="44" y="18" width="12" height="4" fill="#64B5F6" opacity="0.9" />
          </g>
          <g className="laundry-sway" style={{ transformOrigin: '72px 2px' }}>
            <line x1="72" y1="2" x2="72" y2="16" stroke="#8D6E63" strokeWidth="1" />
            <path d="M 64 16 Q 72 12 80 16 L 78 60 Q 72 64 66 60 Z" fill="#FFD93D" opacity="0.85" />
            <rect x="66" y="18" width="12" height="4" fill="#FFD93D" opacity="0.9" />
          </g>
        </svg>

        {/* 右侧晾衣绳 */}
        <svg className="laundry-decor" style={{ right: '-10px', top: '200px', width: '90px', height: '260px' }} viewBox="0 0 90 260">
          <line x1="2" y1="2" x2="88" y2="2" stroke="#8D6E63" strokeWidth="2" strokeDasharray="4 3" opacity="0.5" />
          <g className="laundry-sway-alt" style={{ transformOrigin: '18px 2px' }}>
            <line x1="18" y1="2" x2="18" y2="16" stroke="#8D6E63" strokeWidth="1" />
            <path d="M 10 16 Q 18 12 26 16 L 24 65 Q 18 69 12 65 Z" fill="#A5D6A7" opacity="0.85" />
            <rect x="12" y="18" width="12" height="4" fill="#A5D6A7" opacity="0.9" />
          </g>
          <g className="laundry-sway" style={{ transformOrigin: '48px 2px' }}>
            <line x1="48" y1="2" x2="48" y2="16" stroke="#8D6E63" strokeWidth="1" />
            <path d="M 40 16 Q 48 12 56 16 L 54 85 Q 48 89 42 85 Z" fill="#FFB74D" opacity="0.85" />
            <rect x="42" y="18" width="12" height="4" fill="#FFB74D" opacity="0.9" />
          </g>
          <g className="laundry-sway-alt" style={{ transformOrigin: '70px 2px' }}>
            <line x1="70" y1="2" x2="70" y2="16" stroke="#8D6E63" strokeWidth="1" />
            <path d="M 62 16 Q 70 12 78 16 L 76 55 Q 70 59 64 55 Z" fill="#B197FC" opacity="0.85" />
            <rect x="64" y="18" width="12" height="4" fill="#B197FC" opacity="0.9" />
          </g>
        </svg>
      </div>

      <div className="mx-auto max-w-[1600px] px-3 py-4 relative z-10">
        {/* ========= 合并 Hero 与第1行：12栅格等高 ========= */}
        <div className="hero-shell mb-4 overflow-hidden">
          <div className="px-4 py-4 lg:px-5 lg:py-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[rgba(0,0,0,0.1)] bg-white text-2xl shadow-md">🧺</span>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#E8653A] font-bold">LAUNDRY STORY</div>
                <h1 className="text-2xl font-black text-[#4A3728]" style={{ textShadow: '1px 1px 0 rgba(255,255,255,0.6)' }}>洗衣帝国</h1>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <span className="town-badge town-badge-blue">Day {day}</span>
                {todayCustomers > 0 ? (
                  <span className="town-badge town-badge-green">客流 {todayCustomers}</span>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-3 auto-rows-fr">
              <div className="col-span-3 h-full">
                <KpiCard
                  icon="📈"
                  label="累计利润"
                  value={(cumulativeProfit >= 0 ? '+' : '') + formatMoney(cumulativeProfit)}
                  accent={cumulativeProfit >= 0 ? '#059669' : '#dc2626'}
                  hint={day > 0 ? `第 ${day} 天 · 当日 $${formatMoney(todayProfit)}` : '开局'}
                  className="h-full"
                />
              </div>
              <div className="col-span-3 h-full">
                <KpiCard
                  icon="🏆"
                  label="市场份额"
                  value={`${Math.round(marketShares.player * 100)}%`}
                  accent="#2563eb"
                  hint={`近 5 日 ${shareDelta >= 0 ? '+' : ''}${shareDelta}%`}
                  className="h-full"
                />
              </div>
              <div className="col-span-3 h-full">
                {(() => {
                  const minLand = (() => {
                    let min = Infinity;
                    for (let y = 1; y < GRID_H - 1; y += 2)
                      for (let x = 1; x < GRID_W - 1; x += 2) {
                        if ((x % 2 === 0 || y % 2 === 0)) continue;
                        const c = startBuildLandCost(x, y);
                        if (c < min) min = c;
                      }
                    return min;
                  })();
                  const minTotal = minLand + FINISH_BUILD_COST;
                  const avgLv = (0.7 + 2.5) / 2;
                  const avgTotal = Math.round((OPEN_STORE_BASE_COST * avgLv) / 500) * 500 + FINISH_BUILD_COST;
                  return (
                    <KpiCard
                      icon="💵"
                      label="当前资金"
                      value={formatMoney(player.money)}
                      accent={player.money >= 0 ? '#059669' : '#dc2626'}
                      hint={
                        player.money < 0
                          ? '⚠ 资金为负，请尽快扭亏'
                          : player.money < minTotal
                          ? `资金紧张（低地价地块 ≥ $${minTotal.toLocaleString()}）`
                          : `建店 $${minTotal.toLocaleString()}~ · 中心高地价 ≈ $${avgTotal.toLocaleString()}`
                      }
                      className="h-full"
                    />
                  );
                })()}
              </div>
              <div className="col-span-3 h-full">
                {(() => {
                  const loseCashBad = player.money < 2000;
                  const loseCashWarn = player.money < 8000;
                  const loseLossBad = player.consecutiveLossDays >= 20;
                  const loseLossWarn = player.consecutiveLossDays >= 10;
                  const loseRepBad = player.reputation <= 10;
                  const loseRepWarn = player.reputation <= 30;
                  const loseDayBad = day >= 30;
                  const loseDayWarn = day >= 25;
                  const dot = (bad: boolean, warn: boolean) =>
                    `<span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:${bad ? '#dc2626' : warn ? '#f59e0b' : '#22c55e'};box-shadow:0 0 0 1px rgba(15,23,42,0.15)"></span>`;
                  const cashStr = loseCashBad ? `< $2k 触线` : loseCashWarn ? `$${Math.round(player.money).toLocaleString()} 紧张` : `$${Math.round(player.money).toLocaleString()} 安全`;
                  const lossStr = loseLossBad ? `≥ 20 天 触线` : loseLossWarn ? `${player.consecutiveLossDays}/20 天 危险` : `${player.consecutiveLossDays}/20 天 安全`;
                  const repStr = loseRepBad ? `口碑 ${Math.round(player.reputation)} 崩盘` : loseRepWarn ? `口碑 ${Math.round(player.reputation)} 危险` : `口碑 ${Math.round(player.reputation)} 安全`;
                  const remain = Math.max(0, 30 - day);
                  const dayStr = loseDayBad ? `D30 到期未达标` : loseDayWarn ? `剩 ${remain} 天 倒计时` : `剩 ${remain} 天`;
                  const anyBad = loseCashBad || loseLossBad || loseRepBad || loseDayBad;
                  const anyWarn = loseCashWarn || loseLossWarn || loseRepWarn || loseDayWarn;
                  const accent = cumulativeProfit >= WIN_PROFIT_TOTAL
                    ? '#059669'
                    : anyBad
                    ? '#dc2626'
                    : anyWarn
                    ? '#d97706'
                    : '#4f46e5';
                  return (
                    <div className="stat-card h-full flex flex-col">
                      <div className="flex items-start justify-between gap-3 flex-1">
                        <div className="flex flex-col justify-between h-full w-full min-w-0">
                          <div>
                            <div className="uppercase text-slate-500 font-semibold" style={{ fontSize: '10px', letterSpacing: '0.1em' }}>胜负条件</div>
                            <div className="mt-2 flex items-center gap-2 min-w-0 flex-wrap">
                              <span className="text-[13px] font-black tabular-nums whitespace-nowrap" style={{ color: cumulativeProfit >= WIN_PROFIT_TOTAL ? '#059669' : '#047857' }}>
                                💰 累计利润 {Math.round(Math.max(0, cumulativeProfit)).toLocaleString()}/{WIN_PROFIT_TOTAL.toLocaleString()}
                                {cumulativeProfit >= WIN_PROFIT_TOTAL ? ' ✅' : ''}
                              </span>
                            </div>
                          </div>
                          <div
                            className="mt-2 space-y-1 min-w-0 text-[11.5px] leading-snug font-semibold"
                            style={{ color: anyBad ? '#dc2626' : anyWarn ? '#b45309' : '#475569' }}
                            dangerouslySetInnerHTML={{
                              __html: [
                                `${dot(loseCashBad, loseCashWarn)} <span class="tabular-nums">💸 ${cashStr}</span>`,
                                `${dot(loseLossBad, loseLossWarn)} <span class="tabular-nums">📉 ${lossStr}</span>`,
                                `${dot(loseRepBad, loseRepWarn)} <span class="tabular-nums">💔 ${repStr}</span>`,
                                `${dot(loseDayBad, loseDayWarn)} <span class="tabular-nums">⏳ ${dayStr}</span>`,
                              ].join('<br/>'),
                            }}
                          />
                        </div>
                        <div className="stat-icon-ring shrink-0 self-start" style={{ color: accent }}>🎯</div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {gameOver ? (
          <div className="mb-4 border-4 border-slate-900 bg-white px-4 py-3 shadow-pixel-sm">
            <div className="text-[11px] uppercase tracking-[0.16em] text-slate-500">对局结果</div>
            <div className="mt-1 text-lg font-black text-slate-900">{gameOver.win ? '🎉 胜利达成' : '⚠ 经营失败'}</div>
            <div className="mt-1 text-sm text-slate-600">{gameOver.reason}</div>
          </div>
        ) : null}

        {/* ========= 第 2 行（核心重构）：左 = 店面分布（地图），右 = 运营操作 + 运营指标（上下堆叠，合计与左同高） ========= */}
        <div className="mb-4 grid grid-cols-12 gap-3 auto-rows-fr">
          {/* ── 左：店面分布（占 7/12，地图按 17:13 严格比例，不改变 15×11 网格绘制） ── */}
          <div className="col-span-7">
            <WidgetBox
              icon="🗺"
              title={buildMode ? '店面分布 · 建造模式' : '店面分布 · 商圈总览'}
              actionRight={<span className="text-[10px] text-slate-300">共 {stores.length} 家店{todayBuiltStore ? ' · 今日已建 1 家' : ''}</span>}
            >
              <div className="mb-3 grid grid-cols-4 gap-2">
                {brands
                  .slice()
                  .sort((a, b) => (marketShares[b.id as keyof typeof marketShares] ?? 0) - (marketShares[a.id as keyof typeof marketShares] ?? 0))
                  .map((brand) => {
                    const share = (marketShares[brand.id as keyof typeof marketShares] ?? 0) * 100;
                    const brandStores = stores.filter((s) => s.brandId === brand.id).length;
                    const isPlayer = brand.isPlayer;
                    return (
                      <div
                        key={brand.id}
                        className={
                          'rounded-[10px] border-2 px-2.5 py-1.5 bg-white flex flex-col gap-0.5 ' +
                          (isPlayer ? 'border-emerald-300' : 'border-slate-200')
                        }
                        style={isPlayer ? { boxShadow: 'inset 0 -2px 0 rgba(5,150,105,0.18)' } : undefined}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="h-3 w-3 shrink-0 border border-slate-900" style={{ backgroundColor: brand.color }} />
                          <div className="flex-1 min-w-0 truncate text-[11px] font-black text-slate-800">
                            {brand.name}{isPlayer ? <span className="ml-0.5 text-[9px] text-emerald-600">·你</span> : null}
                          </div>
                          <div className="shrink-0 text-[11px] font-black tabular-nums" style={{ color: brand.color }}>{Math.round(share)}%</div>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500">
                          <span>🏪 {brandStores}</span>
                          <span className="ml-auto">份额</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
              <div className="mb-3 rounded-none border border-emerald-100 bg-emerald-50 px-3 py-2 text-[11px] leading-relaxed text-emerald-800">
                {todayBuiltStore
                  ? `今日已新建门店，可点击「↩ 撤回建造」全额退款。点击「开始运营」后不可撤回。`
                  : buildMode
                  ? `点选浅色空地即可立即完成建造（地价+装修共扣），每日限建 1 家，次日开业。人流越大中心/街角地价越贵。`
                  : '人流以中心旗舰店 + 4 街角花坛为核心高斯发散（地图 hover 查看每块人流%与地价），人流越大越赚钱，同时中心地价越高。'}
              </div>
              <div className="w-full">
                <CityCanvas
                  mode={buildMode ? 'open' : 'view'}
                  onTileClick={(tile) => {
                    if (buildMode) {
                      if (tile.store) return;
                      if (todayBuiltStore) {
                        alert('今日已建造一家门店，点击「开始运营」进入下一天后才能继续建造');
                        return;
                      }
                      if (tile.x % 2 === 0 || tile.y % 2 === 0) {
                        alert('⚠ 不能在道路上开店，请选择浅色地块');
                        return;
                      }
                      const totalNeed = startBuildLandCost(tile.x, tile.y) + FINISH_BUILD_COST;
                      const ok = buildStoreAt(tile.x, tile.y);
                      if (ok) {
                        setBuildMode(false);
                        selectStore(undefined);
                      } else {
                        alert(`资金不足，该地块总费用需 $${totalNeed.toLocaleString()}（地价+装修）`);
                      }
                      return;
                    }
                    if (tile.store) selectStore(tile.store.id);
                  }}
                />
              </div>
            </WidgetBox>
          </div>

          {/* ── 右：经营操作(紧凑横条) · 日志(加高) · 运营指标(加高) 三段 ── */}
          <div className="col-span-5 h-full flex flex-col gap-2 min-h-0">
            {/* ① 经营操作  紧凑横向单行 */}
            <div className="panel-card px-3 py-2 shrink-0 overflow-hidden">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 shrink-0">
                  <PixelButton variant="primary" onClick={handleStartDay} disabled={!!gameOver} size="sm">▶ 开始运营</PixelButton>
                  <PixelButton
                    variant={buildMode ? 'warn' : 'ghost'}
                    size="sm"
                    onClick={() => {
                      setBuildMode((v) => !v);
                      selectStore(undefined);
                    }}
                    disabled={!!todayBuiltStore}
                  >
                    🏗 {buildMode ? '退出建造' : '建造'}
                  </PixelButton>
                  {todayBuiltStore ? (
                    <PixelButton variant="danger" size="sm" onClick={() => undoBuild()}>
                      ↩ 撤回
                    </PixelButton>
                  ) : null}
                </div>
                <div className="flex-1 min-w-0 rounded-lg border-2 border-slate-200 bg-white/80 px-2.5 py-1.5 flex items-center gap-2" style={{ boxShadow: 'inset 0 -2px 0 rgba(15,23,42,0.05)' }}>
                  {selectedStore ? (
                    <>
                      <span className="text-[11px] font-black text-slate-800 truncate">{selectedStore.name}</span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">Lv.{selectedStore.level}</span>
                      <span className="shrink-0 text-[10px] font-bold text-sky-600">收{formatMoney(selectedStore.dailyRevenue)}</span>
                      <span className="shrink-0 text-[10px] font-bold text-violet-600">客{selectedStore.dailyCustomers}</span>
                      <span className="shrink-0 text-[10px] font-bold text-rose-600">溢{selectedStore.dailyOverloaded}</span>
                      <div className="ml-auto flex items-center gap-1 shrink-0">
                        <PixelButton variant="primary" size="sm" onClick={() => upgradeStore(selectedStore.id)}>⬆升级</PixelButton>
                        {(() => {
                          const refund = closeStoreRefund(selectedStore);
                          return (
                            <PixelButton
                              variant="danger"
                              size="sm"
                              onClick={() => {
                                if (confirm(`关闭「${selectedStore.name}」？\n预计回本 $${refund.toLocaleString()}`)) closeStore(selectedStore.id);
                              }}
                            >🚪${refund.toLocaleString()}</PixelButton>
                          );
                        })()}
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] text-slate-400">— 点击地图选择门店 —</span>
                      <span className="ml-auto text-[10px] font-bold text-pink-500">📣 +{Math.round(player.marketingBoost * 100)}%</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* ② 运营日志  固定高度 380px */}
            <div className="h-[380px] min-h-[380px] max-h-[380px] shrink-0 overflow-hidden">
              <OperationLog />
            </div>

            {/* ③ 运营指标  flex-1 占剩余高度 */}
            <div className="panel-card p-2.5 flex flex-col min-h-0 flex-1 overflow-hidden">
              <div className="mb-1.5 flex items-center justify-between">
                <div className="uppercase text-slate-500" style={{ fontSize: '10px', letterSpacing: '0.12em', fontWeight: 600 }}>运营指标</div>
                <div style={{ fontSize: '10px', fontWeight: 400 }} className="text-slate-400">今日</div>
              </div>
              {(() => {
                const rep = Math.round(player.reputation);
                const lastSnap = history[history.length - 1];
                const prevSnap = history.length >= 2 ? history[history.length - 2] : undefined;
                const memberCustomers = lastSnap?.memberCustomers?.player ?? 0;
                const nonMemberCustomers = lastSnap?.nonMemberCustomers?.player ?? (day > 0 ? todayCustomers : 0);
                const totalCustomers = memberCustomers + nonMemberCustomers;
                const totalCost = totalFixedCost + materialCost + marketingSpendToday;
                const netProfit = todayRevenue - totalCost;
                const salesRevenue = todayRevenue;
                const prevProfit = prevSnap?.profits?.player ?? 0;
                const profitDelta = netProfit - prevProfit;
                const profitPositive = netProfit >= 0;
                const profitColor = profitPositive ? '#059669' : '#dc2626';
                const totalCap = myStores.reduce((sum, store) => sum + storeCapacity(store.level, store.malfunctionToday, store.capacityBonus ?? 0), 0);
                const occupancy = totalCap > 0 ? Math.min(100, (totalCustomers / totalCap) * 100) : 0;
                const overloaded = myStores.reduce((s, st) => s + st.dailyOverloaded, 0);
                const repColor = rep >= 70 ? '#f97316' : rep >= 40 ? '#eab308' : '#dc2626';
                const costItems = [
                  { icon: '💵', label: '销售额', value: formatMoney(salesRevenue), color: '#059669' },
                  { icon: '📦', label: '采购', value: formatMoney(materialCost), color: materialCost > 0 ? '#d97706' : '#94a3b8' },
                  { icon: '📣', label: '营销', value: formatMoney(marketingSpendToday), color: marketingSpendToday > 0 ? '#db2777' : '#94a3b8' },
                  { icon: '🏠', label: '租金', value: formatMoney(totalFixedCost), color: '#475569' },
                ];
                return (
                  <div className="flex flex-col gap-2 flex-1 min-h-0">
                    {/* ── 主卡行：利润 + 客流 ── */}
                    <div className="grid grid-cols-8 gap-2" style={{ flex: '1.4 1 0' }}>
                      {/* 当日利润 */}
                      <div className="col-span-5 rounded-xl p-3 flex flex-col justify-between relative overflow-hidden" style={{ background: profitPositive ? 'linear-gradient(135deg, rgba(5,150,105,0.10), rgba(5,150,105,0.02))' : 'linear-gradient(135deg, rgba(220,38,38,0.10), rgba(220,38,38,0.02))', border: `2px solid ${profitColor}30` }}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-lg flex items-center justify-center text-base" style={{ background: profitColor + '20' }}>{profitPositive ? '📈' : '📉'}</div>
                            <span className="text-[11px] font-bold text-slate-600 tracking-wide">当日利润</span>
                          </div>
                          {day > 1 ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md" style={{ color: profitDelta >= 0 ? '#059669' : '#dc2626', background: profitDelta >= 0 ? 'rgba(5,150,105,0.1)' : 'rgba(220,38,38,0.1)' }}>
                              {profitDelta >= 0 ? '▲' : '▼'} {Math.abs(Math.round(profitDelta)).toLocaleString()}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[30px] leading-none font-black tabular-nums mt-1" style={{ color: profitColor }}>
                          {profitPositive ? '+' : ''}{formatMoney(netProfit)}
                        </div>
                        <div className="text-[9.5px] text-slate-400 mt-1">销售 {formatMoney(salesRevenue)} − 成本 {formatMoney(totalCost)}</div>
                      </div>

                      {/* 当日客流 */}
                      <div className="col-span-3 rounded-xl p-3 flex flex-col justify-between relative overflow-hidden" style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.10), rgba(124,58,237,0.02))', border: '2px solid rgba(124,58,237,0.20)' }}>
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-lg flex items-center justify-center text-base" style={{ background: 'rgba(124,58,237,0.15)' }}>👥</div>
                          <span className="text-[11px] font-bold text-slate-600 tracking-wide">当日客流</span>
                        </div>
                        <div className="text-[30px] leading-none font-black tabular-nums mt-1" style={{ color: '#7c3aed' }}>
                          {totalCustomers}
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-[9.5px] text-slate-500 mb-0.5">
                            <span>会员 <b className="text-violet-600">{memberCustomers}</b> · 散客 <b className="text-slate-600">{nonMemberCustomers}</b></span>
                            <span className={overloaded > 0 ? 'text-rose-600 font-bold' : ''}>{overloaded > 0 ? `溢${overloaded}` : `${Math.round(occupancy)}%`}</span>
                          </div>
                          <ProgressBar value={Math.max(3, occupancy)} color={occupancy >= 90 ? '#dc2626' : occupancy >= 60 ? '#7c3aed' : '#2563eb'} background="#ede9fe" />
                        </div>
                      </div>
                    </div>

                    {/* ── 紧凑数据行：口碑 + 4项成本 ── */}
                    <div className="grid grid-cols-5 gap-1.5" style={{ flex: '1 1 0' }}>
                      {/* 口碑 */}
                      <div className="rounded-lg p-2 flex flex-col justify-center items-center text-center" style={{ background: repColor + '0a', border: `1.5px solid ${repColor}25` }}>
                        <div className="flex items-center gap-1 text-[9px] font-bold text-slate-500 mb-0.5">
                          <span>⭐</span><span>口碑</span>
                        </div>
                        <div className="text-[18px] leading-none font-black tabular-nums" style={{ color: repColor }}>{rep}</div>
                        <div className="text-[9px] tracking-wider mt-0.5">
                          {'★'.repeat(Math.max(1, Math.min(5, Math.ceil(rep / 20))))}
                        </div>
                      </div>
                      {costItems.map((c) => (
                        <div key={c.label} className="rounded-lg p-2 flex flex-col justify-center" style={{ background: c.color + '08', border: `1.5px solid ${c.color}20` }}>
                          <div className="flex items-center gap-1 text-[9px] font-bold text-slate-500 mb-0.5">
                            <span>{c.icon}</span><span>{c.label}</span>
                          </div>
                          <div className="text-[14px] leading-none font-black tabular-nums" style={{ color: c.color }}>{c.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* ========= 第 3 行：左 6 列·我的门店列表；右 6 列·定价策略 + 会员固定（等高对齐） ========= */}
        <div className="mb-4 grid grid-cols-12 gap-3">
          <div className="col-span-6 flex flex-col">
            <WidgetBox
              icon="🏪"
              title={`我的门店 · ${myStores.length} 家`}
              actionRight={<span className="text-[11px] text-white/70 font-semibold">总容量 {myStores.reduce((sum, store) => sum + storeCapacity(store.level, store.malfunctionToday, store.capacityBonus ?? 0), 0)}</span>}
              className="flex-1"
            >
              <div className="flex gap-3 overflow-x-auto pixel-scroll pb-1 h-full items-stretch">
                  {myStores.map((store) => {
                    const capacity = storeCapacity(store.level, store.malfunctionToday, store.capacityBonus ?? 0);
                    const pendingOpen = day < (store.opensOnDay ?? 0);
                    const occupancy = capacity > 0 ? (store.dailyCustomers / capacity) * 100 : 0;
                    const isSelected = selectedStoreId === store.id;
                    return (
                      <button
                        key={store.id}
                        onClick={() => selectStore(store.id)}
                        className={[
                          'w-[240px] shrink-0 rounded-[14px] border-2 p-3 text-left transition-colors flex flex-col shadow-sm hover:shadow-md h-full',
                          isSelected ? 'border-emerald-600 bg-emerald-50' : pendingOpen ? 'border-amber-300 bg-amber-50 hover:bg-amber-50' : 'border-slate-200 bg-white hover:bg-slate-50',
                        ].join(' ')}
                      >
                        <div className="mb-2 flex flex-wrap items-center gap-1.5">
                          <span style={{ fontSize: '13px', fontWeight: 700 }} className="text-slate-800">{store.name}</span>
                          <span className="border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 rounded-md">Lv.{store.level}</span>
                          {pendingOpen ? <span className="border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 rounded-md">次日开业</span> : null}
                          {store.malfunctionToday ? <span className="border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 rounded-md">故障</span> : null}
                        </div>
                        <div className="mb-2 grid grid-cols-2 gap-1.5">
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 h-[26px] flex items-center text-[10px] font-semibold text-slate-600">顾客 {pendingOpen ? 0 : store.dailyCustomers}/{capacity}</div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 h-[26px] flex items-center text-[10px] font-semibold text-slate-600">溢出 {store.dailyOverloaded}</div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 h-[26px] flex items-center text-[10px] font-semibold text-slate-600">🏠 日租金 {formatMoney(storeDailyCost(store.level))}</div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 h-[26px] flex items-center text-[10px] font-semibold text-slate-600">容量 {capacity}</div>
                        </div>
                        <div className="mb-2">
                          <div className="mb-1 flex items-center justify-between text-[10px]">
                            <span style={{ fontWeight: 400 }} className="text-slate-500">利用率</span>
                            <span style={{ fontWeight: 600 }} className="text-slate-700">{pendingOpen ? '筹备' : `${Math.round(occupancy)}%`}</span>
                          </div>
                          <ProgressBar value={pendingOpen ? 8 : occupancy} color={pendingOpen ? '#f59e0b' : occupancy >= 85 ? '#ef4444' : occupancy >= 60 ? '#f59e0b' : '#16a34a'} />
                        </div>
                        <div className="flex items-baseline justify-between mb-2">
                          <div style={{ fontSize: '10px', fontWeight: 400 }} className="text-slate-500">今日营收</div>
                          <div className="text-[13px] font-black" style={{ color: '#0ea5e9' }}>
                            {formatMoney(store.dailyRevenue)}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mt-auto">
                          <PixelButton
                            variant="primary"
                            size="sm"
                            onClick={(event) => {
                              event.stopPropagation();
                              upgradeStore(store.id);
                            }}
                          >
                            升级
                          </PixelButton>
                          <PixelButton
                            variant="ghost"
                            size="sm"
                            onClick={(event) => {
                              event.stopPropagation();
                              const ok = downgradeStore(store.id);
                              if (!ok) alert('已是最低等级');
                            }}
                          >
                            降级
                          </PixelButton>
                          {(() => {
                            const refund = closeStoreRefund(store);
                            return (
                              <PixelButton
                                variant="danger"
                                size="sm"
                                className="ml-auto"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  if (confirm(`关闭「${store.name}」？\n预计回本 $${refund.toLocaleString()}`)) closeStore(store.id);
                                }}
                              >
                                关店(+$${refund.toLocaleString()})
                              </PixelButton>
                            );
                          })()}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </WidgetBox>
          </div>

          <div className="col-span-6 flex flex-col">
            <WidgetBox
              icon="💰"
              title="定价策略"
              className="flex-1"
              actionRight={
                <button
                  onClick={() => applyPricingPreset("稳健盈利")}
                  className="rounded-lg border-2 border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#4A3728] hover:bg-[#FFF3E0] transition-colors shadow-sm"
                >
                  预设
                </button>
              }
            >
              <div className="flex flex-col h-full">
                <div className="grid grid-cols-2 gap-2 mb-2">
                  {pricingCards.slice(0, 2).map((card) => (
                    <div key={card.key}>{card}</div>
                  ))}
                </div>
                <div className="flex items-center gap-2 border-t-2 border-slate-100 pt-2 text-slate-600 mt-auto" style={{ fontSize: '11px' }}>
                  <span className="font-bold text-slate-800">💳 会员策略</span>
                  <span>年费 <strong>${MEMBERSHIP_FEE}</strong>/人 · 折扣 <strong>{Math.round(MEMBER_DISCOUNT * 100)}%</strong> · 共 {player.loyalty.memberCount} 人</span>
                </div>
              </div>
            </WidgetBox>
          </div>
        </div>

        {/* ========= 第 4 行：物料储备(6) + 营销活动(6) 两列等高 ========= */}
        <div className="mb-4 grid grid-cols-12 gap-3">
          <div className="col-span-6 h-full flex flex-col">
            <WidgetBox icon="📦" title="物料储备" className="flex-1">
              <div className="grid grid-cols-2 gap-2.5 h-full">
                {([
                  { key: "clothes" as const, icon: "👕", label: "衣服清洁剂", color: "#0ea5e9", bgFrom: "from-sky-100", bgTo: "to-sky-200" },
                  { key: "shoes" as const, icon: "👟", label: "鞋子清洁剂", color: "#f59e0b", bgFrom: "from-amber-100", bgTo: "to-amber-200" },
                ]).map(({ key, icon, label, color, bgFrom, bgTo }) => {
                  const stockKey = key === "clothes" ? "clothesDetergent" : "shoesDetergent";
                  const priceKey = key === "clothes" ? "priceClothes" : "priceShoes";
                  const stock = player.supplies[stockKey];
                  const price = player.supplies[priceKey];
                  const pct = Math.min(100, (stock / MAX_DETERGENT_STOCK) * 100);
                  return (
                    <div key={key} className="pk-battle-card p-2 flex flex-col gap-1.5 h-full">
                      <div className="flex items-center gap-2">
                        <div className={`h-7 w-7 rounded-lg bg-gradient-to-b ${bgFrom} ${bgTo} flex items-center justify-center text-sm shadow-sm shrink-0`}>{icon}</div>
                        <div className="min-w-0 flex-1">
                          <div style={{ fontSize: '11px', fontWeight: 700 }} className="text-slate-800 truncate">{label}</div>
                          <div style={{ fontSize: '9px', fontWeight: 400 }} className="text-slate-500">库存 {stock} · 单价 ${price}</div>
                        </div>
                      </div>
                      <ProgressBar value={pct} color={stock < 50 ? '#ef4444' : color} />
                      <div className="grid grid-cols-3 gap-1 mt-auto">
                        {[...SUPPLY_BUY_PACKS].map((amount) => {
                          const cost = amount * price;
                          return (
                            <button
                              key={amount}
                              onClick={() => buySupplies(key, amount)}
                              disabled={stock + amount > MAX_DETERGENT_STOCK}
                              className="rounded-md border border-slate-200 bg-white px-1 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                              title={`采购 ${amount} 份，$${cost}`}
                            >
                              +{amount} <span className="text-slate-400">(${cost})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {pendingOps.supplyCost > 0 ? (
                <div className="mt-2 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1 text-[10px] font-bold text-amber-700">
                  📦 已采购 ${formatMoney(pendingOps.supplyCost)}，将于次日结算扣账
                </div>
              ) : null}
            </WidgetBox>
          </div>

          <div className="col-span-6 h-full flex flex-col">
            <WidgetBox icon="📣" title="营销活动" className="flex-1">
              <div className="grid grid-cols-2 gap-2.5 h-full">
                <div className="pk-battle-card p-2 flex flex-col h-full">
                  <div className="text-slate-800" style={{ fontSize: '11px', fontWeight: 700 }}>当前加成</div>
                  <div className="text-[20px] leading-none font-black text-pink-600 my-1">+{Math.round(player.marketingBoost * 100)}%</div>
                  <ProgressBar value={player.marketingBoost * 100} color="#ec4899" background="#fce7f3" />
                  <div className="mt-1.5 text-slate-500 leading-snug" style={{ fontSize: '9px', fontWeight: 400 }}>
                    ✅ 客流 +{Math.round(player.marketingBoost * 100)}% · ⚠️ 日衰 {Math.round(MARKETING_BOOST_DECAY * 100)}% · 👥 口碑 {Math.round(player.reputation)}
                  </div>
                </div>
                <div className="pk-battle-card p-2 flex flex-col h-full">
                  <div className="text-slate-800" style={{ fontSize: '11px', fontWeight: 700 }}>发起活动</div>
                  <div className="space-y-1 my-1.5">
                    <div className="flex items-center justify-between rounded-md bg-gradient-to-r from-amber-50 to-white border border-amber-200 px-2 py-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs">💰</span>
                        <span style={{ fontSize: '9px', fontWeight: 400 }} className="text-slate-500">花费</span>
                      </div>
                      <span className="text-[11px] font-black text-slate-800">${MARKETING_COST.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-gradient-to-r from-pink-50 to-white border border-pink-200 px-2 py-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs">📈</span>
                        <span style={{ fontSize: '9px', fontWeight: 400 }} className="text-slate-500">客流</span>
                      </div>
                      <span className="text-[11px] font-black text-pink-600">+{Math.round(MARKETING_BOOST_GAIN * 100)}%</span>
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-gradient-to-r from-emerald-50 to-white border border-emerald-200 px-2 py-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs">⭐</span>
                        <span style={{ fontSize: '9px', fontWeight: 400 }} className="text-slate-500">口碑</span>
                      </div>
                      <span className="text-[11px] font-black text-emerald-600">+1</span>
                    </div>
                  </div>
                  <div className="mt-auto">
                    {pendingOps.marketingBoostQueued ? (
                      <div className="rounded-md bg-pink-50 border border-pink-200 px-2 py-1 text-center">
                        <div className="text-[10px] font-bold text-pink-700">📣 已预约次日投放</div>
                        <div className="text-[9px] text-pink-500 mt-0.5">次日扣 ${MARKETING_COST.toLocaleString()}</div>
                      </div>
                    ) : (
                      <PixelButton variant="primary" size="sm" onClick={() => runMarketing()} className="w-full">
                        📣 发起营销
                      </PixelButton>
                    )}
                  </div>
                </div>
              </div>
            </WidgetBox>
          </div>
        </div>


        {/* ========= Footer ========= */}
        <div className="mt-4">
          <div className="panel-header flex flex-wrap items-center gap-2 px-4 py-3 text-white shadow-md">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border-2 border-white/30 bg-white/90 text-lg shadow-md">🧺</span>
              <span className="font-black text-white" style={{ fontSize: '14px', textShadow: '1px 1px 0 rgba(0,0,0,0.2)' }}>洗衣帝国</span>
            </div>
            <span className="rounded-md border border-white/30 bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-white/80">v1.0</span>
            <PixelButton variant="ghost" size="sm" onClick={() => resetTutorial()}>📖 教程</PixelButton>
            <PixelButton variant="ghost" size="sm" onClick={handleToggleBGM} title={bgmLoaded ? (bgmMuted ? "开启背景音乐" : "关闭背景音乐") : "未检测到音乐文件，请将bgm.mp3放入public/audio/"}>
              {bgmMuted ? "🔇" : "🔊"}
            </PixelButton>
            <PixelButton
              variant="danger"
              size="sm"
              onClick={() => {
                if (confirm('⚠ 确认清除存档并重新开始？')) doReset();
              }}
            >
              🗑 重置
            </PixelButton>
            <span className="ml-auto flex items-center gap-1 text-white/60" style={{ fontSize: '11px', fontWeight: 400 }}>
              <span>💾</span> 自动存档 · 数据不上传
            </span>
          </div>
        </div>
      </div>

      <DailyEventModal
        open={modalOpen}
        logs={todayEventLogs}
        day={day}
        cumulativeProfit={cumulativeProfit}
        playerShare={marketShares.player}
        todayProfit={todayProfit}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
