import type { StructureView } from "@genomecanvas/protocol";
import { type BackboneResidue, confidenceBand } from "@genomecanvas/query";
import type { FeatureMark } from "./protein-feature.js";

export const BANDS = [
  { label: "Very high", colour: "#417cf5" },
  { label: "Confident", colour: "#66cbe2" },
  { label: "Low", colour: "#f4d35d" },
  { label: "Very low", colour: "#f49659" },
] as const;

type Point = { x: number; y: number; z: number; score: number };
type Trace = { points: Point[]; width: number; height: number; depth: number };

function bounds(points: readonly Point[]) {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of points)
    for (const axis of ["x", "y", "z"] as const) {
      min[axis] = Math.min(min[axis], p[axis]);
      max[axis] = Math.max(max[axis], p[axis]);
    }
  return { min, max };
}

/** Put the longest source axis across the plate using only proper rotations. */
export function frameTrace(residues: readonly BackboneResidue[]): Trace {
  const { min, max } = bounds(residues);
  const span = { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z };
  const points = residues.map((p) => {
    const a = p.x - (max.x + min.x) / 2,
      b = p.y - (max.y + min.y) / 2,
      c = p.z - (max.z + min.z) / 2;
    const [x, y, z] =
      span.y > span.x && span.y >= span.z ? [b, -a, c] : span.z > span.x ? [c, b, -a] : [a, b, c];
    const angle = -0.13;
    return {
      x: x * Math.cos(angle) - y * Math.sin(angle),
      y: x * Math.sin(angle) + y * Math.cos(angle),
      z,
      score: p.score,
    };
  });
  const frame = bounds(points);
  return {
    points: smoothTrace(points),
    width: frame.max.x - frame.min.x,
    height: frame.max.y - frame.min.y,
    depth: frame.max.z - frame.min.z,
  };
}

const palette = BANDS.map(({ colour }) =>
  [1, 3, 5].map((offset) => Number.parseInt(colour.slice(offset, offset + 2), 16)),
);

/** An interpolating spline passes through each deposited C-alpha point. */
function midpoint(before: number, a: number, b: number, after: number) {
  return (-before + 9 * a + 9 * b - after) / 16;
}

function smoothTrace(points: readonly Point[]) {
  const smooth: Point[] = [];
  points.forEach((a, i) => {
    smooth.push(a);
    const b = points[i + 1];
    if (!b) return;
    const before = points[i - 1] ?? a,
      after = points[i + 2] ?? b;
    smooth.push({
      x: midpoint(before.x, a.x, b.x, after.x),
      y: midpoint(before.y, a.y, b.y, after.y),
      z: midpoint(before.z, a.z, b.z, after.z),
      score: a.score,
    });
  });
  return smooth;
}

