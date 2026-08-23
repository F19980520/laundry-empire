import { useEffect, useMemo, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";
import {
  CELL,
  GRID_H,
  GRID_W,
  normalizedDensityAt,
} from "../game/constants";
import { isRoadTile } from "../game/helpers";
import { startBuildLandCost } from "../store/gameStore";
import type { BrandId, StoreUnit } from "../game/types";

const MAIN_X = Math.floor(GRID_W / 2);
const MAIN_Y = Math.floor(GRID_H / 2);
const ARTERIAL_XS = new Set([MAIN_X, 2]);
const ARTERIAL_YS = new Set([MAIN_Y, 6]);

const C = {
  // 梦想城镇 Township 配色
  bg: "#E3F4FF",           // 画布整体：淡天蓝色底
  canvasBorder: "#6EC1FF", // 地图区外描边：清天蓝

  roadBase: "#C8CDD4",     // 沥青路：浅灰
  roadDark: "#B1B6BD",     // 沥青阴影色
  roadEdge: "#FFFFFF",     // 路缘白实线
  roadDash: "#FFFFFF",     // 路中白虚线
  roadStone: "#8A8F97",    // 路面小石子

  grassA: "#8DD66F",       // 草 A：嫩绿（交替 1）
  grassB: "#7FCE60",       // 草 B：嫩草绿（交替 2）
  grassDark: "#6AB84E",    // 草簇：深草纹
  grassFlower1: "#FDE15C", // 小黄菊
  grassFlower2: "#FF8AA8", // 小粉花
  grassFlower3: "#FFFFFF", // 小白花

  soilA: "#E3C294",        // 翻垦土 A：浅棕
  soilB: "#D4AD78",        // 翻垦土 B：浅棕斜纹
  soilDash: "#FFD54F",     // 可建造黄虚粗框
  soilHammer: "#6D4C2A",   // 🔨 锤子深棕
  soilHammerHead: "#9AA4AC",// 锤头灰

  brand: {
    player: "#4FB867",
    ai1: "#E35D5D",
    ai2: "#4A8BD6",
    ai3: "#9B5FD2",
  } as Record<BrandId, string>,
  brandRoof: {
    player: ["#5FCB78", "#3FA257"], // 绿：斜瓦屋顶双色
    ai1: ["#F17373", "#C94545"],
    ai2: ["#5FA0E8", "#3A72B8"],
    ai3: ["#B27EE0", "#7F48BA"],
  } as Record<BrandId, [string, string]>,
  brandWall: {
    player: "#F7FFF0",
    ai1: "#FFF6F6",
    ai2: "#F1F7FF",
    ai3: "#FAF3FF",
  } as Record<BrandId, string>,
  buildShade: "rgba(0,0,0,0.20)",
  buildBrown: "#5D3E20",  // 梦想城镇卡通建筑描边色（深棕 2px）
  buildWallShade: "rgba(93,62,32,0.18)",
  gardenSoil: "#8FC85D",  // 花坛小草色
  gardenPetal: "#FF9FB5", // 粉色花瓣
  gardenPetal2: "#FDE35A",// 黄色花瓣
  treeLeaf: ["#A7E58D", "#7FCB61", "#5EB441"],
  treeTrunk: "#8A5E32",

  hoverBuild: "rgba(79,184,103,0.22)",
  hoverBuildBorder: "#4FB867",
  hoverRoad: "rgba(220,80,80,0.22)",
  hoverStore: "rgba(74,139,214,0.28)",
  hoverIdle: "rgba(255,213,79,0.24)",

  legendBg: "rgba(255,255,255,0.92)",
  legendText: "#2A3540",
};

function isRoad(x: number, y: number) { return isRoadTile(x, y); }
function isMain(x: number, y: number) { return ARTERIAL_XS.has(x) || ARTERIAL_YS.has(y); }

const fr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) =>
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
const sr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) =>
  ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
const dashRect = (
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  dash: number[], color: string, lw = 1.2
) => {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.setLineDash(dash);
  ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
  ctx.restore();
};
const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number
) => {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y,     x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x,     y + h, rr);
  ctx.arcTo(x,     y + h, x,     y,     rr);
  ctx.arcTo(x,     y,     x + w, y,     rr);
  ctx.closePath();
};

