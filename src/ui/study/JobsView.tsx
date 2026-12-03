import { useMemo, useRef, useState } from 'react';
import { APPLICATION_STATUSES, type Application, type ApplicationStatus, type WorkArrangement } from '../../data/types';
import {
  applicationsFromCsv,
  applicationsToCsv,
  ARRANGEMENTS,
  DEFAULT_JOB_FILTER,
  deleteApplication,
  filterApplications,
  newApplication,
  newInterview,
  saveApplication,
  saveApplications,
  STATUS_NAMES,
  statusCounts,
  type JobFilter,
  type JobSort,
} from '../../study/jobs';
import { safeUrl } from '../../study/projects';
import { applicationActions } from '../../study/extensions';
import { downloadFile } from '../../data/backup';
import { today } from '../../study/desk';
import { useSession } from '../../state/session';
import { useAutosave } from './autosave';
import { IconBack, IconClose, IconLink, IconPlus, IconSearch } from '../icons';

interface Props {
  jobs: Application[];
  setJobs: (fn: (list: Application[]) => Application[]) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
}

const SORTS: { id: JobSort; name: string }[] = [
  { id: 'updated', name: 'Recently changed' },
  { id: 'applied', name: 'Date applied' },
  { id: 'followUp', name: 'Follow-up date' },
  { id: 'company', name: 'Company' },
  { id: 'status', name: 'Status' },
];

