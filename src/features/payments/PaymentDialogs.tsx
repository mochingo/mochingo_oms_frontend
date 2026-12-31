import { useRef, useState } from 'react';
import { Button, Field, Input, Segmented, Select, Textarea } from '@/components/ui/controls';
import { Modal, Notice } from '@/components/ui/feedback';
import { useEmployees, useSave, useSettings } from '@/hooks/useApi';
import { useChecked } from '@/hooks/useChecked';
import { send } from '@/lib/api';
import { METHODS } from '@/lib/constants';
import { amountProblem, dayProblem, reasonProblem } from '@/lib/form';
import { isoDay, minor, money } from '@/lib/format';
import { useAuth } from '@/stores/auth.store';
import type { Payment } from '@/types';

/** Records a new payment, or corrects one: the old entry is reversed and stays visible. */
export const PaymentDialog = ({ order, payment, note, onClose }: { note?: string; order?: { _id: string; order_number: string; currency: string; balance?: number }; payment?: Payment; onClose: () => void }) => {
  const me = useAuth((s) => s.user!.id);
  const employees = useEmployees();
  const currency = payment?.currency ?? order!.currency;
  const [amount, setAmount] = useState(payment ? String(payment.amount) : order!.balance! > 0 ? String(order!.balance) : '');
  const [method, setMethod] = useState<string>(payment?.method ?? 'upi');
  const [day, setDay] = useState(payment ? isoDay(payment.paid_at) : isoDay());
  const [reference, setReference] = useState(payment?.reference ?? '');
  const [receiver, setReceiver] = useState('');
  const [notes, setNotes] = useState(payment?.notes ?? '');
  const [reason, setReason] = useState('');
  const requestId = useRef(crypto.randomUUID());
  const save = useSave((body: Record<string, unknown>) => (payment ? send('post', `/payments/${payment._id}/correct`, body) : send('post', '/payments', { ...body, order: order!._id, request_id: requestId.current })), {
    success: payment ? 'Payment corrected' : 'Payment recorded', inlineError: true, onDone: onClose,
  });
  const mayExceed = useSettings()?.allow_overpayment ?? true;
  const { errors, notice, submit, refuse } = useChecked({ amount, paid_at: day, reference, received_by: receiver, notes, reason }, (v) => ({
    amount: amountProblem(v.amount, 'Enter the amount') || (minor(Number(v.amount), currency) <= 0 && 'Enter more than zero')
      || (!payment && !mayExceed && minor(Number(v.amount), currency) > minor(order!.balance ?? 0, currency) && `Only ${money(order!.balance, currency)} is still open`),
    paid_at: dayProblem(v.paid_at),
    reason: payment && reasonProblem(v.reason),
  }));
  return (
    <Modal title={payment ? 'Correct payment' : 'Record payment'} onClose={onClose} onSubmit={submit(() => {
      const sameDay = payment && isoDay(payment.paid_at) === day;
      save.mutate({ amount: Number(amount), method, ...(sameDay ? {} : { paid_at: day }), reference, notes, ...(receiver || !payment ? { received_by: receiver || me } : {}), ...(payment ? { reason } : {}) }, { onError: refuse });
    })} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>{payment ? 'Save correction' : 'Record payment'}</Button></>}>
      <p className="text-soft">{payment ? <>The entry of {money(payment.amount, currency)} on {payment.order_number} is marked as reversed, and this one replaces it.</> : <>{order!.order_number}: {money(order!.balance, currency)} still open.{note && ` ${note}`}</>}</p>
      {notice && <Notice>{notice}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><p className="mb-1.5 text-sm font-medium" aria-hidden>How was it paid?</p><Segmented label="How was it paid?" value={method} onChange={setMethod} options={Object.entries(METHODS).map(([value, label]) => ({ value, label: value === 'bank_transfer' ? 'Bank' : label }))} /></div>
        <Field label={`Amount (${currency})`} error={errors.amount}>{(a) => <Input type="number" inputMode="decimal" step="any" min={0} className="num" {...a} value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label="Payment date" error={errors.paid_at}>{(a) => <Input type="date" max={isoDay()} {...a} value={day} onChange={(e) => setDay(e.target.value)} />}</Field>
        <Field label="Received by" error={errors.received_by}>{(a) => <Select {...a} value={receiver || (payment ? '' : me)} onChange={(e) => setReceiver(e.target.value)}>{payment && <option value="">{payment.received_by_name} (unchanged)</option>}{employees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}</Field>
        <Field label="Transaction or reference ID" optional error={errors.reference}>{(a) => <Input {...a} maxLength={160} value={reference} onChange={(e) => setReference(e.target.value)} />}</Field>
        <Field label="Notes" optional error={errors.notes} className="sm:col-span-2">{(a) => <Textarea rows={2} {...a} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        {payment && <Field label="Reason for the correction" error={errors.reason} className="sm:col-span-2">{(a) => <Input {...a} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>}
      </div>
    </Modal>
  );
};
export const ReverseDialog = ({ payment, onClose }: { payment: Payment; onClose: () => void }) => {
  const [reason, setReason] = useState('');
  const save = useSave(() => send('post', `/payments/${payment._id}/reverse`, { reason }), { success: 'Payment reversed', inlineError: true, onDone: onClose });
  const { errors, notice, submit, refuse } = useChecked({ reason }, (v) => ({ reason: reasonProblem(v.reason) }));
  return (
    <Modal title="Reverse payment" size="sm" onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Go back</Button><Button type="submit" variant="danger" busy={save.isPending}>Reverse payment</Button></>}>
      <p className="text-soft">{money(payment.amount, payment.currency)} on {payment.order_number} will no longer count as paid. The entry stays in the history.</p>
      {notice && <Notice>{notice}</Notice>}
      <Field label="Reason" error={errors.reason}>{(a) => <Input {...a} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
    </Modal>
  );
};