interface Props {
  mode?: "view" | "open";
  onTileClick?: (tile: { x: number; y: number; store?: StoreUnit }) => void;
  highlight?: (x: number, y: number) => "ok" | "blocked" | "none";
}

const BRAND_NAME: Record<BrandId, string> = {
  player: "绿",
  ai1: "红",
  ai2: "蓝",
  ai3: "紫",
};
const BRAND_META: Record<BrandId, { full: string; swatch: string; light: string; player?: boolean }> = {
  player: { full: "绿洗（你）", swatch: "#3E9E52", light: "#D9F0DC", player: true },
  ai1:    { full: "红海洗衣",  swatch: "#D94F4F", light: "#FBE0E0" },
  ai2:    { full: "蓝致生活",  swatch: "#3D79BE", light: "#DEEAF9" },
  ai3:    { full: "紫金连锁",  swatch: "#844EB8", light: "#EADBF6" },
};
const BRAND_ORDER: BrandId[] = ["player", "ai1", "ai2", "ai3"];

export default function CityCanvas({ mode = "view", onTileClick, highlight }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | undefined>();
  const state = useGameStore();

  const displayW = useMemo(() => GRID_W * CELL + CELL * 2, []);
  const displayH = useMemo(() => GRID_H * CELL + CELL * 2, []);

  const counts: Record<BrandId, number> = useMemo(() => {
    const c: Record<BrandId, number> = { player: 0, ai1: 0, ai2: 0, ai3: 0 };
    for (const s of state.stores) if (s.brandId in c) c[s.brandId]++;
    return c;
  }, [state.stores]);

  const storesByCell = useMemo(() => {
    const m = new Map<string, StoreUnit>();
    for (const s of state.stores) m.set(`${s.x},${s.y}`, s);
    return m;
  }, [state.stores]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const UNIFORM_MARGIN = CELL; // 四周留白 = 整 1 格宽（36px），绝对居中不贴边
    const gridWpx = GRID_W * CELL;
    const gridHpx = GRID_H * CELL;
    const W = gridWpx + UNIFORM_MARGIN * 2;
    const H = gridHpx + UNIFORM_MARGIN * 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 计算每个 grid 单元左上角偏移 + margin，rx/ry 平移成一个 helper
    const ox = UNIFORM_MARGIN;
    const oy = UNIFORM_MARGIN;
    const $rx = (x: number) => x * CELL + ox;
    const $ry = (y: number) => y * CELL + oy;

    // ── 0. 画布整体：梦想城镇淡天蓝底色 ────────
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    // ── 0B. 地图区域 2px 清天蓝描边 ───────────────
    ctx.strokeStyle = C.canvasBorder;
    ctx.lineWidth = 2;
    sr(ctx, ox - 1, oy - 1, gridWpx + 2, gridHpx + 2);

    // ── 0C. 草地铺设（路格除外的空地先画嫩绿交替 + 草纹 + 随机小花）───────
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (isRoad(x, y)) continue;
        const rx = $rx(x), ry = $ry(y);
        const alt = ((x / 2 + y / 2) % 2) === 0;
        ctx.fillStyle = alt ? C.grassA : C.grassB;
        fr(ctx, rx, ry, CELL, CELL);
        // 深草斜纹（4 条斜线，梦想城镇草簇感）
        ctx.fillStyle = C.grassDark;
        for (let k = 0; k < 4; k++) {
          const gx = rx + 4 + k * 8;
          fr(ctx, gx, ry + 6 + ((k * 7) % 18), 2, 4);
          fr(ctx, gx + 3, ry + 12 + ((k * 11) % 14), 2, 3);
        }
        // 随机小花（以坐标为种子保证稳定）
        const seed = (x * 131 + y * 311) % 100;
        if (seed < 12) {
          const fx = rx + ((seed * 7) % (CELL - 10)) + 4;
          const fy = ry + ((seed * 13) % (CELL - 10)) + 4;
          ctx.fillStyle = C.grassFlower1; // 黄花
          ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#F8B700";
          ctx.beginPath(); ctx.arc(fx, fy, 0.7, 0, Math.PI * 2); ctx.fill();
        } else if (seed < 22) {
          const fx = rx + ((seed * 11) % (CELL - 10)) + 4;
          const fy = ry + ((seed * 5) % (CELL - 10)) + 4;
          ctx.fillStyle = C.grassFlower2; // 粉花
          ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath(); ctx.arc(fx, fy, 0.7, 0, Math.PI * 2); ctx.fill();
        } else if (seed < 28) {
          const fx = rx + ((seed * 17) % (CELL - 10)) + 4;
          const fy = ry + ((seed * 3) % (CELL - 10)) + 4;
          ctx.fillStyle = C.grassFlower3; // 白花
          ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#FDE15C";
          ctx.beginPath(); ctx.arc(fx, fy, 0.7, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // ── 1. 道路（Township 浅灰沥青：平涂基础色 + 暗边 + 路缘白线 + 路中白虚线 + 小石子点）───────
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (!isRoad(x, y)) continue;
        const rx = $rx(x), ry = $ry(y);
        // 基础浅灰沥青
        ctx.fillStyle = C.roadBase;
        fr(ctx, rx, ry, CELL, CELL);
        // 下边/右边 1px 深灰阴影（3D 立体感）
        ctx.fillStyle = C.roadDark;
        fr(ctx, rx, ry + CELL - 1, CELL, 1);
        fr(ctx, rx + CELL - 1, ry, 1, CELL);
      }
    }
    // 路缘白线（沿着路 - 地交界处 1 条白实线）
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (!isRoad(x, y)) continue;
        const rx = $rx(x), ry = $ry(y);
        // 上路缘：y-1 是地
        if (y > 0 && !isRoad(x, y - 1)) {
          ctx.fillStyle = C.roadEdge;
          fr(ctx, rx + 1, ry + 1, CELL - 2, 1);
        }
        // 下路缘：y+1 是地
        if (y < GRID_H - 1 && !isRoad(x, y + 1)) {
          ctx.fillStyle = C.roadEdge;
          fr(ctx, rx + 1, ry + CELL - 2, CELL - 2, 1);
        }
        // 左路缘：x-1 是地
        if (x > 0 && !isRoad(x - 1, y)) {
          ctx.fillStyle = C.roadEdge;
          fr(ctx, rx + 1, ry + 1, 1, CELL - 2);
        }
        // 右路缘：x+1 是地
        if (x < GRID_W - 1 && !isRoad(x + 1, y)) {
          ctx.fillStyle = C.roadEdge;
          fr(ctx, rx + CELL - 2, ry + 1, 1, CELL - 2);
        }
      }
    }
    // 主街 / 东西向道路 → 中间白色虚线（沿 CELL 中线）
    for (let y = 0; y < GRID_H; y++) {
      if (y % 2 !== 0) continue; // 东西向路在偶数行
      for (let x = 0; x < GRID_W; x++) {
        if (!isRoad(x, y)) continue;
        const rx = $rx(x), ry = $ry(y);
        ctx.fillStyle = C.roadDash;
        const segW = 6, segGap = 4;
        const mid = ry + Math.floor(CELL / 2);
        for (let k = 0; k < CELL; k += segW + segGap) fr(ctx, rx + Math.min(k, CELL - segW), mid, segW, 1.5);
      }
    }
    // 南北向道路 → 纵向白色虚线
    for (let x = 0; x < GRID_W; x++) {
      if (x % 2 !== 0) continue;
      for (let y = 0; y < GRID_H; y++) {
        if (!isRoad(x, y)) continue;
        const rx = $rx(x), ry = $ry(y);
        ctx.fillStyle = C.roadDash;
        const segH = 6, segGap = 4;
        const mid = rx + Math.floor(CELL / 2);
        for (let k = 0; k < CELL; k += segH + segGap) fr(ctx, mid, ry + Math.min(k, CELL - segH), 1.5, segH);
      }
    }
    // 小石子黑点纹理（3-4 个 1px 散点）
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (!isRoad(x, y)) continue;
        const rx = $rx(x), ry = $ry(y);
        ctx.fillStyle = C.roadStone;
        const seed = (x * 17 + y * 73) % 100;
        fr(ctx, rx + 3 + (seed % 6), ry + 4 + ((seed * 5) % 8), 1, 1);
        fr(ctx, rx + 10 + ((seed * 3) % 12), ry + 14 + ((seed * 7) % 12), 1, 1);
        fr(ctx, rx + 20 + ((seed * 11) % 14), ry + 24 + ((seed * 13) % 10), 1, 1);
      }
    }

    // ── 1D. 装饰：人行道上的行道树 + 街角花坛（梦想城镇整排绿化）─────────
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (isRoad(x, y)) continue;
        // 只在与路相邻的草地边缘种树
        const adjRoad = (x>0 && isRoad(x-1,y)) || (x<GRID_W-1 && isRoad(x+1,y))
          || (y>0 && isRoad(x,y-1)) || (y<GRID_H-1 && isRoad(x,y+1));
        if (!adjRoad) continue;
        const rx = $rx(x), ry = $ry(y);
        const isLeft = x>0 && isRoad(x-1,y);
        const isTop = y>0 && isRoad(x,y-1);
        // 贴路那一侧种树（如果有两条路贴就种两棵）
        const plant = (tx: number, ty: number) => {
          // 树干
          ctx.fillStyle = C.treeTrunk;
          fr(ctx, tx - 1, ty + 3, 2, 6);
          // 树冠 3 层硬边（Township 卡通感）
          ctx.fillStyle = C.treeLeaf[2];
          ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = C.treeLeaf[1];
          ctx.beginPath(); ctx.arc(tx, ty - 1, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = C.treeLeaf[0];
          ctx.beginPath(); ctx.arc(tx - 1.5, ty - 2.5, 2.2, 0, Math.PI * 2); ctx.fill();
        };
        if (isLeft) plant(rx + 3, ry + CELL / 2);
        if (isTop) plant(rx + CELL / 2, ry + 3);
      }
    }
    // 4 个街角种花坛
    const corners = [[1, 1], [GRID_W - 2, 1], [1, GRID_H - 2], [GRID_W - 2, GRID_H - 2]] as const;
    for (const [cx, cy] of corners) {
      const rx = $rx(cx), ry = $ry(cy);
      // 花坛中心 18×18
      const bx = rx + CELL / 2 - 9, by = ry + CELL / 2 - 9;
      ctx.fillStyle = "#D6B57B";
      fr(ctx, bx - 1, by - 1, 20, 20);
      ctx.fillStyle = "#B78E54";
      fr(ctx, bx - 1, by - 1, 20, 1); // 花坛描边顶
      fr(ctx, bx - 1, by + 18, 20, 1);
      fr(ctx, bx - 1, by - 1, 1, 20);
      fr(ctx, bx + 18, by - 1, 1, 20);
      ctx.fillStyle = C.gardenSoil;
      fr(ctx, bx, by, 18, 18);
      // 粉花瓣 5 点 + 黄心
      const cx2 = bx + 9, cy2 = by + 9;
      ctx.fillStyle = C.gardenPetal;
      ctx.beginPath(); ctx.arc(cx2 - 3, cy2, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx2 + 3, cy2, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx2, cy2 - 3, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx2, cy2 + 3, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.gardenPetal2;
      ctx.beginPath(); ctx.arc(cx2, cy2, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // ── 2. 可建造地 = 翻垦土（浅棕斜纹 + 黄虚 1.8px 粗框 + 中央锤子图形 + 地价角标） ───
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        if (isRoad(x, y)) continue;
        if (storesByCell.has(`${x},${y}`)) continue;
        const rx = $rx(x), ry = $ry(y);
        const alt = ((x / 2 + y / 2) % 2) === 0;
        // 翻垦土底
        ctx.fillStyle = alt ? C.soilA : C.soilB;
        fr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
        // 斜纹（45 度短斜条，梦想城镇犁地感）
        ctx.fillStyle = alt ? C.soilB : C.soilA;
        for (let i = -CELL; i < CELL * 2; i += 5) {
          const sx = rx + 2 + i, sy = ry + 2;
          const ex = sx + 4, ey = sy + 4;
          for (let k = 0; k < 4; k++) {
            const px = Math.min(Math.max(sx + k, rx + 2), rx + CELL - 3);
            const py = Math.min(Math.max(sy + k, ry + 2), ry + CELL - 3);
            fr(ctx, px, py, 1, 1);
            if (ex + k >= rx + 2 && ex + k <= rx + CELL - 3 && ey + k >= ry + 2 && ey + k <= ry + CELL - 3) {
              fr(ctx, ex + k, ey + k, 1, 1);
            }
          }
        }
        // 黄色 1.8px 粗虚框（梦想城镇"可以建造"的黄虚线）
        dashRect(ctx, rx + 2, ry + 2, CELL - 4, CELL - 4, [4, 3], C.soilDash, 1.8);
        // 中央锤子（Township 风格：木柄 + 灰头）— 稍微上移，给底部地价条留空间
        const hx = rx + CELL / 2, hy = ry + CELL / 2 - 5;
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(-Math.PI / 6);
        ctx.fillStyle = C.soilHammer;
        fr(ctx, -1, -10, 2, 18);
        ctx.fillStyle = C.soilHammerHead;
        fr(ctx, -5, -12, 10, 5);
        ctx.fillStyle = "#6B7480";
        fr(ctx, -5, -8, 10, 1);
        ctx.restore();
        // 底部地价胶囊（梦想城镇卡通风：米白底 + 深棕描边 + 密度着色字）
        const landCost = startBuildLandCost(x, y);
        const density = normalizedDensityAt(x, y) * 100;
        let costColor = "#5D3E20"; // 中性深棕
        if (density >= 60) costColor = "#E56A00"; // 人流密集（贵）→ 橙
        else if (density <= 30) costColor = "#1E9E6B"; // 人流低（便宜）→ 绿
        let label: string;
        if (landCost >= 1000) label = "$" + Math.round(landCost / 100) / 10 + "k";
        else label = "$" + Math.round(landCost);
        const padX = 4;
        const labelW = Math.max(26, label.length * 7 + padX * 2);
        const labelH = 12;
        const bx = rx + (CELL - labelW) / 2;
        const by = ry + CELL - labelH - 3;
        // 阴影
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.save();
        ctx.translate(0, 1.2);
        roundRect(ctx, bx, by, labelW, labelH, 4);
        ctx.fill();
        ctx.restore();
        // 胶囊背景
        ctx.fillStyle = "#FFF6DF";
        ctx.strokeStyle = C.buildBrown;
        ctx.lineWidth = 1.6;
        roundRect(ctx, bx, by, labelW, labelH, 4);
        ctx.fill();
        ctx.stroke();
        // 价格文本
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 10px sans-serif";
        ctx.fillStyle = costColor;
        ctx.fillText(label, bx + labelW / 2, by + labelH / 2 + 0.5);
      }
    }

    // ── 3. 建造模式高亮（未变） ───────────────────
    if (mode === "open" && highlight) {
      for (let yy = 1; yy < GRID_H; yy += 2) {
        for (let xx = 1; xx < GRID_W; xx += 2) {
          const r = highlight(xx, yy);
          if (r === "ok") {
            const rx = $rx(xx), ry = $ry(yy);
            ctx.fillStyle = "rgba(81, 162, 74, 0.14)";
            fr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
            ctx.strokeStyle = C.hoverBuildBorder;
            ctx.lineWidth = 2;
            sr(ctx, rx + 2, ry + 2, CELL - 4, CELL - 4);
          } else if (r === "blocked") {
            const rx = $rx(xx), ry = $ry(yy);
            ctx.fillStyle = "rgba(220, 60, 60, 0.18)";
            fr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
          }
        }
      }
    }

    // ── 5. 门店（梦想城镇 2.5D 卡通小房子：深棕描边 + 斜瓦屋顶 + 墙体阴影 + 花园区） ──────
    for (const s of state.stores) {
      const brand = state.brands.find((b) => b.id === s.brandId);
      if (!brand) continue;
      const pending = state.day < (s.opensOnDay ?? 0);
      const rx = $rx(s.x), ry = $ry(s.y);
      const col = C.brand[s.brandId] || "#555";
      const roof = C.brandRoof[s.brandId] || [col, col];
      const wall = C.brandWall[s.brandId] || "#FFF";

      // ① 花园区（地块四周先画一圈嫩草坪 + 4 角小花）
      ctx.fillStyle = C.grassA;
      fr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = C.grassDark;
      fr(ctx, rx + 1, ry + CELL - 3, CELL - 2, 2); // 花园底边阴影
      for (let k = 0; k < 4; k++) {
        const gx = rx + 3 + k * 8;
        fr(ctx, gx, ry + 4 + ((k * 3) % 4), 2, 3);
      }
      // 四角小花
      const drawSmallFlower = (fx: number, fy: number, p: string, y: string) => {
        ctx.fillStyle = p;
        ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = y;
        ctx.beginPath(); ctx.arc(fx, fy, 0.7, 0, Math.PI * 2); ctx.fill();
      };
      drawSmallFlower(rx + 4, ry + 4, C.gardenPetal, C.gardenPetal2);
      drawSmallFlower(rx + CELL - 5, ry + 4, C.grassFlower3, C.gardenPetal2);
      drawSmallFlower(rx + 4, ry + CELL - 5, C.grassFlower1, "#F8B700");
      drawSmallFlower(rx + CELL - 5, ry + CELL - 5, C.gardenPetal, C.gardenPetal2);

      // ② 建筑本体：居中 24×24 盒型（梦想城镇小房子大小），右下角先画阴影
      const bw = 26, bh = 26;
      const bx = rx + Math.floor((CELL - bw) / 2);
      const by = ry + Math.floor((CELL - bh) / 2);
      ctx.fillStyle = C.buildShade;
      fr(ctx, bx + 2, by + bh - 1, bw, 2);     // 底阴影
      fr(ctx, bx + bw - 1, by + 2, 2, bh);     // 右阴影

      // 墙体（米白）
      ctx.fillStyle = wall;
      fr(ctx, bx, by, bw, bh);
      // 墙右下阴影面（梦想城镇 2.5D）
      ctx.fillStyle = C.buildWallShade;
      fr(ctx, bx + bw - 4, by + 4, 3, bh - 4);
      fr(ctx, bx + 4, by + bh - 4, bw - 4, 3);
      // 建筑整体 2px 深棕卡通描边
      ctx.strokeStyle = C.buildBrown;
      ctx.lineWidth = 2;
      sr(ctx, bx, by, bw, bh);

      // ③ 斜屋顶（上半段 10px 高）——梦想城镇的瓦屋顶：亮/暗双斜条交替
      const rh = 10;
      ctx.fillStyle = roof[1];
      fr(ctx, bx, by, bw, rh);
      // 斜瓦条（明暗相间 5 条）
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = k % 2 === 0 ? roof[0] : roof[1];
        fr(ctx, bx + 1 + k * 5, by + 1, 5, rh - 2);
      }
      // 屋脊亮线（屋顶底边横亮条）
      ctx.fillStyle = roof[0];
      fr(ctx, bx + 1, by + rh - 2, bw - 2, 1.5);
      // 屋顶也描深棕边
      ctx.strokeStyle = C.buildBrown;
      ctx.lineWidth = 1.5;
      sr(ctx, bx, by, bw, rh);
      // 玩家屋顶额外加 2px 品牌色外圈（"是我的店"一眼可见）
      if (s.brandId === "player" && !pending) {
        ctx.strokeStyle = roof[1];
        ctx.lineWidth = 2.5;
        sr(ctx, bx - 1, by - 1, bw + 2, rh + 2);
      }

      if (!pending) {
        // ④ 墙体中央：品牌门 + 招牌（梦想城镇门面）
        // 窗户（左上/右上 4×4 小方格）
        ctx.fillStyle = "#AEDCF5";
        fr(ctx, bx + 3, by + rh + 3, 5, 5);
        fr(ctx, bx + bw - 8, by + rh + 3, 5, 5);
        ctx.strokeStyle = C.buildBrown;
        ctx.lineWidth = 1;
        sr(ctx, bx + 3, by + rh + 3, 5, 5);
        sr(ctx, bx + bw - 8, by + rh + 3, 5, 5);
        fr(ctx, bx + 5, by + rh + 3, 1, 5);   // 窗十字
        fr(ctx, bx + 3, by + rh + 5, 5, 1);
        fr(ctx, bx + bw - 6, by + rh + 3, 1, 5);
        fr(ctx, bx + bw - 8, by + rh + 5, 5, 1);
        // 中央门（6×8，深棕门框 + 品牌色门）
        const dw = 6, dh = 9;
        const dx = bx + Math.floor((bw - dw) / 2);
        const dy = by + bh - dh - 1;
        ctx.fillStyle = C.buildBrown;   // 门框
        fr(ctx, dx - 1, dy - 1, dw + 2, dh + 1);
        ctx.fillStyle = col;            // 门板品牌色
        fr(ctx, dx, dy, dw, dh);
        // 门把手（金）
        ctx.fillStyle = "#F0C14A";
        fr(ctx, dx + dw - 2, dy + Math.floor(dh / 2), 1.2, 1.2);
        // 门楣招牌（bw-4 × 5，品牌色底板 + 白品牌大字 1~2 字）
        const signH = 5;
        const sy = by + rh + 1;
        ctx.fillStyle = col;
        fr(ctx, bx + 2, sy, bw - 4, signH);
        ctx.strokeStyle = C.buildBrown;
        ctx.lineWidth = 1;
        sr(ctx, bx + 2, sy, bw - 4, signH);
        ctx.font = `bold 4px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(BRAND_NAME[s.brandId] || "?", bx + bw / 2, sy + signH / 2 + 0.5);
      } else {
        // 筹备中：半透明灰面纱 + 灰色骨架
        ctx.fillStyle = "rgba(180,180,180,0.55)";
        fr(ctx, bx + 1, by + 1, bw - 2, bh - 2);
        ctx.strokeStyle = "#777";
        ctx.lineWidth = 1.5;
        sr(ctx, bx + 3, by + 3, bw - 6, bh - 6);
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#555";
        ctx.fillText("筹备", bx + bw / 2, by + bh / 2);
      }

      // ⑤ 等级星（门楣右上角 金色徽章 4×4，N 颗横排）
      for (let i = 0; i < s.level; i++) {
        const sx = bx + bw - 4 - (s.level - i) * 5;
        const sy2 = by + 1;
        ctx.fillStyle = "#F0C14A";
        fr(ctx, sx, sy2, 3, 3);
        ctx.fillStyle = "#B28615";
        fr(ctx, sx, sy2 + 2, 3, 1);
      }
      // ⑥ 选中蓝框（外一圈）
      if (state.selectedStoreId === s.id) {
        ctx.strokeStyle = "#1E88E5";
        ctx.lineWidth = 3;
        sr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
      }
      if (s.malfunctionToday) {
        ctx.fillStyle = "#E53935";
        fr(ctx, rx + CELL - 7, ry + 3, 4, 4);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 4px sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("!", rx + CELL - 5, ry + 5);
      }
    }

    // ── 6. Hover（粗绿边框 = 可建 / 红 = 路 / 蓝 = 门店） ───
    if (hover) {
      const occupied = storesByCell.has(`${hover.x},${hover.y}`);
      const onRoad = isRoad(hover.x, hover.y);
      const rx = $rx(hover.x), ry = $ry(hover.y);
      let fill = C.hoverIdle;
      let border = "#B88A00";
      let lw = 2;
      if (mode === "open") {
        if (onRoad || occupied) { fill = C.hoverRoad; border = "#D14848"; lw = 3; }
        else { fill = C.hoverBuild; border = C.hoverBuildBorder; lw = 3; }
      } else {
        if (occupied) { fill = C.hoverStore; border = "#0288D1"; lw = 3; }
      }
      ctx.fillStyle = fill;
      fr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
      ctx.strokeStyle = border;
      ctx.lineWidth = lw;
      sr(ctx, rx + 1, ry + 1, CELL - 2, CELL - 2);
    }

  }, [state, hover, mode, highlight, displayW, displayH, counts, storesByCell]);

  const pixelToCell = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return undefined;
    const rect = canvasRef.current.getBoundingClientRect();
    const margin = (rect.width - (rect.width * (GRID_W * CELL)) / (GRID_W * CELL + CELL * 2)) / 2;
    const gridPxW = rect.width - margin * 2;
    const gridPxH = rect.height - margin * 2;
    const cx = (e.clientX - rect.left) - margin;
    const cy = (e.clientY - rect.top) - margin;
    if (cx < 0 || cy < 0 || cx >= gridPxW || cy >= gridPxH) return undefined;
    const x = Math.floor((cx / gridPxW) * GRID_W);
    const y = Math.floor((cy / gridPxH) * GRID_H);
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return undefined;
    return { x, y };
  };

  const handleMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = pixelToCell(e);
    if (c) setHover(c);
    else setHover(undefined);
  };
  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onTileClick) return;
    const c = pixelToCell(e);
    if (!c) return;
    const store = storesByCell.get(`${c.x},${c.y}`);
    onTileClick({ x: c.x, y: c.y, store });
  };

  const hoverStore = hover ? storesByCell.get(`${hover.x},${hover.y}`) : undefined;
  function moneyFmt(v: number) {
    return "$" + Math.round(v / 100 * 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  const hoverHint = hover
    ? `（${hover.x},${hover.y}）` +
      (hoverStore
        ? ` · ${hoverStore.name}${state.day < (hoverStore.opensOnDay ?? 0) ? " · 筹备中" : ` · Lv.${hoverStore.level}`}`
        : isRoad(hover.x, hover.y)
          ? ` · ${isMain(hover.x, hover.y) ? "主街" : "小巷"} · 不可建造 · 人流 ${Math.round(normalizedDensityAt(hover.x, hover.y) * 100)}%`
          : mode === "open"
            ? ` · 空地 · 人流 ${Math.round(normalizedDensityAt(hover.x, hover.y) * 100)}% · 地价 ${moneyFmt(startBuildLandCost(hover.x, hover.y))} · 可建造`
            : ` · 空地 · 人流 ${Math.round(normalizedDensityAt(hover.x, hover.y) * 100)}% · 地价 ${moneyFmt(startBuildLandCost(hover.x, hover.y))}`)
    : "移动鼠标查看地块（坐标显示在这里）";

  return (
    <div className="space-y-2">
      {/* ── 画布卡片（aspect 与画布逻辑一致，无 CSS padding → 留白由 Canvas 内部 UNIFORM_MARGIN 100% 对称控制） ── */}
      <div
        className="overflow-hidden rounded-[14px] border-[2px] border-[rgba(0,0,0,0.15)] bg-[#F6F2E7] shadow-[0_4px_14px_rgba(0,0,0,0.12)]"
        style={{ aspectRatio: `${displayW}/${displayH}` }}
      >
        <canvas
          ref={canvasRef}
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(undefined)}
          onClick={handleClick}
          className="block w-full h-full"
        />
      </div>
      <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 border border-slate-200 shadow-sm">
          <span className="inline-block w-3 h-3 rounded-sm border border-[#8FC97A]" style={{ background: "#fff" }} />
          可建造（绿色✚标记）
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 border border-slate-200 shadow-sm">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#4F5660" }} />
          马路（不可建造）
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 border border-slate-200 shadow-sm">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ background: "#3E9E52" }} />
          门店色块对应品牌
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3E0] px-3 py-1 border border-[#FFB74D] shadow-sm ml-auto">📍 {hoverHint}</span>
      </div>
    </div>
  );
}
