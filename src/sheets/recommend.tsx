// Recommending Schlabber to a friend: a QR code to scan across the table, or the link to send.
// Google Play leads (the install a friend keeps); the website covers everyone else, iPhones too.
import { useState, type JSX } from 'react';
import clsx from 'clsx';
import { CONFIG } from '../generated/config.ts';
import { t } from '../i18n/index.ts';
import { openSheet, toast } from '../ui.ts';
import { SheetHead, shareMessage } from './common.tsx';

type Target = 'play' | 'website';

export function openRecommend(): void {
  openSheet(<RecommendSheet />);
}

/** The message that goes with a link: the invitation, then Google Play and the website. */
export const recommendText = (): string => `${t('recommend.message')}\n${CONFIG.play}\n${CONFIG.website}`;

function RecommendSheet(): JSX.Element {
  const [target, setTarget] = useState<Target>('play');
  const url = target === 'play' ? CONFIG.play : CONFIG.website;
  const code = target === 'play' ? CONFIG.qrPlay : CONFIG.qrWebsite;
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(url); toast(t('recommend.copied')); }
    catch { toast(t('common.failed')); }
  };
  const share = async (): Promise<void> => {
    if (!(await shareMessage(`${t('recommend.message')}\n${url}`, t('recommend.title')))) await copy();
  };
  return (
    <>
      <SheetHead title={t('recommend.title')} sub={t('recommend.hint')} />
      <div className="seg" role="group" aria-label={t('recommend.title')}>
        <button className={clsx(target === 'play' && 'on')} aria-pressed={target === 'play'} onClick={() => setTarget('play')}>{t('recommend.play')}</button>
        <button className={clsx(target === 'website' && 'on')} aria-pressed={target === 'website'} onClick={() => setTarget('website')}>{t('recommend.website')}</button>
      </div>
      <div className="qr">
        <svg viewBox={code.viewBox} role="img" aria-label={t(target === 'play' ? 'recommend.qrPlay' : 'recommend.qrWebsite')}><path d={code.path} /></svg>
      </div>
      <p className="qr-url">{url.replace(/^https:\/\//, '')}</p>
      <div className="btns">
        <button className="btn" onClick={() => void share()}>{t('recommend.share')}</button>
        <button className="btn soft" onClick={() => void copy()}>{t('recommend.copy')}</button>
      </div>
    </>
  );
}
