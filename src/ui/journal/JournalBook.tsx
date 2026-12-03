import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CanvasEngine, EngineUiState, ToolId } from '../../canvas/engine';
import type { CanvasObject } from '../../canvas/model';
import { importImage, ImageImportError, releaseImages } from '../../canvas/assets';
import type { JournalEntry, JournalPage } from '../../data/types';
import { downloadFile } from '../../data/backup';
import { useSaveState } from '../../data/saveState';
import { closeInteraction } from '../../controls/navigation';
import { useSession } from '../../state/session';
import {
  allTags,
  cleanTag,
  dayKey,
  daysWithEntries,
  deleteEntry,
  entriesToHtml,
  exportJournalJson,
  filterEntries,
  formatDate,
  isEmpty,
  listEntries,
  monthGrid,
  newEntry,
  newPage,
  NO_FILTER,
  PAGE_H,
  PAGE_W,
  PAPER_STYLES,
  preview,
  saveEntry,
  TONES,
  type JournalFilter,
} from '../../journal/store';
import { randomPrompt } from '../../journal/prompts';
import { InkSurface } from '../studio/InkSurface';
import { InkToolbar, useEngineSettings } from '../studio/InkToolbar';
import { safeFileName } from '../../canvas/store';
import {
  IconBookmark,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconDownload,
  IconEye,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '../icons';

const INK_TOOLS: ToolId[] = ['pen', 'pencil', 'marker', 'highlighter', 'erase', 'erase-object', 'select'];
const INK_LAYER = 'ink';
type Mode = 'type' | 'draw';

/** The bedroom journal: a private book of typed and handwritten pages. */
export default function JournalBook() {
  const notify = useSession((s) => s.notify);
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [filter, setFilter] = useState<JournalFilter>(NO_FILTER);
  const [showCalendar, setShowCalendar] = useState(false);
  const [reading, setReading] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [mode, setMode] = useState<Mode>('type');
  const dirty = useRef(new Set<string>());
  const timer = useRef<number | undefined>(undefined);
  const entriesRef = useRef<JournalEntry[]>([]);
  entriesRef.current = entries ?? [];

  useEffect(() => {
    listEntries()
      .then((list) => {
        setEntries(list);
        setCurrentId(list[0]?.id ?? null);
      })
      .catch(() => {
        setEntries([]);
        notify('The journal could not be opened from this device’s storage.');
      });
    return () => releaseImages();
  }, [notify]);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const ids = [...dirty.current];
    dirty.current.clear();
    for (const id of ids) {
      const e = entriesRef.current.find((x) => x.id === id);
      if (!e) continue;
      try {
        await saveEntry(e);
      } catch {
        // Keep it marked: the next change or close tries again. The save
        // indicator and a quiet note have already told the owner.
        dirty.current.add(id);
      }
    }
  }, []);

  const schedule = useCallback(
    (id: string) => {
      dirty.current.add(id);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 600);
    },
    [flush],
  );

  useEffect(() => {
    const away = () => void flush();
    const onVis = () => document.visibilityState === 'hidden' && away();
    window.addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', onVis);
      void flush();
    };
  }, [flush]);

  const current = entries?.find((e) => e.id === currentId) ?? null;
  const shown = useMemo(() => filterEntries(entries ?? [], filter), [entries, filter]);
  const tags = useMemo(() => allTags(entries ?? []), [entries]);

  const update = (id: string, patch: Partial<JournalEntry>) => {
    setEntries((list) => (list ?? []).map((e) => (e.id === id ? { ...e, ...patch, updatedAt: Date.now() } : e)));
    schedule(id);
  };

  const updatePage = (pageId: string, patch: Partial<JournalPage>) => {
    if (!current) return;
    update(current.id, { pages: current.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)) });
  };

  /** Leave an entry: an untouched new one is not kept. */
  const leave = async () => {
    await flush();
    if (current && isEmpty(current)) {
      await deleteEntry(current).catch(() => undefined);
      setEntries((list) => (list ?? []).filter((e) => e.id !== current.id));
    }
  };

  const open = async (id: string) => {
    if (id === currentId) return;
    await leave();
    setCurrentId(id);
    setPageIndex(0);
  };

  const create = async () => {
    await leave();
    const e = newEntry(Date.now(), current ?? entries?.[0]);
    setEntries((list) => [e, ...(list ?? [])]);
    setCurrentId(e.id);
    setPageIndex(0);
    setMode('type');
    setFilter(NO_FILTER);
    setReading(false);
    try {
      await saveEntry(e);
    } catch {
      dirty.current.add(e.id);
    }
  };

  const close = async () => {
    await leave();
    closeInteraction();
  };

  const remove = async () => {
    if (!current) return;
    await deleteEntry(current);
    const rest = (entries ?? []).filter((e) => e.id !== current.id);
    setEntries(rest);
    setCurrentId(rest[0]?.id ?? null);
    setPageIndex(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (reading) setReading(false);
      else void close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const page = current?.pages[Math.min(pageIndex, (current?.pages.length ?? 1) - 1)];

  const exportAll = async (kind: 'html' | 'json') => {
    await flush();
    const list = await listEntries();
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'html') downloadFile(`journal-${stamp}.html`, await entriesToHtml(list, 'Journal'), 'text/html');
    else downloadFile(`journal-${stamp}.json`, JSON.stringify(await exportJournalJson(list)), 'application/json');
  };

  const exportOne = async () => {
    if (!current) return;
    await flush();
    const name = current.title ? safeFileName(current.title) : dayKey(current.createdAt);
    downloadFile(`journal-${name}.html`, await entriesToHtml([current], current.title || formatDate(current.createdAt, false)), 'text/html');
  };

  // Reading mode walks pages, then entries, in time order.
  const stepReading = (dir: 1 | -1) => {
    if (!current) return;
    const next = pageIndex + dir;
    if (next >= 0 && next < current.pages.length) return setPageIndex(next);
    const ordered = [...shown].sort((a, b) => a.createdAt - b.createdAt);
    const i = ordered.findIndex((e) => e.id === current.id);
    const other = ordered[i + dir];
    if (!other) return;
    setCurrentId(other.id);
    setPageIndex(dir === 1 ? 0 : other.pages.length - 1);
  };

  return (
    <div className={`journal-book ${reading ? 'reading' : ''}`} role="dialog" aria-label="Journal" data-testid="journal-panel" onPointerDown={(e) => e.stopPropagation()}>
      {!reading && (
        <aside className="journal-side glass">
          <header>
            <h2>Journal</h2>
            <button className="close" onClick={close} aria-label="Close journal" data-testid="journal-close">
              <IconClose />
            </button>
          </header>
          <p className="journal-privacy">Kept on this device only.</p>
          <button className="pill primary" onClick={create} data-testid="journal-new">
            <IconPlus style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} /> New entry
          </button>
          <label className="journal-search">
            <IconSearch />
            <input type="search" placeholder="Search words, titles, #tags" value={filter.query} onChange={(e) => setFilter({ ...filter, query: e.target.value })} data-testid="journal-search" aria-label="Search the journal" />
          </label>
          <div className="journal-chips">
            <button className="chip" aria-pressed={filter.bookmarked} onClick={() => setFilter({ ...filter, bookmarked: !filter.bookmarked })} data-testid="journal-filter-bookmarked">
              <IconBookmark /> Marked
            </button>
            <button className="chip" aria-pressed={showCalendar || !!filter.day} onClick={() => setShowCalendar(!showCalendar)} data-testid="journal-calendar-toggle">
              <IconCalendar /> {filter.day ? new Date(`${filter.day}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'Calendar'}
            </button>
            {tags.slice(0, 8).map((t) => (
              <button key={t} className="chip" aria-pressed={filter.tag === t} onClick={() => setFilter({ ...filter, tag: filter.tag === t ? null : t })}>
                #{t}
              </button>
            ))}
          </div>
          {showCalendar && (
            <Calendar
              entries={entries ?? []}
              day={filter.day}
              onDay={(day) => setFilter({ ...filter, day })}
            />
          )}
          <div className="journal-list" role="list">
            {entries === null && <p className="muted-note">Opening…</p>}
            {entries && !entries.length && <p className="muted-note">No entries yet. The first page is waiting.</p>}
            {entries && entries.length > 0 && !shown.length && <p className="muted-note">Nothing matches.</p>}
            {groupByMonth(shown).map(([month, list]) => (
              <section key={month}>
                <h3>{month}</h3>
                {list.map((e) => (
                  <button key={e.id} role="listitem" className="journal-item" aria-current={e.id === currentId} onClick={() => void open(e.id)} data-testid="journal-entry">
                    <span className="d">
                      {new Date(e.createdAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                      {e.bookmarked && <IconBookmark className="mark" />}
                    </span>
                    <span className="t">{e.title || preview(e, 60)}</span>
                    {e.title && <span className="p">{preview(e, 70)}</span>}
                  </button>
                ))}
              </section>
            ))}
          </div>
          <div className="journal-export">
            <span>Whole journal:</span>
            <button className="pill slim" onClick={() => void exportAll('html')} data-testid="journal-export-html">
              Printable
            </button>
            <button className="pill slim" onClick={() => void exportAll('json')}>
              Data
            </button>
          </div>
        </aside>
      )}

      <main className="journal-main">
        {current && page ? (
          <>
            {!reading ? (
              <EntryHeader
                entry={current}
                onChange={(patch) => update(current.id, patch)}
                onRead={() => (setReading(true), setMode('type'))}
                onExport={exportOne}
                onDelete={remove}
              />
            ) : (
              <div className="reading-head">
                <span>{formatDate(current.createdAt)}</span>
                <button className="pill slim" onClick={() => setReading(false)} data-testid="journal-read-exit">
                  Done reading
                </button>
              </div>
            )}
            {reading && current.title && <h1 className="reading-title">{current.title}</h1>}
            <PageView
              key={`${current.id}:${page.id}`}
              entry={current}
              page={page}
              mode={reading ? 'read' : mode}
              onText={(text) => updatePage(page.id, { text })}
              onInk={(objects) => updatePage(page.id, { objects })}
              onMode={setMode}
            />
            <div className="journal-pages">
              <button className="icon-btn" aria-label="Previous page" disabled={reading ? false : pageIndex === 0} onClick={() => (reading ? stepReading(-1) : setPageIndex(pageIndex - 1))}>
                <IconChevronLeft />
              </button>
              <span className="badge" data-testid="journal-page-count">
                Page {pageIndex + 1} of {current.pages.length}
              </span>
              <button
                className="icon-btn"
                aria-label="Next page"
                disabled={reading ? false : pageIndex >= current.pages.length - 1}
                onClick={() => (reading ? stepReading(1) : setPageIndex(pageIndex + 1))}
              >
                <IconChevronRight />
              </button>
              {!reading && (
                <>
                  <button
                    className="pill slim"
                    data-testid="journal-add-page"
                    onClick={() => {
                      update(current.id, { pages: [...current.pages, newPage()] });
                      setPageIndex(current.pages.length);
                    }}
                  >
                    Add a page
                  </button>
                  {current.pages.length > 1 && <RemovePage onRemove={() => {
                    update(current.id, { pages: current.pages.filter((p) => p.id !== page.id) });
                    setPageIndex(Math.max(0, pageIndex - 1));
                  }} empty={!page.text.trim() && !page.objects.length} />}
                </>
              )}
            </div>
          </>
        ) : (
          <div className="journal-blank">
            <p>A blank page, whenever you are ready.</p>
            <button className="pill primary" onClick={create}>
              Begin an entry
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function groupByMonth(list: JournalEntry[]): [string, JournalEntry[]][] {
  const out = new Map<string, JournalEntry[]>();
  for (const e of list) {
    const k = new Date(e.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(e);
  }
  return [...out];
}

function RemovePage({ onRemove, empty }: { onRemove: () => void; empty: boolean }) {
  const [confirm, setConfirm] = useState(false);
  if (empty) return <button className="pill slim" onClick={onRemove}>Remove page</button>;
  return confirm ? (
    <>
      <button className="pill slim" onClick={() => setConfirm(false)}>
        Keep
      </button>
      <button className="pill slim danger" onClick={onRemove}>
        Remove this page
      </button>
    </>
  ) : (
    <button className="pill slim" onClick={() => setConfirm(true)}>
      Remove page
    </button>
  );
}

// Calendar ------------------------------------------------------------------------

function Calendar({ entries, day, onDay }: { entries: JournalEntry[]; day: string | null; onDay: (d: string | null) => void }) {
  const [month, setMonth] = useState(() => {
    const d = day ? new Date(`${day}T12:00`) : new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const marked = useMemo(() => daysWithEntries(entries), [entries]);
  const today = dayKey(Date.now());
  const step = (d: number) => setMonth(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));
  return (
    <div className="journal-cal" data-testid="journal-calendar">
      <div className="cal-head">
        <button className="icon-btn" aria-label="Previous month" onClick={() => step(-1)}>
          <IconChevronLeft />
        </button>
        <span>{new Date(month.y, month.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
        <button className="icon-btn" aria-label="Next month" onClick={() => step(1)}>
          <IconChevronRight />
        </button>
      </div>
      <div className="cal-grid" role="grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="cal-dow">
            {d}
          </span>
        ))}
        {monthGrid(month.y, month.m)
          .flat()
          .map((d, i) => {
            if (!d) return <span key={i} />;
            const k = dayKey(d.getTime());
            const has = marked.has(k);
            return (
              <button
                key={i}
                className={`cal-day ${has ? 'has' : ''} ${k === today ? 'today' : ''}`}
                aria-pressed={day === k}
                disabled={!has}
                aria-label={d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) + (has ? ', has entries' : '')}
                onClick={() => onDay(day === k ? null : k)}
              >
                {d.getDate()}
              </button>
            );
          })}
      </div>
      {day && (
        <button className="pill slim wide" onClick={() => onDay(null)}>
          Show every day
        </button>
      )}
    </div>
  );
}

// Entry header ------------------------------------------------------------------------

function EntryHeader({
  entry,
  onChange,
  onRead,
  onExport,
  onDelete,
}: {
  entry: JournalEntry;
  onChange: (p: Partial<JournalEntry>) => void;
  onRead: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [tag, setTag] = useState('');
  const saving = useSaveState((s) => s.pending > 0);
  const failed = useSaveState((s) => s.error);
  const addTag = () => {
    const t = cleanTag(tag);
    setTag('');
    if (t && !entry.tags.includes(t)) onChange({ tags: [...entry.tags, t] });
  };
  return (
    <div className="journal-head glass">
      <div className="row">
        <span className="when">{formatDate(entry.createdAt)}</span>
        <span className="save-mark" aria-live="polite">
          {failed ? 'Not saved yet' : saving ? 'Saving…' : 'Saved'}
        </span>
        <button className="icon-btn" aria-pressed={entry.bookmarked} aria-label={entry.bookmarked ? 'Remove bookmark' : 'Bookmark this entry'} onClick={() => onChange({ bookmarked: !entry.bookmarked })} data-testid="journal-bookmark">
          <IconBookmark />
        </button>
        <button className="pill slim" aria-pressed={paperOpen} onClick={() => setPaperOpen(!paperOpen)}>
          Paper
        </button>
        <button className="icon-btn" aria-label="Read" title="Reading mode" onClick={onRead} data-testid="journal-read">
          <IconEye />
        </button>
        <button className="icon-btn" aria-label="Save this entry as a file" title="Save this entry as a file" onClick={onExport} data-testid="journal-export-entry">
          <IconDownload />
        </button>
        {confirm ? (
          <>
            <button className="pill slim" onClick={() => setConfirm(false)}>
              Keep
            </button>
            <button className="pill slim danger" onClick={() => (setConfirm(false), onDelete())} data-testid="journal-confirm-delete">
              Delete entry
            </button>
          </>
        ) : (
          <button className="icon-btn" aria-label="Delete this entry" onClick={() => setConfirm(true)} data-testid="journal-delete">
            <IconTrash />
          </button>
        )}
      </div>
      <input className="journal-title" value={entry.title} placeholder="A title, if you like" onChange={(e) => onChange({ title: e.target.value })} aria-label="Entry title" data-testid="journal-title" />
      <div className="journal-tags">
        {entry.tags.map((t) => (
          <button key={t} className="chip" onClick={() => onChange({ tags: entry.tags.filter((x) => x !== t) })} aria-label={`Remove tag ${t}`}>
            #{t} <span aria-hidden>×</span>
          </button>
        ))}
        <input
          className="tag-input"
          value={tag}
          placeholder="+ tag"
          aria-label="Add a tag"
          data-testid="journal-tag-input"
          onChange={(e) => {
            if (/[,\n]$/.test(e.target.value)) {
              setTag(e.target.value.slice(0, -1));
              setTimeout(addTag);
            } else setTag(e.target.value);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
          onBlur={addTag}
        />
      </div>
      {paperOpen && (
        <div className="journal-paper-pop">
          <div className="seg">
            {PAPER_STYLES.map((p) => (
              <button key={p.id} aria-pressed={entry.paper === p.id} onClick={() => onChange({ paper: p.id })}>
                {p.name}
              </button>
            ))}
          </div>
          <div className="seg three">
            {(Object.keys(TONES) as (keyof typeof TONES)[]).map((t) => (
              <button key={t} aria-pressed={entry.tone === t} onClick={() => onChange({ tone: t })} style={{ background: TONES[t].paper, color: TONES[t].ink }}>
                {TONES[t].name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Page ------------------------------------------------------------------------------

function PageView({
  entry,
  page,
  mode,
  onText,
  onInk,
  onMode,
}: {
  entry: JournalEntry;
  page: JournalPage;
  mode: Mode | 'read';
  onText: (t: string) => void;
  onInk: (o: CanvasObject[]) => void;
  onMode: (m: Mode) => void;
}) {
  const notify = useSession((s) => s.notify);
  const wrap = useRef<HTMLDivElement>(null);
  const engine = useRef<CanvasEngine | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [ui, setUi] = useState<EngineUiState>({ selection: [], canUndo: false, canRedo: false, zoom: 1, penSeen: false });
  const [prompt, setPrompt] = useState<string | null>(null);
  const settings = useEngineSettings(INK_LAYER, INK_TOOLS);
  const tone = TONES[entry.tone];

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      let w = r.width;
      let h = (w * PAGE_H) / PAGE_W;
      if (h > r.height) {
        h = r.height;
        w = (h * PAGE_W) / PAGE_H;
      }
      setSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Handwriting always lives on one layer per page.
  const inkDoc = useMemo(
    () => ({
      background: 'blank' as const,
      paper: tone.paper,
      layers: [{ id: INK_LAYER, name: 'Ink', visible: true, locked: false }],
      objects: page.objects.map((o) => (o.layer === INK_LAYER ? o : { ...o, layer: INK_LAYER })),
    }),
    // Initial content only; the engine owns it afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page.id],
  );

  // Ink follows the paper tone (dark ink lightens on night paper).
  useEffect(() => {
    engine.current?.setLook({ paper: tone.paper });
  }, [tone.paper, size.w]);

  const addPicture = async (f: File) => {
    try {
      const img = await importImage(f);
      onMode('draw');
      engine.current?.addImage(img.display.id, img.display.width, img.display.height);
    } catch (err) {
      notify(err instanceof ImageImportError ? err.message : 'That picture could not be added.');
    }
  };

  const u = size.w / PAGE_W;
  const readOnly = mode === 'read';
  return (
    <div className={`journal-stage mode-${mode}`}>
      {mode === 'draw' && (
        <InkToolbar
          tools={INK_TOOLS}
          canUndo={ui.canUndo}
          canRedo={ui.canRedo}
          onUndo={() => engine.current?.undo()}
          onRedo={() => engine.current?.redo()}
          onImage={() => picker.current?.click()}
          penSeen={ui.penSeen}
        />
      )}
      <div className="journal-page-wrap" ref={wrap}>
        {size.w > 0 && (
          <div
            className={`journal-page paper-${entry.paper}`}
            style={{ width: size.w, height: size.h, ['--u' as string]: `${u}px`, ['--paper' as string]: tone.paper, ['--paper-ink' as string]: tone.ink, ['--paper-line' as string]: tone.line }}
            data-testid="journal-page"
            data-ink={page.objects.length}
          >
            <textarea
              className="journal-text"
              value={page.text}
              readOnly={readOnly || mode === 'draw'}
              tabIndex={mode === 'type' ? 0 : -1}
              placeholder={readOnly ? '' : prompt ?? 'What is on your mind?'}
              onChange={(e) => onText(e.target.value)}
              aria-label="Entry text"
              data-testid="journal-body"
              spellCheck
            />
            <InkSurface
              ref={engine}
              className="journal-ink"
              doc={inkDoc}
              view={{ x: 0, y: 0, zoom: u || 1 }}
              settings={settings}
              page={{ w: PAGE_W, h: PAGE_H, surround: 'transparent', transparent: true, lockZoom: true }}
              onChange={(d) => onInk(d.objects)}
              onUi={setUi}
              label="Handwriting on this page"
            />
          </div>
        )}
      </div>
      {!readOnly && (
        <div className="journal-modes glass">
          <button className="ink-tool" aria-pressed={mode === 'type'} onClick={() => onMode('type')} data-testid="journal-mode-type" title="Type">
            <span className="aa">Aa</span>
          </button>
          <button className="ink-tool" aria-pressed={mode === 'draw'} onClick={() => onMode('draw')} data-testid="journal-mode-draw" title="Handwrite">
            <IconPencil />
          </button>
          {mode === 'type' && !page.text && (
            <button className="prompt-btn" onClick={() => setPrompt(randomPrompt(prompt ?? undefined))} data-testid="journal-prompt">
              {prompt ? 'Another prompt' : 'A gentle prompt'}
            </button>
          )}
        </div>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void addPicture(f);
        }}
      />
    </div>
  );
}
