import { createPortal } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LogFiltersDto } from '../../shared/logProtocol';
import { ActionButton } from '../lib/components';
import { Icon } from '../lib/icons';
import { t } from '../lib/l10n';
import { Anchor, anchorBelow, MenuEntry, closePopup, showMenu } from '../lib/menu';
import { call, persist, persisted } from '../lib/rpc';
import { computeToolbarFit, ToolbarFit } from './filterBarLayout';
import { graphOptionsMenu, runCommitAction, viewOptionsMenu } from './menus';
import { showPathsPopup } from './pathsPopup';
import { store, useStore } from './store';

function recent(key: string): string[][] {
  return persisted<string[][]>(`recent:${key}`, []);
}

function remember(key: string, value: string[]) {
  if (!value.length) return;
  const list = recent(key).filter(v => JSON.stringify(v) !== JSON.stringify(value));
  persist(`recent:${key}`, [value, ...list].slice(0, 5));
}

function setFilter(patch: Partial<LogFiltersDto>) {
  void store.setFilters({ ...store.filters, ...patch });
}

/** One filter component: "Branch", or "Branch: master ×" when set (VcsLogPopupComponent). */
function FilterChip({ name, value, onOpen, onClear, tip }: { name: string; value?: string; onOpen: (anchor: Anchor) => void; onClear: () => void; tip: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span class={`filter-chip ${value ? 'active' : ''}`} ref={ref} data-tip={tip} onClick={() => onOpen(anchorBelow(ref.current!))}>
      {value ? (
        <>
          <span>{name}:&nbsp;</span>
          <span class="value">{value}</span>
          <span
            class="clear"
            data-tip={t('Clear')}
            onClick={e => {
              e.stopPropagation();
              onClear();
            }}
          >
            <Icon name="general/closeSmall" />
          </span>
        </>
      ) : (
        <>
          <span>{name}</span>
          <Icon name="general/chevronDown" />
        </>
      )}
    </span>
  );
}

function SearchField() {
  const s = useStore();
  const [text, setText] = useState(s.filters.text);
  const timer = useRef<number>();
  useEffect(() => setText(s.filters.text), [s.filters.text]);
  const apply = (v: string) => {
    clearTimeout(timer.current);
    if (v !== store.filters.text) setFilter({ text: v });
  };
  return (
    <div class="search-field" data-tip={t('Filter by Commit Message or Hashes')}>
      <Icon name="general/search" />
      <input
        id="text-filter"
        placeholder={t('Text or hash')}
        value={text}
        spellcheck={false}
        onInput={e => {
          const v = (e.currentTarget as HTMLInputElement).value;
          setText(v);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => apply(v), 600);
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') apply(text);
          else if (e.key === 'Escape') {
            if (text) {
              setText('');
              apply('');
            } else document.getElementById('log-table')?.focus();
          } else if (e.key === 'ArrowDown') document.getElementById('log-table')?.focus();
        }}
      />
      {text && (
        <button class="inline-toggle" data-tip={t('Clear')} onClick={() => (setText(''), apply(''))}>
          <Icon name="general/closeSmall" />
        </button>
      )}
      <button class={`inline-toggle ${s.filters.regex ? 'on' : ''}`} data-tip={t('Regex')} onClick={() => setFilter({ regex: !s.filters.regex })}>
        <Icon name="inline/regex" />
      </button>
      <button class={`inline-toggle ${s.filters.matchCase ? 'on' : ''}`} data-tip={t('Match Case')} onClick={() => setFilter({ matchCase: !s.filters.matchCase })}>
        <Icon name="inline/matchCase" />
      </button>
    </div>
  );
}

