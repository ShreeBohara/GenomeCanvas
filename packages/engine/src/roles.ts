/** Which broad roles the map shows in full, for a legend's highlight or filter. */
export interface RoleFilter {
  /** The roles drawn in full: indices into the palette, as the points' categories are. */
  readonly roles: readonly number[];
  /** Every other point is drawn faintly, or not at all. */
  readonly others: "dim" | "hide";
}

/** How strongly a dimmed point is drawn: its opacity, against 1 for a point in full. */
export const DIM_STRENGTH = 0.2;

/** How strongly each of `count` roles is drawn: 1 in full, DIM_STRENGTH faintly, 0 not at all. */
export function roleStrengths(filter: RoleFilter | null, count: number): Float32Array {
  const strengths = new Float32Array(count).fill(1);
  if (filter === null) return strengths;
  for (const role of filter.roles)
    if (!Number.isInteger(role) || role < 0 || role >= count)
      throw new Error(`not a role on this map: ${JSON.stringify(role)}`);
  const kept = new Set(filter.roles);
  const others = filter.others === "dim" ? DIM_STRENGTH : 0;
  for (let role = 0; role < count; role++) if (!kept.has(role)) strengths[role] = others;
  return strengths;
}

/** The strengths a share `t` of the way from `from` to `to`, written into `into`. */
export function blendStrengths(
  from: Float32Array,
  to: Float32Array,
  t: number,
  into: Float32Array,
): Float32Array {
  const c = Math.min(1, Math.max(0, t));
  for (let i = 0; i < into.length; i++) {
    const a = from[i] ?? 1;
    const b = to[i] ?? 1;
    // The end is exact, so a hidden role ends at 0 and stops being drawn.
    into[i] = c >= 1 ? b : a + (b - a) * c;
  }
  return into;
}
