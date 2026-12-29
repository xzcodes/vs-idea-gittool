import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../lib/l10n';
import { Anchor, showPopup } from '../lib/menu';
import { recentGroups, rememberPaths, rootSwatch, setPaths } from './pathFilterUtil';
import { showPathsTreeDialog } from './pathsTreeDialog';
import { store, useStore } from './store';

/** IntelliJ-style "Select…" multi-line path input popup (Ctrl+Enter applies). */
function PathInput({ close }: { close: () => void }) {
  const [text, setText] = useState(() => store.filters.paths.join('\n'));
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => input.current?.focus(), []);
  const apply = () => {
    const list = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    rememberPaths(list);
    setPaths(list);
    close();
  };
  return (
    <div class="paths-input-popup">
      <textarea
        ref={input}
        class="text-field paths-input"
        value={text}
        spellcheck={false}
        placeholder={t('Select one or more values separated with new lines, use Ctrl+Enter to finish')}
        onInput={e => setText((e.currentTarget as HTMLTextAreaElement).value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            apply();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
      />
      <div class="paths-input-hint">{t('Select one or more values separated with new lines, use Ctrl+Enter to finish')}</div>
    </div>
  );
}

export function showPathsInputPopup(anchor: Anchor) {
  return showPopup(close => <PathInput close={close} />, anchor, { class: 'paths-input-host' });
}

/** IntelliJ-style Paths filter popup: Select…, Select in Tree…, Roots checkboxes, Recent. */
function PathsMenu({ close, anchor }: { close: () => void; anchor: Anchor }) {
  const s = useStore();
  const all = store.repos.map(r => r.root);
  const selectedRoots = s.filters.roots ?? [];
  const recent = recentGroups();
  const toggleRoot = (root: string) => {
    const next = selectedRoots.includes(root) ? selectedRoots.filter(x => x !== root) : [...selectedRoots, root];
    void store.setFilters({ ...store.filters, roots: next.length === all.length ? [] : next });
  };
  return (
    <div class="paths-menu">
      <div class="menu-item active" onClick={() => showPathsInputPopup(anchor)}>
        <span class="menu-text">{t('Select…')}</span>
      </div>
      <div class="menu-item" onClick={() => (close(), showPathsTreeDialog())}>
        <span class="menu-text">{t('Select in Tree…')}</span>
      </div>
      {store.init.multi && (
        <>
          <div class="menu-separator" />
          <div class="menu-separator-text">{t('Roots')}</div>
          {store.repos.map((r, i) => (
            <div class="menu-item" key={r.root} onClick={() => toggleRoot(r.root)} data-tip={r.root}>
              <span class="menu-icon">
                <input
                  type="checkbox"
                  class="root-check"
                  style={{ background: rootSwatch(i), borderColor: rootSwatch(i) }}
                  checked={selectedRoots.includes(r.root)}
                  tabIndex={-1}
                  onClick={e => e.stopPropagation()}
                  onChange={() => toggleRoot(r.root)}
                />
              </span>
              <span class="menu-text">{r.name}</span>
            </div>
          ))}
        </>
      )}
      {recent.length > 0 && (
        <>
          <div class="menu-separator" />
          <div class="menu-separator-text">{t('Recent')}</div>
          {recent.map((r, i) => (
            <div class="menu-item" key={i} data-tip={r.join('\n')} onClick={() => (setPaths(r), close())}>
              <span class="menu-text">{r.join(', ')}</span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function showPathsPopup(anchor: Anchor) {
  return showPopup(close => <PathsMenu close={close} anchor={anchor} />, anchor, { class: 'paths-menu-host' });
}
