import { ClipboardPaste, Search, Store, UserRoundPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Controller, useFormContext, useWatch, type FieldErrors } from 'react-hook-form';
import { Avatar, PhoneInput } from '@/components/shared';
import { Button, Checkbox, controlClass, Field, Input, Problem, Select } from '@/components/ui/controls';
import { AddressFields, BusinessFields, ShippingFields } from '@/features/customers/CustomerForm';
import { useGet } from '@/hooks/useApi';
import { apiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { COUNTRIES } from '@/lib/constants';
import { useCan } from '@/stores/auth.store';
import type { Customer, Page } from '@/types';
import { emptyPerson, lacksAddress, type NewOrderValues } from './new-order';

const MOBILE = /^(?:\+?91|0)?[6-9]\d{9}$/;
const compact = (s: string) => s.replace(/[\s()-]/g, '');

const PicksUp = () => <p className="mt-1 flex items-center gap-2 text-muted"><Store className="size-4 shrink-0" aria-hidden />Picks it up at the office, so no address is needed.</p>;

interface Props { customer: Customer | null; onChange: (c: Customer | null) => void; /** Opens the box for a whole order message. */ onQuickAdd: () => void; /** A message pasted into the search box. */ onMessage: (message: string) => void }
/** One box finds a customer by number or name. A number nobody has opens the new-customer fields right here. */
export const CustomerPart = ({ customer, onChange, onQuickAdd, onMessage }: Props) => {
  const { register, control, setValue, getValues, reset, setFocus, formState: { errors, isSubmitted } } = useFormContext<NewOrderValues>();
  const [who, other, same, pickup] = useWatch<NewOrderValues, ['who', 'other_address', 'person.same_address', 'pickup']>({ name: ['who', 'other_address', 'person.same_address', 'pickup'] });
  const can = useCan();
  const mayAdd = can('customers.manage');
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [at, setAt] = useState(0);
  useEffect(() => { const t = setTimeout(() => { setSearch(text.trim()); setAt(0); }, 220); return () => clearTimeout(t); }, [text]);
  const looking = !customer && who === 'none' && search.length >= 2;
  const { data, error, isFetching, isPlaceholderData } = useGet<Page<Customer>>('/customers', { search, limit: 6 }, { enabled: looking });
  const settled = looking && Boolean(data) && !isFetching && !isPlaceholderData && text.trim() === search;
  const rows = looking && data ? data.items : [];

  const startNew = (values: Partial<NewOrderValues['person']>) => {
    if (!mayAdd) return;
    const country = values.country || COUNTRIES.find((c) => values.whatsapp?.startsWith(`+${c.dial}`))?.code || 'IN';
    setValue('person', { ...emptyPerson, ...values, country }, { shouldDirty: true });
    setValue('who', 'new', { shouldDirty: true, shouldValidate: false });
    setTimeout(() => setFocus('person.name'), 50);
  };
  const pick = (c: Customer) => { setText(''); onChange(c); };

  // A complete mobile number needs no further tap: the customer is chosen, or the new-customer fields open.
  const auto = useRef('');
  useEffect(() => {
    const number = compact(search);
    if (!settled || !MOBILE.test(number) || auto.current === number) return;
    auto.current = number;
    const found = data!.items.find((c) => c.whatsapp === `+91${number.slice(-10)}`);
    if (found) pick(found);
    else if (!data!.items.length) startNew({ whatsapp: `+91${number.slice(-10)}` });
  });

  const again = () => {
    auto.current = '';
    setText('');
    if (customer) onChange(null);
    else { setValue('who', 'none'); reset(getValues(), { keepDirty: true, keepDefaultValues: true, keepErrors: false }); }
  };

  if (customer) {
    const to = customer.shipping_address ?? customer;
    const without = lacksAddress(customer);
    return (
      <>
        <div className="flex items-start gap-3">
          <Avatar name={customer.name} dark />
          <div className="min-w-0 flex-1"><p className="text-[17px] leading-snug font-bold tracking-tight">{customer.name}</p>{(customer.business_name || customer.business_category) && <p className="break-words text-soft">{[customer.business_name, customer.business_category].filter(Boolean).join(' · ')}</p>}<p className="num text-soft">{customer.whatsapp}</p>{pickup ? <PicksUp /> : !other && <p className="mt-1 text-muted">{customer.shipping_address && <strong className="font-medium text-ink">Ships to: </strong>}{to.address}, {to.city}, {to.state} {to.postal_code}</p>}</div>
          <Button variant="secondary" size="sm" onClick={again}>Change</Button>
        </div>
        {!pickup && (without ? <p className="mt-3 text-soft">No address is saved for this customer yet. Enter where this order goes.</p> : <Checkbox className="mt-2" label="Send to a different address" {...register('other_address')} />)}
        {!pickup && other && <div className="mt-2 grid grid-cols-2 gap-3"><AddressFields register={register} prefix="delivery_address." errors={errors.delivery_address as FieldErrors | undefined} get={getValues} set={(k, v) => setValue(k, v as never, { shouldDirty: true, shouldValidate: isSubmitted })} /></div>}
      </>
    );
  }
  if (who === 'new') {
    const e = errors.person;
    return (
      <>
        <div className="mb-3 flex items-center justify-between gap-3"><p className="font-medium">New customer</p><Button variant="ghost" size="sm" className="-mr-3" onClick={again}>Search again</Button></div>
        <div data-skip-filled className="grid grid-cols-2 gap-3">
          <Field label="Full name" className="max-sm:col-span-full" error={e?.name?.message}>{(a) => <Input autoComplete="off" autoCapitalize="words" {...a} {...register('person.name')} />}</Field>
          <Field label="WhatsApp number" className="max-sm:col-span-full" error={e?.whatsapp?.message}>{(a) => <Controller control={control} name="person.whatsapp" render={({ field }) => <PhoneInput {...a} value={field.value} onChange={field.onChange} />} />}</Field>
          <Field label="Email" optional className="max-sm:col-span-full" error={e?.email?.message}>{(a) => <Input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" {...a} {...register('person.email')} />}</Field>
          <Field label="Customer type" className="max-sm:col-span-full" error={e?.type?.message}>{(a) => <Select {...a} {...register('person.type')}><option value="individual">Individual</option><option value="business">Business</option></Select>}</Field>
          <BusinessFields register={register} prefix="person." errors={e as FieldErrors | undefined} get={getValues} set={(k, v) => setValue(k, v as never, { shouldDirty: true, shouldValidate: isSubmitted })} />
          {pickup ? <div className="col-span-full"><PicksUp /></div> : <>
          <AddressFields register={register} prefix="person." errors={e as FieldErrors | undefined} get={getValues} set={(k, v) => setValue(k, v as never, { shouldDirty: true, shouldValidate: isSubmitted })} />
          <ShippingFields same={same} register={register} prefix="person." errors={e as FieldErrors | undefined} get={getValues} set={(k, v) => setValue(k, v as never, { shouldDirty: true, shouldValidate: isSubmitted })} />
          </>}
        </div>
      </>
    );
  }
  const typed = compact(text);
  const addLabel = /^\+?\d{6,}$/.test(typed) ? `Add ${text.trim()} as a new customer` : text.trim() ? `Add “${text.trim()}” as a new customer` : 'New customer';
  const add = () => startNew(/^\+?\d+$/.test(typed) ? { whatsapp: MOBILE.test(typed) ? `+91${typed.slice(-10)}` : typed.startsWith('+') ? typed : `+91${typed}` } : { name: text.trim() });
  return (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
        <input autoFocus type="search" enterKeyHint="search" autoComplete="off" aria-label="WhatsApp number or name" aria-invalid={errors.who ? true : undefined} aria-describedby={errors.who ? 'who-error' : undefined} placeholder="WhatsApp number or name" className={cn(controlClass, 'h-12 pl-10.5 md:h-12')} value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => { const raw = e.clipboardData.getData('text'); if (/\n/.test(raw.trim()) || raw.length > 40) { e.preventDefault(); onMessage(raw); } }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => Math.min(Math.max(n + (e.key === 'ArrowDown' ? 1 : -1), 0), rows.length)); }
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (!settled) return; if (rows[at]) pick(rows[at]); else if (text.trim()) add(); }
          }} />
      </div>
      <Problem id="who-error">{errors.who?.message}</Problem>
      {error && looking && <Problem>{apiError(error).message}</Problem>}
      {rows.length > 0 && (
        <ul className="mt-2 overflow-hidden rounded-control border border-line">
          {rows.map((c, i) => (
            <li key={c._id} className="border-b border-line last:border-0"><button type="button" onClick={() => pick(c)} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-cream', i === at && 'bg-cream')}>
              <Avatar name={c.name} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.name}</span><span className="num block truncate text-sm text-muted">{[c.whatsapp, c.business_name, c.city].filter(Boolean).join(' · ')}</span></span>
            </button></li>
          ))}
        </ul>
      )}
      {settled && !rows.length && !mayAdd && <p className="mt-3 text-muted">No customer found. Ask someone who can add customers.</p>}
      <div className="mt-3 flex flex-wrap gap-2 max-sm:[&>button]:flex-1">
        {mayAdd && <Button variant="secondary" className="max-w-full" onClick={add}><UserRoundPlus className="size-4 shrink-0" /><span className="truncate">{addLabel}</span></Button>}
        <Button variant="secondary" onClick={onQuickAdd}><ClipboardPaste className="size-4" />Quick add</Button>
      </div>
    </>
  );
};
