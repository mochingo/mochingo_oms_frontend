import { Star } from 'lucide-react';
import { IconButton } from '@/components/ui/controls';
import { useSave } from '@/hooks/useApi';
import { send } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useCan } from '@/stores/auth.store';
import type { Product } from '@/types';

/** Favourites come first when an order is taken. Everybody sees the mark; those who manage products can change it. */
export const Favourite = ({ product, className }: { product: Product; className?: string }) => {
  const can = useCan();
  const save = useSave((is_favourite: boolean) => send<Product>('patch', `/products/${product._id}`, { is_favourite }));
  // The star answers at once; if saving fails it goes back and a message says why.
  const on = save.isPending ? save.variables : product.is_favourite;
  const star = <Star className={cn('size-[18px]', on && 'fill-ink text-ink')} aria-hidden />;
  if (!can('products.manage')) return on ? <span className={cn('grid size-10 shrink-0 place-items-center md:size-9', className)} title="Favourite">{star}<span className="sr-only">Favourite</span></span> : null;
  return <IconButton label={`${on ? 'Remove from' : 'Add to'} favourites: ${product.name}`} aria-pressed={on} disabled={save.isPending} className={cn('disabled:opacity-100', className)} onClick={() => save.mutate(!on)}>{star}</IconButton>;
};
