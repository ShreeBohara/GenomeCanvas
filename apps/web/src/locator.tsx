// The whole map in small, with the part on screen marked, for a reader who has
// flown in to one protein.
import type { AtlasMap } from "@genomecanvas/query";
import { useLayoutEffect, useMemo, useRef } from "react";
import { type Signal, useSignal } from "./signal.js";
import { useTheme } from "./theme.js";
import type { MapView } from "./view-counts.js";

const WIDTH = 156;
const HEIGHT = 132;
const MARGIN = 9;

export function Locator({
  map,
  row,
  view,
}: {
  map: AtlasMap;
  row: number;
  view: Signal<MapView | null>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { theme, changes } = useTheme();
  const { x, y, count } = map.points;
  const place = useMemo(() => {
    let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < count; i++) {
      const px = x[i] as number;
      const py = y[i] as number;
      if (Number.isNaN(px)) continue;
      left = Math.min(left, px);
      right = Math.max(right, px);
      low = Math.min(low, py);
      high = Math.max(high, py);
    }
    const scale = Math.min(
      (WIDTH - 2 * MARGIN) / (right - left || 1),
      (HEIGHT - 2 * MARGIN) / (high - low || 1),
    );
    return (wx: number, wy: number): [number, number] => [
      WIDTH / 2 + (wx - (left + right) / 2) * scale,
      HEIGHT / 2 - (wy - (low + high) / 2) * scale,
    ];
  }, [x, y, count]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the ink it is drawn in changes with the theme.
  useLayoutEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    element.width = WIDTH * ratio;
    element.height = HEIGHT * ratio;
    context.scale(ratio, ratio);
    context.fillStyle = getComputedStyle(element).color;
    context.globalAlpha = 0.4;
    const size = count > 2000 ? 0.8 : 2;
    for (let i = 0; i < count; i++) {
      if (Number.isNaN(x[i])) continue;
      const [px, py] = place(x[i] as number, y[i] as number);
      context.fillRect(px - size / 2, py - size / 2, size, size);
    }
  }, [place, x, y, count, theme, changes]);

  const now = useSignal(view);
  const [dotX, dotY] = place(x[row] as number, y[row] as number);
  const frame = (() => {
    if (now === null) return null;
    const halfW = now.width / 2 / now.zoom;
    const halfH = now.height / 2 / now.zoom;
    const [left, top] = place(now.cx - halfW, now.cy + halfH);
    const [right, bottom] = place(now.cx + halfW, now.cy - halfH);
    const l = Math.max(1, left);
    const t = Math.max(1, top);
    return {
      x: l,
      y: t,
      width: Math.max(0, Math.min(WIDTH - 1, right) - l),
      height: Math.max(0, Math.min(HEIGHT - 1, bottom) - t),
    };
  })();
  return (
    <div
      className="floating-panel locator"
      data-cover="locator"
      role="img"
      aria-label="Where this part of the map lies in the whole of it"
    >
      <canvas ref={canvas} />
      <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {frame ? <rect {...frame} /> : null}
        {Number.isNaN(dotX) ? null : <circle cx={dotX} cy={dotY} r="3" />}
      </svg>
    </div>
  );
}
