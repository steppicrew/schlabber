// Sharing an achievement as a picture (see lib/shareCard.ts): today's goal, or a new animal.
import { animalById } from '../data.ts';
import { CONFIG } from '../generated/config.ts';
import * as st from '../store.ts';
import { num, t } from '../i18n/index.ts';
import { renderCard, type Card } from '../lib/shareCard.ts';
import { liters } from '../lib/format.ts';
import { toast } from '../ui.ts';
import { shareFile } from './common.tsx';
import { recommendText } from './recommend.tsx';

async function share(card: Card): Promise<void> {
  try {
    const png = await renderCard({ ...card, qr: { ...CONFIG.qrWebsite, url: CONFIG.website } });
    await shareFile(png, `schlabber-${st.today()}.png`, t('share.button'), '', t('share.downloaded'), recommendText());
  } catch { toast(t('common.failed')); }
}

/** Today's goal: the active animal full, the amount, the share of the goal and the streak. */
export function shareGoal(): Promise<void> {
  const td = st.today();
  const n = st.currentStreak();
  const total = st.totalOn(td);
  const goal = st.goalOn(td);
  return share({
    animal: animalById(st.state().animals.active),
    frac: 1,
    title: t('share.goalTitle'),
    lines: [
      t('share.goalAmount', { ml: num(Math.round(total)) }),
      `${t('common.hydration')} · ${Math.round((total / goal) * 100)} % ${t('common.of')} ${liters(goal)}`,
      ...(n > 1 ? [t('share.streak', { n, days: t('common.days', { n }) })] : []),
    ],
    footer: t('share.footer'),
  });
}

/** A new animal from the gift. */
export function shareAnimal(id: string): Promise<void> {
  const a = animalById(id);
  return share({ animal: a, frac: 0.7, title: t('share.animalTitle', { name: a.name }), lines: [a.desc], footer: t('share.footer') });
}
