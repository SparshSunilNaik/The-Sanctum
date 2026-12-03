import { deleteOne, listAll, newId, putOne } from '../data/db';
import { normaliseProject } from '../data/migrations';
import type { Milestone, Project, ProjectStatus, Task, TaskStatus } from '../data/types';

/** Projects at the study desk: tasks on a board, milestones, notes and links. */

export const PROJECT_STATUSES: { id: ProjectStatus; name: string }[] = [
  { id: 'idea', name: 'Idea' },
  { id: 'active', name: 'Active' },
  { id: 'paused', name: 'Paused' },
  { id: 'done', name: 'Done' },
];

export const TASK_COLUMNS: { id: TaskStatus; name: string }[] = [
  { id: 'todo', name: 'To do' },
  { id: 'doing', name: 'Doing' },
  { id: 'done', name: 'Done' },
];

export function newProject(patch: Partial<Project> = {}): Project {
  const now = Date.now();
  return {
    id: newId(),
    name: 'New project',
    description: '',
    status: 'active',
    notes: '',
    repo: '',
    deploy: '',
    tasks: [],
    milestones: [],
    archived: false,
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

export function newTask(title: string, patch: Partial<Task> = {}): Task {
  return { id: newId(), title: title.trim(), status: 'todo', due: '', createdAt: Date.now(), ...patch };
}

export function newMilestone(title: string, due = ''): Milestone {
  return { id: newId(), title: title.trim(), due, done: false };
}

export async function listProjects(): Promise<Project[]> {
  const raw = await listAll('projects');
  return raw
    .map(normaliseProject)
    .filter((p): p is Project => !!p)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveProject(p: Project): Promise<void> {
  return putOne('projects', { ...p, updatedAt: Date.now() });
}

export const deleteProject = (id: string) => deleteOne('projects', id);

/** Done tasks over all tasks; null when there are none. */
export function progress(p: Project): number | null {
  if (!p.tasks.length) return null;
  return p.tasks.filter((t) => t.status === 'done').length / p.tasks.length;
}

export interface ProjectFilter {
  query: string;
  showArchived: boolean;
  status: ProjectStatus | 'all';
}

export const ALL_PROJECTS: ProjectFilter = { query: '', showArchived: false, status: 'all' };

export function filterProjects(list: Project[], f: ProjectFilter): Project[] {
  const q = f.query.trim().toLowerCase();
  return list.filter((p) => {
    if (p.archived !== f.showArchived) return false;
    if (f.status !== 'all' && p.status !== f.status) return false;
    if (!q) return true;
    const hay = [p.name, p.description, p.notes, p.repo, ...p.tasks.map((t) => t.title), ...p.milestones.map((m) => m.title)].join('\n').toLowerCase();
    return hay.includes(q);
  });
}

/** Move a task to a column, placed before another task (or at the end). */
export function moveTask(p: Project, taskId: string, status: TaskStatus, beforeId?: string): Project {
  const task = p.tasks.find((t) => t.id === taskId);
  if (!task) return p;
  const rest = p.tasks.filter((t) => t.id !== taskId);
  const moved = { ...task, status };
  const at = beforeId ? rest.findIndex((t) => t.id === beforeId) : -1;
  if (at < 0) rest.push(moved);
  else rest.splice(at, 0, moved);
  return { ...p, tasks: rest };
}

/**
 * A GitHub address from what was typed: a full URL, or just "owner/repo".
 * Returns '' for anything that is not plainly a GitHub repository.
 */
export function githubUrl(input: string): string {
  const s = input.trim();
  if (!s) return '';
  const short = /^([\w.-]+)\/([\w.-]+?)(\.git)?$/.exec(s);
  if (short) return `https://github.com/${short[1]}/${short[2]}`;
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    if (u.hostname !== 'github.com' && u.hostname !== 'www.github.com') return '';
    const [owner, repo] = u.pathname.split('/').filter(Boolean);
    if (!owner || !repo) return '';
    return `https://github.com/${owner}/${repo.replace(/\.git$/, '')}`;
  } catch {
    return '';
  }
}

/** A safe link for an address typed by hand: http(s) only, scheme added. */
export function safeUrl(input: string): string {
  const s = input.trim();
  if (!s) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}
