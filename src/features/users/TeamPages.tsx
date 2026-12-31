import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Plus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { Avatar } from '@/components/shared';
import { Button, buttonClass, Checkbox, Field, Input, Problem, Select } from '@/components/ui/controls';
import { DataTable, Filters, LinkTabs, NothingFound, PageHeader, SearchBox, type Column } from '@/components/ui/data';
import { Badge, Card, ErrorState, Modal, Notice, Skeleton } from '@/components/ui/feedback';
import { useGet, useSave } from '@/hooks/useApi';
import { useListParams } from '@/hooks/useListParams';
import { useChecked } from '@/hooks/useChecked';
import { send } from '@/lib/api';
import { ROLES } from '@/lib/constants';
import { emailRule, newPassword, refuse as refuseForm, showFirstProblem } from '@/lib/form';
import { dateTime, plural } from '@/lib/format';
import { useAuth } from '@/stores/auth.store';
import type { Employee, PermissionInfo, Role, RoleInfo } from '@/types';
import { AREAS, hasArea, partOf, toggleArea } from './areas';
import { TEAM_TABS } from './tabs';

interface Roles { roles: RoleInfo[]; catalogue: PermissionInfo[] }
/** Readable over the phone: no 0/O or 1/l. */
const suggest = () => {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const pick = (n: number) => [...crypto.getRandomValues(new Uint32Array(n))].map((x) => letters[x % letters.length]).join('');
  return `${pick(5)}-${pick(5)}-${2 + (crypto.getRandomValues(new Uint32Array(1))[0] % 8)}`;
};
const PermissionList = ({ catalogue, on, onToggle, base, disabled }: { catalogue: PermissionInfo[]; on: Set<string>; onToggle: (key: string) => void; base?: Set<string>; disabled?: boolean }) => (
  <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
    {[...new Set(catalogue.map((p) => p.group))].map((group) => (
      <fieldset key={group}><legend className="mb-1 text-sm font-bold">{group}</legend>
        {catalogue.filter((p) => p.group === group).map((p) => <Checkbox key={p.key} disabled={disabled} label={p.label} checked={on.has(p.key)} onChange={() => onToggle(p.key)} hint={base && base.has(p.key) !== on.has(p.key) ? (on.has(p.key) ? 'Added for this person' : 'Taken away for this person') : undefined} />)}
      </fieldset>
    ))}
  </div>
);
const toggled = (set: Set<string>, key: string) => { const next = new Set(set); if (!next.delete(key)) next.add(key); return next; };

/** Jobs instead of single permissions: tick what this person does. The single ones are below for the rare exception. */
const AreaList = ({ on, onChange, error }: { on: Set<string>; onChange: (on: Set<string>) => void; error: string }) => (
  <fieldset>
    <legend className="font-bold">What can this person do?</legend>
    <Problem>{error}</Problem>
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      {AREAS.map((a) => {
        const owner = partOf(a, on);
        return <Checkbox key={a.key} aria-invalid={error ? true : undefined} className="rounded-control border border-edge px-3.5 py-2.5 transition-colors has-checked:border-ink has-checked:bg-cream" label={<span className="font-medium">{a.label}</span>} hint={owner ? `Comes with “${owner.label}”` : a.hint} checked={hasArea(a, on)} disabled={Boolean(owner)} onChange={() => onChange(toggleArea(a, on))} />;
      })}
    </div>
  </fieldset>
);