function branchMenu(): MenuEntry[] {
  const refs = store.refs;
  const pick = (v: string[]) => () => {
    remember('branch', v);
    setFilter({ branches: v });
  };
  const locals = refs.filter(r => r.type === 'local');
  const remotes = refs.filter(r => r.type === 'remote');
  const tags = refs.filter(r => r.type === 'tag');
  const favorites = refs.filter(r => r.favorite).map(r => r.name);
  const rec = recent('branch');
  const entries: MenuEntry[] = [
    {
      label: t('Select…'),
      action: async () => {
        const v = await call<string[] | undefined>('pickBranches');
        if (v?.length) pick(v)();
      },
    },
    { separator: true },
    { label: 'HEAD', action: pick(['HEAD']) },
  ];
  if (favorites.length) entries.push({ label: t('Favorites'), hint: favorites.join(', '), action: pick(favorites) });
  if (rec.length) {
    entries.push({ separator: true, label: t('Recent') });
    for (const r of rec) entries.push({ label: r.join(', '), action: pick(r) });
  }
  entries.push({ separator: true });
  entries.push({ label: t('Local'), children: locals.map(r => ({ label: r.name, icon: r.favorite ? 'nodes/star' : undefined, action: pick([r.name]) })) });
  const byRemote = new Map<string, string[]>();
  for (const r of remotes) byRemote.set(r.remote ?? '', [...(byRemote.get(r.remote ?? '') ?? []), r.name]);
  for (const [remote, names] of byRemote) entries.push({ label: remote, children: names.map(n => ({ label: n, action: pick([n]) })) });
  if (tags.length) entries.push({ label: t('Tags'), children: tags.map(r => ({ label: r.name, icon: 'nodes/tag', action: pick([r.name]) })) });
  return entries;
}

async function userMenu(): Promise<MenuEntry[]> {
  const authors = await call<string[]>('authors');
  const pick = (v: string[]) => () => {
    remember('user', v);
    setFilter({ users: v });
  };
  const rec = recent('user');
  const entries: MenuEntry[] = [
    {
      label: t('Select…'),
      action: async () => {
        const v = await call<string | undefined>('input', { title: t('Filter by User'), prompt: t('Select one or more values separated with commas'), value: store.filters.users.join(', ') });
        if (v) pick(v.split(',').map(x => x.trim()).filter(Boolean))();
      },
    },
    { separator: true },
    { label: 'me', action: pick(['me']) },
  ];
  if (rec.length) {
    entries.push({ separator: true, label: t('Recent') });
    for (const r of rec) entries.push({ label: r.join(', '), action: pick(r) });
  }
  entries.push({ separator: true });
  for (const a of authors) {
    const name = a.replace(/\s*<.*>$/, '');
    entries.push({ label: name, hint: /<(.*)>/.exec(a)?.[1], action: pick([name]) });
  }
  return entries;
}

function dateMenu(): MenuEntry[] {
  const now = Math.floor(Date.now() / 1000);
  return [
    { label: t('Last 24 hours'), action: () => setFilter({ since: now - 86400, until: undefined }) },
    { label: t('Last 7 days'), action: () => setFilter({ since: now - 7 * 86400, until: undefined }) },
    {
      label: t('Select…'),
      action: async () => {
        const since = await call<number | undefined>('pickDate', { which: 'since' });
        if (since === undefined) return;
        const until = await call<number | undefined>('pickDate', { which: 'until' });
        setFilter({ since, until });
      },
    },
  ];
}

function pathsText(f: LogFiltersDto): string | undefined {
  const names = (f.roots ?? []).map(root => store.repos.find(r => r.root === root)?.name ?? root);
  const paths = f.paths.map(p => {
    const n = p.replace(/\\/g, '/').replace(/\/+$/, '');
    return n.startsWith('/') || /^[a-zA-Z]:/.test(n) ? n.slice(n.lastIndexOf('/') + 1) : n;
  });
  const all = [...names, ...paths];
  return all.length ? all.join(', ') : undefined;
}

function dateText(f: LogFiltersDto) {
  const d = (ts: number) => new Date(ts * 1000).toLocaleDateString();
  const now = Date.now() / 1000;
  if (f.since && !f.until) {
    if (Math.abs(now - 86400 - f.since) < 120) return t('Last 24 hours');
    if (Math.abs(now - 7 * 86400 - f.since) < 120) return t('Last 7 days');
    return t('Since {0}', d(f.since));
  }
  if (f.since && f.until) return `${d(f.since)} - ${d(f.until)}`;
  if (f.until) return t('Until {0}', d(f.until));
  return undefined;
}

interface ChipDef {
  id: string;
  name: string;
  value?: string;
  tip: string;
  entries?: () => MenuEntry[] | Promise<MenuEntry[]>;
  /** Custom popup instead of a standard menu (e.g. the multi-select Paths filter). */
  open?: (anchor: Anchor) => void;
  onClear: () => void;
}

interface ButtonDef {
  id: string;
  icon: string;
  tip: string;
  shortcut?: string;
  disabled?: boolean;
  toggled?: boolean;
  menu?: () => MenuEntry[];
  onClick?: () => void;
}

type ToolbarGroup = { id: string; separator?: boolean; chip?: ChipDef; button?: ButtonDef };

