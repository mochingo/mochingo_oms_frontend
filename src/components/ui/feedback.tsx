import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useId, useRef, type ComponentType, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import type { Tone } from '@/lib/constants';
import { apiError } from '@/lib/api';
import { useToasts } from '@/stores/toast.store';
import { Button, IconButton } from './controls';

const TONES: Record<Tone, string> = {
  plain: 'border-edge bg-paper text-soft', good: 'border-transparent bg-good-bg text-good', warn: 'border-transparent bg-warn-bg text-warn',
  bad: 'border-transparent bg-bad-bg text-bad', info: 'border-transparent bg-info-bg text-info', craft: 'border-transparent bg-craft-bg text-craft', dark: 'border-transparent bg-coal text-oat',
};
/** The dot comes from the logo's full stop. */
export const Badge = ({ tone = 'plain', dot = true, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: ReactNode }) => (
  <span className={cn('inline-flex h-6.5 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-medium whitespace-nowrap', TONES[tone], className)}>
    {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}{children}
  </span>
);

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-control bg-ink/[0.07]', className)} aria-hidden />;

export const Empty = ({ icon: Icon, title, text, action }: { icon?: ComponentType<{ className?: string }>; title: string; text?: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-center px-6 py-14 text-center">
    {Icon && <span className="mb-4 grid size-14 place-items-center rounded-full bg-oat"><Icon className="size-6 text-soft" /></span>}
    <p className="text-lg font-bold tracking-tight">{title}</p>
    {text && <p className="mt-1 max-w-sm text-muted">{text}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);
export const ErrorState = ({ error, retry }: { error: unknown; retry?: () => void }) => (
  <div role="alert"><Empty icon={CircleAlert} title="This could not be loaded" text={apiError(error).message} action={retry && <Button variant="secondary" onClick={retry}>Try again</Button>} /></div>
);
export const Notice = ({ tone = 'bad', children }: { tone?: 'bad' | 'warn' | 'info' | 'good'; children: ReactNode }) => (
  <div role={tone === 'bad' ? 'alert' : undefined} className={cn('rounded-control px-4 py-3 text-[15px]', TONES[tone])}>{children}</div>
);

export const Card = ({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) => (
  <section className={cn('rounded-card border border-line bg-paper shadow-card', className)}>
    {title && (
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-3 pb-1 sm:px-6">
        <h2 className="text-[17px] font-bold tracking-tight">{title}</h2>{action}
      </header>
    )}
    <div className={flush ? '' : cn('px-4 pb-5 sm:px-6 sm:pb-6', title ? 'pt-2' : 'pt-5 sm:pt-6')}>{children}</div>
  </section>
);

interface ModalProps { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg'; onSubmit?: () => void }
/** Native dialog: the browser traps focus, closes on Escape and gives focus back. A sheet from the bottom on phones. */
export const Modal = ({ title, onClose, children, footer, size = 'md', onSubmit }: ModalProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) { dialog.showModal(); dialog.querySelector<HTMLElement>('[data-first]')?.focus(); }
    return () => dialog?.close();
  }, []);
  const body = (
    <>
      <header className="flex items-center justify-between gap-3 pt-3 pr-3 pl-6">
        <h2 id={titleId} className="py-1.5 text-[22px] display">{title}</h2>
        <IconButton label="Close" onClick={onClose}><X /></IconButton>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pt-2 pb-6">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-cream px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] max-sm:[&>button]:flex-1">{footer}</footer>}
    </>
  );
  const box = 'flex max-h-[92dvh] flex-col md:max-h-[86dvh]';
  // Outside the page in the DOM: a form inside another form would submit the wrong one.
  return createPortal(
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={cn('rise fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none overflow-hidden rounded-t-3xl bg-paper text-ink shadow-pop md:inset-0 md:m-auto md:h-fit md:rounded-3xl',
        size === 'sm' ? 'md:max-w-md' : size === 'md' ? 'md:max-w-xl' : 'md:max-w-3xl')}>
      {onSubmit
        // Dialogs can sit inside a page's form in the React tree, so the event must not travel further up.
        ? <form noValidate className={box} onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onSubmit(); }}>{body}</form>
        : <div className={box}>{body}</div>}
    </dialog>,
    document.body,
  );
};
interface ConfirmProps { title: string; text: ReactNode; confirm: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }
export const Confirm = ({ title, text, confirm, danger, busy, onConfirm, onClose }: ConfirmProps) => (
  <Modal title={title} onClose={onClose} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Go back</Button><Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{confirm}</Button></>}>
    <div className="text-soft">{text}</div>
  </Modal>
);

export const Toaster = () => {
  const { toasts, dismiss } = useToasts();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end">
      {toasts.map((t) => (
        <div key={t.id} className="rise pointer-events-auto flex max-w-md items-start gap-2.5 rounded-card bg-ink py-2.5 pr-2 pl-4 text-oat shadow-pop">
          {t.kind === 'good' ? <CircleCheck className="mt-1.5 size-[18px] shrink-0" /> : <CircleAlert className="mt-1.5 size-[18px] shrink-0 text-[#ffb4a8]" />}
          <span className="py-1">{t.text}</span>
          <IconButton label="Dismiss" className="size-8 text-oat/70 hover:bg-oat/10 hover:text-oat md:size-8" onClick={() => dismiss(t.id)}><X /></IconButton>
        </div>
      ))}
    </div>
  );
};
