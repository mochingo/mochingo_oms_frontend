import { ArrowUpRight, Boxes, Clock, Check, FilePen, ChevronRight, ClipboardCheck, PackageCheck, PackageX, Printer, ReceiptText, Store, Trash2, Truck, UserRound, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DateRange, PageHeader } from '@/components/ui/data';
import { Card, ErrorState, Skeleton } from '@/components/ui/feedback';
import { useGet, useNotices, useSettings } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { cn } from '@/lib/cn';
import { date, hourNow, isoDay, money, plural } from '@/lib/format';
import { useAuth, useCan } from '@/stores/auth.store';
import type { Dashboard } from '@/types';
import { SalesChart } from './SalesChart';

const JOBS: Record<string, [LucideIcon, string]> = {
  to_delete: [Trash2, 'Asked to be deleted'], incomplete: [FilePen, 'Orders to finish'],
  assigned: [UserRound, 'Assigned to you'], to_pack: [PackageCheck, 'Orders to pack'], waiting_stock: [PackageX, 'Waiting for out-of-stock products'], to_ship: [Truck, 'Ready to ship'], to_pickup: [Store, 'Ready for pickup'], inspect: [ClipboardCheck, 'Goods to inspect'], labels: [Printer, 'Addresses to print'], expense: [ReceiptText, 'Courier expense missing'], stock: [Boxes, 'Low on stock'],
};
/** The same waiting work as the bell, for all dates. Each line opens the list where it is done. */
const ToDo = ({ wide }: { wide: boolean }) => {
  const notices = useNotices();
  const jobs = notices.filter((n) => n.key !== 'delayed');
  return (
    <Card title="To do now">
      {!jobs.length && <div className="flex items-center gap-3 py-4"><span className="grid size-10 place-items-center rounded-full bg-good-bg text-good"><Check className="size-5" /></span><p>{notices.length ? 'Nothing else is waiting.' : 'Nothing is waiting. All caught up.'}</p></div>}
      <ul className={cn('-mx-3', wide && 'grid sm:grid-cols-2 xl:grid-cols-3')}>
        {jobs.map((j) => {
          const [Icon, label] = JOBS[j.key] ?? [Check, j.text];
          return (
            <li key={j.key}><Link to={j.link} className="group flex min-h-14 items-center gap-3 rounded-control px-3 transition-colors hover:bg-oat">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-oat transition-colors group-hover:bg-paper"><Icon className="size-[18px]" aria-hidden /></span>
              <span className="flex-1 leading-snug font-medium">{label}</span><span className="num text-xl font-bold">{j.count}</span><ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link></li>
          );
        })}
      </ul>
    </Card>
  );
};

