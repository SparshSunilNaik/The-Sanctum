import { useCallback, useEffect, useRef, useState } from 'react';
import { BackupError, backupFileName, createBackup, downloadBackup, downloadFile, parseBackup, restoreBackup, type Backup } from '../../data/backup';
import { isLocked, LockError, lockText, MIN_PASSPHRASE, unlockText } from '../../data/lockbox';
import { FEATURE_EXPORTS, formatBytes, storageSummary, type StorageSummary } from '../../data/exports';
import { useSession } from '../../state/session';
import { IconDownload } from '../icons';

/** What a backup holds, in a sentence. */
function describe(b: Backup): string {
  const parts = [
    [b.canvases.length, 'canvas', 'canvases'],
    [b.journal.length, 'journal entry', 'journal entries'],
    [b.memories.length, 'memory', 'memories'],
    [b.projects.length, 'project', 'projects'],
    [b.applications.length, 'application', 'applications'],
    [b.workspace.length, 'note or link', 'notes and links'],
    [b.books.length, 'book', 'books'],
  ] as const;
  const said = parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return said.length ? said.join(', ') : 'nothing yet';
}

type Restore =
  | { step: 'locked'; name: string; value: unknown; error?: string; busy?: boolean }
  | { step: 'confirm'; name: string; backup: Backup; safety: boolean; busy?: boolean };

