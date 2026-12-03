import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, resetDbConnection } from '../../src/data/db';
import { filterProjects, ALL_PROJECTS, githubUrl, listProjects, moveTask, newMilestone, newProject, newTask, progress, safeUrl, saveProject } from '../../src/study/projects';
import { applicationsFromCsv, applicationsToCsv, DEFAULT_JOB_FILTER, filterApplications, newApplication, newInterview, parseCsv } from '../../src/study/jobs';
import { relativeDay, today, upcoming } from '../../src/study/desk';
import { focusLeft, formatLeft, pauseFocus, resumeFocus, startFocus, stopFocus, useFocus } from '../../src/study/focus';
import { projectActions, registerProjectExtension } from '../../src/study/extensions';

describe('projects', () => {
  it('measures progress from tasks', () => {
    const p = newProject({ tasks: [newTask('a', { status: 'done' }), newTask('b'), newTask('c', { status: 'doing' }), newTask('d', { status: 'done' })] });
    expect(progress(p)).toBe(0.5);
    expect(progress(newProject())).toBeNull();
  });

  it('moves a task between columns and before another', () => {
    const [a, b, c] = [newTask('a'), newTask('b'), newTask('c', { status: 'doing' })];
    const p = moveTask(newProject({ tasks: [a, b, c] }), b.id, 'doing', c.id);
    expect(p.tasks.map((t) => t.title)).toEqual(['a', 'b', 'c']);
    expect(p.tasks[1].status).toBe('doing');
    const q = moveTask(p, a.id, 'done');
    expect(q.tasks.map((t) => t.title)).toEqual(['b', 'c', 'a']);
  });

  it('searches names, tasks and milestones, and hides archived ones', () => {
    const list = [
      newProject({ name: 'Telescope mount', tasks: [newTask('Order bearings')] }),
      newProject({ name: 'Portfolio', milestones: [newMilestone('Launch')] }),
      newProject({ name: 'Old thing', archived: true }),
    ];
    expect(filterProjects(list, { ...ALL_PROJECTS, query: 'bearings' }).map((p) => p.name)).toEqual(['Telescope mount']);
    expect(filterProjects(list, { ...ALL_PROJECTS, query: 'launch' }).map((p) => p.name)).toEqual(['Portfolio']);
    expect(filterProjects(list, ALL_PROJECTS)).toHaveLength(2);
    expect(filterProjects(list, { ...ALL_PROJECTS, showArchived: true }).map((p) => p.name)).toEqual(['Old thing']);
  });

  it('reads GitHub repositories and only keeps web links', () => {
    expect(githubUrl('owner/repo')).toBe('https://github.com/owner/repo');
    expect(githubUrl('https://github.com/owner/repo.git')).toBe('https://github.com/owner/repo');
    expect(githubUrl('github.com/owner/repo/tree/main')).toBe('https://github.com/owner/repo');
    expect(githubUrl('https://gitlab.com/owner/repo')).toBe('');
    expect(safeUrl('example.com/a')).toBe('https://example.com/a');
    expect(safeUrl('javascript:alert(1)')).toBe('');
  });

  describe('storage', () => {
    beforeEach(async () => {
      await resetDbConnection();
      await new Promise<void>((r) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = req.onerror = req.onblocked = () => r();
      });
    });

    it('saves and lists projects, newest change first', async () => {
      const a = newProject({ name: 'A' });
      const b = newProject({ name: 'B' });
      await saveProject(a);
      await new Promise((r) => setTimeout(r, 5));
      await saveProject(b);
      expect((await listProjects()).map((p) => p.name)).toEqual(['B', 'A']);
    });
  });
});

