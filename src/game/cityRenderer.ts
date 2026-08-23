import { CELL, GRID_H, GRID_W } from "../game/constants";
import type { Brand, GameState, StoreUnit } from "../game/types";

// 内部分辨率：320x224；CSS 将 image-rendering: pixelated 放大

export interface HoverInfo {
  store?: StoreUnit;
  brand?: Brand;
  hoveredTile?: { x: number; y: number };
}

export function renderCity(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  selectedId?: string,
  hoverTile?: { x: number; y: number }
): void {
  const w = GRID_W * CELL;
  const h = GRID_H * CELL;
  ctx.imageSmoothingEnabled = false;

  // 背景
  ctx.fillStyle = "#d9d9d9";
  ctx.fillRect(0, 0, w, h);

  // 网格地块
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const isRoad = x % 2 === 0 || y % 2 === 0;
      if (isRoad) {
        ctx.fillStyle = "#9aa0a6";
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        // 道路细节
        ctx.fillStyle = "#7a808a";
        if ((x + y) % 4 === 0) {
          ctx.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);
        }
      } else {
        // 建筑地块：淡黄/浅灰
        const tone = (x * 7 + y * 13) % 3;
        ctx.fillStyle = tone === 0 ? "#e8e4d0" : tone === 1 ? "#e0dcc4" : "#ded8c0";
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        // 像素边框
        ctx.fillStyle = "#bdb79a";
        ctx.fillRect(x * CELL, y * CELL, CELL, 1);
        ctx.fillRect(x * CELL, y * CELL, 1, CELL);
      }
    }
  }

  // hover 高亮（空地）
  if (hoverTile) {
    const isOccupied = state.stores.some(
      (s) => s.x === hoverTile.x && s.y === hoverTile.y
    );
    const isRoad = hoverTile.x % 2 === 0 || hoverTile.y % 2 === 0;
    if (!isRoad) {
      ctx.fillStyle = isOccupied ? "rgba(239,68,68,0.35)" : "rgba(34,197,94,0.45)";
      ctx.fillRect(hoverTile.x * CELL, hoverTile.y * CELL, CELL, CELL);
      ctx.strokeStyle = isOccupied ? "#b91c1c" : "#166534";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        hoverTile.x * CELL + 0.5,
        hoverTile.y * CELL + 0.5,
        CELL - 1,
        CELL - 1
      );
    }
  }

  // 门店
  for (const store of state.stores) {
    const brand = state.brands.find((b) => b.id === store.brandId);
    if (!brand) continue;
    drawStore(ctx, store, brand, selectedId === store.id);
  }

  // 像素小人：在地图上随机一些"顾客"点
  for (let i = 0; i < 18; i++) {
    const seed = (state.day * 131 + i * 17) % 1000;
    const cx = (seed * 7) % (GRID_W - 1) + 1;
    const cy = (seed * 11) % (GRID_H - 1) + 1;
    // 只在道路上显示
    if (cx % 2 === 0 || cy % 2 === 0) {
      ctx.fillStyle = i % 3 === 0 ? "#fbbf24" : i % 3 === 1 ? "#a78bfa" : "#60a5fa";
      ctx.fillRect(cx * CELL + CELL / 2 - 1, cy * CELL + CELL / 2 - 1, 2, 2);
    }
  }
}

function drawStore(
  ctx: CanvasRenderingContext2D,
  store: StoreUnit,
  brand: Brand,
  selected: boolean
): void {
  const x = store.x * CELL;
  const y = store.y * CELL;

  // 底部阴影
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x + 1, y + CELL - 2, CELL - 2, 2);

  // 主体建筑，按 level 增大
  ctx.fillStyle = brand.color;
  ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);

  // 高光
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillRect(x + 2, y + 2, CELL - 4, 1);
  ctx.fillRect(x + 2, y + 2, 1, CELL - 4);

  // 暗面
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x + CELL - 3, y + 3, 1, CELL - 5);
  ctx.fillRect(x + 3, y + CELL - 3, CELL - 5, 1);

  // 门窗
  ctx.fillStyle = "#fde68a";
  const winX = x + CELL / 2 - 2;
  const winY = y + CELL / 2 - 1;
  ctx.fillRect(winX, winY, 4, 3);
  ctx.fillStyle = "#78350f";
  ctx.fillRect(winX + 1, winY + 1, 2, 2);

  // level 标记：顶部小方块表示等级
  for (let i = 0; i < store.level; i++) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(x + 2 + i * 3, y + 3, 2, 2);
  }

  if (store.malfunctionToday) {
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(x + CELL - 4, y + 2, 2, 2);
    ctx.fillRect(x + CELL - 4, y + 5, 2, 2);
  }

  // 选中框
  if (selected) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y - 0.5, CELL + 1, CELL + 1);
  }
}

export function pixelToGrid(
  canvas: HTMLCanvasElement,
  px: number,
  py: number
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((px - rect.left) / rect.width) * GRID_W);
  const y = Math.floor(((py - rect.top) / rect.height) * GRID_H);
  return { x, y };
}
