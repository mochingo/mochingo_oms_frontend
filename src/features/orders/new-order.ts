import { z } from 'zod';
import { addressSchema, contactSchema, customerSchema, emptyAddress, sameShipping, toCustomer } from '@/features/customers/CustomerForm';
import { dayProblem } from '@/lib/form';
import { minor } from '@/lib/format';
import { checkFinal, itemsShape, totals } from './order-form';

const person = z.object({ name: z.string(), whatsapp: z.string(), email: z.string(), type: z.enum(['individual', 'business']), business_name: z.string(), business_category: z.string(), notes: z.string(), country: z.string(), state: z.string(), city: z.string(), address: z.string(), postal_code: z.string(), same_address: z.boolean(), shipping_address: z.object({ country: z.string(), state: z.string(), city: z.string(), address: z.string(), postal_code: z.string() }) });
export const emptyPerson: z.infer<typeof person> = { name: '', whatsapp: '', email: '', type: 'individual', business_name: '', business_category: '', notes: '', ...emptyAddress, ...sameShipping };
/** `mayExceed`: whether a payment above the total is allowed in Settings. */
export const newOrderSchema = (mayExceed: boolean) => z.object({
  ...itemsShape,
  /** A saved customer, one that is created together with the order, or not chosen yet. */
  who: z.enum(['none', 'saved', 'new']),
  person,
  /** The customer collects it at the office: no address, no courier. */
  pickup: z.boolean(),
  is_custom: z.boolean(),
  order_date: z.string().superRefine((v, ctx) => { const message = dayProblem(v); if (message) ctx.addIssue({ code: 'custom', message }); }),
  other_address: z.boolean(),
  delivery_address: z.object({ country: z.string(), state: z.string(), city: z.string(), address: z.string(), postal_code: z.string() }),
  paid: z.enum(['none', 'full', 'part']),
  paid_amount: z.number().nullable(),
  paid_method: z.enum(['upi', 'cash', 'bank_transfer', 'other']),
  paid_reference: z.string().max(160, 'At most 160 characters'),
  internal_notes: z.string().max(4000, 'At most 4000 characters'),
  assigned_to: z.string(),
  sales_person: z.string().min(1, 'Choose the sales person'),
  source: z.string().min(1, 'Choose the order source'),
}).superRefine((v, ctx) => {
  checkFinal(v, ctx);
  if (v.who === 'none') ctx.addIssue({ code: 'custom', path: ['who'], message: 'Choose the customer first' });
  if (v.who === 'new') (v.pickup ? contactSchema : customerSchema).safeParse(v.person).error?.issues.forEach((i) => ctx.addIssue({ code: 'custom', path: ['person', ...i.path], message: i.message }));
  if (v.who === 'saved' && !v.pickup && v.other_address) {
    addressSchema.safeParse(v.delivery_address).error?.issues.forEach((i) => ctx.addIssue({ code: 'custom', path: ['delivery_address', ...i.path], message: i.message }));
  }
  if (v.paid === 'part') {
    const paid = minor(v.paid_amount ?? 0, v.currency);
    const message = paid <= 0 ? 'Enter the amount received' : !mayExceed && paid > totals(v).total ? 'More than the total of this order' : '';
    if (message) ctx.addIssue({ code: 'custom', path: ['paid_amount'], message });
  }
}, { when: () => true });
export type NewOrderValues = z.infer<ReturnType<typeof newOrderSchema>>;

/** The new customer for the server. Somebody who picks up is saved without an address, unless a complete one is there anyway. */
export const newCustomerOf = (v: Pick<NewOrderValues, 'person' | 'pickup'>) =>
  v.pickup && !customerSchema.safeParse(v.person).success
    ? { ...toCustomer(v.person), state: '', city: '', address: '', postal_code: '', shipping_address: null, no_address: true } : toCustomer(v.person);
/** A saved customer who only ever picked up has none. */
export const lacksAddress = (c: { address: string; shipping_address?: unknown } | null) => Boolean(c && !c.address && !c.shipping_address);
