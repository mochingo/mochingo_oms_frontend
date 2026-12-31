import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import logo from '@/assets/logo-black.svg';
import { Button, Field, IconButton, Input } from '@/components/ui/controls';
import { Notice } from '@/components/ui/feedback';
import { apiError, send } from '@/lib/api';
import { emailRule, newPassword, refuse, showFirstProblem } from '@/lib/form';
import { signIn, signOut } from '@/services/auth';
import { useAuth } from '@/stores/auth.store';
import { toast } from '@/stores/toast.store';

const Frame = ({ title, text, children }: { title: string; text: string; children: React.ReactNode }) => (
  <main className="grid min-h-dvh bg-ink lg:grid-cols-[1.05fr_1fr] lg:p-2">
    <div className="flex flex-col justify-between gap-12 bg-oat p-6 sm:p-10 lg:rounded-[1.25rem]">
      <img src={logo} alt="mochingo." className="-ml-3 h-11 self-start" />
      <div className="mx-auto w-full max-w-sm pb-10"><h1 className="display text-[44px]">{title}</h1><p className="mt-3 mb-8 text-muted">{text}</p>{children}</div>
      <p className="text-sm text-muted">For Mochingo employees only.</p>
    </div>
    <div aria-hidden className="relative hidden overflow-hidden lg:block">
      {/* Tap arcs: the NFC signal, drawn as large as the panel. */}
      <svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full text-oat">
        {[90, 170, 250, 330, 410, 490, 570].map((r, i) => <path key={r} d={`M ${120 + r * 0.707} ${600 - r * 0.707} A ${r} ${r} 0 0 1 ${120 + r * 0.707} ${600 + r * 0.707}`} fill="none" stroke="currentColor" strokeWidth="26" strokeLinecap="round" opacity={1 - i * 0.14} />)}
        <circle cx="120" cy="600" r="44" fill="currentColor" />
      </svg>
      <p className="display absolute top-12 left-12 max-w-xs text-[34px] text-oat">Technology meets craft.</p>
    </div>
  </main>
);

/** A password field that can be read back, because most sign-in problems are typing mistakes. */
const PasswordInput = (props: ComponentProps<'input'>) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? 'text' : 'password'} className="pr-12 md:pr-12" />
      <IconButton label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} className="absolute top-1/2 right-1 -translate-y-1/2" onClick={() => setShown(!shown)}>{shown ? <EyeOff /> : <Eye />}</IconButton>
    </div>
  );
};

const loginSchema = z.object({ email: emailRule('Enter your email address'), password: z.string().min(1, 'Enter your password') });
export const LoginPage = () => {
  const status = useAuth((s) => s.status);
  const [search] = useSearchParams();
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const next = search.get('next') ?? '/';
  // Only paths inside this app, never "//another-site".
  if (status === 'in') return <Navigate to={/^\/(?![/\\])/.test(next) ? next : '/'} replace />;
  const submit = form.handleSubmit(async (values) => {
    setError('');
    await signIn(values).catch((err) => {
      const { status: code, message } = apiError(err);
      // Which of the two is wrong is never said, so the message stands under the last one.
      if (code !== 401) return setError(message);
      form.setError('password', { type: 'server', message });
      showFirstProblem();
    });
  }, showFirstProblem);
  return (
    <Frame title="Sign in" text="Orders, packing and shipping in one place.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <Field label="Email" error={form.formState.errors.email?.message}>{(a) => <Input type="email" autoComplete="username" autoFocus {...a} {...form.register('email', { onChange: () => form.clearErrors('password') })} />}</Field>
        <Field label="Password" error={form.formState.errors.password?.message}>{(a) => <PasswordInput autoComplete="current-password" {...a} {...form.register('password')} />}</Field>
        <Button type="submit" className="h-12 w-full md:h-12" busy={form.formState.isSubmitting}>Sign in</Button>
      </form>
    </Frame>
  );
};

const passwordSchema = z
  .object({ current_password: z.string().min(1, 'Enter your current password'), new_password: newPassword, repeat: z.string().min(1, 'Repeat the new password') })
  .superRefine((v, ctx) => {
    if (v.new_password && v.new_password === v.current_password) ctx.addIssue({ code: 'custom', path: ['new_password'], message: 'Choose a password you are not using now' });
    if (v.repeat && v.new_password !== v.repeat) ctx.addIssue({ code: 'custom', path: ['repeat'], message: 'The two passwords are different' });
  }, { when: () => true });
export const PasswordForm = ({ onDone }: { onDone: () => void }) => {
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { current_password: '', new_password: '', repeat: '' } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async ({ current_password, new_password }) => {
    setError('');
    try {
      await send('post', '/auth/change-password', { current_password, new_password });
      form.reset();
      toast.good('Password changed');
      onDone();
    } catch (err) { setError(refuse(form, err)); }
  }, showFirstProblem);
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice>{error}</Notice>}
      <Field label="Current password" error={errors.current_password?.message}>{(a) => <PasswordInput autoComplete="current-password" {...a} {...form.register('current_password')} />}</Field>
      <Field label="New password" hint="At least 10 characters, with letters and numbers." error={errors.new_password?.message}>{(a) => <PasswordInput autoComplete="new-password" {...a} {...form.register('new_password', { deps: ['repeat'] })} />}</Field>
      <Field label="Repeat the new password" error={errors.repeat?.message}>{(a) => <PasswordInput autoComplete="new-password" {...a} {...form.register('repeat')} />}</Field>
      <Button type="submit" busy={isSubmitting}>Change password</Button>
    </form>
  );
};
export const ChangePasswordPage = () => {
  const { user, token, setSession } = useAuth();
  return (
    <Frame title="Choose your password" text={`Welcome, ${user!.name}. Replace the password you were given before you start.`}>
      <PasswordForm onDone={() => setSession(token!, { ...user!, must_change_password: false })} />
      <Button variant="ghost" className="mt-3 -ml-4" onClick={() => void signOut()}>Sign out</Button>
    </Frame>
  );
};
