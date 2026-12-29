export interface ToolbarFit {
  /** Number of leading chip items (including separators) shown inline. */
  visibleChips: number;
  showArrow: boolean;
  showActions: boolean;
}

/**
 * Fits as many toolbar items inline as possible; only the overflowing chips (and, if needed,
 * the right-hand action buttons) collapse into the ">" arrow's hover panel.
 *
 * `chipWidths` are the natural widths of each chip item, excluding the gap between them.
 */
export function computeToolbarFit(
  avail: number,
  search: number,
  chipWidths: number[],
  actions: number,
  arrow: number,
  gap = 2,
): ToolbarFit {
  const total = (k: number, showArrow: boolean, showActions: boolean) =>
    search +
    chipWidths.slice(0, k).reduce((a, b) => a + b, 0) +
    (showArrow ? arrow : 0) +
    (showActions ? actions : 0) +
    // 1 gap between search and tail, 1 inside tail around the spacer, plus arrow/actions/chip gaps.
    gap * (2 + (showArrow ? 1 : 0) + (showActions ? 1 : 0) + Math.max(0, k - 1));

  const all = chipWidths.length;
  if (total(all, false, true) <= avail + 0.5) return { visibleChips: all, showArrow: false, showActions: true };

  const fitChips = (showActions: boolean) => {
    let k = 0;
    while (k < all && total(k + 1, true, showActions) <= avail + 0.5) k++;
    return k;
  };
  const withActions = fitChips(true);
  if (total(withActions, true, true) <= avail + 0.5) return { visibleChips: withActions, showArrow: true, showActions: true };
  return { visibleChips: fitChips(false), showArrow: true, showActions: false };
}
