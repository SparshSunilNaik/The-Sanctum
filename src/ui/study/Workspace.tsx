import { useEffect, useRef, useState } from 'react';
import type { Application, Project, WorkspaceItem } from '../../data/types';
import { closeInteraction } from '../../controls/navigation';
import { listProjects } from '../../study/projects';
import { listApplications } from '../../study/jobs';
import { deleteDeskItem, listDeskItems, newDeskItem, relativeDay, saveDeskItem, upcoming, type Upcoming } from '../../study/desk';
import { FOCUS_CHOICES, focusLeft, formatLeft, pauseFocus, resumeFocus, startFocus, stopFocus, useFocus } from '../../study/focus';
import { safeUrl } from '../../study/projects';
import { useSession } from '../../state/session';
import { settleAutosaves, useAutosave } from './autosave';
import { ProjectsView } from './ProjectsView';
import { JobsView } from './JobsView';
import { IconClose, IconLink, IconPlus } from '../icons';

type Tab = 'desk' | 'projects' | 'jobs';

const TABS: { id: Tab; name: string }[] = [
  { id: 'desk', name: 'Desk' },
  { id: 'projects', name: 'Projects' },
  { id: 'jobs', name: 'Applications' },
];

/** The study's workstation: projects, applications, notes and a timer. */
export default function Workspace() {
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('sanctum.ws.tab') as Tab) || 'desk');
  const [projects, setProjects] = useState<Project[]>([]);
  const [jobs, setJobs] = useState<Application[]>([]);
  const [desk, setDesk] = useState<WorkspaceItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([listProjects(), listApplications(), listDeskItems()])
      .then(([p, j, d]) => {
        if (!live) return;
        setProjects(p);
        setJobs(j);
        setDesk(d);
        setLoaded(true);
      })
      .catch(() => {
        useSession.getState().notify('The workspace could not be opened just now.');
        setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    sessionStorage.setItem('sanctum.ws.tab', tab);
  }, [tab]);

  // Leave only once the last edits are written.
  const closing = useRef(false);
  const close = async () => {
    if (closing.current) return;
    closing.current = true;
    await settleAutosaves();
    closeInteraction();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) void close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openRef = (u: Upcoming) => {
    if (u.ref.type === 'project') {
      setProjectId(u.ref.id);
      setTab('projects');
    } else {
      setJobId(u.ref.id);
      setTab('jobs');
    }
  };

  return (
    <div className="workspace" role="dialog" aria-label="Workspace" data-testid="workspace" onPointerDown={(e) => e.stopPropagation()}>
      <header className="ws-head glass">
        <h2>Workspace</h2>
        <nav className="ws-tabs" role="tablist" aria-label="Workspace sections">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`ws-tab-${t.id}`}>
              {t.name}
            </button>
          ))}
        </nav>
        <span className="ws-private">On this device only</span>
        <button className="close" onClick={() => void close()} aria-label="Close workspace" data-testid="ws-close">
          <IconClose />
        </button>
      </header>
      <div className="ws-body glass">
        {!loaded ? (
          <p className="ws-empty">Opening…</p>
        ) : tab === 'desk' ? (
          <Desk projects={projects} jobs={jobs} items={desk} setItems={setDesk} onOpen={openRef} />
        ) : tab === 'projects' ? (
          <ProjectsView projects={projects} setProjects={setProjects} openId={projectId} setOpenId={setProjectId} />
        ) : (
          <JobsView jobs={jobs} setJobs={setJobs} openId={jobId} setOpenId={setJobId} />
        )}
      </div>
    </div>
  );
}

