import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { Controller, useForm, useWatch, type FieldErrors, type FieldValues, type Path, type UseFormRegister } from 'react-hook-form';
import { z } from 'zod';
import { PhoneInput } from '@/components/shared';
import { Button, Checkbox, Field, Input, Select, SuggestInput, Textarea } from '@/components/ui/controls';
import { Modal, Notice } from '@/components/ui/feedback';
import { useSave } from '@/hooks/useApi';
import { apiError, send } from '@/lib/api';
import { COUNTRIES, NO_POSTAL_CODE } from '@/lib/constants';
import { optionalEmail, phoneProblem, refuse, showFirstProblem } from '@/lib/form';
import { STATES, stateOfPin } from '@/lib/india';
import type { Address, Customer } from '@/types';

const req = (message: string, max = 200) => z.string().trim().min(1, message).max(max, `At most ${max} characters`);
export const addressShape = {
  country: z.string().length(2), state: req('Enter the state', 120), city: req('Enter the city', 120), address: req('Enter the complete address', 600), postal_code: z.string().trim().max(20, 'At most 20 characters'),
};
/** Shown together with the other messages, not only once everything else is right. */
const checkPostal = z.superRefine<{ country: string; postal_code: string }>((a, ctx) => {
  const code = a.postal_code.trim();
  const message = !code ? (NO_POSTAL_CODE.includes(a.country) ? '' : 'Enter the PIN / ZIP code') : a.country === 'IN' && !/^[1-9]\d{2} ?\d{3}$/.test(code) ? 'An Indian PIN code has 6 digits' : '';
  if (message) ctx.addIssue({ code: 'custom', path: ['postal_code'], message });
}, { when: ({ value }) => typeof (value as Address | undefined)?.postal_code === 'string' });
export const addressSchema = z.object(addressShape).check(checkPostal);
/** Checked only while its fields are on screen. */
const checkShipping = z.superRefine<{ same_address: boolean; shipping_address: unknown }>((c, ctx) => {
  addressSchema.safeParse(c.shipping_address).error?.issues.forEach((i) => ctx.addIssue({ code: 'custom', path: ['shipping_address', ...i.path], message: i.message }));
}, { when: ({ value }) => (value as { same_address?: boolean } | undefined)?.same_address === false });
const contactShape = {
  name: req('Enter the full name', 160).min(2, 'Enter the full name'),
  whatsapp: z.string().superRefine((v, ctx) => { const message = phoneProblem(v); if (message) ctx.addIssue({ code: 'custom', message }); }),
  email: optionalEmail,
  type: z.enum(['individual', 'business']),
  business_name: z.string().trim().max(160, 'At most 160 characters'),
  business_category: z.string().trim().max(120, 'At most 120 characters'),
  notes: z.string().max(2000, 'At most 2000 characters'),
};
/** Enough for somebody who picks the order up. */
export const contactSchema = z.object(contactShape);
const anyAddress = { country: z.string(), state: z.string(), city: z.string(), address: z.string(), postal_code: z.string() };
const shippingShape = { same_address: z.boolean(), shipping_address: z.object(anyAddress) };
export const customerSchema = z.object({ ...contactShape, ...addressShape, ...shippingShape }).check(checkPostal, checkShipping);
/** For a customer who only ever picked up: the address stays empty, or is entered completely. */
const visitorSchema = z.object({ ...contactShape, ...anyAddress, ...shippingShape }).check(checkShipping);
const hasNoAddress = (a: Address) => ![a.address, a.city, a.state, a.postal_code].some((x) => x.trim());
/** The server has no checkbox: no shipping address means the same one. */
export const toCustomer = ({ same_address, shipping_address, ...c }: z.infer<typeof customerSchema>) => ({ ...c, shipping_address: same_address ? null : shipping_address });

const NONE: string[] = [];
export const emptyAddress: Address = { country: 'IN', state: '', city: '', address: '', postal_code: '' };
export const sameShipping = { same_address: true, shipping_address: emptyAddress };

