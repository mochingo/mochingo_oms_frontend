import type { Customer, OrderDraft } from '@/types';
import { newOrderSchema, type NewOrderValues } from './new-order';

/** What a kept order opens with. */
export interface DraftStart { draft: OrderDraft; customer: Customer | null }

const number = (n: unknown) => (typeof n === 'number' ? n : NaN);
/** The kept form, ready to be filled in further. JSON has no NaN, so empty number boxes were kept as null. */
export const draftValues = (d: OrderDraft): Partial<NewOrderValues> => {
  const f = d.form as Partial<NewOrderValues>;
  return {
    ...f, pickup: f.pickup ?? false, ...(f.shipping_charged === null ? { shipping_charged: NaN } : {}),
    // The stock was that of another day.
    items: (f.items ?? []).map((i) => ({ ...i, stock: null, quantity: number(i.quantity), unit_price: number(i.unit_price) })),
  };
};
/** What the server needs to know about the form, next to the form itself. */
export const draftBody = (v: NewOrderValues, customer: Customer | null) => ({
  name: v.who === 'new' ? v.person.name.trim() : '',
  // Only the country code: nothing was typed.
  whatsapp: v.who === 'new' && v.person.whatsapp.replace(/\D/g, '').length > 4 ? v.person.whatsapp : '',
  customer: v.who === 'saved' ? customer?._id ?? null : null,
  variants: [...new Set(v.items.map((i) => i.variant))], files: [...new Set(v.items.flatMap((i) => i.files.map((f) => f.id)))], form: v,
});

const ADDRESS = ['address', 'city', 'state', 'postal_code', 'country', 'shipping_address'];
const PARTS: Record<string, string> = { who: 'Customer', sales_person: 'Sales person', source: 'Order source', paid_amount: 'Amount received', delivery_address: 'Address', final_product_amount: 'Final amount', shipping_charged: 'Shipping charge' };
/** What still has to be filled in, in the order of the form. Uses the form's own rules, so it never says something else. */
export const stillMissing = (d: OrderDraft): string[] => {
  const found = newOrderSchema(true).safeParse(draftValues(d)).error?.issues ?? [];
  return [...new Set(found.map(({ path: [part, second, third] }) =>
    part === 'person' ? (second === 'name' ? 'Name' : second === 'whatsapp' ? 'WhatsApp number' : ADDRESS.includes(String(second)) ? 'Address' : 'Customer details')
      : part === 'items' ? (second === undefined ? 'Products' : third === 'unit_price' ? 'Price' : third === 'quantity' ? 'Quantity' : 'Product details')
        : PARTS[String(part)] ?? 'Order details'))];
};
