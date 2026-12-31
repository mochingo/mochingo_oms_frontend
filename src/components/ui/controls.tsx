import { CircleAlert, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'light' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-oat hover:bg-soft',
  secondary: 'border border-edge bg-paper hover:border-ink hover:bg-cream',
  light: 'bg-oat text-ink hover:bg-paper',
  ghost: 'text-muted hover:bg-ink/5 hover:text-ink',
  danger: 'bg-bad text-white hover:bg-bad/90',
};
export const buttonClass = (variant: Variant = 'primary', size: 'md' | 'sm' = 'md', extra?: string) =>
  cn(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
    size === 'md' ? 'h-11 px-4 text-[15px] md:h-10' : 'h-9 px-3 text-sm md:h-8',
    VARIANTS[variant], extra,
  );
interface ButtonProps extends ComponentProps<'button'> { variant?: Variant; size?: 'md' | 'sm'; busy?: boolean }
export const Button = ({ variant, size, busy, className, children, disabled, type = 'button', ...rest }: ButtonProps) => (
  <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
    {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
    {children}
  </button>
);
/** Icon-only button. The label is what screen readers and tooltips say. */
export const IconButton = ({ label, className, children, type = 'button', ...rest }: ComponentProps<'button'> & { label: string }) => (
  <button type={type} aria-label={label} title={label} {...rest}
    className={cn('inline-grid size-10 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-ink/5 hover:text-ink disabled:opacity-40 md:size-9 [&_svg]:size-[18px]', className)}>
    {children}
  </button>
);

export const controlClass =
  'h-11 w-full min-w-0 rounded-control border border-edge bg-paper px-3 text-base transition placeholder:text-muted/70 hover:border-muted focus:border-ink focus:ring-3 focus:ring-ink/8 focus:outline-none disabled:bg-cream disabled:text-muted aria-invalid:border-bad md:h-10 md:text-[15px]';
export const Input = ({ className, ...rest }: ComponentProps<'input'>) => <input className={cn(controlClass, className)} {...rest} />;
export const Select = ({ className, ...rest }: ComponentProps<'select'>) => <select className={cn(controlClass, 'pick pr-9', className)} {...rest} />;
/** A text box with suggestions. Anything else can still be typed. */
export const SuggestInput = ({ options, ref, onChange, onKeyDown, onBlur, onFocus, ...rest }: ComponentProps<'input'> & { options: string[] }) => {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const [found, setFound] = useState<string[]>([]);
  const [at, setAt] = useState(-1);
  const close = () => { if (list.current?.matches(':popover-open')) list.current.hidePopover(); setFound([]); setAt(-1); };
  // In the top layer, so no dialog or card cuts it off.
  const place = () => {
    if (!input.current || !list.current) return;
    const box = input.current.getBoundingClientRect();
    const below = window.innerHeight - box.bottom;
    const up = below < 220 && box.top > below;
    Object.assign(list.current.style, { left: `${box.left}px`, width: `${box.width}px`, top: up ? 'auto' : `${box.bottom + 6}px`, bottom: up ? `${window.innerHeight - box.top + 6}px` : 'auto', maxHeight: `${Math.min(280, (up ? box.top : below) - 16)}px` });
  };
  const open = found.length > 0;
  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open]);
  const show = (typed: string) => {
    const word = typed.trim().toLowerCase();
    const next = options.filter((o) => o.toLowerCase().includes(word) && o.toLowerCase() !== word).sort((a, b) => Number(b.toLowerCase().startsWith(word)) - Number(a.toLowerCase().startsWith(word)));
    if (!next.length) return close();
    place();
    if (!list.current!.matches(':popover-open')) list.current!.showPopover();
    setFound(next);
    setAt(-1);
  };
  const choose = (value: string) => {
    // A real input event, so every form library hears it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input.current, value);
    input.current!.dispatchEvent(new Event('input', { bubbles: true }));
    close();
  };
  const move = (to: number) => { setAt(to); list.current?.children[to]?.scrollIntoView({ block: 'nearest' }); };
  return (
    <>
      <Input {...rest} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        ref={(el) => { input.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el; }}
        onFocus={(e) => { onFocus?.(e); show(options.includes(e.target.value) ? '' : e.target.value); }} onBlur={(e) => { onBlur?.(e); close(); }}
        onChange={(e) => { onChange?.(e); show(e.target.value); }}
        onKeyDown={(e) => {
          if (found.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); return move((at + (e.key === 'ArrowDown' ? 1 : found.length + (at < 0 ? 0 : -1))) % found.length); }
          if (found.length && e.key === 'Enter' && at >= 0) { e.preventDefault(); return choose(found[at]); }
          if (found.length && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
          onKeyDown?.(e);
        }} />
      <ul ref={list} id={id} role="listbox" popover="manual" className="fixed m-0 overflow-y-auto rounded-card border border-line bg-paper p-1.5 text-ink shadow-pop">
        {/* Pressing must not take the focus out of the box first. */}
        {found.map((o, i) => <li key={o} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }} onClick={() => choose(o)} className={cn('cursor-pointer rounded-control px-3 py-2.5 text-[15px] leading-snug hover:bg-oat md:py-2', i === at && 'bg-oat')}>{o}</li>)}
      </ul>
    </>
  );
};
export const Textarea = ({ className, rows = 3, ...rest }: ComponentProps<'textarea'>) => (
  <textarea rows={rows} className={cn(controlClass, 'h-auto py-2.5 md:h-auto', className)} {...rest} />
);

/** What is wrong with a field. Always right under it, with an icon so it does not depend on colour alone. */
export const Problem = ({ id, className, children }: { id?: string; className?: string; children: ReactNode }) =>
  children ? <p id={id} className={cn('mt-1.5 flex items-start gap-1.5 text-sm font-medium text-bad', className)}><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span className="min-w-0">{children}</span></p> : null;

interface FieldProps { label: ReactNode; error?: ReactNode; hint?: ReactNode; optional?: boolean; className?: string; children: (a11y: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }
/** Label, control, hint and error, wired together for assistive technology. */
export const Field = ({ label, error, hint, optional, className, children }: FieldProps) => {
  const id = useId();
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      {children({ id, ...(error ? { 'aria-invalid': true as const } : {}), ...(error || hint ? { 'aria-describedby': [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') } : {}) })}
      <Problem id={`${id}-error`}>{error}</Problem>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
};

export const Checkbox = ({ label, hint, className, ...rest }: ComponentProps<'input'> & { label: ReactNode; hint?: ReactNode }) => (
  <label className={cn('flex min-h-9 cursor-pointer items-start gap-3 py-1.5 has-disabled:cursor-default has-disabled:opacity-60', className)}>
    <input type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-ink" {...rest} />
    <span className="min-w-0 text-[15px] leading-snug">{label}{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
  </label>
);

interface SegmentedProps<T extends string> { label: string; value: T; onChange: (value: T) => void; options: { value: T; label: ReactNode }[]; className?: string }
/** A short list of choices that are all visible. Real radio buttons underneath, so arrow keys work. */
export const Segmented = <T extends string>({ label, value, onChange, options, className }: SegmentedProps<T>) => {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex rounded-control bg-oat p-1', className)}>
      {options.map((o) => (
        <label key={o.value} className="flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-[0.4rem] px-2.5 text-center text-sm leading-tight font-medium text-muted transition hover:text-ink has-checked:bg-paper has-checked:text-ink has-checked:shadow-card has-focus-visible:outline-2 has-focus-visible:outline-ink md:min-h-8">
          <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />{o.label}
        </label>
      ))}
    </div>
  );
};
