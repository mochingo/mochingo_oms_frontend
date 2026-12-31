import { ListPlus, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/shared';
import { Button, Checkbox, IconButton } from '@/components/ui/controls';
import { PageHeader } from '@/components/ui/data';
import { Card, Empty, ErrorState, Skeleton } from '@/components/ui/feedback';
import { useGet, useSave } from '@/hooks/useApi';
import { send } from '@/lib/api';
import { countryName, plural } from '@/lib/format';
import type { LabelOrder, LabelQueue } from '@/types';
import { PrintDialog } from './labels';
import { ShippingTabs } from './ShippingTabs';

/** Addresses collected during the day, printed together. Everything is selected until somebody leaves one out. */
export const LabelsPage = () => {
  const { data, error, refetch } = useGet<LabelQueue>('/labels', undefined, { refetchInterval: 30_000 });
  const [left, setLeft] = useState<string[]>([]);
  const [printing, setPrinting] = useState<LabelOrder[] | null>(null);
  const remove = useSave((id: string) => send('post', '/labels/queue', { orders: [id], queued: false }), { success: 'Taken out of the print queue' });
  const addPacked = useSave(() => send<{ changed: number }>('post', '/labels/queue-packed'));
  const items = data?.items ?? [];
  const chosen = items.filter((o) => !left.includes(o._id));
  const packed = data?.packed_unprinted ?? 0;
  const add = packed > 0 && <Button variant="secondary" busy={addPacked.isPending} onClick={() => addPacked.mutate(undefined)}><ListPlus className="size-4" />Add {plural(packed, 'packed order')}</Button>;
  return (
    <>
      <PageHeader title="Shipping" text={data && (items.length ? `${plural(data.total, 'address', 'addresses')} waiting to be printed` : 'Addresses to print')}>
        {items.length > 0 && add}
        {items.length > 0 && <Button disabled={!chosen.length} onClick={() => setPrinting(chosen)}><Printer className="size-4" />Print {chosen.length === items.length ? 'all' : ''} {chosen.length}</Button>}
      </PageHeader>
      <ShippingTabs />
      <Card flush>
        {error && !data ? <ErrorState error={error} retry={refetch} /> : !data ? <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : !items.length ? (
          <Empty icon={Printer} title="The print queue is empty" text="Press “Print later” on an order to collect its address here, then print them all together." action={add} />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-1.5 sm:px-6"><Checkbox label={chosen.length === items.length ? 'All selected' : `${chosen.length} of ${items.length} selected`} checked={chosen.length === items.length} onChange={(e) => setLeft(e.target.checked ? [] : items.map((o) => o._id))} /></div>
            <ul className="divide-y divide-line">
              {items.map((o) => (
                <li key={o._id} className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
                  <input type="checkbox" aria-label={`Print ${o.order_number}`} className="size-5 shrink-0 accent-ink" checked={!left.includes(o._id)} onChange={(e) => setLeft(e.target.checked ? left.filter((x) => x !== o._id) : [...left, o._id])} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><Link to={`/orders/${o._id}`} className="tap num font-bold hover:underline">{o.order_number}</Link><span className="font-medium">{o.customer_snapshot.name}</span><StatusBadge status={o.status} /></p>
                    <p className="mt-0.5 text-sm break-words text-muted">{[o.delivery_address.address.replace(/\s*\n\s*/g, ', '), o.delivery_address.city, o.delivery_address.postal_code, countryName(o.delivery_address.country)].filter(Boolean).join(', ')}</p>
                  </div>
                  <span className="flex shrink-0"><IconButton label={`Print only ${o.order_number}`} onClick={() => setPrinting([o])}><Printer /></IconButton><IconButton label={`Take ${o.order_number} out of the queue`} onClick={() => remove.mutate(o._id)}><X /></IconButton></span>
                </li>
              ))}
            </ul>
            {data.total > items.length && <p className="border-t border-line px-4 py-3 text-sm text-muted sm:px-6">The first {items.length} are shown. The rest follow when these are printed.</p>}
          </>
        )}
      </Card>
      {printing && <PrintDialog orders={printing} onClose={() => setPrinting(null)} />}
    </>
  );
};
