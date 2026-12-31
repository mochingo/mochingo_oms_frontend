import { CornerDownLeft, Package, Plus, Search, ShoppingBag, UsersRound } from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { StatusBadge } from '@/components/shared';
import { useGet } from '@/hooks/useApi';
import { cn } from '@/lib/cn';
import { useCan } from '@/stores/auth.store';
import type { Customer, OrderSummary, Page, Product } from '@/types';
import { useNav } from './nav';

interface Hit { to: string; title: string; text?: string; icon: ComponentType<{ className?: string }>; end?: React.ReactNode; group: string }

/** One box that finds orders, customers, products and pages. */
export const QuickSearch = ({ onClose }: { onClose: () => void }) => {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const navigate = useNavigate();
  const can = useCan();
  const nav = useNav();
  useEffect(() => { const d = dialog.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  useEffect(() => { const t = setTimeout(() => setSearch(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const on = search.length >= 2;
  const orders = useGet<Page<OrderSummary>>('/orders', { search, limit: 5 }, { enabled: on && can('orders.view') });
  const customers = useGet<Page<Customer>>('/customers', { search, limit: 4 }, { enabled: on && can('customers.view') });
  const products = useGet<Page<Product>>('/products', { search, limit: 4 }, { enabled: on && can('products.view') });
  const loading = text.trim() !== search || (on && [orders, customers, products].some((q) => q.isFetching));
  const needle = text.trim().toLowerCase();
  const hits: Hit[] = [
    ...(can('orders.create') && can('orders.view_amounts') && 'new order create order'.includes(needle) ? [{ to: '/orders/new', title: 'Create a new order', icon: Plus, group: 'Go to' }] : []),
    ...nav.filter((n) => n.label.toLowerCase().includes(needle)).map((n) => ({ to: n.to, title: n.label, icon: n.icon, group: 'Go to' })),
    ...(on ? [
      ...(orders.data?.items ?? []).map((o) => ({ to: `/orders/${o._id}`, title: o.order_number, text: o.customer_snapshot.name, icon: ShoppingBag, end: <StatusBadge status={o.status} pickup={o.pickup} />, group: 'Orders' })),
      ...(customers.data?.items ?? []).map((c) => ({ to: `/customers/${c._id}`, title: c.name, text: [c.whatsapp, c.city].filter(Boolean).join(', '), icon: UsersRound, group: 'Customers' })),
      ...(products.data?.items ?? []).map((p) => ({ to: `/products/${p._id}`, title: p.name, text: p.sku, icon: Package, group: 'Products' })),
    ] : []),
  ];
  const current = Math.min(at, Math.max(0, hits.length - 1));
  const open = (hit?: Hit) => { if (hit) { onClose(); navigate(hit.to); } };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); if (!loading) open(hits[current]); return; }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step || !hits.length) return;
    e.preventDefault();
    const next = (current + step + hits.length) % hits.length;
    setAt(next);
    list.current?.querySelectorAll('[role=option]')[next]?.scrollIntoView({ block: 'nearest' });
  };
  return createPortal(
    <dialog ref={dialog} aria-label="Search" onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="rise fixed inset-x-0 top-0 m-0 w-full max-w-none overflow-hidden rounded-b-3xl bg-paper text-ink shadow-pop sm:top-[12vh] sm:mx-auto sm:max-w-xl sm:rounded-3xl">
      <div className="flex items-center gap-3 border-b border-line px-5">
        <Search className="size-5 shrink-0 text-muted" aria-hidden />
        <input autoFocus role="combobox" aria-expanded aria-controls="quick-hits" aria-activedescendant={hits.length ? `hit-${current}` : undefined} aria-label="Search orders, customers and products" placeholder="Order ID, name, WhatsApp or SKU"
          className="h-16 min-w-0 flex-1 bg-transparent text-lg placeholder:text-muted/70 focus:outline-none" value={text} onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={key} />
        <button type="button" onClick={onClose} className="min-h-9 rounded-control border border-line px-3 text-sm text-muted hover:text-ink">Close</button>
      </div>
      <ul ref={list} id="quick-hits" role="listbox" aria-label="Results" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {hits.map((h, i) => (
          <li key={h.to} role="presentation">
            {h.group !== hits[i - 1]?.group && <p className="px-3 pt-3 pb-1 text-[13px] text-muted">{h.group}</p>}
            <div id={`hit-${i}`} role="option" aria-selected={i === current} onMouseMove={() => setAt(i)} onClick={() => open(h)} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-3 py-1.5', i === current && 'bg-oat')}>
              <h.icon className="size-[18px] shrink-0 text-muted" /><span className="min-w-0 flex-1 truncate"><span className="num font-medium">{h.title}</span>{h.text && <span className="num text-muted"> · {h.text}</span>}</span>{h.end}
              {i === current && <CornerDownLeft className="hidden size-4 shrink-0 text-muted sm:block" aria-hidden />}
            </div>
          </li>
        ))}
        {!hits.length && <li role="presentation" className="px-4 py-10 text-center text-muted">{loading ? 'Searching…' : needle.length < 2 ? 'Type at least two characters.' : `Nothing found for “${text.trim()}”.`}</li>}
      </ul>
    </dialog>,
    document.body,
  );
};
