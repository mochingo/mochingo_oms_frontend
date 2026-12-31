import { ChartNoAxesColumn, Download } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { PaymentBadge, StatusBadge } from '@/components/shared';
import { Button, Select } from '@/components/ui/controls';
import { DataTable, DateRange, Filters, LinkTabs, NothingFound, PageHeader, SearchBox, type Column } from '@/components/ui/data';
import { Card, Notice } from '@/components/ui/feedback';
import { useGet, useSettings } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { apiError, fetchBlob, saveBlob } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PAYMENT_STATUS, STATUS, STATUS_KEYS } from '@/lib/constants';
import { date, isoDay, money, plural } from '@/lib/format';
import { useCan } from '@/stores/auth.store';
import { toast } from '@/stores/toast.store';
import type { Courier, OrderStatus, PaymentStatus, Report, ReportRow } from '@/types';

const cash = (header: string, key: string, sort: string | undefined = key, mobile?: 'side'): Column<ReportRow> => ({ header, sort, right: true, mobile, cell: (r) => <span className={cn(Number(r[key]) < 0 && 'text-bad')}>{money(r[key] as number | null, String(r.currency))}</span> });
const orderLink: Column<ReportRow> = { header: 'Order', sort: 'order_number', mobile: 'title', cell: (r) => <Link to={`/orders/${r._id}`} className="num font-bold whitespace-nowrap hover:underline">{r.order_number}</Link> };
const currencyColumn: Column<ReportRow> = { header: 'Currency', mobile: 'hide', cell: (r) => r.currency };

/** The current month unless another period, or every date, was chosen. */
const periodOf = (params: Record<string, string>) => {
  const any = params.period === 'all';
  const today = isoDay();
  return { from: any ? '' : params.from ?? (params.to ? '' : `${today.slice(0, 7)}-01`), to: any ? '' : params.to ?? (params.from ? '' : today) };
};
/** To the orders behind the number, in the same period. */
const PersonLink = ({ row }: { row: ReportRow }) => {
  const { from, to } = periodOf(useListParams().params);
  return <Link to={`/orders?${new URLSearchParams({ sales_person: String(row.person_id), ...(from ? { from } : {}), ...(to ? { to } : {}) })}`} className="font-bold hover:underline">{row.person}</Link>;
};