/** Lit tube surfaces share a depth buffer so neither the join between links nor their draw order shows. */
export function drawTrace(
  context: CanvasRenderingContext2D,
  trace: Trace,
  view: StructureView,
  width: number,
  height: number,
  highlight: FeatureMark | null = null,
) {
  const w = context.canvas.width,
    h = context.canvas.height;
  if (!w || !h || !width || !height) return;
  const ratio = w / width;
  const scale =
    Math.min(
      (width * 0.82) / Math.max(trace.width, 5),
      (height * 0.8) / Math.max(trace.height, 5),
    ) *
    view.zoom *
    ratio;
  const cy = Math.cos(view.yaw),
    sy = Math.sin(view.yaw),
    cp = Math.cos(view.pitch),
    sp = Math.sin(view.pitch);
  const points = trace.points.map((p) => {
    const x = p.x * cy + p.z * sy,
      z = p.z * cy - p.x * sy;
    return {
      x: w / 2 + x * scale,
      y: h / 2 - (p.y * cp - z * sp) * scale,
      z: (p.y * sp + z * cp) * scale,
      score: p.score,
    };
  });
  const depth = Math.max(trace.width, trace.height, trace.depth, 1) * scale;
  const pixels = context.createImageData(w, h);
  const depths = new Float32Array(w * h).fill(-Infinity);
  const radius = Math.min(7 * ratio * view.zoom, Math.max(1.5 * ratio * view.zoom, scale * 0.88));
  for (const [i, b] of points.entries()) {
    const a = points[i - 1] ?? b;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      length = dx * dx + dy * dy;
    const minX = Math.max(0, Math.floor(Math.min(a.x, b.x) - radius - 1)),
      maxX = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x) + radius + 1));
    const minY = Math.max(0, Math.floor(Math.min(a.y, b.y) - radius - 1)),
      maxY = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y) + radius + 1));
    const [red = 0, green = 0, blue = 0] = palette[confidenceBand(b.score)] ?? [];
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const t = length
          ? Math.max(0, Math.min(1, ((x + 0.5 - a.x) * dx + (y + 0.5 - a.y) * dy) / length))
          : 0;
        const sx = x + 0.5 - (a.x + t * dx),
          sy = y + 0.5 - (a.y + t * dy);
        const distance = Math.sqrt(sx * sx + sy * sy);
        const coverage = radius + 0.5 - distance;
        if (coverage <= 0) continue;
        const front = Math.sqrt(Math.max(0, radius * radius - distance * distance));
        const z = a.z + t * (b.z - a.z) + front;
        const at = y * w + x;
        const pixel = at * 4;
        const prior = (pixels.data[pixel + 3] ?? 0) / 255;
        const behind = z <= (depths[at] ?? -Infinity);
        if (behind && prior === 1) continue;
        if (!behind) depths[at] = z;
        const diffuse = Math.max(0, (-0.45 * sx - 0.55 * sy + 0.7 * front) / radius);
        const light =
          (0.62 + 0.54 * diffuse) * Math.max(0.65, Math.min(1.12, 0.94 + (0.42 * z) / depth));
        // A subpixel edge can cover another link. Composite them instead of punching a transparent seam into the tube.
        const alpha = Math.min(1, coverage);
        const incoming = behind ? alpha * (1 - prior) : alpha;
        const previous = behind ? prior : prior * (1 - alpha);
        const combined = incoming + previous;
        pixels.data[pixel] =
          (red * light * incoming + (pixels.data[pixel] ?? 0) * previous) / combined;
        pixels.data[pixel + 1] =
          (green * light * incoming + (pixels.data[pixel + 1] ?? 0) * previous) / combined;
        pixels.data[pixel + 2] =
          (blue * light * incoming + (pixels.data[pixel + 2] ?? 0) * previous) / combined;
        pixels.data[pixel + 3] = combined * 255;
      }
  }
  context.putImageData(pixels, 0, 0);
  // The spline inserts one midpoint per bond. Original residue i is point 2*i.
  if (highlight) {
    const first = points[highlight.begin * 2];
    if (!first) return;
    context.strokeStyle = "#d63295";
    context.lineWidth = 3 * ratio;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    if (highlight.endpointsOnly && highlight.begin !== highlight.end) {
      const last = points[highlight.end * 2];
      if (!last) return;
      context.arc(first.x, first.y, 5 * ratio, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(last.x, last.y, 5 * ratio, 0, Math.PI * 2);
    } else if (highlight.begin === highlight.end) {
      context.arc(first.x, first.y, 5 * ratio, 0, Math.PI * 2);
    } else {
      context.moveTo(first.x, first.y);
      for (const p of points.slice(highlight.begin * 2 + 1, highlight.end * 2 + 1))
        context.lineTo(p.x, p.y);
    }
    context.stroke();
  }
}

/** Each coloured interval covers the exact residues in that run of confidence scores. */
export function confidenceStrip(residues: readonly BackboneResidue[]): string {
  const stops: string[] = [];
  let start = 0;
  for (let i = 1; i <= residues.length; i++) {
    const prior = residues[start],
      current = residues[i];
    if (!prior || (current && confidenceBand(current.score) === confidenceBand(prior.score)))
      continue;
    stops.push(
      `${BANDS[confidenceBand(prior.score)].colour} ${(100 * start) / residues.length}% ${(100 * i) / residues.length}%`,
    );
    start = i;
  }
  return `linear-gradient(to right, ${stops.join(", ")})`;
}
