/**
 * A p-value or q-value as text. The Forge stores a value below the smallest
 * double as 0; showing it as 0 would claim certainty the arithmetic never had.
 */
export function formatProbability(value: number): string {
  if (value === 0) return "below 1e-300";
  if (value < 0.001) return value.toExponential(1);
  return value.toPrecision(2);
}
