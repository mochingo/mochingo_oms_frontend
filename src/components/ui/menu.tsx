import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { cn } from '@/lib/cn';

interface DropdownProps { button: ReactNode; label: string; className?: string; panel?: string; /** On top of the page instead of inside its box: for lists, which would cut the panel off. */ floating?: boolean; children: ReactNode | ((close: () => void) => ReactNode) }
/** A button with a panel. Closes on outside click, Escape and navigation; the arrow keys move between its entries. */
export const Dropdown = ({ button, label, className, panel, floating, children }: DropdownProps) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const entries = [...list.current!.querySelectorAll<HTMLElement>('a, button')];
      const at = entries.indexOf(document.activeElement as HTMLElement);
      entries.at(e.key === 'ArrowDown' ? (at + 1) % entries.length : Math.max(at, 0) - 1)?.focus();
    };
    document.addEventListener('mousedown', click);
    document.addEventListener('keydown', key);
    // A floating panel does not move with the page.
    const away = (e: Event) => { if (floating && !(e.target instanceof Node && list.current?.contains(e.target))) setOpen(false); };
    window.addEventListener('scroll', away, true);
    window.addEventListener('resize', away);
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key); window.removeEventListener('scroll', away, true); window.removeEventListener('resize', away); };
  }, [open, floating]);
  // The panel hangs from the right edge of its button; on a narrow screen it moves back inside.
  useLayoutEffect(() => {
    const el = list.current;
    if (!open || !el) return;
    if (floating) {
      const at = box.current!.getBoundingClientRect();
      const below = window.innerHeight - at.bottom - 16, above = at.top - 16;
      const up = el.offsetHeight > below && above > below;
      el.style.left = `${Math.max(16, Math.min(at.left, window.innerWidth - el.offsetWidth - 16))}px`;
      el.style.maxHeight = `${up ? above : below}px`;
      if (up) el.style.bottom = `${window.innerHeight - at.top + 6}px`; else el.style.top = `${at.bottom + 6}px`;
      el.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
      return;
    }
    const left = box.current!.getBoundingClientRect().right - el.offsetWidth;
    if (left < 16) el.style.right = `${left - 16}px`;
  }, [open, floating]);
  const content = open && <div ref={list} className={cn('rise z-30 w-76 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-paper shadow-pop', floating ? 'fixed overflow-y-auto' : 'absolute top-full right-0 mt-2 overflow-hidden', panel)}>{typeof children === 'function' ? children(() => { setOpen(false); if (floating) box.current?.querySelector('button')?.focus({ preventScroll: true }); }) : children}</div>;
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} className={className ?? 'flex h-10 items-center gap-2 rounded-full px-2 transition-colors hover:bg-ink/6'}>{button}</button>
      {floating ? content && createPortal(content, document.body) : content}
    </div>
  );
};
export const menuItem = 'flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-cream focus-visible:bg-cream focus-visible:outline-none';