/**
 * Log toolbar with IntelliJ-style overflow: shows as many filter chips inline as fit, and
 * collapses the remaining ones into a ">" arrow. Hovering the arrow or the area to its right
 * reveals the full filter bar in a floating panel.
 */
function CollapsibleToolbar({ chips, actions }: { chips: ToolbarGroup[]; actions: ToolbarGroup[] }) {
  const barRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLButtonElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const actionsRef = useRef<HTMLDivElement>(null);
  const tailRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<ToolbarFit>({ visibleChips: chips.length, showArrow: false, showActions: true });
  const [panelOpen, setPanelOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [panelLeft, setPanelLeft] = useState(0);
  const [panelTop, setPanelTop] = useState(0);
  const [panelMaxWidth, setPanelMaxWidth] = useState(600);
  const closeTimer = useRef<number>();
  const hoverTimer = useRef<number>();
  const suppressHover = useRef(false);
  /** Chip hover menus are only armed after a real pointer move inside the panel. */
  const hoverArmed = useRef(false);
  const armedAt = useRef(0);
  const armHover = (e: MouseEvent) => {
    // Ignore the move that entered the tail and caused the panel to open.
    if (e.timeStamp <= armedAt.current) return;
    hoverArmed.current = true;
    document.removeEventListener('mousemove', armHover);
  };

  const cancelClose = () => clearTimeout(closeTimer.current);
  const cancelHover = () => clearTimeout(hoverTimer.current);

  /** Prevent hover from immediately reopening the panel, until the pointer moves outside the toolbar. */
  const suppressHoverUntilOutside = () => {
    suppressHover.current = true;
    const onMove = (e: MouseEvent) => {
      const t = e.target as Element;
      if (tailRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      suppressHover.current = false;
      document.removeEventListener('mousemove', onMove, true);
    };
    document.addEventListener('mousemove', onMove, true);
  };

  const scheduleClose = () => {
    cancelClose();
    cancelHover();
    const check = (tries: number) => {
      const popup = document.querySelector('#popup-host .popup');
      const hovering = [panelRef.current, popup].some(el => el?.matches(':hover'));
      // Keep the panel visible while the pointer is still in the toolbar, the panel or an open filter popup.
      if (hovering) {
        if (tries > 0) closeTimer.current = window.setTimeout(() => check(tries - 1), 250);
        return;
      }
      if (pinned) return;
      closePopup();
      setPanelOpen(false);
    };
    closeTimer.current = window.setTimeout(() => check(12), 220);
  };

  const openPanel = () => {
    if (!fit.showArrow || suppressHover.current) return;
    cancelClose();
    hoverArmed.current = false;
    armedAt.current = performance.now();
    document.addEventListener('mousemove', armHover);
    const bar = barRef.current;
    const arrow = arrowRef.current;
    if (bar && arrow) {
      const r = arrow.getBoundingClientRect();
      setPanelLeft(r.left);
      setPanelTop(bar.getBoundingClientRect().top + 2);
      setPanelMaxWidth(Math.max(80, window.innerWidth - r.left - 4));
    }
    setPanelOpen(true);
  };

  const openChip = (def: ChipDef, anchor?: Anchor) => {
    if (!anchor) return;
    if (def.open) {
      def.open(anchor);
      return;
    }
    void Promise.resolve(def.entries!()).then(entries =>
      showMenu(def.value ? [{ label: t('Clear'), action: def.onClear }, { separator: true }, ...entries] : entries, anchor),
    );
  };

  const openButton = (def: ButtonDef, anchor?: Anchor) => {
    if (def.menu) showMenu(def.menu(), anchor!);
    else def.onClick?.();
  };

  const scheduleHover = (fn: () => void) => {
    cancelHover();
    if (pinned || !hoverArmed.current) return;
    hoverTimer.current = window.setTimeout(fn, 220);
  };

  // Measure the natural widths of every chip and decide how many fit inline.
  useLayoutEffect(() => {
    const measure = () => {
      const bar = barRef.current;
      const search = searchRef.current;
      const actions = actionsRef.current;
      const arrow = arrowRef.current;
      if (!bar || !search || !actions || !arrow) return;
      bar.classList.add('measuring');
      const cs = getComputedStyle(bar);
      const gap = parseFloat(cs.columnGap || cs.gap || '0') || 0;
      const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const next = computeToolbarFit(
        bar.clientWidth - pad,
        search.getBoundingClientRect().width,
        chipRefs.current.map(el => (el ? el.getBoundingClientRect().width : 0)),
        actions.getBoundingClientRect().width,
        arrow.getBoundingClientRect().width,
        gap,
      );
      bar.classList.remove('measuring');
      setFit(prev => {
        if (prev.visibleChips !== next.visibleChips || prev.showArrow !== next.showArrow || prev.showActions !== next.showActions) setPanelOpen(false);
        return next;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(barRef.current!);
    return () => ro.disconnect();
  }, [chips, actions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panelOpen) {
        cancelClose();
        suppressHoverUntilOutside();
        setPanelOpen(false);
        setPinned(false);
        closePopup();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousemove', armHover);
    };
  }, [panelOpen]);

  const renderGroup = (g: ToolbarGroup, inPanel: boolean) => {
    if (g.separator) return <span class="toolbar-separator" key={g.id} />;
    if (g.chip) {
      const def = g.chip;
      const node = (
        <FilterChip
          name={def.name}
          value={def.value}
          tip={def.tip}
          onOpen={anchor => openChip(def, anchor)}
          onClear={def.onClear}
        />
      );
      if (!inPanel) return node;
      return (
        <span
          key={g.id}
          class="filter-panel-item"
          onMouseEnter={e => {
            const el = e.currentTarget;
            scheduleHover(() => openChip(def, anchorBelow(el)));
          }}
          onMouseLeave={cancelHover}
        >
          {node}
        </span>
      );
    }
    const def = g.button!;
    const node = (
      <ActionButton
        icon={def.icon}
        tip={def.tip}
        shortcut={def.shortcut}
        disabled={def.disabled}
        toggled={def.toggled}
        menu={def.menu}
        onClick={def.onClick}
      />
    );
    if (!inPanel) return <span key={g.id}>{node}</span>;
    return (
      <span
        key={g.id}
        class="filter-panel-item"
        onMouseEnter={e => {
          if (!def.menu) return;
          const el = e.currentTarget;
          scheduleHover(() => openButton(def, anchorBelow(el)));
        }}
        onMouseLeave={cancelHover}
      >
        {node}
      </span>
    );
  };

  // Only the controls that did not fit inline belong in the overflow panel; trim dangling separators.
  const hiddenChips = chips.slice(fit.visibleChips).filter((g, i, arr) => !(g.separator && (i === 0 || i === arr.length - 1)));
  const panelGroups = [...hiddenChips, ...(!fit.showActions ? [{ id: 'panel-sep', separator: true }, ...actions] : [])];

  return (
    <div class="filter-bar" ref={barRef}>
      <div class="filter-search" ref={searchRef}>
        <SearchField />
      </div>
      <div
        class="filter-tail"
        ref={tailRef}
        onMouseLeave={() => {
          suppressHover.current = false;
          scheduleClose();
        }}
      >
        <div class="filter-chips" ref={chipsRef}>
          {chips.map((g, i) => (
            <span
              class="filter-chip-slot"
              key={g.id}
              ref={el => { chipRefs.current[i] = el; }}
              style={{ display: i < fit.visibleChips ? undefined : 'none' }}
            >
              {renderGroup(g, false)}
            </span>
          ))}
        </div>
        <button
          ref={arrowRef}
          class="action-button filter-overflow-toggle"
          data-tip={t('Show All Filters')}
          aria-label={t('Show All Filters')}
          style={{ display: fit.showArrow ? undefined : 'none' }}
          onMouseEnter={openPanel}
          onMouseLeave={scheduleClose}
          onClick={() => {
            if (panelOpen && pinned) {
              suppressHoverUntilOutside();
              setPinned(false);
              setPanelOpen(false);
              closePopup();
            } else {
              suppressHover.current = false;
              setPinned(true);
              openPanel();
            }
          }}
        >
          <Icon name="general/chevronRight" />
        </button>
        <span class="spacer" />
        <div class="filter-actions" ref={actionsRef} style={{ display: fit.showActions ? undefined : 'none' }}>
          {actions.map(g => renderGroup(g, false))}
        </div>
      </div>
      {panelOpen &&
        fit.showArrow &&
        createPortal(
          <div
            class="filter-overflow-panel"
            ref={panelRef}
            style={{ left: `${panelLeft}px`, top: `${panelTop}px`, maxWidth: `${panelMaxWidth}px` }}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
          >
            {panelGroups.map(g => renderGroup(g, true))}
            <button
              class="action-button filter-overflow-close"
              data-tip={t('Close')}
              aria-label={t('Close')}
              onClick={() => {
                cancelClose();
                suppressHoverUntilOutside();
                setPinned(false);
                setPanelOpen(false);
                closePopup();
              }}
            >
              <Icon name="general/closeSmall" />
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Left part of the log toolbar: text filter, filter components, graph options and new tab. */
export function FilterBar({ onGoTo }: { onGoTo: () => void }) {
  const s = useStore();
  const f = s.filters;
  const history = s.init.mode === 'history';
  const selectedNotInHead = s.selectedRows().some(r => !r.b);
  const branchesValue = f.branches.length ? f.branches.join(', ') : undefined;
  const usersValue = f.users.length ? f.users.join(', ') : undefined;
  const dateValue = dateText(f);
  const pathsValue = pathsText(f);
  const graphToggled = s.options.sort !== 'date' || s.options.firstParent || !!s.options.noMerges || !!s.options.collapseLinear;
  const refresh = () => void call('refreshRepo').then(() => store.setFilters(store.filters));

  const chips: ToolbarGroup[] = [
    {
      id: 'branch',
      chip: {
        id: 'branch',
        name: t('Branch'),
        value: branchesValue,
        tip: t('Filter by Branch'),
        entries: branchMenu,
        onClear: () => setFilter({ branches: [] }),
      },
    },
    ...(history
      ? []
      : [
          {
            id: 'user',
            chip: {
              id: 'user',
              name: t('User'),
              value: usersValue,
              tip: t('Filter by User'),
              entries: userMenu,
              onClear: () => setFilter({ users: [] }),
            },
          },
          {
            id: 'date',
            chip: {
              id: 'date',
              name: t('Date'),
              value: dateValue,
              tip: t('Filter by Date'),
              entries: dateMenu,
              onClear: () => setFilter({ since: undefined, until: undefined }),
            },
          },
          {
            id: 'paths',
            chip: {
              id: 'paths',
              name: t('Paths'),
              value: pathsValue,
              tip: t('Filter by Paths'),
              open: showPathsPopup,
              onClear: () => setFilter({ paths: [], roots: [] }),
            },
          },
          {
            id: 'graph',
            button: { id: 'graph', icon: 'vcslog/intelliSort', tip: t('Graph Options'), toggled: graphToggled, menu: graphOptionsMenu },
          },
          { id: 'sep1', separator: true },
          {
            id: 'newTab',
            button: { id: 'newTab', icon: 'general/openNewTab', tip: t('Open New Git Log Tab'), shortcut: 'Alt+G', onClick: () => void call('newTab', { filters: store.filters }) },
          },
        ]),
  ];

  const actions: ToolbarGroup[] = [
    { id: 'refresh', button: { id: 'refresh', icon: 'general/refresh', tip: t('Refresh'), shortcut: 'Ctrl+F5', onClick: refresh } },
    ...(history
      ? [
          { id: 'historyDiff', button: { id: 'historyDiff', icon: 'vcs/diff', tip: t('Show Diff'), shortcut: 'Ctrl+D', disabled: !s.selection.size, onClick: () => runCommitAction('historyDiff') } },
          { id: 'historyFiles', button: { id: 'historyFiles', icon: 'vcs/changes', tip: t('Show All Affected Files'), disabled: s.selection.size !== 1, onClick: () => runCommitAction('showDiff') } },
          { id: 'viewOptions', button: { id: 'viewOptions', icon: 'general/show', tip: t('View Options'), menu: viewOptionsMenu } },
          { id: 'showInLog', button: { id: 'showInLog', icon: 'toolwindows/vcs', tip: t('Show in VCS Log'), disabled: s.selection.size !== 1, onClick: () => runCommitAction('showInLog') } },
        ]
      : [
          {
            id: 'cherryPick',
            button: {
              id: 'cherryPick',
              icon: 'dvcs/cherryPick',
              tip: t('Cherry-Pick'),
              disabled: !selectedNotInHead || s.head.operation !== 'none',
              onClick: () => runCommitAction('cherryPick'),
            },
          },
          { id: 'viewOptions', button: { id: 'viewOptions', icon: 'general/show', tip: t('View Options'), menu: viewOptionsMenu } },
          { id: 'goTo', button: { id: 'goTo', icon: 'general/search', tip: t('Go To Hash/Branch/Tag'), shortcut: 'Ctrl+F', onClick: onGoTo } },
        ]),
  ];

  return <CollapsibleToolbar chips={chips} actions={actions} />;
}