/** Above everything else, because these orders need somebody today. */
const Delayed = () => {
  const n = useNotices().find((x) => x.key === 'delayed');
  if (!n) return null;
  return (
    <Link to={n.link} className="group mb-5 flex min-h-16 items-center gap-3.5 rounded-card border border-bad/25 bg-bad-bg px-4 py-3 text-bad transition-colors hover:border-bad sm:px-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-bad text-paper"><Clock className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1 leading-snug"><strong className="block text-[17px]">{plural(n.count, 'order')} delayed</strong><span className="text-sm">{n.text.replace(/^with n/, 'N')}</span></span>
      <span className="font-medium max-sm:sr-only">See them</span><ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
};

/** Every order of the period, in the stage it has reached. */
const Journey = ({ orders, to }: { orders: Dashboard['orders']; to: (q?: string) => string | undefined }) => {
  // "To pack" already contains standard orders that were just created, so only custom ones are listed as new.
  const stages = [
    { label: 'New custom', n: orders.new_custom, q: 'status=order_created&is_custom=true' }, { label: 'Customising', n: orders.customising, q: 'status=customising' }, { label: 'To pack', n: orders.to_pack, q: 'queue=to_pack' },
    { label: 'Packed', n: orders.packed, q: 'status=packed' }, { label: 'Shipped', n: orders.shipped, q: 'status=shipped' }, { label: 'Delivered', n: orders.delivered, q: 'status=delivered' },
  ];
  const Item = ({ q, className, children }: { q?: string; className?: string; children: React.ReactNode }) => { const link = to(q); return link ? <Link to={link} className={cn(className, 'transition-colors hover:bg-oat')}>{children}</Link> : <div className={className}>{children}</div>; };
  return (
    <Card title="Where the orders are" action={<Item className="num -mr-2 rounded-control px-2 py-2 text-sm">{plural(orders.total, 'order')} in this period</Item>}>
      <ol className="-mx-3 grid grid-cols-2 gap-y-1 sm:grid-cols-3 lg:grid-cols-6">
        {stages.map((s) => (
          <li key={s.label}><Item q={s.q} className="block rounded-control px-3 py-3">
            <span className={cn('num display block text-[34px]', !s.n && 'text-muted/60')}>{s.n}</span>
            <span className="mt-1.5 block font-medium">{s.label}</span>
            <span aria-hidden className="mt-3 block h-1.5 overflow-hidden rounded-full bg-oat"><span className="block h-full rounded-full bg-ink" style={{ width: `${orders.total ? Math.max(s.n ? 4 : 0, (s.n / orders.total) * 100) : 0}%` }} /></span>
          </Item></li>
        ))}
      </ol>
      {(orders.cancelled > 0 || orders.returned > 0) && <p className="mt-3 flex flex-wrap gap-x-1 border-t border-line pt-3 text-sm">{([['cancelled', orders.cancelled], ['returned', orders.returned]] as const).filter(([, n]) => n).map(([k, n]) => <Item key={k} q={`status=${k}`} className="num -ml-2 rounded-control px-2 py-1 text-muted">{n} {k}</Item>)}</p>}
    </Card>
  );
};

export const DashboardPage = () => {
  const { params, set } = useListParams();
  const can = useCan();
  const name = useAuth((s) => s.user!.name.split(' ')[0]);
  const settings = useSettings();
  const [picked, setPicked] = useState('');
  const { data: d, error, refetch, isPlaceholderData } = useGet<Dashboard>('/dashboard', { from: params.from, to: params.to }, { refetchInterval: 120_000 });
  if (error && !d) return <ErrorState error={error} retry={refetch} />;
  if (!d || !settings) return <div className="space-y-5" role="status" aria-label="Loading"><Skeleton className="h-12 w-72" /><div className="grid gap-5 xl:grid-cols-[1.75fr_1fr]"><Skeleton className="h-[26rem] rounded-card" /><Skeleton className="h-[26rem] rounded-card" /></div><Skeleton className="h-44 rounded-card" /></div>;

  const period = `from=${d.range.from ?? ''}&to=${d.range.to}`;
  const to = (q?: string) => (can('orders.view') ? `/orders?${q ? `${q}&` : ''}${period}` : undefined);
  const currencies = d.sales?.map((s) => s.currency) ?? [];
  const main = d.sales?.find((s) => s.currency === settings.default_currency) ?? d.sales?.[0];
  const currency = currencies.includes(picked) ? picked : main?.currency ?? settings.default_currency;
  const sales = d.sales?.find((s) => s.currency === currency);
  const trend = d.trend?.filter((t) => t.currency === currency) ?? [];
  const hour = hourNow();
  const best = Math.max(1, ...(d.top_products?.map((p) => p.quantity) ?? []));
  return (
    <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
      <PageHeader title={`${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${name}`} text={d.range.from ? `${date(d.range.from)} to ${date(d.range.to)}` : `Until ${date(d.range.to)}`}>
        <DateRange from={d.range.from ?? undefined} to={d.range.to} today={isoDay()} onChange={(r) => set({ from: r.from, to: r.to })} />
      </PageHeader>
      <Delayed />
      <div className={cn('mb-5 grid gap-5 [&>*]:min-w-0', d.sales && 'xl:grid-cols-[1.75fr_1fr]')}>
        {d.sales && (
          <section aria-labelledby="sales" className="rounded-card bg-coal p-5 text-oat sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="sales" className="text-oat/75">Total sales</h2>
                <p className="num display mt-1.5 text-[40px] break-words sm:text-[52px]">{money(sales?.total_sales ?? 0, currency)}</p>
                <p className="mt-1.5 text-sm text-oat/65">After discounts, without shipping</p>
              </div>
              <div className="flex items-center gap-2">
                {currencies.length > 1 && <div role="group" aria-label="Currency" className="flex rounded-full bg-oat/10 p-1">{currencies.map((c) => <button key={c} type="button" aria-pressed={c === currency} onClick={() => setPicked(c)} className={cn('h-9 rounded-full px-3 text-sm font-medium outline-oat md:h-8', c === currency ? 'bg-oat text-ink' : 'text-oat/75 hover:text-oat')}>{c}</button>)}</div>}
                {can('reports.sales') && <Link to={`/reports/sales?${period}`} aria-label="Open the sales report" title="Sales report" className="grid size-10 place-items-center rounded-full bg-oat/10 outline-oat transition-colors hover:bg-oat hover:text-ink"><ArrowUpRight className="size-5" /></Link>}
              </div>
            </div>
            <div className="mt-8">{trend.length ? <SalesChart rows={trend} currency={currency} from={d.range.from ?? trend[0].date} to={d.range.to} /> : <p className="grid h-52 place-items-center text-oat/65">No sales in this period.</p>}</div>
            <dl className="mt-6 grid gap-x-6 gap-y-4 border-t border-oat/15 pt-5 sm:grid-cols-3">
              {([['Order value', sales?.order_value, 'Including shipping'], ['Paid', sales?.collected, 'On these orders'], ['Outstanding', sales?.outstanding, 'Still to collect']] as const).map(([k, v, note]) => <div key={k} className="max-sm:flex max-sm:items-baseline max-sm:justify-between"><dt className="text-sm text-oat/75">{k}<span className="block text-[13px] text-oat/60 sm:hidden">{note}</span></dt><dd className="num text-xl font-bold tracking-tight">{money(v ?? 0, currency)}<span className="hidden text-[13px] font-normal tracking-normal text-oat/60 sm:block">{note}</span></dd></div>)}
            </dl>
          </section>
        )}
        <div className="flex flex-col gap-5">
          <ToDo wide={!d.sales} />
          {d.stock_alerts && (
            <Card title="Low stock" className="flex-1" action={d.stock_alerts.total > 0 && <Link to="/inventory?low=true" className="tap text-sm text-muted hover:text-ink hover:underline">{plural(d.stock_alerts.total, 'alert')}</Link>}>
              <ul className="-my-1 divide-y divide-line">{d.stock_alerts.items.map((s) => <li key={s.variant_id} className="flex items-center justify-between gap-4 py-2.5"><Link to={`/products/${s.product_id}`} className="tap min-w-0 font-medium hover:underline">{s.product_name}{s.variant_name && <span className="font-normal text-muted"> · {s.variant_name}</span>}</Link><span className={cn('num shrink-0 rounded-full px-2.5 py-0.5 text-sm font-medium', s.stock <= 0 ? 'bg-bad-bg text-bad' : 'bg-warn-bg text-warn')}>{s.stock <= 0 ? (s.stock < 0 ? `${s.stock} (oversold)` : 'Out of stock') : `${s.stock} left`}</span></li>)}{!d.stock_alerts.items.length && <li className="py-1 text-muted">Every product is above its limit.</li>}</ul>
            </Card>
          )}
        </div>
      </div>
      <Journey orders={d.orders} to={to} />

      <div className="mt-5 space-y-5">
        {d.top_products && (
          <Card title="Best sellers" action={can('reports.products') && <Link to={`/reports/products?${period}`} className="tap text-sm text-muted hover:text-ink hover:underline">Full report</Link>}>
            <ol className="grid gap-x-12 gap-y-5 lg:grid-cols-2">
              {d.top_products.map((p) => (
                <li key={`${p.sku}${p.currency}`}>
                  <div className="flex items-baseline justify-between gap-4"><span className="min-w-0 font-medium">{p.product}{p.variant && <span className="font-normal text-muted"> · {p.variant}</span>}</span><span className="num shrink-0 text-sm text-muted">{p.net_sales !== undefined && `${money(p.net_sales, p.currency)} · `}<strong className="text-ink">{p.quantity} sold</strong></span></div>
                  <span aria-hidden className="mt-2 block h-1.5 rounded-full bg-oat"><span className="block h-full rounded-full bg-ink" style={{ width: `${(p.quantity / best) * 100}%` }} /></span>
                </li>
              ))}
              {!d.top_products.length && <li className="text-muted">Nothing sold in this period.</li>}
            </ol>
          </Card>
        )}
        {d.sales && d.sales.length > 0 && (
          <p className="text-sm text-muted">Cancelled and returned orders are not counted in sales.{d.sales.some((s) => s.received_in_period > 0) && ` Payments received in this period, for any order: ${d.sales.filter((s) => s.received_in_period > 0).map((s) => money(s.received_in_period, s.currency)).join(', ')}.`}</p>
        )}
      </div>
    </div>
  );
};
