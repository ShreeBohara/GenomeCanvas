import type { StructureView } from "@genomecanvas/protocol";
import { type BackboneResidue, confidenceBand } from "@genomecanvas/query";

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
    points,
    width: frame.max.x - frame.min.x,
    height: frame.max.y - frame.min.y,
    depth: frame.max.z - frame.min.z,
  };
}

function lit(colour: string, light: number) {
  const rgb = [1, 3, 5].map((i) =>
    Math.min(255, Math.round(Number.parseInt(colour.slice(i, i + 2), 16) * light)),
  );
  return `rgb(${rgb.join(" ")})`;
}

/** Depth-sort projected links between consecutive C-alpha atoms. Light falls from the upper left. */
export function drawTrace(
  context: CanvasRenderingContext2D,
  trace: Trace,
  view: StructureView,
  width: number,
  height: number,
) {
  context.clearRect(0, 0, width, height);
  const scale =
    Math.min(
      (width * 0.82) / Math.max(trace.width, 5),
      (height * 0.8) / Math.max(trace.height, 5),
    ) * view.zoom;
  const cy = Math.cos(view.yaw),
    sy = Math.sin(view.yaw),
    cp = Math.cos(view.pitch),
    sp = Math.sin(view.pitch);
  const points = trace.points.map((p) => {
    const x = p.x * cy + p.z * sy,
      z = p.z * cy - p.x * sy;
    return {
      x: width / 2 + x * scale,
      y: height / 2 - (p.y * cp - z * sp) * scale,
      z: p.y * sp + z * cp,
      score: p.score,
    };
  });
  const links = points
    .map((p, i) => ({ a: points[i - 1] ?? p, b: p, z: (p.z + (points[i - 1]?.z ?? p.z)) / 2 }))
    .sort((a, b) => a.z - b.z);
  const depth = Math.max(trace.width, trace.height, trace.depth, 1);
  const diameter = Math.min(13 * view.zoom, Math.max(2.6 * view.zoom, scale * 1.35));
  context.lineCap = "round";
  for (const { a, b, z } of links) {
    const light = Math.max(0.52, Math.min(1.1, 0.84 + (z / depth) * 0.67));
    const colour = BANDS[confidenceBand(b.score)].colour;
    const radius = diameter * (0.95 + (0.12 * z) / depth);
    // A broad dark rim and a narrow reflected edge give the overlapping trace a readable surface.
    for (const [stroke, thickness, shift] of [
      [lit(colour, light * 0.47), radius + 1.3, 0],
      [lit(colour, light), radius, 0],
      [lit(colour, light * 1.2), radius * 0.3, -radius * 0.18],
    ] as const) {
      context.beginPath();
      context.strokeStyle = stroke;
      context.lineWidth = thickness;
      context.moveTo(a.x + shift, a.y + shift);
      context.lineTo(b.x + shift + (a === b ? 0.01 : 0), b.y + shift);
      context.stroke();
    }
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
