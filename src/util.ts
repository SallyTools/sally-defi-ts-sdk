/**
 * Small numeric helpers that match Python semantics exactly, so this SDK is a
 * faithful 1:1 port (and not subtly off by a unit at .5 boundaries).
 */

/**
 * Round half-to-even ("banker's rounding"), matching Python's built-in `round()`.
 *
 * JS `Math.round` rounds half **up** (0.5 -> 1, 2.5 -> 3), while Python rounds
 * half to the nearest **even** integer (0.5 -> 0, 2.5 -> 2). The SDK's tax-bps
 * and price-impact-bps math goes through Python `round()`, so we reproduce it.
 */
export function pyRound(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  // Exactly .5 -> pick the even neighbour.
  return floor % 2 === 0 ? floor : floor + 1;
}
