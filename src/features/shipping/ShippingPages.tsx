import { ExternalLink, MessageCircle, Pencil, Plus, Truck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/shared';
import { Button, Checkbox, Field, IconButton, Input, Select } from '@/components/ui/controls';
import { DataTable, DateRange, Filters, NothingFound, PageHeader, SearchBox, type Column } from '@/components/ui/data';
import { Badge, Card, Empty, ErrorState, Modal, Notice, Skeleton } from '@/components/ui/feedback';
import { StatusDialog } from '@/features/orders/StatusDialog';
import { useGet, useSave } from '@/hooks/useApi';
import { useChecked } from '@/hooks/useChecked';
import { useListParams } from '@/hooks/useListParams';
import { apiError, get, send } from '@/lib/api';
import { cn } from '@/lib/cn';
import { STATUS } from '@/lib/constants';
import { countryName, date, isoDay, money, plural } from '@/lib/format';
import { useCan } from '@/stores/auth.store';
import { useShippedMessage } from '@/stores/message.store';
import { toast } from '@/stores/toast.store';
import type { Courier, Order, OrderStatus, Page, ShipmentRow } from '@/types';
import { ExpenseDialog, ShippingDialog } from './ShippingDialogs';
import { ShippingTabs } from './ShippingTabs';

export const ShipmentsPage = () => {
  const { params, set } = useListParams();
  const can = useCan();
  const query = useGet<Page<ShipmentRow>>('/shipping', { limit: 20, ...params });
  const couriers = useGet<Courier[]>('/couriers').data ?? [];
  const [dialog, setDialog] = useState<{ kind: 'edit' | 'expense'; row: ShipmentRow } | null>(null);
  const [moving, setMoving] = useState<{ order: Order; to: OrderStatus } | null>(null);
  const [loading, setLoading] = useState('');
  const costs = can('shipping.expense');
  const tell = useShippedMessage((x) => x.show);
  const move = async (row: ShipmentRow, to: OrderStatus) => {
    setLoading(row._id);
    try { setMoving({ order: await get<Order>(`/orders/${row._id}`), to }); } catch (e) { toast.bad(apiError(e).message); }
    setLoading('');
  };
  const columns: Column<ShipmentRow>[] = [
    { header: 'Order', mobile: 'title', cell: (s) => <>{can('orders.view') ? <Link to={`/orders/${s._id}`} className="num font-bold whitespace-nowrap hover:underline">{s.order_number}</Link> : s.order_number}<span className="block text-sm font-normal text-muted">{s.customer_name}</span></> },
    { header: 'Destination', mobile: 'line', cell: (s) => <>{s.delivery_address.city}<span className="block text-sm text-muted">{countryName(s.delivery_address.country)}</span></> },
    { header: 'Status', mobile: 'side', cell: (s) => <StatusBadge status={s.status} /> },
    { header: 'Courier', mobile: 'line', skip: (s) => !s.shipping.courier_name && !s.shipping.tracking_id && !s.shipping.tracking_url, cell: (s) => <>{s.shipping.courier_name || '–'}{(s.shipping.tracking_id || s.shipping.tracking_url) && <span className="block text-sm">{s.shipping.tracking_url ? <a href={s.shipping.tracking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">{s.shipping.tracking_id || 'Track'}<ExternalLink className="size-3" /></a> : <span className="text-muted">{s.shipping.tracking_id}</span>}</span>}</> },
    { header: 'Shipped', sort: 'shipped_at', skip: (s) => !s.shipping.shipped_at, cell: (s) => <span className="whitespace-nowrap">{date(s.shipping.shipped_at)}</span> },
    ...(can('orders.view_amounts') ? [{ header: 'Collected', right: true, cell: (s: ShipmentRow) => money(s.shipping_charged, s.currency) }] : []),
    ...(costs ? [
      { header: 'Expense', right: true, skip: (s: ShipmentRow) => !s.shipping.shipped_at, cell: (s: ShipmentRow) => s.shipping.shipped_at ? <Button size="sm" variant={s.shipping.actual_expense === null ? 'secondary' : 'ghost'} className="num" onClick={() => setDialog({ kind: 'expense', row: s })}>{s.shipping.actual_expense === null ? 'Enter' : money(s.shipping.actual_expense, s.currency)}</Button> : '–' },
      { header: 'Margin', right: true, skip: (s: ShipmentRow) => s.shipping.margin == null, cell: (s: ShipmentRow) => <strong className={cn((s.shipping.margin ?? 0) < 0 && 'text-bad')}>{money(s.shipping.margin, s.currency)}</strong> },
    ] : []),
    ...(can('shipping.update') ? [{ header: 'Mark as', mobile: 'foot' as const, cell: (s: ShipmentRow) => (
      <span className="inline-flex items-center gap-1">
        {can('orders.view') && (s.status === 'packed' || s.status === 'shipped') && <Button size="sm" busy={loading === s._id} onClick={() => void move(s, s.status === 'packed' ? 'shipped' : 'delivered')}><span className="@3xl:sr-only">Mark as </span><span className="@3xl:first-letter:uppercase @3xl:inline-block">{s.status === 'packed' ? 'shipped' : 'delivered'}</span></Button>}
        {s.status === 'shipped' && <IconButton label={`Message for ${s.customer_name}`} onClick={() => tell({ name: s.customer_name, whatsapp: s.whatsapp, order_number: s.order_number, courier: s.shipping.courier_name, tracking_id: s.shipping.tracking_id, tracking_url: s.shipping.tracking_url, expected: s.shipping.expected_delivery_at })}><MessageCircle /></IconButton>}
        <IconButton label={`Edit shipping of ${s.order_number}`} onClick={() => setDialog({ kind: 'edit', row: s })}><Pencil /></IconButton>
      </span>
    ) }] : []),
  ];
  return (
    <>
      <PageHeader title="Shipping" text={query.data && plural(query.data.total, 'shipment')} />
      <ShippingTabs />
      <Filters>
        <SearchBox value={params.search} onChange={(search) => set({ search })} placeholder="Order, customer or tracking ID" />
        <DateRange from={params.from} to={params.to} today={isoDay()} onChange={(r) => set({ from: r.from, to: r.to })} />
        <Select aria-label="Status" value={params.status ?? ''} onChange={(e) => set({ status: e.target.value })}><option value="">Any status</option>{(['packed', 'shipped', 'delivered', 'returned'] as const).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}</Select>
        {couriers.length > 0 && <Select aria-label="Courier" value={params.courier ?? ''} onChange={(e) => set({ courier: e.target.value })}><option value="">Any courier</option>{couriers.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>}
        {costs && <Checkbox label="Expense missing" className="px-1" checked={params.missing_expense === 'true'} onChange={(e) => set({ missing_expense: e.target.checked ? 'true' : '' })} />}
      </Filters>
      <DataTable query={query} columns={columns} rowKey={(s) => s._id} sort={params.sort ?? '-order_date'} onSort={(sort) => set({ sort })} onPage={(p) => set({ page: String(p) })}
        empty={<NothingFound filtered={['search', 'from', 'to', 'status', 'courier', 'missing_expense'].some((k) => params[k])} onClear={() => set({ search: '', from: '', to: '', status: '', courier: '', missing_expense: '' })} icon={Truck} title="Nothing to ship yet" text="Orders appear here once they are packed." />} />
      {dialog?.kind === 'edit' && <ShippingDialog order={dialog.row} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'expense' && <ExpenseDialog order={dialog.row} onClose={() => setDialog(null)} />}
      {moving && <StatusDialog order={moving.order} to={moving.to} onClose={() => setMoving(null)} />}
    </>
  );
};

const CourierForm = ({ courier, onClose }: { courier?: Courier; onClose: () => void }) => {
  const [v, setV] = useState({ name: courier?.name ?? '', tracking_url_template: courier?.tracking_url_template ?? '', contact: courier?.contact ?? '', is_active: courier?.is_active ?? true });
  const save = useSave(() => (courier ? send('patch', `/couriers/${courier._id}`, v) : send('post', '/couriers', v)), { success: courier ? 'Courier updated' : 'Courier added', inlineError: true, onDone: onClose });
  const { errors, notice, submit, refuse } = useChecked(v, (x) => ({
    name: !x.name.trim() ? 'Enter the company name' : x.name.trim().length < 2 && 'At least 2 letters',
    tracking_url_template: x.tracking_url_template.trim() && (!/^https?:\/\//.test(x.tracking_url_template.trim()) ? 'Start with https://' : !x.tracking_url_template.includes('{tracking_id}') && 'Put {tracking_id} where the tracking number belongs'),
  }));
  return (
    <Modal title={courier ? 'Edit courier' : 'New courier'} onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>{courier ? 'Save changes' : 'Add courier'}</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      <Field label="Company name" error={errors.name}>{(a) => <Input {...a} maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
      <Field label="Tracking link pattern" optional error={errors.tracking_url_template} hint="Write {tracking_id} where the number goes. Tracking links are then filled in for you.">{(a) => <Input {...a} maxLength={1000} placeholder="https://courier.example/track/{tracking_id}" value={v.tracking_url_template} onChange={(e) => setV({ ...v, tracking_url_template: e.target.value })} />}</Field>
      <Field label="Contact" optional error={errors.contact}>{(a) => <Input {...a} maxLength={200} value={v.contact} onChange={(e) => setV({ ...v, contact: e.target.value })} />}</Field>
      <Checkbox label="Active" hint="Inactive couriers stay on old orders and cannot be chosen for new ones." checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />
    </Modal>
  );
};
export const CouriersPage = () => {
  const { data, error, refetch } = useGet<Courier[]>('/couriers');
  const manage = useCan()('couriers.manage');
  const [editing, setEditing] = useState<Courier | true | null>(null);
  return (
    <>
      <PageHeader title="Shipping">{manage && <Button onClick={() => setEditing(true)}><Plus className="size-4" />Add courier</Button>}</PageHeader>
      <ShippingTabs />
      <Card flush>
        {error ? <ErrorState error={error} retry={refetch} /> : !data ? <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : !data.length ? <Empty icon={Truck} title="No couriers yet" text="Add the courier companies you use before shipping the first order." /> : (
          <ul className="divide-y divide-line">{data.map((c) => <li key={c._id} className="flex items-center gap-3 px-4 py-4 sm:px-6"><div className="min-w-0 flex-1"><p className="font-medium">{c.name}</p>{c.contact && <p className="text-soft">{c.contact}</p>}<p className="text-sm break-all text-muted">{c.tracking_url_template || 'No tracking link pattern'}</p></div><Badge tone={c.is_active ? 'good' : 'plain'}>{c.is_active ? 'Active' : 'Inactive'}</Badge>{manage && <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil /></IconButton>}</li>)}</ul>
        )}
      </Card>
      {editing && <CourierForm courier={editing === true ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
};
