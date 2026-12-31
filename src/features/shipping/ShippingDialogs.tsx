import { useState } from 'react';
import { Button, Field, Input, Select, Textarea } from '@/components/ui/controls';
import { Modal, Notice } from '@/components/ui/feedback';
import { useGet, useSave } from '@/hooks/useApi';
import { useChecked } from '@/hooks/useChecked';
import { send } from '@/lib/api';
import { amountProblem, dayProblem, linkProblem } from '@/lib/form';
import { isoDay, major, minor, money } from '@/lib/format';
import type { Courier, OrderStatus, Shipping } from '@/types';

export interface Shipment { _id: string; order_number: string; currency: string; status: OrderStatus; shipping_charged?: number; shipping?: Shipping }

export const ShippingDialog = ({ order, onClose }: { order: Shipment; onClose: () => void }) => {
  const s = order.shipping!;
  const day = (d: string | null) => (d ? isoDay(d) : '');
  const [v, setV] = useState({ courier: s.courier ?? '', tracking_id: s.tracking_id, tracking_url: s.tracking_url, shipped_at: day(s.shipped_at), expected_delivery_at: day(s.expected_delivery_at), delivered_at: day(s.delivered_at), notes: s.notes });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const couriers = useGet<Courier[]>('/couriers');
  const save = useSave(() => send('patch', `/shipping/${order._id}`, {
    ...(v.courier ? { courier: v.courier } : {}), tracking_id: v.tracking_id,
    // Untouched links are left to the server, which rebuilds them when the tracking ID changes.
    ...(v.tracking_url !== s.tracking_url ? { tracking_url: v.tracking_url } : {}),
    ...(v.shipped_at && v.shipped_at !== day(s.shipped_at) ? { shipped_at: v.shipped_at } : {}), ...(v.delivered_at && v.delivered_at !== day(s.delivered_at) ? { delivered_at: v.delivered_at } : {}),
    expected_delivery_at: v.expected_delivery_at || null, notes: v.notes,
  }), { success: 'Shipping updated', inlineError: true, onDone: onClose });
  // Orders shipped before the tracking ID was required may stay without one.
  const needsTracking = Boolean(s.shipped_at && s.tracking_id);
  const { errors, notice, submit, refuse } = useChecked(v, (x) => ({
    tracking_id: needsTracking && !x.tracking_id.trim() ? 'A shipped order needs its tracking ID' : x.tracking_id.trim().length > 120 && 'At most 120 characters',
    tracking_url: linkProblem(x.tracking_url),
    shipped_at: s.shipped_at && dayProblem(x.shipped_at),
    expected_delivery_at: x.expected_delivery_at && (dayProblem(x.expected_delivery_at, { future: true }) || (x.shipped_at && x.expected_delivery_at < x.shipped_at && 'This is before the shipping date')),
    delivered_at: s.delivered_at && (dayProblem(x.delivered_at) || (x.shipped_at && x.delivered_at < x.shipped_at && 'This is before the shipping date')),
    notes: x.notes.length > 2000 && 'At most 2000 characters',
  }));
  return (
    <Modal title={`Shipping for ${order.order_number}`} onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>Save</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Courier company" error={errors.courier}>{(a) => <Select {...a} value={v.courier} onChange={set('courier')}><option value="" disabled>Choose…</option>{couriers.data?.filter((c) => c.is_active || c._id === v.courier).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>}</Field>
        <Field label="Tracking ID" optional={!needsTracking} error={errors.tracking_id}>{(a) => <Input {...a} value={v.tracking_id} onChange={set('tracking_id')} />}</Field>
        <Field label="Tracking link" optional error={errors.tracking_url} className="sm:col-span-2">{(a) => <Input type="url" {...a} value={v.tracking_url} onChange={set('tracking_url')} />}</Field>
        {s.shipped_at && <Field label="Shipping date" error={errors.shipped_at}>{(a) => <Input type="date" max={isoDay()} {...a} value={v.shipped_at} onChange={set('shipped_at')} />}</Field>}
        <Field label="Expected delivery" optional error={errors.expected_delivery_at}>{(a) => <Input type="date" {...a} value={v.expected_delivery_at} onChange={set('expected_delivery_at')} />}</Field>
        {s.delivered_at && <Field label="Delivery date" error={errors.delivered_at}>{(a) => <Input type="date" max={isoDay()} {...a} value={v.delivered_at} onChange={set('delivered_at')} />}</Field>}
        <Field label="Shipping notes" optional error={errors.notes} className="sm:col-span-2">{(a) => <Textarea rows={2} {...a} value={v.notes} onChange={set('notes')} />}</Field>
      </div>
    </Modal>
  );
};

export const ExpenseDialog = ({ order, onClose }: { order: Shipment; onClose: () => void }) => {
  const [value, setValue] = useState(order.shipping?.actual_expense?.toString() ?? '');
  const save = useSave(() => send('put', `/shipping/${order._id}/expense`, { actual_expense: Number(value) }), { success: 'Courier expense saved', inlineError: true, onDone: onClose });
  const problem = amountProblem(value, 'Enter what the courier charged, or 0');
  const { errors, notice, submit, refuse } = useChecked({ actual_expense: value }, () => ({ actual_expense: problem }));
  const c = order.currency;
  return (
    <Modal title={`Courier expense for ${order.order_number}`} size="sm" onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>Save expense</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      <Field label={`What the courier charged (${c})`} error={errors.actual_expense} hint={c !== 'INR' ? `Enter it in ${c}, the currency of this order.` : undefined}>{(a) => <Input type="number" inputMode="decimal" step="any" min={0} className="num" {...a} value={value} onChange={(e) => setValue(e.target.value)} />}</Field>
      {order.shipping_charged !== undefined && (
        <dl className="num grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-line pt-3"><dt className="text-muted">Collected from customer</dt><dd className="text-right">{money(order.shipping_charged, c)}</dd><dt className="font-bold">Shipping margin</dt><dd className="text-right font-bold">{!problem ? money(major(minor(order.shipping_charged, c) - minor(Number(value), c), c), c) : '–'}</dd></dl>
      )}
    </Modal>
  );
};