const EmployeeForm = ({ employee, roles, onClose }: { employee?: Employee; roles: Roles; onClose: () => void }) => {
  const me = useAuth((s) => s.user!.id);
  const [notice, setNotice] = useState('');
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const schema = z.object({
    name: z.string().trim().min(2, 'Enter the name').max(120, 'At most 120 characters'), email: emailRule(), phone: z.string().trim().max(30, 'At most 30 characters').regex(/^[+\d\s().-]*$/, 'Use numbers only'), role: z.enum(['admin', 'order_manager', 'packing_staff', 'all_rounder']),
    is_active: z.boolean(), password: employee ? z.string() : newPassword,
  });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: employee?.name ?? '', email: employee?.email ?? '', phone: employee?.phone ?? '', role: employee?.role ?? ('packing_staff' as Role), is_active: employee?.is_active ?? true, password: '' } });
  const { register, setValue, watch, formState: { errors } } = form;
  const role = watch('role');
  const base = new Set(roles.roles.find((r) => r.key === role)?.permissions);
  const chooses = Boolean(roles.roles.find((r) => r.key === role)?.per_person);
  const [empty, setEmpty] = useState(false);
  // Differences from the role are kept, so switching the role keeps them meaningful.
  const [granted, setGranted] = useState(new Set(employee?.granted_permissions));
  const [revoked, setRevoked] = useState(new Set(employee?.revoked_permissions));
  const on = new Set([...base, ...granted].filter((p) => !revoked.has(p)));
  const choose = (next: Set<string>) => { setGranted(next); setRevoked(new Set()); };
  // What was chosen for an all-rounder means nothing for another role, and the other way round.
  const onRole = (next: Role) => {
    const own = next === employee?.role;
    if ([role, next].includes('all_rounder')) { setGranted(new Set(own ? employee.granted_permissions : [])); setRevoked(new Set(own ? employee.revoked_permissions : [])); }
    setEmpty(false);
  };
  const toggle = (key: string) => {
    if (chooses) return choose(toggled(on, key));
    if (base.has(key)) { setRevoked(toggled(revoked, key)); if (granted.has(key)) setGranted(toggled(granted, key)); }
    else { if (revoked.has(key)) setRevoked(toggled(revoked, key)); setGranted(on.has(key) ? new Set([...granted].filter((k) => k !== key)) : new Set([...granted, key])); }
  };
  const save = useSave(({ password, ...v }: z.infer<typeof schema>) => {
    const extra = v.role === 'admin' ? { granted_permissions: [], revoked_permissions: [] } : { granted_permissions: [...granted].filter((p) => !base.has(p)), revoked_permissions: [...revoked].filter((p) => base.has(p)) };
    if (employee) return send('patch', `/users/${employee.id}`, { ...v, ...extra });
    const { is_active: _active, ...rest } = v;
    return send('post', '/users', { ...rest, password, ...extra });
  }, { success: employee ? 'Employee updated' : 'Employee account created', inlineError: true, onDone: () => { if (employee) onClose(); else setCreated({ email: form.getValues('email'), password: form.getValues('password') }); } });
  if (created) return <Handover {...created} onClose={onClose} />;
  const self = employee?.id === me;
  return (
    <Modal size="lg" title={employee ? `Edit ${employee.name}` : 'New employee'} onClose={onClose} onSubmit={form.handleSubmit((v) => { setNotice(''); setEmpty(chooses && !on.size); if (chooses && !on.size) return showFirstProblem(); save.mutate(v, { onError: (e) => setNotice(refuseForm(form, e)) }); }, showFirstProblem)} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>{employee ? 'Save changes' : 'Create account'}</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={errors.name?.message}>{(a) => <Input {...a} {...register('name')} />}</Field>
        <Field label="Email" error={errors.email?.message} hint="Used to sign in.">{(a) => <Input type="email" autoComplete="off" {...a} {...register('email')} />}</Field>
        <Field label="Phone" optional error={errors.phone?.message}>{(a) => <Input type="tel" {...a} {...register('phone')} />}</Field>
        <Field label="Role" error={errors.role?.message} hint={roles.roles.find((r) => r.key === role)?.description}>{(a) => <Select {...a} disabled={self} {...register('role', { disabled: false, onChange: (e) => onRole(e.target.value as Role) })}>{roles.roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select>}</Field>
        {!employee && <Field label="First password" className="sm:col-span-2" error={errors.password?.message} hint={<>They choose their own when they sign in for the first time. <button type="button" className="underline" onClick={() => setValue('password', suggest(), { shouldValidate: true })}>Suggest one</button></>}>{(a) => <Input type="text" autoComplete="new-password" {...a} {...register('password')} />}</Field>}
      </div>
      {employee && <Checkbox label="Account is active" disabled={self} hint={self ? 'You cannot deactivate your own account.' : 'Deactivating signs them out everywhere. Their history stays.'} {...register('is_active')} />}
      {role === 'admin' ? <p className="border-t border-line pt-4 text-muted">Admins can do everything, so there is nothing to choose here.</p> : chooses ? (
        <div className="space-y-3 border-t border-line pt-4">
          <AreaList on={on} onChange={choose} error={empty && !on.size ? 'Tick at least one' : ''} />
          <details><summary className="py-2 font-medium">Choose every single permission</summary><div className="mt-2"><PermissionList catalogue={roles.catalogue} on={on} onToggle={toggle} /></div></details>
        </div>
      ) : (
        <details className="border-t border-line pt-4" open={granted.size + revoked.size > 0}><summary className="py-2 font-medium">Permissions for this person{granted.size + revoked.size > 0 && ' (changed)'}</summary><p className="mt-1 mb-4 text-sm text-muted">These start from the role. Changes here apply to this person only.</p><PermissionList catalogue={roles.catalogue} on={on} base={base} onToggle={toggle} /></details>
      )}
    </Modal>
  );
};
/** Shown once: the password is not stored in readable form anywhere. */
const Handover = ({ email, password, onClose }: { email: string; password: string; onClose: () => void }) => (
  <Modal title="Pass on the sign-in details" size="sm" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
    <p className="text-soft">Share these privately. The password is not shown again, and has to be changed at the first sign-in.</p>
    <dl className="space-y-2 rounded-control bg-cream p-4"><div><dt className="text-sm text-muted">Email</dt><dd className="break-all">{email}</dd></div><div><dt className="text-sm text-muted">Password</dt><dd className="font-mono break-all select-all">{password}</dd></div></dl>
  </Modal>
);
const ResetDialog = ({ employee, onClose }: { employee: Employee; onClose: () => void }) => {
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const save = useSave(() => send('post', `/users/${employee.id}/reset-password`, { password }), { success: 'Password reset', inlineError: true, onDone: () => setDone(true) });
  const { errors, notice, submit, refuse } = useChecked({ password }, (v) => ({ password: newPassword.safeParse(v.password).error?.issues[0].message }));
  if (done) return <Handover email={employee.email} password={password} onClose={onClose} />;
  return (
    <Modal title={`Reset password of ${employee.name}`} size="sm" onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>Reset password</Button></>}>
      <p className="text-soft">They are signed out everywhere and choose a new password at the next sign-in.</p>{notice && <Notice>{notice}</Notice>}
      <Field label="New password" error={errors.password} hint={<>At least 10 characters, with letters and numbers. <button type="button" className="underline" onClick={() => setPassword(suggest())}>Suggest one</button></>}>{(a) => <Input autoComplete="new-password" {...a} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
    </Modal>
  );
};