interface Definition { label: string; note: string; search: string; sort: string; key: (r: ReportRow) => string; columns: Column<ReportRow>[]; totals: [string, string, 'money' | 'count'][]; filters: ('status' | 'payment' | 'type' | 'courier')[] }
const REPORTS: Record<string, Definition> = {
  sales: {
    label: 'Sales', note: 'Total sales are after discounts and without shipping. Cancelled and returned orders are not counted.', search: 'Order, customer or WhatsApp', sort: '-date', key: (r) => `${r.date}${r.currency}`, filters: ['type'],
    columns: [{ header: 'Date', sort: 'date', mobile: 'title', cell: (r) => date(r.date as string) }, currencyColumn, { header: 'Orders', sort: 'orders', right: true, cell: (r) => r.orders }, cash('Product sales', 'product_sales'), cash('Discounts', 'discounts'), cash('Total sales', 'total_sales', undefined, 'side')],
    totals: [['Orders', 'orders', 'count'], ['Product sales', 'product_sales', 'money'], ['Discounts', 'discounts', 'money'], ['Total sales', 'total_sales', 'money']],
  },
  orders: {
    label: 'Orders', note: 'Order amounts include shipping. Cancelled and returned orders are listed, but left out of the totals.', search: 'Order, customer or WhatsApp', sort: '-order_date', key: (r) => String(r._id), filters: ['status', 'payment', 'type'],
    columns: [orderLink, { header: 'Customer', sort: 'customer', mobile: 'sub', cell: (r) => r.customer }, { header: 'Date', sort: 'order_date', mobile: 'line', cell: (r) => <span className="whitespace-nowrap">{date(r.order_date as string)}</span> }, { header: 'Type', mobile: 'line', cell: (r) => (r.is_custom ? 'Custom' : 'Standard') },
      { header: 'Status', sort: 'status', mobile: 'line', cell: (r) => <StatusBadge status={r.status as OrderStatus} pickup={Boolean(r.pickup)} /> }, { header: 'Payment', sort: 'payment_status', mobile: 'line', cell: (r) => <PaymentBadge status={r.payment_status as PaymentStatus} /> }, currencyColumn, cash('Total amount', 'total_amount', undefined, 'side')],
    totals: [['Orders', 'orders', 'count'], ['Total amount', 'total_amount', 'money'], ['Paid', 'amount_paid', 'money'], ['Outstanding', 'balance', 'money']],
  },
  products: {
    label: 'Products', note: 'An order discount is shared between its products by value, so the sales value adds up to total sales.', search: 'Product, variant or SKU', sort: '-quantity', key: (r) => `${r.variant_id}${r.currency}`, filters: ['type'],
    columns: [{ header: 'Product', sort: 'product', mobile: 'title', cell: (r) => <><span className="font-medium">{r.product}</span><span className="num block text-sm font-normal text-muted">{r.sku}</span></> }, { header: 'Variant', mobile: 'line', skip: (r) => !r.variant, cell: (r) => r.variant || '–' }, { header: 'Quantity sold', sort: 'quantity', right: true, cell: (r) => r.quantity }, { header: 'Orders', sort: 'orders', right: true, cell: (r) => r.orders }, currencyColumn, cash('Before discount', 'gross_sales'), cash('Sales value', 'net_sales', undefined, 'side')],
    totals: [['Quantity sold', 'quantity', 'count'], ['Before discount', 'gross_sales', 'money'], ['Sales value', 'net_sales', 'money']],
  },
  shipping: {
    label: 'Shipping profit', note: 'By shipping date. This is the margin on shipping only, not the profit of the whole order.', search: 'Order, customer or tracking ID', sort: '-shipped_at', key: (r) => String(r._id), filters: ['courier', 'status'],
    columns: [orderLink, { header: 'Customer', mobile: 'sub', cell: (r) => r.customer }, { header: 'Shipped', sort: 'shipped_at', cell: (r) => <span className="whitespace-nowrap">{date(r.shipped_at as string)}</span> }, { header: 'Courier', sort: 'courier', mobile: 'line', skip: (r) => !r.courier, cell: (r) => r.courier || '–' }, currencyColumn, cash('Collected', 'collected'), cash('Actual expense', 'expense'), cash('Margin', 'margin')],
    totals: [['Collected', 'collected', 'money'], ['Actual expense', 'expense', 'money'], ['Margin', 'margin', 'money'], ['Expense missing', 'pending', 'count']],
  },
  incentives: {
    label: 'Sales persons', note: 'A share of the product amount after discount, without shipping. Cancelled and returned orders are not counted.', search: 'Sales person', sort: '-incentive', key: (r) => `${r.person_id}${r.currency}`, filters: [],
    columns: [{ header: 'Sales person', sort: 'person', mobile: 'title', cell: (r) => <PersonLink row={r} /> }, { header: 'Orders', sort: 'orders', right: true, cell: (r) => r.orders }, currencyColumn, cash('Sales', 'sales'), { header: 'Incentive', right: true, cell: (r) => (r.lowest === r.highest ? `${r.lowest}%` : `${r.lowest}% to ${r.highest}%`) }, cash('Earned', 'incentive', undefined, 'side')],
    totals: [['Orders', 'orders', 'count'], ['Sales', 'sales', 'money'], ['Earned', 'incentive', 'money']],
  },
};
REPORTS.shipping.columns[0] = { ...orderLink, sort: undefined };

