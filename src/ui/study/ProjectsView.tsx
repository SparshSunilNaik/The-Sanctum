import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Project, ProjectStatus, Task, TaskStatus } from '../../data/types';
import {
  ALL_PROJECTS,
  deleteProject,
  filterProjects,
  githubUrl,
  moveTask,
  newMilestone,
  newProject,
  newTask,
  progress,
  PROJECT_STATUSES,
  safeUrl,
  saveProject,
  TASK_COLUMNS,
  type ProjectFilter,
} from '../../study/projects';
import { projectActions } from '../../study/extensions';
import { useSession } from '../../state/session';
import { useAutosave } from './autosave';
import { IconBack, IconClose, IconLink, IconPlus, IconSearch } from '../icons';

interface Props {
  projects: Project[];
  setProjects: (fn: (list: Project[]) => Project[]) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
}

export function ProjectsView({ projects, setProjects, openId, setOpenId }: Props) {
  const [filter, setFilter] = useState<ProjectFilter>(ALL_PROJECTS);
  const { schedule, cancel } = useAutosave(saveProject);
  const shown = useMemo(() => filterProjects(projects, filter), [projects, filter]);
  const open = projects.find((p) => p.id === openId) ?? null;

  const update = (p: Project) => {
    const next = { ...p, updatedAt: Date.now() };
    setProjects((list) => list.map((x) => (x.id === p.id ? next : x)));
    schedule(next);
  };

  const create = async () => {
    const p = newProject();
    await saveProject(p);
    setProjects((list) => [p, ...list]);
    setFilter(ALL_PROJECTS);
    setOpenId(p.id);
  };

  const remove = async (p: Project) => {
    cancel(p.id);
    await deleteProject(p.id);
    setProjects((list) => list.filter((x) => x.id !== p.id));
    setOpenId(null);
    useSession.getState().notify('Project deleted.');
  };

  if (open) return <ProjectDetail project={open} onChange={update} onBack={() => setOpenId(null)} onDelete={() => void remove(open)} />;

  return (
    <section className="ws-section" aria-label="Projects">
      <div className="ws-toolbar">
        <label className="ws-search">
          <IconSearch />
          <input type="search" placeholder="Search projects and tasks" value={filter.query} onChange={(e) => setFilter({ ...filter, query: e.target.value })} data-testid="ws-project-search" />
        </label>
        <div className="ws-chips" role="group" aria-label="Status">
          {[{ id: 'all' as const, name: 'All' }, ...PROJECT_STATUSES].map((s) => (
            <button key={s.id} className="chip" aria-pressed={filter.status === s.id} onClick={() => setFilter({ ...filter, status: s.id })}>
              {s.name}
            </button>
          ))}
          <button className="chip" aria-pressed={filter.showArchived} onClick={() => setFilter({ ...filter, showArchived: !filter.showArchived })} data-testid="ws-project-archived">
            Archived
          </button>
        </div>
        <button className="pill primary" onClick={() => void create()} data-testid="ws-project-new">
          <IconPlus style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
          New project
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="ws-empty">{projects.length ? 'Nothing matches.' : 'No projects yet. Start one when something is on your mind.'}</p>
      ) : (
        <div className="ws-cards" role="list">
          {shown.map((p) => {
            const done = progress(p);
            const next = p.tasks.find((t) => t.status === 'doing') ?? p.tasks.find((t) => t.status === 'todo');
            return (
              <button key={p.id} role="listitem" className="ws-card" onClick={() => setOpenId(p.id)} data-testid="ws-project-card">
                <span className={`ws-status s-${p.status}`}>{PROJECT_STATUSES.find((s) => s.id === p.status)?.name}</span>
                <strong>{p.name || 'Untitled project'}</strong>
                {p.description && <span className="ws-card-desc">{p.description}</span>}
                {next && <span className="ws-card-next">Next: {next.title}</span>}
                {done !== null && (
                  <span className="ws-progress" aria-label={`${Math.round(done * 100)}% of tasks done`}>
                    <span style={{ width: `${done * 100}%` }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ProjectDetail({ project: p, onChange, onBack, onDelete }: { project: Project; onChange: (p: Project) => void; onBack: () => void; onDelete: () => void }) {
  const [view, setView] = useState<'board' | 'list'>('board');
  const [draft, setDraft] = useState('');
  const [milestone, setMilestone] = useState('');
  const [confirm, setConfirm] = useState(false);
  const repo = githubUrl(p.repo);
  const deploy = safeUrl(p.deploy);
  const actions = projectActions(p);

  const addTask = () => {
    if (!draft.trim()) return;
    onChange({ ...p, tasks: [...p.tasks, newTask(draft)] });
    setDraft('');
  };
  const setTask = (t: Task) => onChange({ ...p, tasks: p.tasks.map((x) => (x.id === t.id ? t : x)) });
  const dropTask = (t: Task) => onChange({ ...p, tasks: p.tasks.filter((x) => x.id !== t.id) });

  return (
    <section className="ws-section ws-project" aria-label={p.name}>
      <div className="ws-detail-head">
        <button className="icon-btn" onClick={onBack} aria-label="All projects" data-testid="ws-project-back">
          <IconBack />
        </button>
        <input className="ws-title-input" value={p.name} onChange={(e) => onChange({ ...p, name: e.target.value })} aria-label="Project name" data-testid="ws-project-name" />
        <select className="field slim" value={p.status} onChange={(e) => onChange({ ...p, status: e.target.value as ProjectStatus })} aria-label="Project status" data-testid="ws-project-status">
          {PROJECT_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="ws-project-grid">
        <div className="ws-project-main">
          <div className="ws-row">
            <input
              className="field"
              placeholder="Add a task and press return"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTask()}
              data-testid="ws-task-input"
            />
            <button className="pill" onClick={addTask} data-testid="ws-task-add">
              Add
            </button>
            <div className="ws-seg" role="group" aria-label="View">
              <button aria-pressed={view === 'board'} onClick={() => setView('board')} data-testid="ws-view-board">
                Board
              </button>
              <button aria-pressed={view === 'list'} onClick={() => setView('list')} data-testid="ws-view-list">
                List
              </button>
            </div>
          </div>
          {view === 'board' ? <Board project={p} onChange={onChange} onTask={setTask} /> : <TaskList tasks={p.tasks} onTask={setTask} onDrop={dropTask} />}
        </div>

        <aside className="ws-project-side">
          <label className="ws-field">
            <span>About</span>
            <textarea className="field" rows={3} value={p.description} onChange={(e) => onChange({ ...p, description: e.target.value })} data-testid="ws-project-description" />
          </label>
          <label className="ws-field">
            <span>Repository</span>
            <input className="field" placeholder="owner/repo or a GitHub link" value={p.repo} onChange={(e) => onChange({ ...p, repo: e.target.value })} data-testid="ws-project-repo" />
          </label>
          {repo && (
            <a className="ws-link" href={repo} target="_blank" rel="noopener noreferrer" data-testid="ws-project-repo-link">
              <IconLink /> {repo.replace('https://', '')}
            </a>
          )}
          <label className="ws-field">
            <span>Live at</span>
            <input className="field" placeholder="https://…" value={p.deploy} onChange={(e) => onChange({ ...p, deploy: e.target.value })} />
          </label>
          {deploy && (
            <a className="ws-link" href={deploy} target="_blank" rel="noopener noreferrer">
              <IconLink /> {deploy.replace(/^https?:\/\//, '')}
            </a>
          )}

          <div className="ws-field">
            <span>Milestones</span>
            <ul className="ws-milestones">
              {p.milestones.map((m) => (
                <li key={m.id}>
                  <input type="checkbox" checked={m.done} onChange={(e) => onChange({ ...p, milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, done: e.target.checked } : x)) })} aria-label={`${m.title} done`} />
                  <input className="field slim" value={m.title} onChange={(e) => onChange({ ...p, milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)) })} aria-label="Milestone" />
                  <input className="field slim" type="date" value={m.due} onChange={(e) => onChange({ ...p, milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, due: e.target.value } : x)) })} aria-label="Milestone date" />
                  <button className="icon-btn small" aria-label="Remove milestone" onClick={() => onChange({ ...p, milestones: p.milestones.filter((x) => x.id !== m.id) })}>
                    <IconClose />
                  </button>
                </li>
              ))}
            </ul>
            <div className="ws-row">
              <input
                className="field slim"
                placeholder="New milestone"
                value={milestone}
                onChange={(e) => setMilestone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && milestone.trim()) {
                    onChange({ ...p, milestones: [...p.milestones, newMilestone(milestone)] });
                    setMilestone('');
                  }
                }}
                data-testid="ws-milestone-input"
              />
            </div>
          </div>

          <label className="ws-field">
            <span>Notes</span>
            <textarea className="field" rows={6} value={p.notes} onChange={(e) => onChange({ ...p, notes: e.target.value })} data-testid="ws-project-notes" />
          </label>

          {actions.length > 0 && (
            <div className="ws-row wrap">
              {actions.map((a) => (
                <button
                  key={a.id}
                  className="pill slim"
                  onClick={() =>
                    void a
                      .run(p)
                      .then((msg) => msg && useSession.getState().notify(msg))
                      .catch(() => useSession.getState().notify(`${a.label} did not work just now.`))
                  }
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}

          <div className="ws-row wrap">
            <button className="pill slim" onClick={() => onChange({ ...p, archived: !p.archived })} data-testid="ws-project-archive">
              {p.archived ? 'Bring back from the archive' : 'Archive'}
            </button>
            {confirm ? (
              <>
                <button className="pill slim danger" onClick={onDelete} data-testid="ws-project-confirm-delete">
                  Delete for good
                </button>
                <button className="pill slim" onClick={() => setConfirm(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button className="pill slim" onClick={() => setConfirm(true)} data-testid="ws-project-delete">
                Delete…
              </button>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}

/** Kanban columns. Drag a card by touch, pen or mouse; or use its arrows. */
function Board({ project: p, onChange, onTask }: { project: Project; onChange: (p: Project) => void; onTask: (t: Task) => void }) {
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; dx: number; dy: number; w: number; over: TaskStatus | null; before?: string } | null>(null);
  const start = useRef<{ id: string; x: number; y: number; rect: DOMRect; pointer: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);

  const target = (x: number, y: number, id: string): { over: TaskStatus | null; before?: string } => {
    const els = document.elementsFromPoint(x, y) as HTMLElement[];
    const card = els.find((el) => el.dataset.taskId && el.dataset.taskId !== id);
    const col = els.find((el) => el.dataset.column);
    const over = (col?.dataset.column as TaskStatus | undefined) ?? null;
    if (!card) return { over };
    const r = card.getBoundingClientRect();
    const before = y < r.top + r.height / 2 ? card.dataset.taskId : nextId(p.tasks, card.dataset.taskId!, over);
    return { over, before };
  };

  const onDown = (e: ReactPointerEvent<HTMLElement>, t: Task) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    start.current = { id: t.id, x: e.clientX, y: e.clientY, rect, pointer: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s || s.pointer !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!drag && Math.hypot(dx, dy) < 8) return;
    const t = target(e.clientX, e.clientY, s.id);
    setDrag({ id: s.id, x: s.rect.left, y: s.rect.top, dx, dy, w: s.rect.width, ...t });
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>) => {
    const s = start.current;
    start.current = null;
    if (!s || !drag) {
      setDrag(null);
      return;
    }
    const t = target(e.clientX, e.clientY, s.id);
    setDrag(null);
    if (t.over) onChange(moveTask(p, s.id, t.over, t.before));
  };

  useEffect(() => {
    if (!drag) return;
    const el = board.current;
    // Keep the page from scrolling under a dragged card.
    const stop = (e: TouchEvent) => e.preventDefault();
    el?.addEventListener('touchmove', stop, { passive: false });
    return () => el?.removeEventListener('touchmove', stop);
  }, [drag]);

  return (
    <div className="ws-board" ref={board} data-testid="ws-board">
      {TASK_COLUMNS.map((col, ci) => {
        const tasks = p.tasks.filter((t) => t.status === col.id);
        return (
          <div key={col.id} className={`ws-column ${drag?.over === col.id ? 'over' : ''}`} data-column={col.id} data-testid={`ws-column-${col.id}`}>
            <h4>
              {col.name} <span>{tasks.length}</span>
            </h4>
            {tasks.map((t) => {
              const dragging = drag?.id === t.id;
              return (
                <div
                  key={t.id}
                  className={`ws-task ${dragging ? 'dragging' : ''} ${drag?.before === t.id ? 'drop-before' : ''}`}
                  data-task-id={t.id}
                  data-testid="ws-task"
                  onPointerDown={(e) => onDown(e, t)}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={() => {
                    start.current = null;
                    setDrag(null);
                  }}
                  style={dragging && drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(1.5deg)`, width: drag.w } : undefined}
                >
                  <span className="ws-task-title">{t.title}</span>
                  {t.due && <span className="ws-task-due">{t.due}</span>}
                  <span className="ws-task-moves">
                    <button className="icon-btn small" aria-label={`Move ${t.title} left`} disabled={ci === 0} onClick={() => onTask({ ...t, status: TASK_COLUMNS[ci - 1].id })}>
                      ‹
                    </button>
                    <button className="icon-btn small" aria-label={`Move ${t.title} right`} disabled={ci === TASK_COLUMNS.length - 1} onClick={() => onTask({ ...t, status: TASK_COLUMNS[ci + 1].id })} data-testid="ws-task-right">
                      ›
                    </button>
                  </span>
                </div>
              );
            })}
            {!tasks.length && <p className="ws-column-empty">{ci === 0 ? 'Nothing waiting.' : '—'}</p>}
          </div>
        );
      })}
    </div>
  );
}

function nextId(tasks: Task[], id: string, status: TaskStatus | null): string | undefined {
  const col = tasks.filter((t) => t.status === status);
  const i = col.findIndex((t) => t.id === id);
  return col[i + 1]?.id;
}

function TaskList({ tasks, onTask, onDrop }: { tasks: Task[]; onTask: (t: Task) => void; onDrop: (t: Task) => void }) {
  if (!tasks.length) return <p className="ws-empty">No tasks yet.</p>;
  return (
    <ul className="ws-task-list" data-testid="ws-task-list">
      {tasks.map((t) => (
        <li key={t.id} className={t.status === 'done' ? 'done' : ''}>
          <input type="checkbox" checked={t.status === 'done'} onChange={(e) => onTask({ ...t, status: e.target.checked ? 'done' : 'todo' })} aria-label={`${t.title} done`} data-testid="ws-task-check" />
          <input className="field slim" value={t.title} onChange={(e) => onTask({ ...t, title: e.target.value })} aria-label="Task" />
          <select className="field slim" value={t.status} onChange={(e) => onTask({ ...t, status: e.target.value as TaskStatus })} aria-label="Task status">
            {TASK_COLUMNS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input className="field slim" type="date" value={t.due} onChange={(e) => onTask({ ...t, due: e.target.value })} aria-label="Due" />
          <button className="icon-btn small" aria-label={`Remove ${t.title}`} onClick={() => onDrop(t)}>
            <IconClose />
          </button>
        </li>
      ))}
    </ul>
  );
}