describe('job tracker', () => {
  it('filters by open status and searches, sorting by company', () => {
    const list = [
      newApplication({ company: 'Birch', role: 'Engineer', status: 'applied' }),
      newApplication({ company: 'alder', role: 'Designer', status: 'rejected' }),
      newApplication({ company: 'Cedar', role: 'Engineer', status: 'offer', location: 'Pune' }),
    ];
    expect(filterApplications(list, { ...DEFAULT_JOB_FILTER, status: 'open', sort: 'company' }).map((a) => a.company)).toEqual(['Birch', 'Cedar']);
    expect(filterApplications(list, { ...DEFAULT_JOB_FILTER, sort: 'company' }).map((a) => a.company)).toEqual(['alder', 'Birch', 'Cedar']);
    expect(filterApplications(list, { ...DEFAULT_JOB_FILTER, query: 'pune' })).toHaveLength(1);
  });

  it('round-trips through CSV, including quotes, commas and newlines', () => {
    const a = newApplication({
      company: 'Spruce, Ltd',
      role: 'Engineer "II"',
      status: 'interviewing',
      appliedOn: '2026-03-02',
      arrangement: 'hybrid',
      notes: 'Line one\nLine two',
      interviews: [newInterview('2026-03-10T14:00', 'Panel')],
    });
    const back = applicationsFromCsv(applicationsToCsv([a]));
    expect(back.items).toHaveLength(1);
    const b = back.items[0];
    expect([b.company, b.role, b.status, b.appliedOn, b.arrangement, b.notes]).toEqual([a.company, a.role, a.status, a.appliedOn, a.arrangement, a.notes]);
    expect(b.interviews[0]).toMatchObject({ at: '2026-03-10T14:00', note: 'Panel' });
    expect(b.id).not.toBe(a.id);
  });

  it('guards spreadsheet formulas on export and restores them on import', () => {
    const csv = applicationsToCsv([newApplication({ company: '=HYPERLINK("x")', role: 'R' })]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(applicationsFromCsv(csv).items[0].company).toBe('=HYPERLINK("x")');
  });

  it('maps other trackers’ headers, skips empty rows and duplicates, and never invents', () => {
    const csv = ['Employer,Position,Stage,Date Applied,Salary,Mood', 'Oak,Analyst,Phone screen,14/03/2026,—,happy', ',,,,,', ',,Applied,,,', 'Oak,Analyst,Applied,14/03/2026,,'].join('\n');
    const existing = [newApplication({ company: 'Pine', role: 'Lead' })];
    const r = applicationsFromCsv(csv, existing);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ company: 'Oak', role: 'Analyst', status: 'interviewing', appliedOn: '2026-03-14' });
    expect(r.skipped).toBe(1);
    expect(r.duplicates).toBe(1);
    expect(r.ignored).toEqual(['Mood']);
  });

  it('refuses a file with no company or role column', () => {
    const r = applicationsFromCsv('Name,Age\nA,3\n');
    expect(r.items).toEqual([]);
    expect(r.skipped).toBe(1);
  });

  it('parses quoted cells with embedded newlines', () => {
    expect(parseCsv('a,"b\nc",d\r\n1,2,3')).toEqual([
      ['a', 'b\nc', 'd'],
      ['1', '2', '3'],
    ]);
  });
});

describe('coming up', () => {
  const now = new Date('2026-05-10T09:00');
  it('lists dated tasks, milestones, interviews and follow-ups, soonest first', () => {
    const p = newProject({
      name: 'Site',
      tasks: [newTask('Late', { due: '2026-05-08' }), newTask('Soon', { due: '2026-05-11' }), newTask('Done', { due: '2026-05-11', status: 'done' }), newTask('Far', { due: '2026-07-01' })],
      milestones: [newMilestone('Ship', '2026-05-15')],
    });
    const a = newApplication({ company: 'Oak', role: 'Analyst', status: 'interviewing', followUp: '2026-05-12', interviews: [newInterview('2026-05-11T15:00', 'Panel'), newInterview('2026-05-01T10:00', 'Screen')] });
    const list = upcoming([p, newProject({ archived: true, tasks: [newTask('x', { due: '2026-05-11' })] })], [a], 14, now);
    expect(list.map((u) => u.title)).toEqual(['Late', 'Soon', 'Panel', 'Follow up', 'Ship']);
    expect(list[0].overdue).toBe(true);
  });

  it('names days plainly', () => {
    expect(today(now)).toBe('2026-05-10');
    expect(relativeDay('2026-05-10', now)).toBe('Today');
    expect(relativeDay('2026-05-11T15:00', now)).toBe('Tomorrow · 15:00');
  });
});

describe('focus timer', () => {
  it('starts, pauses, resumes and stops', () => {
    startFocus(25, 0);
    expect(focusLeft(useFocus.getState(), 60_000)).toBe(24 * 60_000);
    pauseFocus(60_000);
    expect(focusLeft(useFocus.getState(), 999_999)).toBe(24 * 60_000);
    resumeFocus(100_000);
    expect(useFocus.getState().endsAt).toBe(100_000 + 24 * 60_000);
    expect(formatLeft(24 * 60_000)).toBe('24:00');
    stopFocus();
    expect(focusLeft(useFocus.getState())).toBeNull();
  });
});

describe('extensions', () => {
  it('start empty and register cleanly', () => {
    const p = newProject({ repo: 'owner/repo' });
    expect(projectActions(p)).toEqual([]);
    const off = registerProjectExtension({ id: 'x', label: 'X', appliesTo: (q) => !!q.repo, run: async () => undefined });
    expect(projectActions(p).map((e) => e.id)).toEqual(['x']);
    off();
    expect(projectActions(p)).toEqual([]);
  });
});
