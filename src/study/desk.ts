import { deleteOne, listAll, newId, putOne } from '../data/db';
import { normaliseWorkspaceItem } from '../data/migrations';
import type { Application, Project, WorkspaceItem } from '../data/types';
import { STATUS_NAMES } from './jobs';

/** Quick notes and links on the desk, and what is coming up. */

export function newDeskItem(kind: WorkspaceItem['kind'], patch: Partial<WorkspaceItem> = {}): WorkspaceItem {
  const now = Date.now();
  return { id: newId(), kind, title: '', body: '', url: '', pinned: false, createdAt: now, updatedAt: now, ...patch };
}

export async function listDeskItems(): Promise<WorkspaceItem[]> {
  const raw = await listAll('workspace');
  return raw
    .map(normaliseWorkspaceItem)
    .filter((w): w is WorkspaceItem => !!w)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export function saveDeskItem(w: WorkspaceItem): Promise<void> {
  return putOne('workspace', { ...w, updatedAt: Date.now() });
}

export const deleteDeskItem = (id: string) => deleteOne('workspace', id);

/** Today's date as YYYY-MM-DD, in local time. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export interface Upcoming {
  /** YYYY-MM-DD, or YYYY-MM-DDTHH:MM for interviews. */
  when: string;
  kind: 'task' | 'milestone' | 'interview' | 'follow-up';
  title: string;
  detail: string;
  /** What to open: a project or an application. */
  ref: { type: 'project' | 'application'; id: string };
  overdue: boolean;
}

/**
 * Dated things in the next `days` days (and anything overdue that is not
 * finished), soonest first. Only what the owner entered; nothing invented.
 */
export function upcoming(projects: Project[], applications: Application[], days = 14, now = new Date()): Upcoming[] {
  const start = today(now);
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + days);
  const end = today(endDate);
  const out: Upcoming[] = [];
  const within = (d: string) => d.slice(0, 10) <= end;
  const late = (d: string) => d.slice(0, 10) < start;

  for (const p of projects) {
    if (p.archived) continue;
    for (const t of p.tasks) {
      if (!t.due || t.status === 'done' || !within(t.due)) continue;
      out.push({ when: t.due, kind: 'task', title: t.title || 'Untitled task', detail: p.name, ref: { type: 'project', id: p.id }, overdue: late(t.due) });
    }
    for (const m of p.milestones) {
      if (!m.due || m.done || !within(m.due)) continue;
      out.push({ when: m.due, kind: 'milestone', title: m.title || 'Milestone', detail: p.name, ref: { type: 'project', id: p.id }, overdue: late(m.due) });
    }
  }
  for (const a of applications) {
    const who = [a.role, a.company].filter(Boolean).join(' · ');
    if (a.status === 'rejected' || a.status === 'withdrawn') continue;
    for (const i of a.interviews) {
      // Past interviews are history, not overdue.
      if (!i.at || late(i.at) || !within(i.at)) continue;
      out.push({ when: i.at, kind: 'interview', title: i.note || 'Interview', detail: who, ref: { type: 'application', id: a.id }, overdue: false });
    }
    if (a.followUp && within(a.followUp)) {
      out.push({ when: a.followUp, kind: 'follow-up', title: 'Follow up', detail: `${who} · ${STATUS_NAMES[a.status]}`, ref: { type: 'application', id: a.id }, overdue: late(a.followUp) });
    }
  }
  return out.sort((a, b) => a.when.localeCompare(b.when));
}

/** "Today", "Tomorrow", a weekday this week, or a short date. */
export function relativeDay(when: string, now = new Date()): string {
  const day = when.slice(0, 10);
  const t = today(now);
  const d = new Date(`${day}T12:00`);
  if (Number.isNaN(d.getTime())) return when;
  const diff = Math.round((d.getTime() - new Date(`${t}T12:00`).getTime()) / 86_400_000);
  const time = when.length > 10 ? ` · ${when.slice(11, 16)}` : '';
  if (diff === 0) return `Today${time}`;
  if (diff === 1) return `Tomorrow${time}`;
  if (diff === -1) return `Yesterday${time}`;
  if (diff > 1 && diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' }) + time;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + time;
}