/** Settings › Your data: storage, backups (optionally locked), restore and exports. */
export function DataSection() {
  const notify = useSession((s) => s.notify);
  const [summary, setSummary] = useState<StorageSummary | null>(null);
  const [lock, setLock] = useState(false);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<Restore | null>(null);
  const [unlockPass, setUnlockPass] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    storageSummary()
      .then(setSummary)
      .catch(() => undefined);
  }, []);
  useEffect(refresh, [refresh]);

  const exportBackup = async () => {
    if (lock && (pass.length < MIN_PASSPHRASE || pass !== again)) return;
    setBusy(true);
    try {
      if (lock) {
        const locked = await lockText(JSON.stringify(await createBackup()), pass);
        downloadFile(backupFileName(new Date(), true), JSON.stringify(locked), 'application/json');
        setPass('');
        setAgain('');
        notify('Locked backup saved. Keep the passphrase somewhere safe: it cannot be recovered.');
      } else {
        await downloadBackup();
        notify('Backup saved.');
      }
    } catch (err) {
      notify(err instanceof LockError ? err.message : 'Could not create a backup.');
    } finally {
      setBusy(false);
    }
  };

  const pick = async (f: File) => {
    let value: unknown;
    try {
      value = JSON.parse(await f.text());
    } catch {
      notify('That file is not a Sanctum backup.');
      return;
    }
    if (isLocked(value)) {
      setUnlockPass('');
      setRestore({ step: 'locked', name: f.name, value });
      return;
    }
    try {
      setRestore({ step: 'confirm', name: f.name, backup: parseBackup(value), safety: true });
    } catch (err) {
      notify(err instanceof BackupError ? err.message : 'That file could not be read.');
    }
  };

  const unlock = async () => {
    if (restore?.step !== 'locked') return;
    setRestore({ ...restore, busy: true, error: undefined });
    try {
      const backup = parseBackup(JSON.parse(await unlockText(restore.value, unlockPass)));
      setUnlockPass('');
      setRestore({ step: 'confirm', name: restore.name, backup, safety: true });
    } catch (err) {
      setRestore({ ...restore, busy: false, error: err instanceof LockError || err instanceof BackupError ? err.message : 'That file could not be read.' });
    }
  };

  const apply = async () => {
    if (restore?.step !== 'confirm') return;
    setRestore({ ...restore, busy: true });
    try {
      // A copy of what is here now, in case the backup was the wrong one.
      if (restore.safety) await downloadBackup();
      await restoreBackup(restore.backup);
      notify('Restored. Reloading…');
      setTimeout(() => location.reload(), 900);
    } catch {
      setRestore({ ...restore, busy: false });
      notify('The restore did not finish. Nothing was changed.');
    }
  };

  const s = summary;
  const share = s?.used !== undefined && s.quota ? s.used / s.quota : null;
  const lockReady = !lock || (pass.length >= MIN_PASSPHRASE && pass === again);

  return (
    <div className="section data-section" data-testid="data-section">
      <h3>Your data</h3>
      <p className="muted-note">
        Everything you make here stays on this device. Nothing is uploaded, and the public site holds none of it. Browsers can clear what a site keeps,
        so keep a backup somewhere you trust.
      </p>

      <div className="storage-meter" data-testid="storage-meter">
        <div className="storage-bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(1, (share ?? 0) * 100))}%` }} className={share !== null && share > 0.8 ? 'full' : ''} />
        </div>
        <p className="muted-note">
          Using {formatBytes(s?.used)}
          {s?.quota ? ` of about ${formatBytes(s.quota)}` : ''}
          {s && s.pictures > 0 ? ` · pictures ${formatBytes(s.pictures)}` : ''}
          {s?.persisted ? ' · protected from automatic clearing' : ''}.
        </p>
        {share !== null && share > 0.8 && <p className="muted-note warn">Space is getting short. Export a backup, then remove things you no longer need.</p>}
        {s && (
          <p className="muted-note" data-testid="storage-counts">
            {(
              [
                [s.counts.canvases, 'canvas', 'canvases'],
                [s.counts.journal, 'journal entry', 'journal entries'],
                [s.counts.memories, 'memory', 'memories'],
                [s.counts.projects, 'project', 'projects'],
                [s.counts.applications, 'application', 'applications'],
                [s.counts.notes, 'note or link', 'notes and links'],
              ] as const
            )
              .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
              .join(' · ')}
          </p>
        )}
        <p className="muted-note">
          {s?.installed
            ? 'Running from the Home Screen. On iPad its storage is separate from Safari’s, so things made in one do not appear in the other.'
            : 'Running in a browser tab. On iPad, Safari and the Home Screen app keep separate storage: choose one, and move between them with a backup.'}
        </p>
        {s && !s.persisted && navigator.storage?.persist && (
          <button
            className="pill slim"
            onClick={async () => {
              const ok = await navigator.storage.persist().catch(() => false);
              refresh();
              notify(ok ? 'Storage protected from automatic clearing.' : 'The browser declined for now; keep backups.');
            }}
          >
            Protect storage
          </button>
        )}
      </div>

      <div className="backup-box">
        <div className="row">
          <label htmlFor="backup-lock">Lock the backup with a passphrase</label>
          <button id="backup-lock" className="pill" aria-pressed={lock} onClick={() => setLock(!lock)} data-testid="backup-lock">
            {lock ? 'On' : 'Off'}
          </button>
        </div>
        {lock && (
          <div className="backup-pass">
            <input
              className="field"
              type="password"
              autoComplete="new-password"
              placeholder={`Passphrase (${MIN_PASSPHRASE}+ characters)`}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              data-testid="backup-passphrase"
            />
            <input className="field" type="password" autoComplete="new-password" placeholder="The same again" value={again} onChange={(e) => setAgain(e.target.value)} data-testid="backup-passphrase-again" />
            <p className="muted-note">
              {pass && pass.length < MIN_PASSPHRASE
                ? `A little longer, please.`
                : again && pass !== again
                  ? 'The two do not match yet.'
                  : 'Without the passphrase the file cannot be opened by anyone, including you. There is no reset.'}
            </p>
          </div>
        )}
        <div className="actions">
          <button className="pill primary" data-testid="export-backup" disabled={busy || !lockReady} onClick={() => void exportBackup()}>
            <IconDownload style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 6 }} />
            {busy ? 'Preparing…' : lock ? 'Export locked backup' : 'Export backup'}
          </button>
          <button className="pill" onClick={() => fileRef.current?.click()} data-testid="restore-start">
            Restore…
          </button>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        data-testid="import-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void pick(f);
        }}
      />

      {restore?.step === 'locked' && (
        <div className="restore-box" role="alertdialog" aria-label="Unlock backup">
          <div className="title">“{restore.name}” is locked.</div>
          <input
            className="field"
            type="password"
            autoComplete="off"
            placeholder="Its passphrase"
            value={unlockPass}
            onChange={(e) => setUnlockPass(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void unlock()}
            data-testid="restore-passphrase"
          />
          {restore.error && (
            <p className="muted-note warn" role="alert">
              {restore.error}
            </p>
          )}
          <div className="actions">
            <button className="pill" onClick={() => setRestore(null)}>
              Cancel
            </button>
            <button className="pill primary" disabled={!unlockPass || restore.busy} onClick={() => void unlock()} data-testid="restore-unlock">
              {restore.busy ? 'Opening…' : 'Open'}
            </button>
          </div>
        </div>
      )}

      {restore?.step === 'confirm' && (
        <div className="restore-box" role="alertdialog" aria-label="Confirm restore">
          <div className="title">Replace everything here with “{restore.name}”?</div>
          <p className="muted-note" data-testid="restore-summary">
            {restore.backup.exportedAt ? `Made ${new Date(restore.backup.exportedAt).toLocaleString()}. ` : ''}It holds {describe(restore.backup)}. What is on this device now will be
            replaced.
          </p>
          <label className="check-row">
            <input type="checkbox" checked={restore.safety} onChange={(e) => setRestore({ ...restore, safety: e.target.checked })} data-testid="restore-safety" />
            Save a backup of what is here first
          </label>
          <div className="actions">
            <button className="pill" onClick={() => setRestore(null)} data-testid="restore-cancel">
              Cancel
            </button>
            <button className="pill danger" disabled={restore.busy} onClick={() => void apply()} data-testid="restore-confirm">
              {restore.busy ? 'Restoring…' : 'Replace and restore'}
            </button>
          </div>
        </div>
      )}

      <div className="feature-exports">
        <h4>Export one thing</h4>
        {FEATURE_EXPORTS.map((f) => (
          <div key={f.id} className="item">
            <div className="grow">
              <div className="title">{f.name}</div>
              <div className="meta">{f.detail}</div>
            </div>
            <button
              className="pill slim"
              data-testid={`feature-export-${f.id}`}
              onClick={() =>
                void f
                  .run()
                  .then((n) => notify(n ? 'Exported.' : 'Nothing to export yet.'))
                  .catch(() => notify('That export did not work just now.'))
              }
            >
              Export
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
