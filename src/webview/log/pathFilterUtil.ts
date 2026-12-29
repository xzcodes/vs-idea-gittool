import { persist, persisted } from '../lib/rpc';
import { store } from './store';

/** Only entries committed via "Select…" + Ctrl+Enter are recorded here. */
const RECENT_KEY = 'recent:paths:select';

/** Saturated repository colors used by IntelliJ's Vcs Log root labels and path/branch trees. */
const ROOT_SWATCHES = [
  '#E57399', '#6BBF6B', '#8E7CC3', '#E5A04A', '#4DB6AC',
  '#9FA8DA', '#EF9A9A', '#A5D6A7', '#CE93D8', '#FFCC80',
  '#80DEEA', '#B0BEC5', '#F48FB1', '#90CAF9', '#C5E1A5',
];

export function rootSwatch(index: number) {
  return ROOT_SWATCHES[index % ROOT_SWATCHES.length];
}

export function recentGroups(): string[][] {
  return persisted<string[][]>(RECENT_KEY, []);
}

export function rememberPaths(value: string[]) {
  if (!value.length) return;
  const list = recentGroups().filter(v => JSON.stringify(v) !== JSON.stringify(value));
  persist(RECENT_KEY, [value, ...list].slice(0, 5));
}

export function setPaths(paths: string[]) {
  void store.setFilters({ ...store.filters, paths });
}

/** Short label for a path: relative to its repository root in a multi-root log. */
export function pathLabel(p: string) {
  const norm = p.replace(/\\/g, '/').replace(/\/$/, '');
  const repo = store.repos.find(r => norm.startsWith(r.root.replace(/\\/g, '/').replace(/\/$/, '') + '/'));
  return repo ? norm.slice(repo.root.replace(/\\/g, '/').replace(/\/$/, '').length + 1) : norm;
}