function Desk({
  projects,
  jobs,
  items,
  setItems,
  onOpen,
}: {
  projects: Project[];
  jobs: Application[];
  items: WorkspaceItem[];
  setItems: (fn: (l: WorkspaceItem[]) => WorkspaceItem[]) => void;
  onOpen: (u: Upcoming) => void;
}) {
  const soon = upcoming(projects, jobs);
  const notes = items.filter((i) => i.kind === 'note');
  const links = items.filter((i) => i.kind === 'link');
  const { schedule, cancel } = useAutosave(saveDeskItem);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const notify = useSession((s) => s.notify);

  const change = (w: WorkspaceItem) => {
    setItems((l) => l.map((x) => (x.id === w.id ? w : x)));
    schedule(w);
  };
  const add = async (w: WorkspaceItem) => {
    await saveDeskItem(w);
    setItems((l) => [w, ...l]);
  };
  const remove = async (w: WorkspaceItem) => {
    cancel(w.id);
    await deleteDeskItem(w.id);
    setItems((l) => l.filter((x) => x.id !== w.id));
  };
  const addLink = () => {
    const url = safeUrl(linkUrl);
    if (!url) {
      notify('That does not look like a web address.');
      return;
    }
    void add(newDeskItem('link', { title: linkTitle.trim() || new URL(url).hostname, url }));
    setLinkTitle('');
    setLinkUrl('');
  };

  return (
    <div className="ws-desk">
      <section className="ws-card-block" aria-label="Coming up">
        <h3>Coming up</h3>
        {soon.length === 0 ? (
          <p className="ws-empty small">Nothing dated in the next two weeks.</p>
        ) : (
          <ul className="ws-upcoming" data-testid="ws-upcoming">
            {soon.map((u, i) => (
              <li key={`${u.ref.id}-${u.kind}-${i}`}>
                <button onClick={() => onOpen(u)} className={u.overdue ? 'late' : ''} data-testid="ws-upcoming-item">
                  <span className="when">{relativeDay(u.when)}</span>
                  <span className={`kind k-${u.kind}`}>{u.kind === 'follow-up' ? 'Follow up' : u.kind[0].toUpperCase() + u.kind.slice(1)}</span>
                  <span className="what">
                    <strong>{u.title}</strong>
                    {u.detail && <em>{u.detail}</em>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FocusCard />

      <section className="ws-card-block" aria-label="Quick notes">
        <h3>
          Notes
          <button className="icon-btn small" aria-label="New note" onClick={() => void add(newDeskItem('note'))} data-testid="ws-note-add">
            <IconPlus />
          </button>
        </h3>
        {notes.length === 0 && <p className="ws-empty small">A place for loose thoughts.</p>}
        <div className="ws-notes">
          {notes.map((n) => (
            <div key={n.id} className={`ws-note ${n.pinned ? 'pinned' : ''}`}>
              <textarea className="field" rows={4} value={n.body} placeholder="Write anything…" onChange={(e) => change({ ...n, body: e.target.value })} aria-label="Note" data-testid="ws-note" />
              <div className="ws-note-actions">
                <button className="chip" aria-pressed={n.pinned} onClick={() => change({ ...n, pinned: !n.pinned })}>
                  {n.pinned ? 'Pinned' : 'Pin'}
                </button>
                <button className="icon-btn small" aria-label="Delete note" onClick={() => void remove(n)}>
                  <IconClose />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="ws-card-block" aria-label="Links">
        <h3>Links</h3>
        <ul className="ws-links">
          {links.map((l) => (
            <li key={l.id}>
              <a href={safeUrl(l.url) || undefined} target="_blank" rel="noopener noreferrer" data-testid="ws-link">
                <IconLink /> {l.title || l.url}
              </a>
              <button className="icon-btn small" aria-label={`Remove ${l.title}`} onClick={() => void remove(l)}>
                <IconClose />
              </button>
            </li>
          ))}
        </ul>
        <div className="ws-row wrap">
          <input className="field slim" placeholder="Name" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} data-testid="ws-link-title" />
          <input className="field slim" placeholder="Address" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addLink()} data-testid="ws-link-url" />
          <button className="pill slim" onClick={addLink} disabled={!linkUrl.trim()} data-testid="ws-link-add">
            Add link
          </button>
        </div>
      </section>
    </div>
  );
}

function FocusCard() {
  const focus = useFocus();
  const [, tick] = useState(0);
  const left = focusLeft(focus);
  const running = !!focus.endsAt;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  return (
    <section className="ws-card-block ws-focus" aria-label="Focus timer">
      <h3>Focus</h3>
      {left === null ? (
        <>
          <div className="ws-chips" role="group" aria-label="Minutes">
            {FOCUS_CHOICES.map((m) => (
              <button key={m} className="chip" aria-pressed={focus.minutes === m} onClick={() => focus.set({ minutes: m })} data-testid={`ws-focus-${m}`}>
                {m} min
              </button>
            ))}
          </div>
          <button className="pill primary" onClick={() => startFocus()} data-testid="ws-focus-start">
            Begin
          </button>
          <p className="ws-empty small">A soft chime when it ends. Nothing is counted.</p>
        </>
      ) : (
        <>
          <div className="ws-focus-left" data-testid="ws-focus-left" aria-live="off">
            {formatLeft(left)}
          </div>
          <div className="ws-row">
            {running ? (
              <button className="pill" onClick={() => pauseFocus()} data-testid="ws-focus-pause">
                Pause
              </button>
            ) : (
              <button className="pill" onClick={() => resumeFocus()} data-testid="ws-focus-resume">
                Resume
              </button>
            )}
            <button className="pill" onClick={stopFocus} data-testid="ws-focus-stop">
              Stop
            </button>
          </div>
        </>
      )}
    </section>
  );
}
