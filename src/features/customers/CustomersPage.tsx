import { Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Avatar } from '@/components/shared';
import { Button, Select } from '@/components/ui/controls';
import { DataTable, Filters, NothingFound, PageHeader, SearchBox, type Column } from '@/components/ui/data';
import { useGet } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { COUNTRIES } from '@/lib/constants';
import { countryName, date, money, plural } from '@/lib/format';
import { useCan } from '@/stores/auth.store';
import type { Customer, CustomerTotals, Page } from '@/types';
import { CustomerForm } from './CustomerForm';

const Amounts = ({ totals = [], field }: { totals?: CustomerTotals[]; field: 'purchases' | 'outstanding' }) => {
  const rows = totals.filter((t) => t[field] > 0);
  return rows.length ? <>{rows.map((t) => <span key={t.currency} className="block">{money(t[field], t.currency)}</span>)}</> : <span className="text-muted">–</span>;
};

export const CustomersPage = () => {
  const { params, set } = useListParams();
  const query = useGet<Page<Customer>>('/customers', { limit: 20, ...params });
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const can = useCan();
  const columns: Column<Customer>[] = [
    { header: 'Customer', sort: 'name', mobile: 'title', cell: (c) => <span className="flex items-center gap-3"><Avatar name={c.name} /><span className="min-w-0"><Link to={`/customers/${c._id}`} className="font-medium hover:underline">{c.name}</Link><span className="block text-sm font-normal text-muted">{[c.business_name, c.business_category].filter(Boolean).join(' · ') || (c.type === 'business' ? 'Business' : 'Individual')}</span></span></span> },
    { header: 'WhatsApp', mobile: 'line', cell: (c) => <span className="num whitespace-nowrap">{c.whatsapp}</span> },
    { header: 'Location', sort: 'city', mobile: 'line', cell: (c) => <>{c.city || <span className="text-muted">No address</span>}<span className="block text-sm text-muted">{countryName(c.country)}</span></> },
    ...(can('orders.view_amounts') ? [
      { header: 'Orders', right: true, cell: (c: Customer) => c.totals?.reduce((n, t) => n + t.orders, 0) ?? 0 },
      { header: 'Purchases', right: true, skip: (c: Customer) => !c.totals?.some((t) => t.purchases > 0), cell: (c: Customer) => <Amounts totals={c.totals} field="purchases" /> },
      { header: 'Outstanding', right: true, skip: (c: Customer) => !c.totals?.some((t) => t.outstanding > 0), cell: (c: Customer) => <Amounts totals={c.totals} field="outstanding" /> },
    ] : []),
    { header: 'Added', sort: 'created_at', mobile: 'hide', cell: (c) => <span className="whitespace-nowrap text-muted">{date(c.created_at)}</span> },
  ];
  return (
    <>
      <PageHeader title="Customers" text={query.data && plural(query.data.total, 'customer')}>{can('customers.manage') && <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add customer</Button>}</PageHeader>
      <Filters>
        <SearchBox value={params.search} onChange={(search) => set({ search })} placeholder="Number, name, business, email" />
        <Select aria-label="Customer type" value={params.type ?? ''} onChange={(e) => set({ type: e.target.value })}><option value="">All types</option><option value="individual">Individual</option><option value="business">Business</option></Select>
        <Select aria-label="Country" value={params.country ?? ''} onChange={(e) => set({ country: e.target.value })}><option value="">All countries</option>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select>
      </Filters>
      <DataTable query={query} columns={columns} rowKey={(c) => c._id} onRow={(c) => navigate(`/customers/${c._id}`)} sort={params.sort ?? '-created_at'} onSort={(sort) => set({ sort })} onPage={(p) => set({ page: String(p) })}
        empty={<NothingFound filtered={Boolean(params.search || params.type || params.country)} onClear={() => set({ search: '', type: '', country: '' })} icon={UsersRound} title="No customers yet" text="Customers are added here or while creating an order." />} />
      {adding && <CustomerForm onClose={() => setAdding(false)} onSaved={(c) => navigate(`/customers/${c._id}`)} />}
    </>
  );
};
