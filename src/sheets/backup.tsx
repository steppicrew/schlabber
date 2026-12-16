// Backups: making one (optionally protected by a password), restoring one, and afterwards offering to
// switch on again what was on on the old phone (reminders, Health Connect, sending to other apps) —
// the permissions themselves can't travel, so switching on asks for them anew.
import { useState, type JSX } from 'react';
import * as st from '../store.ts';
import { date as fmtDate, t } from '../i18n/index.ts';
import * as push from '../push.ts';
import * as health from '../health.ts';
import * as adx from '../adx.ts';
import { isSealed, open as openSealed, seal } from '../lib/crypt.ts';
import { closeSheet, openSheet, toast } from '../ui.ts';
import { SheetHead } from './common.tsx';

/** What is switched on on this phone, written into the backup. */
function phoneState(): st.BackupPhone {
  const p = st.state().settings.push;
  return {
    reminders: p.on ? { from: p.from, to: p.to, every: p.every } : null,
    health: health.useHealth.getState().on,
    send: adx.useAdx.getState().targets.filter((x) => x.state === 'CONNECTED').map((x) => x.packageName),
  };
}

async function backupJson(password: string): Promise<string> {
  const text = st.exportBackup(phoneState());
  return password ? seal(text, password) : text;
}

/** Shares the backup as a file (or downloads it); true when done. */
async function shareFile(text: string): Promise<boolean> {
  const name = t('backup.fileName', { day: st.today() });
  const file = new File([text], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: t('backup.title') });
      toast(t('backup.created'));
      return true;
    }
  } catch (e) { if (e instanceof Error && e.name === 'AbortError') return false; }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(t('backup.downloaded'));
  return true;
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); toast(t('backup.copied')); return true; }
  catch { toast(t('backup.copyFailed')); return false; }
}

export const lastBackupText = (ts: number): string => (ts ? t('settings.lastBackup', { date: fmtDate(new Date(ts)) }) : t('settings.noBackup'));

/* ---------- make a backup */
export const openBackup = (): void => openSheet(<BackupSheet />);

const MIN_PASSWORD = 6;

function BackupSheet(): JSX.Element {
  const [protect, setProtect] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const problem = !protect ? '' : pw.length < MIN_PASSWORD ? t('backup.tooShort', { n: MIN_PASSWORD }) : pw !== pw2 ? t('backup.mismatch') : '';
  const go = async (how: 'file' | 'text'): Promise<void> => {
    if (problem) return;
    setBusy(true);
    try {
      const text = await backupJson(protect ? pw : '');
      if (await (how === 'file' ? shareFile(text) : copyText(text))) closeSheet();
    } finally { setBusy(false); }
  };
  return (
    <>
      <SheetHead title={t('backup.sheetTitle')} sub={t('backup.lead')} />
      <label className="set-row"><span className="grow"><span className="t">{t('backup.protect')}</span><span className="s">{t('backup.protectSub')}</span></span>
        <input type="checkbox" className="toggle" checked={protect} onChange={(e) => setProtect(e.target.checked)} /></label>
      {protect && <>
        <label className="field"><span>{t('backup.password')}</span><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="field"><span>{t('backup.password2')}</span><input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <p className="small-note warn">{t('backup.forget')}</p>
        {problem && (pw || pw2) && <p className="preview">{problem}</p>}
      </>}
      <div className="btns">
        <button className="btn" disabled={busy || !!problem} onClick={() => void go('file')}>{t('settings.backupFile')}</button>
        <button className="btn soft" disabled={busy || !!problem} onClick={() => void go('text')}>{t('settings.backupText')}</button>
      </div>
    </>
  );
}

/* ---------- restore */
export const openRestore = (): void => openSheet(<RestoreSheet />);

function RestoreSheet(): JSX.Element {
  const [text, setText] = useState('');
  const [sealed, setSealed] = useState('');   // a protected backup waiting for its password
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (input: string): void => {
    if (isSealed(input)) { setSealed(input); setMsg(''); return; }
    try {
      const r = st.importBackup(input);
      closeSheet(true);
      toast(r.added ? t('restore.done', { n: r.added }) : t('restore.nothing'));
      if (r.phone && (r.phone.reminders || r.phone.health || r.phone.send.length)) openAgain(r.phone);
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };
  const unlock = async (): Promise<void> => {
    setBusy(true);
    try { run(await openSealed(sealed, pw)); }
    catch (e) { setMsg(e instanceof Error && e.message === 'password' ? t('restore.wrongPassword') : t('errors.invalid')); }
    finally { setBusy(false); }
  };
  if (sealed) {
    return (
      <>
        <SheetHead title={t('restore.title')} sub={t('restore.passwordLead')} />
        <label className="field"><span>{t('backup.password')}</span><input className="input" type="password" autoComplete="current-password" autoFocus value={pw}
          onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void unlock(); }} /></label>
        <div className="btns"><button className="btn" disabled={busy || !pw} onClick={() => void unlock()}>{t('restore.open')}</button></div>
        <p className="preview" hidden={!msg}>{msg}</p>
      </>
    );
  }
  return (
    <>
      <SheetHead title={t('restore.title')} sub={t('restore.lead')} />
      <label className="btn soft">{t('restore.file')}<input type="file" accept="application/json,.json" className="sr" onChange={(e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        if (f.size > st.MAX_IMPORT) { setMsg(t('errors.fileTooBig')); return; }
        void f.text().then(run);
      }} /></label>
      <div className="opt-title">{t('restore.orText')}</div>
      <textarea className="input" placeholder={'{"app":"schlabber", …}'} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="btns"><button className="btn" onClick={() => run(text)}>{t('restore.go')}</button></div>
      <p className="preview" hidden={!msg}>{msg}</p>
    </>
  );
}

/* ---------- after a restore: switch on again what was on */
const openAgain = (phone: st.BackupPhone): void => openSheet(<AgainSheet phone={phone} />);

function AgainSheet({ phone }: { phone: st.BackupPhone }): JSX.Element {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const receivers = adx.useAdx((s) => s.receivers);
  const send = phone.send.map((pkg) => receivers.find((r) => r.packageName === pkg)).filter((r): r is adx.Receiver => !!r);
  const step = async (key: string, fn: () => Promise<boolean>): Promise<void> => {
    setBusy(key);
    try { if (await fn()) setDone((d) => ({ ...d, [key]: true })); }
    catch (e) { toast((e instanceof Error && e.message) || t('common.failed'), null, 6000); }
    setBusy('');
  };
  const row = (key: string, title: string, fn: () => Promise<boolean>): JSX.Element => (
    <div key={key} className="set-row"><span className="grow"><span className="t">{title}</span></span>
      {done[key] ? <span className="val">✓</span>
        : <button className="btn soft small" disabled={!!busy} onClick={() => void step(key, fn)}>{t('again.on')}</button>}</div>
  );
  return (
    <>
      <SheetHead title={t('again.title')} sub={t('again.lead')} />
      {phone.reminders && row('remind', t('again.reminders'), async () => { await push.enable(); return true; })}
      {phone.health && health.supported() && row('health', t('again.health'), () => health.enable())}
      {send.map((r) => row(`send:${r.packageName}`, t('again.send', { app: r.label }), async () => (await adx.connect(r.packageName)).state === 'CONNECTED'))}
      <div className="btns"><button className="btn ghost" onClick={() => closeSheet()}>{t('again.later')}</button></div>
    </>
  );
}
