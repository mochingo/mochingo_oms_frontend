import { ArrowRight, Ban, ChevronDown, CircleCheck, ClipboardList, Package, PackageCheck, Paintbrush, Trash2, Truck, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/shared';
import { Badge } from '@/components/ui/feedback';
import { Dropdown } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { statusOf } from '@/lib/constants';
import { useAuth } from '@/stores/auth.store';
import type { OrderStatus, OrderSummary } from '@/types';
import { DeleteDialog, useMayDelete } from './DeleteOrder';
import { StatusDialog } from './StatusDialog';

const ICONS = { order_created: ClipboardList, customising: Paintbrush, packing: Package, packed: PackageCheck, shipped: Truck, delivered: CircleCheck, cancelled: Ban, returned: Undo2 };
const ends = (s: OrderStatus) => s === 'cancelled' || s === 'returned';
const row = 'flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left font-medium transition-colors';

/** The steps this employee may choose for this order. `forward` leaves out the normal next step where it has its own button. */
export const StatusChoices = ({ order, forward = true, onPick, onDelete }: { order: OrderSummary; forward?: boolean; onPick: (to: OrderStatus, override: boolean) => void; onDelete: () => void }) => {
  const admin = useAuth((s) => s.user?.role === 'admin');
  const mayDelete = useMayDelete()(order);
  const { next, override } = order.allowed_statuses;
  const ahead = forward ? next.filter((s) => !ends(s)) : [];
  const other = next.filter(ends);
  return (
    <div className="divide-y divide-line">
      {ahead.length > 0 && (
        <div className="space-y-1 p-2">
          {ahead.map((s, i) => {
            const Icon = ICONS[s];
            return <button key={s} type="button" className={cn(row, i === 0 ? 'bg-ink text-oat hover:bg-coal' : 'hover:bg-oat focus-visible:bg-oat')} onClick={() => onPick(s, false)}><Icon className="size-[18px] shrink-0" aria-hidden /><span className="flex-1">{statusOf(s, order.pickup).action}</span>{i === 0 && <ArrowRight className="size-4 shrink-0" aria-hidden />}</button>;
          })}
        </div>
      )}
      {override.length > 0 && (
        <div className="px-3 pt-3 pb-3.5">
          <p className="mb-2 text-[13px] text-muted">Skip the normal order, set to</p>
          <div className="flex flex-wrap gap-2">
            {override.map((s) => <button key={s} type="button" aria-label={`Set to ${statusOf(s, order.pickup).label.toLowerCase()}`} className="rounded-full transition hover:brightness-95 active:scale-[0.97]" onClick={() => onPick(s, true)}><Badge tone={statusOf(s, order.pickup).tone} className="h-9 px-3 md:h-8">{statusOf(s, order.pickup).label}</Badge></button>)}
          </div>
        </div>
      )}
      {(other.length > 0 || mayDelete) && (
        <div className="p-2">
          {other.map((s) => {
            const Icon = ICONS[s];
            return <button key={s} type="button" className={cn(row, 'text-bad hover:bg-bad-bg focus-visible:bg-bad-bg')} onClick={() => onPick(s, false)}><Icon className="size-[18px] shrink-0" aria-hidden />{statusOf(s, order.pickup).action}</button>;
          })}
          {mayDelete && <button type="button" className={cn(row, 'text-bad hover:bg-bad-bg focus-visible:bg-bad-bg')} onClick={onDelete}><Trash2 className="size-[18px] shrink-0" aria-hidden />{admin ? 'Delete order' : 'Ask to delete order'}</button>}
        </div>
      )}
    </div>
  );
};

/** The status in a list. Tapping it offers the next steps, so the order does not have to be opened. */
export const StatusMenu = ({ order }: { order: OrderSummary }) => {
  const [moving, setMoving] = useState<{ to: OrderStatus; override: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const mayDelete = useMayDelete()(order);
  const { next, override } = order.allowed_statuses;
  const now = statusOf(order.status, order.pickup);
  if (!next.length && !override.length && !mayDelete) return <StatusBadge status={order.status} pickup={order.pickup} />;
  return (
    // The row opens the order when it is clicked. Nothing done in here is meant for the row.
    <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <Dropdown floating label={`Change the status of ${order.order_number}, now ${now.label.toLowerCase()}`} panel="w-72" className="group tap flex rounded-full"
        button={<Badge tone={now.tone} className="h-8 pr-2 pl-3 transition group-hover:brightness-95 group-aria-expanded:ring-3 group-aria-expanded:ring-ink/10">{now.label}<ChevronDown className="size-3.5 opacity-70 transition-transform group-aria-expanded:rotate-180" aria-hidden /></Badge>}>
        {(close) => (
          <>
            <div className="border-b border-line px-4 pt-3.5 pb-3">
              <p className="font-bold tracking-tight">{next.length || override.length ? 'Change status' : now.label}</p>
              <p className="truncate text-[13px] text-muted"><span className="num">{order.order_number}</span>, {order.customer_snapshot.name}</p>
            </div>
            <StatusChoices order={order} onPick={(to, over) => { close(); setMoving({ to, override: over }); }} onDelete={() => { close(); setDeleting(true); }} />
          </>
        )}
      </Dropdown>
      {moving && <StatusDialog order={order} to={moving.to} override={moving.override} onClose={() => setMoving(null)} />}
      {deleting && <DeleteDialog order={order} onClose={() => setDeleting(false)} />}
    </span>
  );
};
