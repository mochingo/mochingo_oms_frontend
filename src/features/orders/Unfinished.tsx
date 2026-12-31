import { ArrowRight, CircleAlert, FilePen, MessageCircle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '@/components/shared';
import { buttonClass, IconButton } from '@/components/ui/controls';
import { Card, Confirm, Empty, ErrorState, Skeleton } from '@/components/ui/feedback';
import { useGet, useSave } from '@/hooks/useApi';
import { send } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { OrderDraft } from '@/types';
import { draftValues, stillMissing } from './draft';

/** Orders that wait for something from the customer. They have no number and count nowhere until they are finished. */
export const Unfinished = () => {
  const { data, error, refetch } = useGet<OrderDraft[]>('/order-drafts', undefined, { refetchInterval: 60_000 });
  const [removing, setRemoving] = useState<OrderDraft | null>(null);
  const remove = useSave((id: string) => send('delete', `/order-drafts/${id}`), { success: 'Deleted', onDone: () => setRemoving(null) });
  if (error && !data) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-card" />)}</div>;
  if (!data.length) return <Card flush><Empty icon={FilePen} title="Nothing to finish" text="When a customer sends the address later, press “Save for later” in the new order. It then waits here." /></Card>;
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.map((d) => {
          const missing = stillMissing(d);
          const items = draftValues(d).items ?? [];
          return (
            <li key={d._id} className="flex flex-col rounded-card border border-line bg-paper p-5 shadow-card">
              <div className="flex items-start gap-3">
                {d.name ? <Avatar name={d.name} /> : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-oat"><FilePen className="size-4" aria-hidden /></span>}
                <div className="min-w-0 flex-1"><p className="leading-snug font-bold break-words">{d.name || <span className="num">{d.whatsapp}</span>}</p>{d.name && d.whatsapp && <p className="num text-sm text-muted">{d.whatsapp}</p>}</div>
                <IconButton label={`Delete the unfinished order of ${d.name || d.whatsapp}`} className="-mt-1.5 -mr-2" onClick={() => setRemoving(d)}><Trash2 /></IconButton>
              </div>
              <p className="mt-3 line-clamp-3 text-soft">{items.length ? items.map((i) => `${i.quantity || 1} × ${i.product_name}`).join(', ') : <span className="text-muted">No products yet</span>}</p>
              <div className="mt-3 mb-4">
                {missing.length ? <p className="flex items-start gap-2 rounded-control bg-warn-bg px-3 py-2 text-sm text-warn"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span><strong>Still needed:</strong> {missing.join(', ').toLowerCase().replace('whatsapp', 'WhatsApp')}</span></p>
                  : <p className="rounded-control bg-good-bg px-3 py-2 text-sm text-good">Everything is there. Open it and save the order.</p>}
                <p className="mt-2 text-sm text-muted">Saved by {d.created_by_name}, {dateTime(d.created_at)}</p>
              </div>
              <div className="mt-auto flex gap-2">
                {d.whatsapp.startsWith('+') && <a href={`https://wa.me/${d.whatsapp.slice(1)}`} target="_blank" rel="noreferrer" aria-label={`Open WhatsApp of ${d.name || d.whatsapp}`} title="Open WhatsApp" className={buttonClass('secondary', 'md', 'px-3')}><MessageCircle className="size-4" /></a>}
                <Link to={`/orders/new?draft=${d._id}`} className={buttonClass('primary', 'md', 'flex-1')}>Finish order<ArrowRight className="size-4" /></Link>
              </div>
            </li>
          );
        })}
      </ul>
      {removing && <Confirm title="Delete this unfinished order?" text={`What was entered for ${removing.name || removing.whatsapp} will be lost. This cannot be undone.`} confirm="Delete" danger busy={remove.isPending} onConfirm={() => remove.mutate(removing._id)} onClose={() => setRemoving(null)} />}
    </>
  );
};
