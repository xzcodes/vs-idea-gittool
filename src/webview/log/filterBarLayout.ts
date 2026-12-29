export type FilterBarLayout = 'full' | 'chips' | 'all';

/**
 * Decides which toolbar groups collapse into the ">" arrow from their measured natural widths.
 * The toolbar has one gap between the search box and the tail, plus three gaps inside the tail
 * (arrow, chips, spacer, actions), so four gaps are needed when both groups are shown.
 */
export function computeToolbarLayout(avail: number, search: number, chips: number, actions: number, arrow: number, gap = 2): FilterBarLayout {
  if (search + chips + actions + gap * 4 <= avail + 0.5) return 'full';
  if (search + arrow + actions + gap * 4 <= avail + 0.5) return 'chips';
  return 'all';
}