export const ReportsPage = () => {
  const { name = '' } = useParams();
  const can = useCan();
  const allowed = Object.keys(REPORTS).filter((r) => can(`reports.${r}`));
  return allowed.includes(name) ? <ReportView key={name} name={name} allowed={allowed} /> : <Navigate to={`/reports/${allowed[0]}`} replace />;
};
const ReportView = ({ name, allowed }: { name: string; allowed: string[] }) => {
  const def = REPORTS[name];
  const { params, set } = useListParams();
  const can = useCan();
  const settings = useSettings();
  const today = isoDay();
  const [busy, setBusy] = useState('');
  const { period: _period, page, limit: _limit, ...filters } = { ...params, ...periodOf(params) } as Record<string, string>;
  const query = useGet<Report>(`/reports/${name}`, { ...filters, page, limit: 25 });
  const couriers = useGet<Courier[]>('/couriers', undefined, { enabled: def.filters.includes('courier') && can('shipping.view') }).data ?? [];
  const targets = [...new Set(settings?.conversion_rates?.map((r) => r.to) ?? [])];
  const consolidated = query.data?.consolidated;
  const exportAs = async (format: 'csv' | 'xlsx') => {
    setBusy(format);
    try { saveBlob(await fetchBlob(`/reports/${name}/export`, { ...filters, format }), `mochingo-${name}-${filters.from || 'start'}-to-${filters.to || today}.${format}`); } catch (e) { toast.bad(apiError(e).message); }
    setBusy('');
  };
  const show = (n: unknown, kind: string, currency: string) => (kind === 'money' ? money(Number(n ?? 0), currency) : Number(n ?? 0).toLocaleString('en-IN'));
  return (
    <>
      <PageHeader title="Reports" text={def.note}>
        {can('reports.export') && (['csv', 'xlsx'] as const).map((f) => <Button key={f} variant="secondary" busy={busy === f} disabled={!query.data?.total || Boolean(busy)} onClick={() => void exportAs(f)}><Download className="size-4" />{f === 'csv' ? 'CSV' : 'Excel'}</Button>)}
      </PageHeader>
      <LinkTabs label="Reports" tabs={allowed.map((r) => ({ to: `/reports/${r}`, label: REPORTS[r].label }))} />
      <Filters>
        <SearchBox value={params.search} onChange={(search) => set({ search })} placeholder={def.search} />
        <DateRange from={filters.from || undefined} to={filters.to || undefined} today={today} onChange={(r) => set({ from: r.from, to: r.to, period: r.from || r.to ? '' : 'all' })} />
        <Select aria-label="Currency" value={params.currency ?? ''} onChange={(e) => set({ currency: e.target.value })}><option value="">Every currency</option>{settings?.currencies.map((c) => <option key={c}>{c}</option>)}</Select>
        {def.filters.includes('status') && <Select aria-label="Status" value={params.status ?? ''} onChange={(e) => set({ status: e.target.value })}><option value="">Any status</option>{STATUS_KEYS.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}</Select>}
        {def.filters.includes('payment') && <Select aria-label="Payment status" value={params.payment_status ?? ''} onChange={(e) => set({ payment_status: e.target.value })}><option value="">Any payment</option>{Object.entries(PAYMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}
        {def.filters.includes('type') && <Select aria-label="Order type" value={params.is_custom ?? ''} onChange={(e) => set({ is_custom: e.target.value })}><option value="">All types</option><option value="false">Standard</option><option value="true">Custom</option></Select>}
        {def.filters.includes('courier') && couriers.length > 0 && <Select aria-label="Courier" value={params.courier ?? ''} onChange={(e) => set({ courier: e.target.value })}><option value="">Any courier</option>{couriers.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>}
      </Filters>
      {query.data && query.data.totals.length > 0 && (
        <Card className="mb-4" title="Totals per currency" flush action={targets.length > 0 && <Select aria-label="Also show everything converted to" className="h-9 w-auto rounded-full text-sm md:h-9" value={params.consolidate_to ?? ''} onChange={(e) => set({ consolidate_to: e.target.value })}><option value="">Do not convert</option>{targets.map((c) => <option key={c} value={c}>Also convert to {c}</option>)}</Select>}>
          <ul className="divide-y divide-line">
            {query.data.totals.map((t) => (
              <li key={t.currency} className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4 sm:grid-cols-[5rem_repeat(4,1fr)] sm:px-6"><strong className="col-span-2 self-center sm:col-span-1">{t.currency}</strong>{def.totals.map(([label, key, kind]) => <div key={key}><p className="text-sm text-muted">{label}</p><p className={cn('num text-lg font-bold tracking-tight break-words', Number(t[key]) < 0 && 'text-bad')}>{show(t[key], kind, t.currency)}</p></div>)}</li>
            ))}
            {consolidated?.totals && <li className="grid grid-cols-2 gap-x-4 gap-y-3 bg-cream px-4 py-4 sm:grid-cols-[5rem_repeat(4,1fr)] sm:px-6"><strong className="col-span-2 self-center sm:col-span-1">All in {consolidated.currency}</strong>{def.totals.map(([label, key, kind]) => <div key={key}><p className="text-sm text-muted">{label}</p><p className="num text-lg font-bold tracking-tight break-words">{show(consolidated.totals![key], kind, consolidated.currency)}</p></div>)}</li>}
          </ul>
          {name === 'shipping' && query.data.totals.some((t) => Number(t.pending) > 0) && <p className="border-t border-line px-4 py-3 text-sm sm:px-6 text-muted">Margin covers only shipments whose courier expense is entered.</p>}
          {consolidated && (consolidated.missing_rates.length > 0
            ? <div className="p-4"><Notice tone="warn">No combined total: there is no rate for {consolidated.missing_rates.join(', ')} to {consolidated.currency}. An admin can add it in Settings.</Notice></div>
            : <p className="border-t border-line px-4 py-3 text-sm sm:px-6 text-muted">Converted with {consolidated.rates.map((r) => `1 ${r.from} = ${r.rate} ${r.to} (${r.source}, ${date(r.as_of)})`).join('; ') || 'no conversion, everything is already in this currency'}.</p>)}
        </Card>
      )}
      {query.data && <p className="mb-2 text-sm text-muted">{plural(query.data.total, 'row')}</p>}
      <DataTable query={query} columns={def.columns} rowKey={def.key} sort={params.sort ?? def.sort} onSort={(sort) => set({ sort })} onPage={(p) => set({ page: String(p) })}
        empty={<NothingFound filtered={Object.keys(params).some((k) => !['page', 'sort', 'period'].includes(k))} onClear={() => set({ ...Object.fromEntries(Object.keys(params).map((k) => [k, ''])), period: 'all' })} icon={ChartNoAxesColumn} title="Nothing in this period" text="Choose a wider period to see more." />} />
    </>
  );
};
