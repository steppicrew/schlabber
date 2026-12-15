// Small building blocks shared by the views and sheets.
import { useLayoutEffect, useRef, type JSX, type ReactNode } from 'react';
import { animalSVG, drinkIconBody, levelY, type Animal, type IconSpec } from '../data.ts';
import { locale, t } from '../i18n/index.ts';
import { goBack } from '../ui.ts';
import { BackIcon } from './icons.tsx';

const FALLBACK_ICON: IconSpec = { shape: 'glass', color: '#B0BEC5' };

/** A drink's icon. The markup comes from data.ts: fixed shapes and a validated color, never user text. */
export const DrinkIcon = ({ d }: { d?: IconSpec | null }): JSX.Element => (
  <svg className="dicon" viewBox="0 0 48 56" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drinkIconBody(d || FALLBACK_ICON) }} />
);

/** A view's header; the arrow returns to the view it was opened from, like Android's back button. */
export function TopBar({ title, right }: { title: string; right?: ReactNode }): JSX.Element {
  return (
    <header className="top">
      <button className="icon-btn" onClick={goBack} aria-label={t('common.back')}><BackIcon /></button>
      <h1>{title}</h1>{right ?? <span className="spacer" />}
    </header>
  );
}

let uid = 0;

/** Moves an animal's water to a fill level; without animation it jumps there. */
export function setLevel(svg: SVGSVGElement | null | undefined, frac: number, animate = true): void {
  const g = svg?.querySelector<SVGGElement>('.water');
  if (!g) return;
  const tf = `translate(0px, ${levelY({ top: +g.dataset.top!, bottom: +g.dataset.bottom! }, frac).toFixed(1)}px)`;
  if (!animate) {
    g.style.transition = 'none';
    g.style.transform = tf;
    g.getBoundingClientRect();
    g.style.transition = '';
  } else g.style.transform = tf;
}

interface AnimalProps {
  animal: Animal;
  frac: number;
  happy?: boolean;
  bubbles?: boolean;
  /** water level changes rise and fall instead of jumping */
  animate?: boolean;
  /** wait this long before showing a change (the home screen lets a drop fall first) */
  delay?: number;
  as?: 'div' | 'span';
  id?: string;
  className?: string;
  /** receives the drawn <svg> (after each mount) */
  svgRef?: (svg: SVGSVGElement | null) => void;
}

/**
 * An animal filled with water. The SVG is drawn outside React's diffing so its CSS transitions run:
 * redrawn only for another animal, the face swapped when happy changes, the water moved otherwise.
 */
export function AnimalView({ animal, frac, happy = false, bubbles = true, animate = false, delay = 0, as: Tag = 'div', id, className, svgRef }: AnimalProps): JSX.Element {
  const host = useRef<HTMLElement>(null);
  const shown = useRef<{ id: string; happy: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    if (shown.current?.id !== animal.id) {
      el.innerHTML = animalSVG(animal, frac, ++uid, { happy, bubbles });
      const svg = el.querySelector('svg');
      setLevel(svg, frac, false);
      shown.current = { id: animal.id, happy };
      svgRef?.(svg);
      return;
    }
    const apply = (): void => {
      const svg = el.querySelector('svg');
      if (!svg || !shown.current) return;
      if (shown.current.happy !== happy) {
        const face = svg.querySelector('.face');
        if (face) face.innerHTML = animal.face(happy);
        shown.current.happy = happy;
      }
      setLevel(svg, frac, animate);
    };
    if (!delay) { apply(); return; }
    const timer = setTimeout(apply, delay);
    return () => clearTimeout(timer);
  }, [animal, frac, happy, bubbles, animate, delay, svgRef]);

  return <Tag ref={host as never} id={id} className={className} />;
}

/** Month of birth, optional: 0 = not given. Month names come from the active language. */
export function MonthSelect({ value, onChange }: { value: number; onChange: (month: number) => void }): JSX.Element {
  const name = new Intl.DateTimeFormat(locale(), { month: 'long' });
  return (
    <label className="month-select"><span>{t('profile.bornMonth')}</span>
      <select className="input" value={value} onChange={(e) => onChange(+e.target.value)}>
        <option value={0}>{t('profile.bornMonthNone')}</option>
        {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{name.format(new Date(2000, i, 15))}</option>)}
      </select></label>
  );
}