interface AddressProps<T extends FieldValues> { register: UseFormRegister<T>; errors?: FieldErrors; prefix?: string; get: (name: Path<T>) => unknown; set: (name: Path<T>, value: string) => void }
/** The same address inputs for customers and for an order's delivery address. An Indian PIN code fills in the state. */
export function AddressFields<T extends FieldValues>({ register, errors, prefix = '', get, set }: AddressProps<T>) {
  const filled = useRef('');
  const name = (k: string) => `${prefix}${k}` as Path<T>;
  const error = (k: string) => errors?.[k]?.message as string | undefined;
  const onPin = (pin: string) => {
    const state = get(name('country')) === 'IN' ? stateOfPin(pin) : '';
    // A state somebody typed is never replaced.
    if (state && [filled.current, ''].includes(String(get(name('state')) ?? ''))) { filled.current = state; set(name('state'), state); }
  };
  return (
    <>
      <Field label="Complete address" className="col-span-full" error={error('address')}>{(a) => <Textarea rows={2} {...a} {...register(name('address'))} />}</Field>
      <Field label="PIN / ZIP code" error={error('postal_code')}>{(a) => <Input autoComplete="off" {...a} {...register(name('postal_code'), { onChange: (e) => onPin(e.target.value) })} inputMode={get(name('country')) === 'IN' ? 'numeric' : undefined} />}</Field>
      <Field label="City" error={error('city')}>{(a) => <Input autoComplete="off" {...a} {...register(name('city'))} />}</Field>
      <Field label="State" error={error('state')}>{(a) => <SuggestInput options={get(name('country')) === 'IN' ? STATES : NONE} {...a} {...register(name('state'))} />}</Field>
      <Field label="Country" error={error('country')}>{(a) => <Select {...a} {...register(name('country'), { deps: [name('postal_code')] })}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</Select>}</Field>
    </>
  );
}

interface BusinessProps<T extends FieldValues> { register: UseFormRegister<T>; errors?: FieldErrors; prefix?: string; get: (name: Path<T>) => unknown; set: (name: Path<T>, value: string) => void }
/** Both optional. Whoever has a business name is a business, so the type follows. */
export function BusinessFields<T extends FieldValues>({ register, errors, prefix = '', get, set }: BusinessProps<T>) {
  const name = (k: string) => `${prefix}${k}` as Path<T>;
  const onChange = (e: { target: { value: string } }) => { if (e.target.value.trim() && get(name('type')) === 'individual') set(name('type'), 'business'); };
  return (
    <>
      <Field label="Business name" optional className="max-sm:col-span-full" error={errors?.business_name?.message as string | undefined}>{(a) => <Input autoComplete="off" autoCapitalize="words" {...a} {...register(name('business_name'), { onChange })} />}</Field>
      <Field label="Business category" optional className="max-sm:col-span-full" error={errors?.business_category?.message as string | undefined}>{(a) => <Input autoComplete="off" autoCapitalize="sentences" {...a} {...register(name('business_category'), { onChange })} />}</Field>
    </>
  );
}

/** Ticked for nearly everybody; the second address only opens when it is needed. */
export function ShippingFields<T extends FieldValues>({ same, register, errors, prefix = '', get, set }: AddressProps<T> & { same: boolean }) {
  return (
    <>
      <Checkbox className="col-span-full" label="Shipping address is the same" {...register(`${prefix}same_address` as Path<T>)} />
      {!same && (
        <fieldset className="rise col-span-full rounded-card bg-cream p-4">
          <legend className="float-left mb-3 w-full font-bold">Shipping address</legend>
          <div className="clear-both grid grid-cols-2 gap-4 max-sm:gap-x-3"><AddressFields register={register} errors={errors?.shipping_address as FieldErrors | undefined} prefix={`${prefix}shipping_address.`} get={get} set={set} /></div>
        </fieldset>
      )}
    </>
  );
}

