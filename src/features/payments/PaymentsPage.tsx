import { CreditCard } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Select } from '@/components/ui/controls';
import { DataTable, DateRange, Filters, NothingFound, PageHeader, SearchBox, type Column } from '@/components/ui/data';
import { Badge } from '@/components/ui/feedback';
import { useGet, useSettings } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { METHODS } from '@/lib/constants';
import { date, isoDay, money, plural } from '@/lib/format';
import { useCan } from '@/stores/auth.store';
import type { Page, Payment } from '@/types';
import { PaymentDialog, ReverseDialog } from './PaymentDialogs';

export const PaymentsPage = () => {
  const { params, set } = useListParams();
  const can = useCan();
  const settings = useSettings();
  const query = useGet<Page<Payment> & { totals: { currency: string; amount: number }[] }>('/payments', { limit: 25, ...params });
  const [dialog, setDialog] = useState<{ kind: 'correct' | 'reverse'; payment: Payment } | null>(null);
  const columns: Column<Payment>[] = [
    { header: 'Order', mobile: 'title', cell: (p) => <>{can('orders.view') ? <Link to={`/orders/${p.order}`} className="num font-bold whitespace-nowrap hover:underline">{p.order_number}</Link> : p.order_number}<span className="block text-sm font-normal text-muted">{p.customer_name}</span></> },
    { header: 'Amount', sort: 'amount', right: true, mobile: 'side', cell: (p) => <strong className={p.status === 'reversed' ? 'font-normal text-muted line-through' : ''}>{money(p.amount, p.currency)}</strong> },
    { header: 'Method', mobile: 'line', cell: (p) => METHODS[p.method] },
    { header: 'Date', sort: 'paid_at', mobile: 'line', cell: (p) => <span className="whitespace-nowrap">{date(p.paid_at)}</span> },
    { header: 'Reference', skip: (p) => !p.reference, cell: (p) => <span className="break-all">{p.reference || '–'}</span> },
    { header: 'Received by', cell: (p) => p.received_by_name },
    { header: 'Status', mobile: 'line', skip: (p) => p.status !== 'reversed' && !p.corrects, cell: (p) => <Badge tone={p.status === 'reversed' ? 'bad' : 'good'}>{p.status === 'reversed' ? 'Reversed' : p.corrects ? 'Received (correction)' : 'Received'}</Badge> },
    ...(can('payments.correct') ? [{ header: 'Change', mobile: 'foot' as const, cell: (p: Payment) => p.status === 'reversed' ? <span className="text-sm text-muted">{p.reversal_reason}</span> : <span className="inline-flex"><Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'correct', payment: p })}>Correct</Button><Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'reverse', payment: p })}>Reverse</Button></span> }] : []),
  ];
  const totals = query.data?.totals ?? [];
  return (
    <>
      <PageHeader title="Payments" text={query.data && <>{plural(query.data.total, 'entry', 'entries')}{totals.length > 0 && <>, received <strong className="num text-ink">{totals.map((t) => money(t.amount, t.currency)).join(' · ')}</strong></>}</>} />
      <Filters>
        <SearchBox value={params.search} onChange={(search) => set({ search })} placeholder="Order, customer or reference" />
        <DateRange from={params.from} to={params.to} today={isoDay()} onChange={(r) => set({ from: r.from, to: r.to })} />
        <Select aria-label="Method" value={params.method ?? ''} onChange={(e) => set({ method: e.target.value })}><option value="">Any method</option>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select aria-label="Status" value={params.status ?? ''} onChange={(e) => set({ status: e.target.value })}><option value="">Any status</option><option value="successful">Received</option><option value="reversed">Reversed</option></Select>
        {(settings?.currencies.length ?? 0) > 1 && <Select aria-label="Currency" value={params.currency ?? ''} onChange={(e) => set({ currency: e.target.value })}><option value="">Any currency</option>{settings!.currencies.map((c) => <option key={c}>{c}</option>)}</Select>}
      </Filters>
      <DataTable query={query} columns={columns} rowKey={(p) => p._id} sort={params.sort ?? '-paid_at'} onSort={(sort) => set({ sort })} onPage={(p) => set({ page: String(p) })}
        empty={<NothingFound filtered={['search', 'from', 'to', 'method', 'status', 'currency'].some((k) => params[k])} onClear={() => set({ search: '', from: '', to: '', method: '', status: '', currency: '' })} icon={CreditCard} title="No payments yet" text="Payments are recorded on the order they belong to." />} />
      {dialog?.kind === 'correct' && <PaymentDialog payment={dialog.payment} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'reverse' && <ReverseDialog payment={dialog.payment} onClose={() => setDialog(null)} />}
    </>
  );
};
