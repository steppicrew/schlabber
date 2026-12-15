import { useEffect, useState, type JSX } from 'react';
import * as health from '../health.ts';
import { date, t, time } from '../i18n/index.ts';
import { toast } from '../ui.ts';

/** "14:05" today, else "12. Dez., 14:05". */
function when(ms: number): string {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString() ? time(d) : `${date(d, { day: 'numeric', month: 'short' })}, ${time(d)}`;
}

/** Settings card (Android app only): the switch for writing hydration to Health Connect and its state. */
export function HealthCard(): JSX.Element {
  const h = health.useHealth();
  const [asking, setAsking] = useState(false);
  useEffect(() => { void health.refresh(); }, []);

  const toggle = async (on: boolean): Promise<void> => {
    if (!on) { health.disable(); toast(t('health.offDone')); return; }
    setAsking(true);
    try {
      if (await health.enable()) toast(t('health.onDone'));
    } catch { toast(t('common.failed')); } finally { setAsking(false); }
  };

  const active = h.on && h.granted;
  let state: string;
  let action: JSX.Element | null = null;
  if (h.sdk === 'missing' || h.sdk === 'update') {
    state = t(h.sdk === 'missing' ? 'health.missing' : 'health.update');
    action = <button className="btn soft small" onClick={() => void health.openStore()}>{t(h.sdk === 'missing' ? 'health.install' : 'health.doUpdate')}</button>;
  } else if (h.error === 'permission' || (h.on && h.sdk === 'available' && !h.granted)) {
    state = t('health.denied');
    action = <button className="btn soft small" onClick={() => void health.openSettings()}>{t('health.openHc')}</button>;
  } else if (active) {
    state = h.error === 'failed' ? t('health.failed')
      : h.pending ? t('health.pending', { n: h.pending })
        : h.last ? t('health.synced', { when: when(h.last) }) : t('health.on');
  } else state = t('health.off');

  return (
    <>
      <label className="set-row"><span className="grow"><span className="t">{t('health.switch')}</span><span className="s">{state}</span></span>
        <input type="checkbox" className="toggle" checked={active} disabled={asking || h.sdk === 'missing' || h.sdk === 'update'}
          onChange={(e) => void toggle(e.target.checked)} /></label>
      <p className="lead">{t('health.about')}</p>
      {action && <div className="btns">{action}</div>}
      {active && <div className="btns"><button className="btn ghost small" onClick={() => void health.openSettings()}>{t('health.openHc')}</button></div>}
    </>
  );
}
