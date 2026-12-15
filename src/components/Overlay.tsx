// The bottom sheet and the toast, rendered once at the root into <body> (beside #app, as fixed layers).
import { useEffect, useRef, useState, type JSX } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { closeSheet, useUi } from '../ui.ts';

export function SheetHost(): JSX.Element | null {
  const sheet = useUi((s) => s.sheet);
  const ref = useRef<HTMLDivElement>(null);
  const [shownId, setShownId] = useState(0);
  const sheetId = sheet?.id ?? 0;

  // Slide in two frames after mounting, so the start position is painted first.
  useEffect(() => {
    if (!sheetId) return;
    let raf = requestAnimationFrame(() => { raf = requestAnimationFrame(() => setShownId(sheetId)); });
    return () => cancelAnimationFrame(raf);
  }, [sheetId]);

  // Drag down to close.
  useEffect(() => {
    const el = ref.current;
    if (!el || !sheetId) return;
    let y0: number | null = null, dy = 0;
    const start = (e: TouchEvent): void => {
      const target = e.target as Element;
      if (el.scrollTop > 0 || target.closest('input, textarea, select, .quick, input[type=range]')) { y0 = null; return; }
      y0 = e.touches[0]!.clientY; dy = 0; el.style.transition = 'none';
    };
    const move = (e: TouchEvent): void => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0]!.clientY - y0);
      el.style.transform = `translateY(${dy}px)`;
    };
    const end = (): void => {
      if (y0 == null) return;
      el.style.transition = ''; el.style.transform = '';
      if (dy > 110) closeSheet();
      y0 = null;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
    };
  }, [sheetId]);

  if (!sheet) return null;
  return createPortal(
    // A new sheet is a new element, so it slides in from the bottom instead of dipping.
    <div key={sheet.id} className={clsx('sheet-wrap', shownId === sheet.id && !sheet.closing && 'open')}>
      <div className="scrim" onClick={() => closeSheet()} />
      <div className="sheet" role="dialog" aria-modal="true" ref={ref}>
        <div className="grip" />
        <div className="sheet-body">{sheet.content}</div>
      </div>
    </div>,
    document.body,
  );
}

export function ToastHost(): JSX.Element | null {
  const toast = useUi((s) => s.toast);
  const [hiddenId, setHiddenId] = useState(0);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setHiddenId(toast.id), toast.ms);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;   // created with the first toast, then kept
  const action = toast.action;
  return createPortal(
    <div className={clsx('toast', hiddenId !== toast.id && 'show')} role="status">
      <span>{toast.text}</span>
      {action && <button type="button" onClick={() => { setHiddenId(toast.id); action.fn(); }}>{action.label}</button>}
    </div>,
    document.body,
  );
}
