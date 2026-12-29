import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { PathTreeNode } from '../../shared/logProtocol';
import { Icon } from '../lib/icons';
import { t } from '../lib/l10n';
import { call } from '../lib/rpc';
import { rememberPaths, setPaths } from './pathFilterUtil';
import { store } from './store';

function TreeDialog({ close }: { close: () => void }) {
  const [nodes, setNodes] = useState<PathTreeNode[]>([]);
  const [selected, setSelected] = useState<string[]>(() => [...store.filters.paths]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    void call<PathTreeNode[]>('pathTree').then(list => {
      setNodes(list);
      setExpanded(new Set(list.map(n => n.path)));
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [close]);

  const toggle = (p: string) => setSelected(prev => (prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]));
  const toggleExpand = (p: string) =>
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });

  const rows = useMemo(() => {
    const out: { node: PathTreeNode; depth: number }[] = [];
    const walk = (list: PathTreeNode[], depth: number) => {
      for (const n of list) {
        out.push({ node: n, depth });
        if (n.dir && expanded.has(n.path) && n.children) walk(n.children, depth + 1);
      }
    };
    walk(nodes, 0);
    return out;
  }, [nodes, expanded]);

  return (
    <div class="path-tree-backdrop" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div class="path-tree-dialog" role="dialog" aria-label={t('Select Paths to Filter by')}>
        <div class="path-tree-header">
          <span>{t('Select Paths to Filter by')}</span>
          <button class="action-button" data-tip={t('Close')} aria-label={t('Close')} onClick={close}>
            <Icon name="general/closeSmall" />
          </button>
        </div>
        <div class="path-tree-body">
          {rows.map(({ node: n, depth }) => (
            <div class="path-tree-row" key={n.path} style={{ paddingLeft: `${depth * 16 + 4}px` }}>
              <span class="path-tree-chevron" onClick={() => n.dir && toggleExpand(n.path)}>
                {n.dir && <Icon name={expanded.has(n.path) ? 'general/chevronDown' : 'general/chevronRight'} size={12} />}
              </span>
              <input type="checkbox" checked={selected.includes(n.path)} onChange={() => toggle(n.path)} />
              <span class="path-tree-label" onClick={() => n.dir && toggleExpand(n.path)} data-tip={n.path}>
                {n.dir && <Icon name="nodes/folder" size={14} />}
                {n.name}
              </span>
            </div>
          ))}
        </div>
        <div class="path-tree-footer">
          <button class="btn" onClick={close}>{t('Cancel')}</button>
          <button class="btn primary" onClick={() => (rememberPaths(selected), setPaths(selected), close())}>{t('OK')}</button>
        </div>
      </div>
    </div>
  );
}

/** Opens the IntelliJ-style "Select Paths to Filter by" tree dialog. */
export function showPathsTreeDialog() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const close = () => {
    render(null, container);
    container.remove();
  };
  render(<TreeDialog close={close} />, container);
  return close;
}