export function JobsView({ jobs, setJobs, openId, setOpenId }: Props) {
  const [filter, setFilter] = useState<JobFilter>(DEFAULT_JOB_FILTER);
  const { schedule, cancel, flush } = useAutosave(saveApplication);
  const shown = useMemo(() => filterApplications(jobs, filter), [jobs, filter]);
  const counts = useMemo(() => statusCounts(jobs), [jobs]);
  const picker = useRef<HTMLInputElement>(null);
  const notify = useSession((s) => s.notify);
  const open = jobs.find((a) => a.id === openId) ?? null;

  const update = (a: Application) => {
    const next = { ...a, updatedAt: Date.now() };
    setJobs((list) => list.map((x) => (x.id === a.id ? next : x)));
    schedule(next);
  };

  const create = async () => {
    const a = newApplication();
    await saveApplication(a);
    setJobs((list) => [a, ...list]);
    setOpenId(a.id);
  };

  const remove = async (a: Application) => {
    cancel(a.id);
    await deleteApplication(a.id);
    setJobs((list) => list.filter((x) => x.id !== a.id));
    setOpenId(null);
    notify('Application deleted.');
  };

  const exportCsv = () => {
    flush();
    downloadFile(`sanctum-applications-${today()}.csv`, '﻿' + applicationsToCsv(filterApplications(jobs, { ...DEFAULT_JOB_FILTER, sort: 'applied' })), 'text/csv;charset=utf-8');
  };

  const importCsv = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      notify('That file is too large to be a list of applications.');
      return;
    }
    const r = applicationsFromCsv(await file.text(), jobs);
    if (!r.items.length) {
      notify(r.duplicates ? 'Everything in that file is already here.' : 'No applications found. The file needs a Company or Role column.');
      return;
    }
    await saveApplications(r.items);
    setJobs((list) => [...r.items, ...list]);
    const extra = [r.duplicates && `${r.duplicates} already here`, r.skipped && `${r.skipped} empty rows left out`, r.ignored.length && `columns not used: ${r.ignored.join(', ')}`].filter(Boolean).join('; ');
    notify(`Imported ${r.items.length} application${r.items.length === 1 ? '' : 's'}${extra ? ` (${extra})` : ''}.`);
  };

  if (open) return <JobDetail job={open} onChange={update} onBack={() => setOpenId(null)} onDelete={() => void remove(open)} />;

  return (
    <section className="ws-section" aria-label="Applications">
      <div className="ws-toolbar">
        <label className="ws-search">
          <IconSearch />
          <input type="search" placeholder="Search companies, roles, notes" value={filter.query} onChange={(e) => setFilter({ ...filter, query: e.target.value })} data-testid="ws-job-search" />
        </label>
        <select className="field slim" value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as JobSort })} aria-label="Sort by" data-testid="ws-job-sort">
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button className="pill" onClick={() => picker.current?.click()} data-testid="ws-job-import">
          Import CSV
        </button>
        <button className="pill" onClick={exportCsv} disabled={!jobs.length} data-testid="ws-job-export">
          Export CSV
        </button>
        <button className="pill primary" onClick={() => void create()} data-testid="ws-job-new">
          <IconPlus style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 4 }} />
          Add
        </button>
        <input
          ref={picker}
          type="file"
          accept=".csv,text/csv"
          hidden
          data-testid="ws-job-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importCsv(f).catch(() => notify('That file could not be read.'));
          }}
        />
      </div>
      <div className="ws-chips" role="group" aria-label="Status">
        <button className="chip" aria-pressed={filter.status === 'all'} onClick={() => setFilter({ ...filter, status: 'all' })}>
          All <span>{jobs.length}</span>
        </button>
        <button className="chip" aria-pressed={filter.status === 'open'} onClick={() => setFilter({ ...filter, status: 'open' })} data-testid="ws-job-status-open">
          Open
        </button>
        {APPLICATION_STATUSES.map((s) => (
          <button key={s} className="chip" aria-pressed={filter.status === s} onClick={() => setFilter({ ...filter, status: s })} data-testid={`ws-job-status-${s}`}>
            {STATUS_NAMES[s]} <span>{counts[s]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="ws-empty">{jobs.length ? 'Nothing matches.' : 'No applications yet. Add one, or import a CSV from another tracker.'}</p>
      ) : (
        <div className="ws-table" role="table" aria-label="Applications">
          <div className="ws-tr head" role="row">
            <span role="columnheader">Company</span>
            <span role="columnheader">Role</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Applied</span>
            <span role="columnheader">Follow up</span>
          </div>
          {shown.map((a) => (
            <button key={a.id} className="ws-tr" role="row" onClick={() => setOpenId(a.id)} data-testid="ws-job-row">
              <span role="cell">{a.company || '—'}</span>
              <span role="cell">{a.role || '—'}</span>
              <span role="cell">
                <span className={`ws-status j-${a.status}`}>{STATUS_NAMES[a.status]}</span>
              </span>
              <span role="cell">{a.appliedOn || '—'}</span>
              <span role="cell" className={a.followUp && a.followUp < today() && !['rejected', 'withdrawn'].includes(a.status) ? 'late' : ''}>
                {a.followUp || '—'}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function JobDetail({ job: a, onChange, onBack, onDelete }: { job: Application; onChange: (a: Application) => void; onBack: () => void; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const link = safeUrl(a.url);
  const actions = applicationActions(a);
  const text = (key: 'company' | 'role' | 'location' | 'compensation' | 'contact' | 'url', label: string, placeholder = '') => (
    <label className="ws-field">
      <span>{label}</span>
      <input className="field" value={a[key]} placeholder={placeholder} onChange={(e) => onChange({ ...a, [key]: e.target.value })} data-testid={`ws-job-${key}`} />
    </label>
  );
  return (
    <section className="ws-section ws-job" aria-label="Application">
      <div className="ws-detail-head">
        <button className="icon-btn" onClick={onBack} aria-label="All applications" data-testid="ws-job-back">
          <IconBack />
        </button>
        <h3>{[a.role, a.company].filter(Boolean).join(' · ') || 'New application'}</h3>
        <select className="field slim" value={a.status} onChange={(e) => onChange({ ...a, status: e.target.value as ApplicationStatus })} aria-label="Status" data-testid="ws-job-status">
          {APPLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_NAMES[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="ws-job-grid">
        {text('company', 'Company')}
        {text('role', 'Role')}
        <label className="ws-field">
          <span>Applied on</span>
          <input className="field" type="date" value={a.appliedOn} onChange={(e) => onChange({ ...a, appliedOn: e.target.value })} data-testid="ws-job-applied" />
        </label>
        <label className="ws-field">
          <span>Follow up</span>
          <input className="field" type="date" value={a.followUp} onChange={(e) => onChange({ ...a, followUp: e.target.value })} data-testid="ws-job-followup" />
        </label>
        {text('location', 'Location')}
        <label className="ws-field">
          <span>Arrangement</span>
          <select className="field" value={a.arrangement} onChange={(e) => onChange({ ...a, arrangement: e.target.value as WorkArrangement })}>
            {ARRANGEMENTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {text('compensation', 'Compensation')}
        {text('contact', 'Contact', 'Name, email or both')}
        <div className="ws-field wide">
          {text('url', 'Posting', 'https://…')}
          {link && (
            <a className="ws-link" href={link} target="_blank" rel="noopener noreferrer">
              <IconLink /> Open the posting
            </a>
          )}
        </div>
        <div className="ws-field wide">
          <span>Interviews</span>
          <ul className="ws-interviews">
            {a.interviews.map((i) => (
              <li key={i.id}>
                <input
                  className="field slim"
                  type="datetime-local"
                  value={i.at}
                  onChange={(e) => onChange({ ...a, interviews: a.interviews.map((x) => (x.id === i.id ? { ...x, at: e.target.value } : x)) })}
                  aria-label="Interview time"
                  data-testid="ws-interview-at"
                />
                <input
                  className="field slim"
                  value={i.note}
                  placeholder="Who, what kind, how it went"
                  onChange={(e) => onChange({ ...a, interviews: a.interviews.map((x) => (x.id === i.id ? { ...x, note: e.target.value } : x)) })}
                  aria-label="Interview note"
                  data-testid="ws-interview-note"
                />
                <button className="icon-btn small" aria-label="Remove interview" onClick={() => onChange({ ...a, interviews: a.interviews.filter((x) => x.id !== i.id) })}>
                  <IconClose />
                </button>
              </li>
            ))}
          </ul>
          <button className="pill slim" onClick={() => onChange({ ...a, interviews: [...a.interviews, newInterview()], status: a.status === 'applied' || a.status === 'interested' ? 'interviewing' : a.status })} data-testid="ws-interview-add">
            Add an interview
          </button>
        </div>
        <label className="ws-field wide">
          <span>Notes</span>
          <textarea className="field" rows={5} value={a.notes} onChange={(e) => onChange({ ...a, notes: e.target.value })} data-testid="ws-job-notes" />
        </label>
      </div>
      <div className="ws-row wrap">
        {actions.map((x) => (
          <button key={x.id} className="pill slim" onClick={() => void x.run(a).then((msg) => msg && useSession.getState().notify(msg))}>
            {x.label}
          </button>
        ))}
        {confirm ? (
          <>
            <button className="pill slim danger" onClick={onDelete} data-testid="ws-job-confirm-delete">
              Delete for good
            </button>
            <button className="pill slim" onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button className="pill slim" onClick={() => setConfirm(true)} data-testid="ws-job-delete">
            Delete…
          </button>
        )}
      </div>
    </section>
  );
}
