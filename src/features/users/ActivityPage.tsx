import { ScrollText } from 'lucide-react';
import { Link } from 'react-router';
import { Select } from '@/components/ui/controls';
import { DataTable, DateRange, Filters, LinkTabs, NothingFound, PageHeader, SearchBox, type Column } from '@/components/ui/data';
import { useEmployees, useGet } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { dateTime, isoDay, words } from '@/lib/format';
import { useAuth } from '@/stores/auth.store';
import type { ActivityLog, Page } from '@/types';
import { TEAM_TABS } from './tabs';

const LINKS: Record<string, string> = { order: '/orders/', customer: '/customers/', product: '/products/' };
const text = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return 'empty';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return dateTime(v);
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 160 ? `${s.slice(0, 160)}…` : s;
};
const isChange = (v: unknown): v is { from: unknown; to: unknown } => typeof v === 'object' && v !== null && 'from' in v && 'to' in v;
const filled = (value: Record<string, unknown>) => Object.entries(value).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false);
const Changes = ({ value }: { value: Record<string, unknown> }) => {
  const rows = filled(value);
  if (!rows.length) return <span className="text-muted">–</span>;
  return (
    <details><summary className="text-sm underline">{rows.map(([k]) => words(k)).slice(0, 3).join(', ')}{rows.length > 3 && ` and ${rows.length - 3} more`}</summary>
      <dl className="mt-2 max-w-md space-y-1.5 text-left text-sm">{rows.map(([k, v]) => <div key={k}><dt className="text-muted">{words(k)}</dt><dd className="break-words">{isChange(v) ? <>{text(v.from)} → <strong className="font-medium">{text(v.to)}</strong></> : text(v)}</dd></div>)}</dl>
    </details>
  );
};
const columns: Column<ActivityLog>[] = [
  { header: 'What', mobile: 'title', cell: (l) => <span className="font-medium">{words(l.action)}</span> },
  { header: 'Employee', mobile: 'line', cell: (l) => l.employee_name },
  { header: 'On', mobile: 'line', skip: (l) => !l.entity_label, cell: (l) => (LINKS[l.entity_type] && !l.action.endsWith('.deleted') ? <Link to={`${LINKS[l.entity_type]}${l.entity_id}`} className="num underline">{l.entity_label}</Link> : <span className="break-all">{l.entity_label || '–'}</span>) },
  { header: 'Details', mobile: 'sub', skip: (l) => !filled(l.changes).length, cell: (l) => <Changes value={l.changes} /> },
  { header: 'When', mobile: 'line', cell: (l) => <span className="whitespace-nowrap text-muted">{dateTime(l.at)}</span> },
];
export const ActivityPage = () => {
  const { params, set } = useListParams();
  const admin = useAuth((s) => s.user?.role === 'admin');
  const query = useGet<Page<ActivityLog> & { actions: string[] }>('/activity-logs', { limit: 30, ...params });
  const employees = useEmployees();
  return (
    <>
      <PageHeader title="Team" text="Everything employees did. Entries cannot be changed or deleted here." />
      {admin && <LinkTabs label="Team" tabs={TEAM_TABS} />}
      <Filters>
        <SearchBox value={params.search} onChange={(search) => set({ search })} placeholder="Order, customer, product, employee" />
        <DateRange from={params.from} to={params.to} today={isoDay()} onChange={(r) => set({ from: r.from, to: r.to })} />
        <Select aria-label="Employee" value={params.employee ?? ''} onChange={(e) => set({ employee: e.target.value })}><option value="">Everyone</option>{employees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
        <Select aria-label="Action" value={params.action ?? ''} onChange={(e) => set({ action: e.target.value })}><option value="">Every action</option>{query.data?.actions.map((a) => <option key={a} value={a}>{words(a)}</option>)}</Select>
      </Filters>
      <DataTable query={query} columns={columns} rowKey={(l) => l._id} onPage={(p) => set({ page: String(p) })} empty={<NothingFound filtered={['search', 'from', 'to', 'employee', 'action'].some((k) => params[k])} onClear={() => set({ search: '', from: '', to: '', employee: '', action: '' })} icon={ScrollText} title="No activity yet" />} />
    </>
  );
};
