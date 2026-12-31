import { ExternalLink } from 'lucide-react';
import { useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/controls';
import { Modal, Notice } from '@/components/ui/feedback';
import { useGet } from '@/hooks/useApi';
import { statusOf } from '@/lib/constants';
import { phoneProblem } from '@/lib/form';
import { dateTime } from '@/lib/format';
import type { Customer, SameOrder } from '@/types';
import type { NewOrderValues } from './new-order';

/** Looks while the form is filled in, so nobody types a whole order that is there already. The server looks again when it is saved. */
export const useSameOrders = (customer: Customer | null, draft?: string): SameOrder[] => {
  const [who, whatsapp, items] = useWatch<NewOrderValues, ['who', 'person.whatsapp', 'items']>({ name: ['who', 'person.whatsapp', 'items'] });
  const number = who === 'new' && !phoneProblem(whatsapp ?? '') ? whatsapp : '';
  const enabled = Boolean(customer || number);
  const { data, isPlaceholderData } = useGet<SameOrder[]>('/orders/same', { customer: customer?._id, whatsapp: customer ? '' : number, variants: [...new Set(items.map((i) => i.variant))].sort().join(','), draft }, { enabled });
  return enabled && data && !isPlaceholderData ? data : [];
};

const Line = ({ same: s }: { same: SameOrder }) => (
  <p>
    {s.kind === 'draft' ? <strong>Unfinished order</strong> : <><strong className="num">{s.order_number}</strong>{s.products.length > 0 && ` with ${s.products.join(', ')}`}</>}
    {`, ${s.kind === 'draft' ? 'saved' : 'added'} ${dateTime(s.created_at)} by ${s.created_by_name}`}{s.status && `, now ${statusOf(s.status, s.pickup).label.toLowerCase()}`}.
    {/* In a new tab, because the form behind this is not saved. */}
    {s.id && <a href={s.kind === 'draft' ? `/orders/new?draft=${s.id}` : `/orders/${s.id}`} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-1 font-medium underline">Open it<ExternalLink className="size-3.5" aria-hidden /></a>}
  </p>
);
const List = ({ same }: { same: SameOrder[] }) => <div className="mt-1 space-y-1">{same.map((s, i) => <Line key={s.id ?? i} same={s} />)}</div>;

export const SameOrderNotice = ({ same, kind }: { same: SameOrder[]; kind: SameOrder['kind'] }) => {
  const shown = same.filter((s) => s.kind === kind);
  return shown.length ? <div role="status" className="rise mb-3"><Notice tone="warn"><p className="font-bold">{kind === 'draft' ? 'This customer has an unfinished order' : 'Is this order already there?'}</p><List same={shown} /></Notice></div> : null;
};
export const SameOrderDialog = ({ same, busy, onSave, onClose }: { same: SameOrder[]; busy: boolean; onSave: () => void; onClose: () => void }) => (
  <Modal title="Is this the same order?" onClose={onClose} footer={<><Button variant="secondary" onClick={onSave} busy={busy}>Save anyway</Button><Button data-first onClick={onClose}>Go back</Button></>}>
    <p className="text-soft">{same.some((s) => s.kind === 'order') ? 'This customer already has an order with the same product from the last 2 days.' : 'Somebody already started an order for this customer.'} The new order is not saved yet.</p>
    <Notice tone="warn"><List same={same} /></Notice>
    <p className="text-soft">If the customer really wants it once more, press “Save anyway”.</p>
  </Modal>
);
