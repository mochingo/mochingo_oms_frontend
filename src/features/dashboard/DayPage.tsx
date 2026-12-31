import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/shared';
import { IconButton, Input } from '@/components/ui/controls';
import { PageHeader } from '@/components/ui/data';
import { Card, ErrorState, Skeleton } from '@/components/ui/feedback';
import { useGet } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { cn } from '@/lib/cn';
import { METHODS } from '@/lib/constants';
import { date, isoDay, money, plural, shiftDay, timeOfDay } from '@/lib/format';
import type { DayEvent, DaySummary } from '@/types';

const EVENTS: [keyof DaySummary['events'], string][] = [['added', 'Orders added'], ['packed', 'Packed'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['picked_up', 'Picked up at the office'], ['cancelled', 'Cancelled'], ['returned', 'Returned']];
const PENDING: [keyof DaySummary['pending'], string, string][] = [
  ['delayed', 'Delayed', '/orders?queue=delayed'], ['incomplete', 'Incomplete orders to finish', '/orders?queue=incomplete'], ['to_customise', 'To customise', '/orders?queue=to_customise'], ['to_pack', 'To pack', '/orders?queue=to_pack'],
  ['waiting_stock', 'Waiting for stock', '/orders?queue=waiting_stock'], ['to_ship', 'Packed, to ship', '/orders?queue=to_ship'], ['to_pickup', 'Ready for pickup', '/orders?queue=to_pickup'], ['on_the_way', 'On the way to the customer', '/orders?status=shipped'],
];

const EventRow = ({ label, orders }: { label: string; orders: DayEvent[] }) => orders.length === 0 ? <p className="flex min-h-13 items-center justify-between px-4 text-muted sm:px-6">{label}<span className="num text-xl font-bold">0</span></p> : (
  <details className="group">
    <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 px-4 transition-colors hover:bg-cream sm:px-6 [&::-webkit-details-marker]:hidden"><span className="flex-1 font-medium">{label}</span><span className="num text-xl font-bold">{orders.length}</span><ChevronDown className="-mr-1 size-4 text-muted transition-transform group-open:rotate-180" aria-hidden /></summary>
    <ul className="divide-y divide-line border-t border-line bg-cream">
      {orders.map((o) => (
        <li key={o._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:px-6">
          <span className="min-w-0 flex-1"><Link to={`/orders/${o._id}`} className="num font-bold hover:underline">{o.order_number}</Link> <span className="break-words">{o.customer}</span><span className="block text-sm text-muted">{o.by}, {timeOfDay(o.at)}</span></span>
          <StatusBadge status={o.status} pickup={o.pickup} /><span className="num font-medium">{money(o.total_amount, o.currency)}</span>
        </li>
      ))}
    </ul>
  </details>
);

export const DayPage = () => {
  const { params, set } = useListParams();
  const today = isoDay();
  const day = params.date && params.date < today ? params.date : today;
  const { data: d, error, refetch, isPlaceholderData } = useGet<DaySummary>('/day-summary', { date: day }, { refetchInterval: 120_000 });
  const go = (to: string) => set({ date: to && to < today ? to : '' });
  const header = (
    <PageHeader title="Day summary" text={day === today ? `Today, ${date(day)}` : date(day)}>
      <IconButton label="The day before" className="rounded-full bg-paper ring-1 ring-line" onClick={() => go(shiftDay(day, -1))}><ChevronLeft /></IconButton>
      <Input type="date" aria-label="Day" className="w-auto" max={today} value={day} onChange={(e) => go(e.target.value)} />
      <IconButton label="The day after" className="rounded-full bg-paper ring-1 ring-line" disabled={day === today} onClick={() => go(shiftDay(day, 1))}><ChevronRight /></IconButton>
    </PageHeader>
  );
  if (error && !d) return <>{header}<Card flush><ErrorState error={error} retry={refetch} /></Card></>;
  if (!d) return <>{header}<div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]"><Skeleton className="h-96 rounded-card" /><Skeleton className="h-96 rounded-card" /></div></>;
  const currencies = [...new Set(d.received.map((r) => r.currency))];
  const waiting = PENDING.filter(([key]) => d.pending[key] > 0);
  return (
    <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
      {header}
      <div className="grid items-start gap-5 xl:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <div className="space-y-5">
          <section aria-labelledby="received" className="rounded-card bg-coal p-5 text-oat sm:p-7">
            <h2 id="received" className="text-oat/75">Money received</h2>
            {!currencies.length && <p className="num display mt-1.5 text-[40px]">{money(0, d.order_value[0]?.currency ?? 'INR')}</p>}
            {currencies.map((c) => {
              const rows = d.received.filter((r) => r.currency === c);
              return (
                <div key={c} className="mt-1.5 not-first-of-type:mt-6">
                  <p className="num display text-[40px] break-words sm:text-[48px]">{money(rows.reduce((n, r) => n + r.amount, 0), c)}</p>
                  <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">{rows.map((r) => <div key={r.method}><dt className="text-sm text-oat/75">{METHODS[r.method]}, {plural(r.payments, 'payment')}</dt><dd className="num font-bold">{money(r.amount, c)}</dd></div>)}</dl>
                </div>
              );
            })}
            <p className="mt-5 border-t border-oat/15 pt-4 text-sm text-oat/75">Value of the orders added: <strong className="num text-oat">{d.order_value.length ? d.order_value.map((v) => money(v.amount, v.currency)).join(', ') : 'none'}</strong></p>
          </section>
          <Card title="What was done" flush><div className="mt-1 divide-y divide-line border-t border-line">{EVENTS.map(([key, label]) => <EventRow key={`${d.date}${key}`} label={label} orders={d.events[key]} />)}</div></Card>
        </div>
        <Card title="Still pending now">
          {day !== today && <p className="mb-2 text-sm text-muted">This part always shows the present, not {date(day)}.</p>}
          {!waiting.length && <p className="text-muted">Nothing is waiting. All caught up.</p>}
          <ul className="-mx-3">{waiting.map(([key, label, to]) => <li key={key}><Link to={to} className={cn('flex min-h-12 items-center gap-3 rounded-control px-3 transition-colors hover:bg-oat', key === 'delayed' && 'text-bad')}><span className="flex-1 font-medium">{label}</span><span className="num text-xl font-bold">{d.pending[key]}</span><ChevronRight className="size-4 text-muted" aria-hidden /></Link></li>)}</ul>
          {d.outstanding.length > 0 && <Link to="/orders?payment_status=unpaid,partially_paid" className="mt-3 flex items-baseline justify-between gap-4 border-t border-line pt-4 hover:underline"><span className="font-medium">Customers still owe</span><strong className="num text-right">{d.outstanding.map((v) => <span key={v.currency} className="block">{money(v.amount, v.currency)}</span>)}</strong></Link>}
        </Card>
      </div>
    </div>
  );
};