interface Props { customer?: Customer; whatsapp?: string; onClose: () => void; onSaved?: (c: Customer) => void }
export const CustomerForm = ({ customer, whatsapp = '', onClose, onSaved }: Props) => {
  const [notice, setNotice] = useState('');
  const [existing, setExisting] = useState('');
  const visitor = Boolean(customer && !customer.address);
  const form = useForm<z.infer<typeof customerSchema>>({
    resolver: (v, context, options) => zodResolver(visitor && hasNoAddress(v) ? visitorSchema : customerSchema)(v, context, options),
    defaultValues: customer
      ? { name: customer.name, whatsapp: customer.whatsapp, email: customer.email, type: customer.type, business_name: customer.business_name ?? '', business_category: customer.business_category ?? '', notes: customer.notes, country: customer.country, state: customer.state, city: customer.city, address: customer.address, postal_code: customer.postal_code, same_address: !customer.shipping_address, shipping_address: customer.shipping_address ?? emptyAddress }
      : { name: '', whatsapp, email: '', type: 'individual' as const, business_name: '', business_category: '', notes: '', ...emptyAddress, ...sameShipping, country: COUNTRIES.find((c) => whatsapp.startsWith(`+${c.dial}`))?.code ?? 'IN' },
  });
  const save = useSave((v: z.infer<typeof customerSchema>) => (customer ? send<Customer>('patch', `/customers/${customer._id}`, toCustomer(v)) : send<Customer>('post', '/customers', toCustomer(v))), {
    success: customer ? 'Customer updated' : 'Customer added', inlineError: true, onDone: (c) => { onSaved?.(c); onClose(); },
  });
  const { errors } = form.formState;
  const same = useWatch({ control: form.control, name: 'same_address' });
  const set = (k: Path<z.infer<typeof customerSchema>>, v: string) => form.setValue(k, v, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  return (
    <Modal title={customer ? 'Edit customer' : 'New customer'} onClose={onClose} onSubmit={form.handleSubmit((v) => { setNotice(''); save.mutate(v, { onError: (e) => { setExisting(String(apiError(e).data?.customer_id ?? '')); setNotice(refuse(form, e)); } }); }, showFirstProblem)}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>{customer ? 'Save changes' : 'Add customer'}</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      {customer && <p className="text-muted">Orders already placed keep the address they were made with.{visitor && ' This customer picks up at the office, so the address can stay empty.'}</p>}
      <div className="grid grid-cols-2 gap-4 max-sm:gap-x-3">
        <Field label="Full name" className="max-sm:col-span-full" error={errors.name?.message}>{(a) => <Input {...a} {...form.register('name')} />}</Field>
        <Field label="Customer type" className="max-sm:col-span-full" error={errors.type?.message}>{(a) => <Select {...a} {...form.register('type')}><option value="individual">Individual</option><option value="business">Business</option></Select>}</Field>
        <Field label="WhatsApp number" className="max-sm:col-span-full" error={errors.whatsapp && <>{errors.whatsapp.message}{errors.whatsapp.type === 'server' && existing && <>. <a className="underline" href={`/customers/${existing}`} target="_blank" rel="noreferrer">Open that customer</a></>}</>}>{(a) => <Controller control={form.control} name="whatsapp" render={({ field }) => <PhoneInput {...a} value={field.value} onChange={field.onChange} />} />}</Field>
        <Field label="Email" optional className="max-sm:col-span-full" error={errors.email?.message}>{(a) => <Input type="email" {...a} {...form.register('email')} />}</Field>
        <BusinessFields register={form.register} errors={errors} get={form.getValues} set={set} />
        <AddressFields register={form.register} errors={errors} get={form.getValues} set={set} />
        <ShippingFields same={same} register={form.register} errors={errors} get={form.getValues} set={set} />
        <Field label="Notes" optional className="col-span-full" error={errors.notes?.message}>{(a) => <Textarea rows={2} {...a} {...form.register('notes')} />}</Field>
      </div>
    </Modal>
  );
};
