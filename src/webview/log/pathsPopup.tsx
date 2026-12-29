import { useEffect, useMemo, useState } from 'preact/hooks';
import { Checkbox } from '../lib/components';
import { t } from '../lib/l10n';
import { Anchor, showPopup } from '../lib/menu';
import { call, persist, persisted } from '../lib/rpc';
import { store, useStore } from './store';

const RECENT_KEY = 'recent:paths';

function recentGroups(): string[][] {
  return persisted<string[][]>(RECENT_KEY, []);
}

function remember(value: string[]) {
  if (!value.length) return;
  const list = recentGroups().filter(v => JSON.stringify(v) !== JSON.stringify(value));
  persist(RECENT_KEY, [value, ...list].slice(0, 5));
}

function setPaths(paths: string[]) {
  remember(paths);
  void store.setFilters({ ...store.filters, paths });
}

/** Short label for a path: relative to its repository root in a multi-root log. */
function pathLabel(p: string) {
  const norm = p.replace(/\\/g, '/');
  const repo = store.repos.find(r => norm.startsWith(r.root.replace(/\\/g, '/').replace(/\/$/, '') + '/'));
  return repo ? norm.slice(repo.root.replace(/\\/g, '/').replace(/\/$/, '').length + 1) : norm;
}

/** Multi-select Paths filter popup: stays open while checking/unchecking paths, closes on outside click. */
function PathsPicker({ close, anchor }: { close: () => void; anchor: Anchor }) {
  const s = useStore();
  const [options, setOptions] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  useEffect(() => {
    void call<string[]>('pathOptions').then(list => {
      const seen = new Set<string>();
      setOptions([...store.filters.paths, ...recentGroups().flat(), ...list].filter(p => !seen.has(p) && seen.add(p)));
    });
  }, []);
  const selected = s.filters.paths;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(p => pathLabel(p).toLowerCase().includes(q)) : options;
  }, [options, query]);
  const toggle = (p: string) => {
    setPaths(selected.includes(p) ? selected.filter(x => x !== p) : [...selected, p]);
  };
  const selectMore = async () => {
    const v = await call<string[] | undefined>('pickPaths');
    if (v?.length) {
      const seen = new Set<string>();
      setPaths([...new Set([...store.filters.paths, ...v])].filter(p => !seen.has(p) && seen.add(p)));
      const known = new Set(options);
      setOptions(prev => [...prev, ...v.filter(p => !known.has(p))]);
    }
    // The native dialog blurs the webview and closes the popup; reopen it at the same anchor.
    showPathsPopup(anchor);
  };
  const all = store.repos.map(r => r.root);
  const shownRoots = s.filters.roots?.length ? s.filters.roots : all;
  const toggleRoot = (root: string) => {
    const next = shownRoots.includes(root) ? shownRoots.filter(x => x !== root) : [...shownRoots, root];
    if (!next.length) return;
    void store.setFilters({ ...store.filters, roots: next.length === all.length ? [] : next });
  };
  return (
    <div class="paths-popup">
      <div class="popup-input">
        <input
          class="text-field"
          placeholder={t('Filter paths')}
          value={query}
          spellcheck={false}
          onInput={e => setQuery((e.currentTarget as HTMLInputElement).value)}
          onKeyDown={e => {
            if (e.key === 'Escape') close();
          }}
        />
      </div>
      <div class="filter-list">
        {visible.map(p => (
          <label class="path-option" key={p} data-tip={p}>
            <input type="checkbox" checked={selected.includes(p)} onChange={() => toggle(p)} />
            <span class="path-label">{pathLabel(p)}</span>
          </label>
        ))}
        {visible.length === 0 && <div class="changes-empty">{t('No paths found')}</div>}
      </div>
      {store.init.multi && (
        <div class="paths-roots">
          <div class="menu-separator-text">{t('Roots')}</div>
          {store.repos.map(r => (
            <Checkbox key={r.root} checked={shownRoots.includes(r.root)} onChange={() => toggleRoot(r.root)} label={r.name} />
          ))}
        </div>
      )}
      <div class="paths-popup-footer">
        <button class="btn" onClick={() => void selectMore()}>{t('Select…')}</button>
        <button class="btn" disabled={!selected.length} onClick={() => setPaths([])}>{t('Clear')}</button>
      </div>
    </div>
  );
}

export function showPathsPopup(anchor: Anchor) {
  return showPopup(close => <PathsPicker close={close} anchor={anchor} />, anchor, { class: 'paths-popup-host' });
}
