import { deleteOne, listAll, newId, putMany, putOne } from '../data/db';
import { normaliseApplication } from '../data/migrations';
import { APPLICATION_STATUSES, type Application, type ApplicationStatus, type Interview, type WorkArrangement } from '../data/types';

/**
 * The job tracker: applications the owner enters or imports. Nothing here
 * ever makes up a record; an import keeps only rows that name a company or
 * a role, and says how many it left out.
 */

export const STATUS_NAMES: Record<ApplicationStatus, string> = {
  interested: 'Interested',
  applied: 'Applied',
  interviewing: 'Interviewing',
  offer: 'Offer',
  rejected: 'Not this time',
  withdrawn: 'Withdrawn',
};

export const ARRANGEMENTS: { id: WorkArrangement; name: string }[] = [
  { id: '', name: '—' },
  { id: 'onsite', name: 'On site' },
  { id: 'hybrid', name: 'Hybrid' },
  { id: 'remote', name: 'Remote' },
];

export function newApplication(patch: Partial<Application> = {}): Application {
  const now = Date.now();
  return {
    id: newId(),
    company: '',
    role: '',
    url: '',
    appliedOn: '',
    location: '',
    arrangement: '',
    compensation: '',
    status: 'interested',
    interviews: [],
    followUp: '',
    notes: '',
    contact: '',
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

export function newInterview(at = '', note = ''): Interview {
  return { id: newId(), at, note };
}

export async function listApplications(): Promise<Application[]> {
  const raw = await listAll('applications');
  return raw.map(normaliseApplication).filter((a): a is Application => !!a);
}

export function saveApplication(a: Application): Promise<void> {
  return putOne('applications', { ...a, updatedAt: Date.now() });
}

export const deleteApplication = (id: string) => deleteOne('applications', id);
export const saveApplications = (list: Application[]) => putMany('applications', list);

// Search, filter and sort -----------------------------------------------------------

export type JobSort = 'updated' | 'applied' | 'company' | 'status' | 'followUp';

export interface JobFilter {
  query: string;
  status: ApplicationStatus | 'open' | 'all';
  sort: JobSort;
}

export const DEFAULT_JOB_FILTER: JobFilter = { query: '', status: 'all', sort: 'updated' };

const CLOSED: ApplicationStatus[] = ['rejected', 'withdrawn'];

export function filterApplications(list: Application[], f: JobFilter): Application[] {
  const q = f.query.trim().toLowerCase();
  const out = list.filter((a) => {
    if (f.status === 'open' && CLOSED.includes(a.status)) return false;
    if (f.status !== 'open' && f.status !== 'all' && a.status !== f.status) return false;
    if (!q) return true;
    return [a.company, a.role, a.location, a.notes, a.contact, a.compensation].join('\n').toLowerCase().includes(q);
  });
  const by = (s: string) => s || '￿'; // blanks last
  const order = APPLICATION_STATUSES as readonly string[];
  out.sort((a, b) => {
    switch (f.sort) {
      case 'applied':
        return by(b.appliedOn) === '￿' ? -1 : by(a.appliedOn) === '￿' ? 1 : b.appliedOn.localeCompare(a.appliedOn);
      case 'company':
        return (a.company || a.role).localeCompare(b.company || b.role, undefined, { sensitivity: 'base' });
      case 'status':
        return order.indexOf(a.status) - order.indexOf(b.status) || b.updatedAt - a.updatedAt;
      case 'followUp':
        return by(a.followUp).localeCompare(by(b.followUp));
      default:
        return b.updatedAt - a.updatedAt;
    }
  });
  return out;
}

/** How many in each status, for the filter chips. */
export function statusCounts(list: Application[]): Record<ApplicationStatus, number> {
  const out = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
  for (const a of list) out[a.status]++;
  return out;
}

// CSV --------------------------------------------------------------------------------

export const CSV_COLUMNS = [
  ['company', 'Company'],
  ['role', 'Role'],
  ['status', 'Status'],
  ['appliedOn', 'Applied on'],
  ['location', 'Location'],
  ['arrangement', 'Arrangement'],
  ['compensation', 'Compensation'],
  ['url', 'Link'],
  ['contact', 'Contact'],
  ['followUp', 'Follow up'],
  ['interviews', 'Interviews'],
  ['notes', 'Notes'],
] as const;

type CsvKey = (typeof CSV_COLUMNS)[number][0];

/** Header names other trackers use, mapped to ours. */
const ALIASES: Record<string, CsvKey> = {
  company: 'company',
  employer: 'company',
  organisation: 'company',
  organization: 'company',
  role: 'role',
  position: 'role',
  title: 'role',
  'job title': 'role',
  status: 'status',
  stage: 'status',
  'applied on': 'appliedOn',
  applied: 'appliedOn',
  'date applied': 'appliedOn',
  'application date': 'appliedOn',
  location: 'location',
  city: 'location',
  arrangement: 'arrangement',
  'work arrangement': 'arrangement',
  remote: 'arrangement',
  compensation: 'compensation',
  salary: 'compensation',
  pay: 'compensation',
  link: 'url',
  url: 'url',
  'job link': 'url',
  posting: 'url',
  contact: 'contact',
  recruiter: 'contact',
  'follow up': 'followUp',
  'follow-up': 'followUp',
  followup: 'followUp',
  interviews: 'interviews',
  interview: 'interviews',
  notes: 'notes',
  note: 'notes',
  comments: 'notes',
};

/** Cells a spreadsheet would run as a formula get a leading apostrophe. */
function guardCell(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function unguard(s: string): string {
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}

function csvCell(s: string): string {
  const v = guardCell(s);
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function interviewsToText(list: Interview[]): string {
  return list.map((i) => [i.at, i.note].filter(Boolean).join(' — ')).join('; ');
}

function interviewsFromText(s: string): Interview[] {
  return s
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?)\s*(?:—|-|:)?\s*(.*)$/.exec(part);
      return m ? newInterview(m[1].replace(' ', 'T'), m[2]) : newInterview('', part);
    });
}

export function applicationsToCsv(list: Application[]): string {
  const head = CSV_COLUMNS.map(([, name]) => name).join(',');
  const rows = list.map((a) =>
    CSV_COLUMNS.map(([key]) => {
      if (key === 'interviews') return csvCell(interviewsToText(a.interviews));
      if (key === 'status') return csvCell(STATUS_NAMES[a.status]);
      return csvCell(String(a[key] ?? ''));
    }).join(','),
  );
  return [head, ...rows].join('\r\n') + '\r\n';
}

/** RFC 4180 parsing: quoted cells, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === '') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function statusFrom(s: string): ApplicationStatus {
  const v = s.trim().toLowerCase();
  if (!v) return 'interested';
  for (const st of APPLICATION_STATUSES) if (v === st || v === STATUS_NAMES[st].toLowerCase()) return st;
  if (/interview|screen|onsite|phone/.test(v)) return 'interviewing';
  if (/offer/.test(v)) return 'offer';
  if (/reject|declin|no\b|not this/.test(v)) return 'rejected';
  if (/withdr/.test(v)) return 'withdrawn';
  if (/appl|sent|submit/.test(v)) return 'applied';
  return 'interested';
}

function arrangementFrom(s: string): WorkArrangement {
  const v = s.trim().toLowerCase();
  if (/hybrid/.test(v)) return 'hybrid';
  if (/remote|wfh|yes/.test(v)) return 'remote';
  if (/on.?site|office/.test(v)) return 'onsite';
  return '';
}

/** Dates as YYYY-MM-DD where they can be read; otherwise left as written. */
function dateFrom(s: string): string {
  const v = s.trim();
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const dmy = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(v);
  if (dmy) {
    // Ambiguous day/month: only accept when one side cannot be a month.
    const [a, b] = [Number(dmy[1]), Number(dmy[2])];
    const [d, m] = a > 12 ? [a, b] : b > 12 ? [b, a] : [0, 0];
    if (d && m) return `${dmy[3]}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const t = Date.parse(v);
  if (!Number.isNaN(t) && /[a-z]/i.test(v)) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return '';
}

export interface CsvImport {
  items: Application[];
  /** Rows with neither a company nor a role. */
  skipped: number;
  /** Rows that match one already tracked (same company, role and date). */
  duplicates: number;
  /** Columns that were not recognised and were left out. */
  ignored: string[];
}

export function applicationsFromCsv(text: string, existing: Application[] = []): CsvImport {
  const rows = parseCsv(text);
  const out: CsvImport = { items: [], skipped: 0, duplicates: 0, ignored: [] };
  if (!rows.length) return out;
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const map = header.map((h) => ALIASES[h] ?? null);
  out.ignored = rows[0].filter((_, i) => !map[i] && rows[0][i].trim()).map((h) => h.trim());
  if (!map.includes('company') && !map.includes('role')) {
    out.skipped = rows.length - 1;
    return out;
  }
  const key = (a: Pick<Application, 'company' | 'role' | 'appliedOn'>) => [a.company, a.role, a.appliedOn].map((s) => s.trim().toLowerCase()).join('|');
  const seen = new Set(existing.map(key));
  for (const r of rows.slice(1)) {
    const v: Partial<Record<CsvKey, string>> = {};
    map.forEach((k, i) => {
      if (k && r[i] !== undefined && v[k] === undefined) v[k] = unguard(r[i].trim());
    });
    if (!v.company && !v.role) {
      out.skipped++;
      continue;
    }
    const a = newApplication({
      company: v.company ?? '',
      role: v.role ?? '',
      status: statusFrom(v.status ?? ''),
      appliedOn: dateFrom(v.appliedOn ?? ''),
      location: v.location ?? '',
      arrangement: arrangementFrom(v.arrangement ?? ''),
      compensation: v.compensation ?? '',
      url: v.url ?? '',
      contact: v.contact ?? '',
      followUp: dateFrom(v.followUp ?? ''),
      interviews: interviewsFromText(v.interviews ?? ''),
      notes: v.notes ?? '',
    });
    const k = key(a);
    if (seen.has(k)) {
      out.duplicates++;
      continue;
    }
    seen.add(k);
    out.items.push(a);
  }
  return out;
}
