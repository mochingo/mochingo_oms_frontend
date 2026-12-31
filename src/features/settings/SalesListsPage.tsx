import { Megaphone, Pencil, Plus, UserRound, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button, Checkbox, Field, IconButton, Input } from '@/components/ui/controls';
import { LinkTabs, PageHeader } from '@/components/ui/data';
import { Badge, Card, Empty, Modal, Notice, Skeleton } from '@/components/ui/feedback';
import { useOrderSources, useSalesPersons, useSave } from '@/hooks/useApi';
import { useChecked } from '@/hooks/useChecked';
import { send } from '@/lib/api';
import type { OrderSource, SalesPerson } from '@/types';
import { useSettingsTabs } from './tabs';

type Kind = 'person' | 'source';
const TEXT = {
  person: { path: '/sales-persons', noun: 'sales person', off: 'Switched-off sales persons stay on old orders and cannot be chosen for new ones.' },
  source: { path: '/order-sources', noun: 'order source', off: 'Switched-off sources stay on old orders and cannot be chosen for new ones.' },
};
const percentProblem = (text: string) =>
  text.trim() === '' || Number.isNaN(Number(text)) ? 'Enter the percentage, or 0' : Number(text) < 0 || Number(text) > 100 ? 'Between 0 and 100' : !/^\d+(\.\d{1,2})?$/.test(text.trim()) ? 'At most 2 decimals' : '';
/** The dialog opens on this box. React's own autoFocus is too early for that: the dialog moves the focus when it opens. */
const startHere = (el: HTMLInputElement | null) => el?.setAttribute('autofocus', '');

const EntryForm = ({ kind, entry, onClose }: { kind: Kind; entry?: SalesPerson; onClose: () => void }) => {
  const { path, noun, off } = TEXT[kind];
  const person = kind === 'person';
  const [v, setV] = useState({ name: entry?.name ?? '', incentive_percent: entry?.incentive_percent === undefined ? '' : String(entry.incentive_percent), is_active: entry?.is_active ?? true });
  const save = useSave(() => {
    const body = { name: v.name.trim(), is_active: v.is_active, ...(person ? { incentive_percent: Number(v.incentive_percent) } : {}) };
    return entry ? send('patch', `${path}/${entry._id}`, body) : send('post', path, body);
  }, { success: entry ? 'Saved' : `${v.name.trim()} added`, inlineError: true, onDone: onClose });
  const { errors, notice, submit, refuse } = useChecked(v, (x) => ({
    name: !x.name.trim() ? 'Enter the name' : x.name.trim().length < 2 && 'At least 2 letters',
    incentive_percent: person && percentProblem(x.incentive_percent),
  }));
  return (
    <Modal title={`${entry ? 'Edit' : 'New'} ${noun}`} size="sm" onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>{entry ? 'Save changes' : `Add ${noun}`}</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      <Field label="Name" error={errors.name}>{(a) => <Input {...a} ref={startHere} autoComplete="off" maxLength={120} placeholder={person ? '' : 'Meta ads'} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
      {person && (
        <Field label="Incentive (%)" error={errors.incentive_percent} hint={entry ? 'A new percentage counts for new orders. Orders that exist keep theirs.' : 'Of the product amount after discount, without shipping.'}>
          {(a) => <Input type="number" inputMode="decimal" step="any" min={0} max={100} className="num" {...a} value={v.incentive_percent} onChange={(e) => setV({ ...v, incentive_percent: e.target.value })} />}
        </Field>
      )}
      {entry && <Checkbox label="Active" hint={off} checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />}
    </Modal>
  );
};

const List = ({ title, icon, text, empty, data, onAdd, onEdit, footer }: { title: string; icon: LucideIcon; text: string; empty: string; data?: (OrderSource & SalesPerson)[]; onAdd: () => void; onEdit: (x: SalesPerson) => void; footer?: ReactNode }) => (
  <Card title={title} flush action={<Button size="sm" variant="secondary" onClick={onAdd}><Plus className="size-4" />Add</Button>}>
    {!data ? <div className="space-y-3 p-5"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : !data.length ? <Empty icon={icon} title={empty} text={text} /> : (
      <>
        <ul className="divide-y divide-line">
          {data.map((x) => (
            <li key={x._id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <p className="min-w-0 flex-1 font-medium break-words">{x.name}</p>
              {!x.is_active && <Badge tone="plain">Inactive</Badge>}
              {x.incentive_percent !== undefined && <strong className="num">{x.incentive_percent}%</strong>}
              <IconButton label={`Edit ${x.name}`} onClick={() => onEdit(x)}><Pencil /></IconButton>
            </li>
          ))}
        </ul>
        {footer}
      </>
    )}
  </Card>
);

export const SalesListsPage = () => {
  const tabs = useSettingsTabs();
  const persons = useSalesPersons();
  const sources = useOrderSources();
  const [open, setOpen] = useState<{ kind: Kind; entry?: SalesPerson } | null>(null);
  return (
    <div className="max-w-4xl"><PageHeader title="Settings" /><LinkTabs label="Settings" tabs={tabs} />
      <div className="grid items-start gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <List title="Sales persons" icon={UserRound} empty="No sales persons yet" text="Add each person with their incentive percentage. They then appear in the order form." data={persons} onAdd={() => setOpen({ kind: 'person' })} onEdit={(entry) => setOpen({ kind: 'person', entry })}
          footer={<p className="border-t border-line px-4 py-3 text-sm sm:px-6"><Link to="/reports/incentives" className="tap font-medium underline">See what everybody earned</Link></p>} />
        <List title="Order sources" icon={Megaphone} empty="No order sources yet" text="Add where your orders come from, like Meta ads or Organic video." data={sources} onAdd={() => setOpen({ kind: 'source' })} onEdit={(entry) => setOpen({ kind: 'source', entry })} />
      </div>
      {open && <EntryForm kind={open.kind} entry={open.entry} onClose={() => setOpen(null)} />}
    </div>
  );
};
