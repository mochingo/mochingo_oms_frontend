import { useFormContext } from 'react-hook-form';
import { Link } from 'react-router';
import { Field, Select } from '@/components/ui/controls';
import { Card } from '@/components/ui/feedback';
import { useOrderSources, useSalesPersons, useSave } from '@/hooks/useApi';
import { send } from '@/lib/api';
import { money } from '@/lib/format';
import { useAuth } from '@/stores/auth.store';
import type { Order, OrderSource } from '@/types';
import type { NewOrderValues } from './new-order';

/** What can be chosen, plus the entry the order already has, even if it is switched off by now. */
const Options = ({ list, none, current, name }: { list?: OrderSource[]; /** Shown while nothing is chosen. It cannot be chosen itself. */ none: string; current?: string | null; name?: string }) => {
  const active = list?.filter((x) => x.is_active || x._id === current) ?? [];
  return <>{!current && <option value="" disabled>{none}</option>}{current && !active.some((x) => x._id === current) && <option value={current}>{name}</option>}{active.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}</>;
};

/** Both are needed for every order, so an empty list says where they come from. */
export const SalePart = () => {
  const { register, formState: { errors } } = useFormContext<NewOrderValues>();
  const admin = useAuth((s) => s.user!.role === 'admin');
  const [persons, sources] = [useSalesPersons(), useOrderSources()];
  const setUp = (list?: OrderSource[]) => !list || list.some((x) => x.is_active) ? undefined : admin ? <Link to="/settings/sales" className="underline">Add them in Settings</Link> : 'The list is empty. Ask the admin to fill it.';
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Sales person" error={errors.sales_person?.message} hint={setUp(persons)}>{(a) => <Select {...a} {...register('sales_person')}><Options list={persons} none="Choose…" /></Select>}</Field>
      <Field label="Order source" error={errors.source?.message} hint={setUp(sources)}>{(a) => <Select {...a} {...register('source')}><Options list={sources} none="Choose…" /></Select>}</Field>
    </div>
  );
};

/** On the order's own page. */
export const SaleCard = ({ order: o }: { order: Order }) => {
  const edit = o.editable.sales;
  const [persons, sources] = [useSalesPersons(edit), useOrderSources(edit)];
  const save = useSave((change: { sales_person?: string; source?: string }) => send('patch', `/orders/${o._id}`, change), { success: 'Saved' });
  return (
    <Card title="Sale">
      {edit ? (
        <div className="space-y-4">
          <Field label="Sales person">{(a) => <Select {...a} value={o.sales_person ?? ''} disabled={save.isPending} onChange={(e) => save.mutate({ sales_person: e.target.value })}><Options list={persons} none="Nobody" current={o.sales_person} name={o.sales_person_name} /></Select>}</Field>
          <Field label="Order source">{(a) => <Select {...a} value={o.source ?? ''} disabled={save.isPending} onChange={(e) => save.mutate({ source: e.target.value })}><Options list={sources} none="Not set" current={o.source} name={o.source_name} /></Select>}</Field>
        </div>
      ) : <dl className="space-y-1.5">{[['Sales person', o.sales_person_name || 'Nobody'], ['Order source', o.source_name || 'Not set']].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="min-w-0 text-right break-words">{v}</dd></div>)}</dl>}
      {o.sales_person && o.incentive_amount !== undefined && <p className="mt-4 flex justify-between gap-4 border-t border-line pt-3"><span className="text-muted">Incentive, {o.incentive_percent}%</span><strong className="num">{money(o.incentive_amount, o.currency)}</strong></p>}
      {o.sales_person && o.incentive_amount !== undefined && ['cancelled', 'returned'].includes(o.status) && <p className="mt-1 text-sm text-muted">Not counted, because the order was {o.status}.</p>}
    </Card>
  );
};