export const TeamPage = () => {
  const { params, set } = useListParams();
  const me = useAuth((s) => s.user!.id);
  // A team is small: the API returns everybody and the search happens here.
  const query = useGet<Employee[]>('/users');
  const needle = params.search?.trim().toLowerCase() ?? '';
  const items = query.data?.filter((e) => `${e.name} ${e.email}`.toLowerCase().includes(needle));
  const page = items && { items, total: items.length, page: 1, limit: items.length, pages: 1 };
  const roles = useGet<Roles>('/users/roles').data;
  const [editing, setEditing] = useState<Employee | true | null>(null);
  const [resetting, setResetting] = useState<Employee | null>(null);
  const columns: Column<Employee>[] = [
    { header: 'Employee', mobile: 'title', cell: (e) => <span className="flex items-center gap-3"><Avatar name={e.name} dark={e.id === me} /><span className="min-w-0"><span className="font-medium">{e.name}{e.id === me && ' (you)'}</span><span className="block text-sm font-normal break-all text-muted">{e.email}</span></span></span> },
    { header: 'Role', mobile: 'line', cell: (e) => <>{ROLES[e.role]}{e.role === 'all_rounder' ? <span className="block text-sm text-muted">{AREAS.filter((a) => hasArea(a, new Set(e.permissions)) && !partOf(a, new Set(e.permissions))).map((a) => a.label).join(', ') || 'Own permissions'}</span> : e.role !== 'admin' && e.granted_permissions.length + e.revoked_permissions.length > 0 && <span className="block text-sm text-muted">Own permissions</span>}</> },
    { header: 'Status', mobile: 'side', cell: (e) => <Badge tone={e.is_active ? 'good' : 'plain'}>{e.is_active ? 'Active' : 'Inactive'}</Badge> },
    { header: 'Last sign-in', cell: (e) => <span className="text-muted">{e.last_login_at ? dateTime(e.last_login_at) : 'Never'}</span> },
    { header: 'Manage', mobile: 'foot', cell: (e) => <span className="inline-flex flex-wrap justify-end gap-1"><Link to={`/team/activity?employee=${e.id}`} className={buttonClass('ghost', 'sm')}>Activity</Link>{e.id !== me && <Button size="sm" variant="ghost" onClick={() => setResetting(e)}><KeyRound className="size-4" />Reset password</Button>}<Button size="sm" variant="secondary" disabled={!roles} onClick={() => setEditing(e)}>Edit</Button></span> },
  ];
  return (
    <>
      <PageHeader title="Team" text={query.data && plural(query.data.length, 'employee')}><Button disabled={!roles} onClick={() => setEditing(true)}><Plus className="size-4" />Add employee</Button></PageHeader>
      <LinkTabs label="Team" tabs={TEAM_TABS} />
      <Filters><SearchBox value={params.search} onChange={(search) => set({ search })} placeholder="Name or email" /></Filters>
      <DataTable query={{ ...query, data: page }} columns={columns} rowKey={(e) => e.id} empty={<NothingFound filtered={Boolean(params.search)} onClear={() => set({ search: '' })} icon={Users} title="No employees yet" />} />
      {editing && roles && <EmployeeForm employee={editing === true ? undefined : editing} roles={roles} onClose={() => setEditing(null)} />}
      {resetting && <ResetDialog employee={resetting} onClose={() => setResetting(null)} />}
    </>
  );
};

