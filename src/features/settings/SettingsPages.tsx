import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Checkbox, Field, IconButton, Input, Select, Textarea } from '@/components/ui/controls';
import { LinkTabs, PageHeader } from '@/components/ui/data';
import { Card, Notice, Skeleton } from '@/components/ui/feedback';
import { PasswordForm } from '@/features/auth/AuthPages';
import { useSave, useSettings } from '@/hooks/useApi';
import { useChecked } from '@/hooks/useChecked';
import { send } from '@/lib/api';
import { ROLES } from '@/lib/constants';
import { dayProblem, piecesProblem, type Errors } from '@/lib/form';
import { isoDay } from '@/lib/format';
import { useAuth } from '@/stores/auth.store';
import type { Settings } from '@/types';
import { useSettingsTabs } from './tabs';

const ZONES = Intl.supportedValuesOf('timeZone');
/** Chrome lists India under its old name. */
const zones = (current: string) => [...new Set([current, ...ZONES])].sort();

const BusinessForm = ({ settings, editable }: { settings: Settings; editable: boolean }) => {
  const [v, setV] = useState({
    business_name: settings.business_name, timezone: settings.timezone, default_currency: settings.default_currency, currencies: settings.currencies, allow_overpayment: settings.allow_overpayment,
    default_low_stock_threshold: String(settings.default_low_stock_threshold), delayed_after_days: String(settings.delayed_after_days), sender_address: settings.sender_address, sender_phone: settings.sender_phone, conversion_rates: (settings.conversion_rates ?? []).map((r) => ({ ...r, rate: String(r.rate), as_of: isoDay(r.as_of) })),
  });
  const save = useSave((body: unknown) => send<Settings>('patch', '/settings', body), { success: 'Settings saved', inlineError: true });
  const rate = (i: number, change: Partial<(typeof v.conversion_rates)[number]>) => setV({ ...v, conversion_rates: v.conversion_rates.map((r, n) => (n === i ? { ...r, ...change } : r)) });
  const { errors, notice, submit, refuse } = useChecked(v, (x) => {
    const found: Errors = { business_name: !x.business_name.trim() && 'Enter the business name', default_low_stock_threshold: piecesProblem(x.default_low_stock_threshold, 'Enter a number, or 0'), delayed_after_days: piecesProblem(x.delayed_after_days, 'Enter a number of days, or 0') || (Number(x.delayed_after_days) > 60 && 'At most 60 days') };
    x.conversion_rates.forEach((r, i) => {
      const at = `conversion_rates.${i}`;
      found[`${at}.to`] = r.from === r.to ? 'Choose another currency' : x.conversion_rates.findIndex((o) => o.from === r.from && o.to === r.to) < i && 'This pair is already above';
      found[`${at}.rate`] = !(Number(r.rate) > 0) && 'Enter a rate above 0';
      found[`${at}.as_of`] = dayProblem(r.as_of);
      found[`${at}.source`] = !r.source.trim() ? 'Enter where the rate is from' : r.source.trim().length < 2 && 'At least 2 letters';
    });
    return found;
  });
  const store = () => {
    save.mutate({
      business_name: v.business_name.trim(), timezone: v.timezone, default_currency: v.default_currency, currencies: v.currencies, allow_overpayment: v.allow_overpayment, default_low_stock_threshold: Number(v.default_low_stock_threshold), delayed_after_days: Number(v.delayed_after_days), sender_address: v.sender_address.trim(), sender_phone: v.sender_phone.trim(),
      conversion_rates: v.conversion_rates.map((r) => ({ from: r.from, to: r.to, rate: Number(r.rate), as_of: r.as_of, source: r.source.trim() })),
    }, { onError: refuse });
  };
  return (
    <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); submit(store)(); }}>
      {!editable && <Notice tone="info">Only admins can change these settings.</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <fieldset disabled={!editable} className="space-y-5">
        <Card title="Business">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" error={errors.business_name}>{(a) => <Input {...a} maxLength={120} value={v.business_name} onChange={(e) => setV({ ...v, business_name: e.target.value })} />}</Field>
            <Field label="Time zone" error={errors.timezone} hint="Decides where a business day starts and ends.">{(a) => <Select {...a} value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })}>{zones(v.timezone).map((z) => <option key={z}>{z}</option>)}</Select>}</Field>
          </div>
        </Card>
        <Card title="Currencies">
          <fieldset><legend className="mb-1 text-sm font-medium">Currencies you sell in</legend>
            <div className="grid grid-cols-3 gap-x-4 sm:grid-cols-6">{settings.supported_currencies.map((c) => <Checkbox key={c} label={c} checked={v.currencies.includes(c)} disabled={c === v.default_currency} onChange={(e) => setV({ ...v, currencies: e.target.checked ? [...v.currencies, c] : v.currencies.filter((x) => x !== c) })} />)}</div>
          </fieldset>
          <Field label="Default currency" error={errors.default_currency} className="mt-4 max-w-60" hint="Selected for new orders and products.">{(a) => <Select {...a} value={v.default_currency} onChange={(e) => setV({ ...v, default_currency: e.target.value })}>{v.currencies.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        </Card>
        <Card title="Orders and stock">
          <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Warn about an order after (days)" error={errors.delayed_after_days} hint="When its status has not changed for this long. 0 switches the warning off.">{(a) => <Input type="number" inputMode="numeric" min={0} max={60} {...a} value={v.delayed_after_days} onChange={(e) => setV({ ...v, delayed_after_days: e.target.value })} />}</Field>
          <Field label="Low-stock limit for new products" error={errors.default_low_stock_threshold}>{(a) => <Input type="number" inputMode="numeric" min={0} {...a} value={v.default_low_stock_threshold} onChange={(e) => setV({ ...v, default_low_stock_threshold: e.target.value })} />}</Field>
          </div>
          <Checkbox className="mt-3" label="Allow payments above the order total" hint="The order is then marked as overpaid." checked={v.allow_overpayment} onChange={(e) => setV({ ...v, allow_overpayment: e.target.checked })} />
        </Card>
        <Card title="Address labels">
          <p className="mb-4 text-muted">Printed as the sender, below {v.business_name.trim() || 'the business name'}. Couriers send parcels back here.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your address" optional error={errors.sender_address}>{(a) => <Textarea {...a} rows={3} maxLength={300} value={v.sender_address} onChange={(e) => setV({ ...v, sender_address: e.target.value })} />}</Field>
            <Field label="Your phone number" optional error={errors.sender_phone}>{(a) => <Input type="tel" {...a} maxLength={40} value={v.sender_phone} onChange={(e) => setV({ ...v, sender_phone: e.target.value })} />}</Field>
          </div>
        </Card>
        {settings.conversion_rates && (
          <Card title="Conversion rates" action={editable && <Button size="sm" variant="secondary" onClick={() => setV({ ...v, conversion_rates: [...v.conversion_rates, { from: v.currencies.find((c) => c !== v.default_currency) ?? 'USD', to: v.default_currency, rate: '', as_of: isoDay(), source: '' }] })}><Plus className="size-4" />Add rate</Button>}>
            <p className="text-muted">Only used in reports, and only when somebody chooses to see a combined total. The rate, its date and its source are shown next to that total. Orders are never converted.</p>
            <ul className="mt-4 divide-y divide-line">
              {v.conversion_rates.map((r, i) => (
                <li key={i} className="grid grid-cols-2 items-start gap-3 py-4 sm:grid-cols-[6rem_6rem_1fr_1fr_1.4fr_auto]">
                  <Field label="1">{(a) => <Select {...a} aria-label="From currency" value={r.from} onChange={(e) => rate(i, { from: e.target.value })}>{settings.supported_currencies.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
                  <Field label="In" error={errors[`conversion_rates.${i}.to`]}>{(a) => <Select {...a} aria-label="To currency" value={r.to} onChange={(e) => rate(i, { to: e.target.value })}>{settings.supported_currencies.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
                  <Field label="Rate" error={errors[`conversion_rates.${i}.rate`]}>{(a) => <Input type="number" inputMode="decimal" step="any" min={0} {...a} value={r.rate} onChange={(e) => rate(i, { rate: e.target.value })} />}</Field>
                  <Field label="Date" error={errors[`conversion_rates.${i}.as_of`]}>{(a) => <Input type="date" max={isoDay()} {...a} value={r.as_of} onChange={(e) => rate(i, { as_of: e.target.value })} />}</Field>
                  <Field label="Source" error={errors[`conversion_rates.${i}.source`]}>{(a) => <Input {...a} placeholder="RBI reference rate" maxLength={200} value={r.source} onChange={(e) => rate(i, { source: e.target.value })} />}</Field>
                  <IconButton label="Remove rate" className="mt-6.5" onClick={() => setV({ ...v, conversion_rates: v.conversion_rates.filter((_, n) => n !== i) })}><Trash2 /></IconButton>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </fieldset>
      {editable && <div className="flex justify-end"><Button type="submit" busy={save.isPending}>Save settings</Button></div>}
    </form>
  );
};
export const SettingsPage = () => {
  const settings = useSettings();
  const admin = useAuth((s) => s.user?.role === 'admin');
  const tabs = useSettingsTabs();
  return <div className="max-w-4xl"><PageHeader title="Settings" /><LinkTabs label="Settings" tabs={tabs} />{settings ? <BusinessForm settings={settings} editable={admin} /> : <Skeleton className="h-96" />}</div>;
};
export const AccountPage = () => {
  const user = useAuth((s) => s.user!);
  const tabs = useSettingsTabs();
  return (
    <div className="max-w-4xl"><PageHeader title="Settings" /><LinkTabs label="Settings" tabs={tabs} />
      <div className="grid items-start gap-5 md:grid-cols-2 [&>*]:min-w-0">
        <Card title="My account"><dl className="space-y-3">{[['Name', user.name], ['Email', user.email], ['Role', ROLES[user.role]]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="break-all">{v}</dd></div>)}</dl><p className="mt-4 text-sm text-muted">An admin can change these under Team.</p></Card>
        <Card title="Change password"><p className="mb-4 text-sm text-muted">Other devices are signed out when you change it.</p><PasswordForm onDone={() => undefined} /></Card>
      </div>
    </div>
  );
};
