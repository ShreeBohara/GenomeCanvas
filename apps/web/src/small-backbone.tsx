// A small drawing of a protein's predicted backbone in one ink, for the panel
// over the map. The protein's page has the full one, coloured by confidence.
import type { BackboneResidue } from "@genomecanvas/query";
import { useMemo } from "react";
import { frameTrace } from "./backbone-drawing.js";

const WIDTH = 168;
const HEIGHT = 92;
const MARGIN = 5;
/** Depth is shown in this many steps, the nearest drawn last and darkest. */
const STEPS = 4;

/** The trace as one path for each step of depth, furthest first. */
function depthPaths(residues: readonly BackboneResidue[]): string[] {
  const { points, width, height } = frameTrace(residues);
  const scale = Math.min(
    (WIDTH - 2 * MARGIN) / Math.max(width, 5),
    (HEIGHT - 2 * MARGIN) / Math.max(height, 5),
  );
  const depths = points.map((p) => p.z);
  const far = depths.reduce((least, z) => Math.min(least, z), Infinity);
  const near = depths.reduce((most, z) => Math.max(most, z), -Infinity);
  const paths = new Array<string>(STEPS).fill("");
  let last = -1;
  points.slice(1).forEach((to, i) => {
    const from = points[i] ?? to;
    const share = ((from.z + to.z) / 2 - far) / (near - far || 1);
    const step = Math.min(STEPS - 1, Math.floor(share * STEPS));
    const at = (p: { x: number; y: number }) =>
      `${(WIDTH / 2 + p.x * scale).toFixed(1)} ${(HEIGHT / 2 - p.y * scale).toFixed(1)}`;
    paths[step] += step === last ? `L${at(to)}` : `M${at(from)}L${at(to)}`;
    last = step;
  });
  return paths;
}

export function SmallBackbone({
  residues,
  label,
}: {
  residues: readonly BackboneResidue[];
  label: string;
}) {
  const paths = useMemo(() => depthPaths(residues), [residues]);
  return (
    <svg
      className="small-backbone"
      role="img"
      aria-label={label}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      data-testid="small-backbone"
    >
      {paths.map((d, step) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the steps of depth never change order.
        <g key={step} data-depth={step}>
          <path className="backbone-edge" d={d} />
          <path className="backbone-line" d={d} />
        </g>
      ))}
    </svg>
  );
}