const RoleCard = ({ role, catalogue }: { role: RoleInfo; catalogue: PermissionInfo[] }) => {
  const [on, setOn] = useState(new Set(role.permissions));
  useEffect(() => setOn(new Set(role.permissions)), [role.permissions]);
  const save = useSave(() => send('put', `/users/roles/${role.key}`, { permissions: [...on] }), { success: `${role.name} permissions saved` });
  const changed = on.size !== role.permissions.length || role.permissions.some((p) => !on.has(p));
  return (
    <Card title={role.name} action={changed && <span className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setOn(new Set(role.permissions))}>Undo</Button><Button size="sm" busy={save.isPending} onClick={() => save.mutate(undefined)}>Save changes</Button></span>}>
      <p className="text-muted">{role.description}</p>
      {role.locked ? <p className="mt-2">Always has every permission.</p> : role.per_person ? <p className="mt-2">You tick what each person can do when you add or edit them under Employees.</p> : <div className="mt-4"><PermissionList catalogue={catalogue} on={on} onToggle={(k) => setOn(toggled(on, k))} /></div>}
    </Card>
  );
};
export const RolesPage = () => {
  const { data, error, refetch } = useGet<Roles>('/users/roles');
  return (
    <>
      <PageHeader title="Team" text="Changes apply to everyone with the role, straight away." />
      <LinkTabs label="Team" tabs={TEAM_TABS} />
      {error ? <ErrorState error={error} retry={refetch} /> : !data ? <Skeleton className="h-96 rounded-card" /> : <div className="space-y-5">{data.roles.map((r) => <RoleCard key={r.key} role={r} catalogue={data.catalogue} />)}</div>}
    </>
  );
};
