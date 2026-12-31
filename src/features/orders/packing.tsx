import { Check, PackageX } from 'lucide-react';
import { useState } from 'react';
import { Input, Problem } from '@/components/ui/controls';
import { Badge } from '@/components/ui/feedback';
import { useSave } from '@/hooks/useApi';
import { send } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PACK_PERMISSIONS } from '@/lib/constants';
import { useCan } from '@/stores/auth.store';
import type { OrderItem, OrderSummary } from '@/types';

type Packing = Pick<OrderSummary, '_id' | 'status' | 'items'>;
/** Products that cannot be packed yet. Only an order that is being packed has any. */
export const missingItems = (order: Packing) => order.status === 'packing' ? order.items.filter((i) => i.out_of_stock) : [];
export const missingText = (i: OrderItem) => `${i.quantity - (i.packed ?? 0)} × ${[i.product_name, i.variant_name].filter(Boolean).join(', ')}`;

/** "1 of 3 packed" next to the status, so nobody takes the parcel for complete. */
export const PartlyPackedMark = ({ order }: { order: Packing }) => {
  if (!missingItems(order).length) return null;
  const packed = order.items.reduce((n, i) => n + (i.packed ?? 0), 0);
  return <Badge tone="bad" dot={false}><PackageX className="size-3.5" aria-hidden />{packed ? `${packed} of ${order.items.reduce((n, i) => n + i.quantity, 0)} packed` : 'Out of stock'}</Badge>;
};

/** How many pieces are in the parcel while the rest of the same product is out of stock. */
const PackedPieces = ({ item, busy, onSave }: { item: OrderItem; busy: boolean; onSave: (packed: number) => void }) => {
  const [text, setText] = useState(String(item.packed ?? 0));
  const most = item.quantity - 1;
  const problem = !/^\d+$/.test(text) ? 'Enter a number, or 0' : Number(text) > most ? `At most ${most}. If all ${item.quantity} are there, press Packed.` : '';
  const save = () => { if (!problem && Number(text) !== (item.packed ?? 0)) onSave(Number(text)); };
  return (
    <div className="mt-2">
      <label className="flex items-center gap-2 text-sm">
        <Input type="number" inputMode="numeric" min={0} max={most} className="w-20 text-center" aria-invalid={problem ? true : undefined} disabled={busy} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} />
        of {item.quantity} pieces packed
      </label>
      <Problem>{problem}</Problem>
    </div>
  );
};

/** Two buttons per product while the order is being packed. Pressing the chosen one again clears it. */
export const ItemPacking = ({ order, item }: { order: Packing; item: OrderItem }) => {
  const can = useCan();
  const save = useSave((body: { state: 'open' | 'packed' | 'out_of_stock'; packed?: number }) => send('post', `/orders/${order._id}/items/${item._id}/packing`, body));
  if (order.status !== 'packing') return null;
  const out = Boolean(item.out_of_stock);
  const packed = !out && item.packed === item.quantity;
  if (!can(...PACK_PERMISSIONS)) return out || packed ? <div className="mt-2"><Badge tone={out ? 'bad' : 'good'}>{out ? `Out of stock${item.packed ? `, ${item.packed} of ${item.quantity} packed` : ''}` : 'Packed'}</Badge></div> : null;
  const button = 'flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-control border px-3 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-60 sm:flex-none';
  return (
    <div className="mt-2.5">
      <div role="group" aria-label={`Packing of ${item.product_name}`} className="flex gap-2">
        <button type="button" aria-pressed={packed} disabled={save.isPending} className={cn(button, packed ? 'border-good bg-good-bg text-good' : 'border-edge bg-paper hover:bg-cream')} onClick={() => save.mutate({ state: packed ? 'open' : 'packed' })}><Check className="size-4" aria-hidden />Packed</button>
        <button type="button" aria-pressed={out} disabled={save.isPending} className={cn(button, out ? 'border-bad bg-bad-bg text-bad' : 'border-edge bg-paper hover:bg-cream')} onClick={() => save.mutate({ state: out ? 'open' : 'out_of_stock' })}><PackageX className="size-4" aria-hidden />Out of stock</button>
      </div>
      {out && item.quantity > 1 && <PackedPieces key={item.packed} item={item} busy={save.isPending} onSave={(n) => save.mutate({ state: 'out_of_stock', packed: n })} />}
    </div>
  );
};
