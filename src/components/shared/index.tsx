import { Clock, Store, Download, FileText, Paperclip, Trash2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Badge, Skeleton } from '@/components/ui/feedback';
import { buttonClass, IconButton, Input, Problem, Select } from '@/components/ui/controls';
import { useSettings } from '@/hooks/useApi';
import { apiError, fetchBlob, http, saveBlob } from '@/lib/api';
import { cn } from '@/lib/cn';
import { COUNTRIES, FILE_ACCEPT, PAYMENT_STATUS, statusOf } from '@/lib/constants';
import { bytes, countryName, plural } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { Address, FileInfo, OrderStatus, PaymentStatus } from '@/types';

export const StatusBadge = ({ status, pickup }: { status: OrderStatus; pickup?: boolean }) => <Badge tone={statusOf(status, pickup).tone}>{statusOf(status, pickup).label}</Badge>;
export const PaymentBadge = ({ status }: { status: PaymentStatus }) => <Badge tone={PAYMENT_STATUS[status].tone} dot={false}>{PAYMENT_STATUS[status].label}</Badge>;
/** A word and an icon next to the colour. Red once it is two days over the limit. */
export const DelayedMark = ({ days, short, className }: { days: number | null; short?: boolean; className?: string }) => {
  const limit = useSettings()?.delayed_after_days ?? 3;
  if (days === null) return null;
  return <span className={cn('inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap', days >= limit + 2 ? 'bg-bad-bg text-bad' : 'bg-warn-bg text-warn', className)}><Clock className="size-3.5" aria-hidden />{short ? 'Waiting' : 'No change for'} {plural(days, 'day')}</span>;
};
export const CustomMark = () => <Badge tone="craft" dot={false}>Custom</Badge>;
/** The customer comes to the office for it. */
export const PickupMark = () => <Badge tone="info" dot={false}><Store className="size-3.5" aria-hidden />Pickup</Badge>;

/** Initials in a circle: people are found faster by shape than by reading. */
export const Avatar = ({ name, size = 'md', dark }: { name: string; size?: 'sm' | 'md' | 'lg'; dark?: boolean }) => (
  <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full font-bold', size === 'sm' ? 'size-7 text-[11px]' : size === 'md' ? 'size-10 text-sm' : 'size-14 text-lg', dark ? 'bg-ink text-oat' : 'bg-oat text-soft')}>
    {name.trim().split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
  </span>
);

export const AddressText = ({ value: a }: { value: Address }) => !a.address ? <p className="text-muted">No address saved</p> : (
  <address className="whitespace-pre-line text-soft not-italic">{a.address}{'\n'}{a.city}, {a.state} {a.postal_code}{'\n'}{countryName(a.country)}</address>
);

/** Splits "+971501234567" into a country and the local part, for editing. */
const splitPhone = (value: string) => {
  const digits = value.replace(/\D/g, '');
  const match = value.startsWith('+') ? [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => digits.startsWith(c.dial)) : undefined;
  return match ? { code: match.code, local: digits.slice(match.dial.length) } : { code: 'IN', local: digits };
};
interface PhoneProps { value: string; onChange: (v: string) => void; id?: string; 'aria-invalid'?: true; 'aria-describedby'?: string; autoFocus?: boolean }
/** Always produces a full international number, so the same person cannot be saved twice in two spellings. */
export const PhoneInput = ({ value, onChange, ...a11y }: PhoneProps) => {
  const [code, setCode] = useState(() => splitPhone(value).code);
  const dial = COUNTRIES.find((c) => c.code === code)!.dial;
  const local = value.replace(/\D/g, '').startsWith(dial) && value.startsWith('+') ? value.replace(/\D/g, '').slice(dial.length) : splitPhone(value).local;
  const type = (raw: string) => {
    const text = raw.trim();
    // A pasted "+971 50…" brings its own country.
    if (/^(\+|00)/.test(text)) {
      const full = `+${text.replace(/^00/, '').replace(/\D/g, '')}`;
      const found = splitPhone(full);
      if (found.local) setCode(found.code);
      return onChange(full);
    }
    const digits = text.replace(/\D/g, '');
    onChange(digits ? `+${dial}${digits}` : '');
  };
  return (
    <div className="flex gap-2">
      <Select aria-label="Country code" className="w-28 shrink-0 px-2 md:w-28" value={code} onChange={(e) => {
        setCode(e.target.value);
        if (local) onChange(`+${COUNTRIES.find((c) => c.code === e.target.value)!.dial}${local}`);
      }}>
        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.code} +{c.dial}</option>)}
      </Select>
      <Input type="tel" inputMode="tel" autoComplete="off" value={local} onChange={(e) => type(e.target.value)} {...a11y} />
    </div>
  );
};

/** Files need the access token, so images are fetched and shown from memory. */
export const useFileUrl = (id: string, enabled = true) => {
  const { data, error } = useQuery({ queryKey: ['file', id], queryFn: () => fetchBlob(`/files/${id}`), enabled, staleTime: Infinity });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!data) return;
    const next = URL.createObjectURL(data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);
  return { url, failed: Boolean(error) };
};
export const SecureImage = ({ id, alt, className }: { id: string; alt: string; className?: string }) => {
  const { url, failed } = useFileUrl(id);
  if (failed) return <span className={cn('grid place-items-center bg-cream text-muted', className)}><FileText className="size-5" /></span>;
  return url ? <img src={url} alt={alt} className={cn('object-cover', className)} /> : <Skeleton className={className} />;
};

export const FileRow = ({ file, onRemove }: { file: FileInfo; onRemove?: () => void }) => (
  <li className="flex items-center gap-3 rounded-control border border-line bg-paper py-1.5 pr-1 pl-1.5">
    {/^image\/(jpeg|png|webp|gif)$/.test(file.mime) ? <SecureImage id={file.id} alt="" className="size-10 rounded-md" /> : <span className="grid size-10 place-items-center rounded-md bg-cream"><FileText className="size-5 text-muted" /></span>}
    <span className="min-w-0 flex-1"><span className="block truncate">{file.name}</span><span className="block text-sm text-muted">{bytes(file.bytes)}</span></span>
    <IconButton label={`Download ${file.name}`} onClick={() => void fetchBlob(`/files/${file.id}`).then((b) => saveBlob(b, file.name)).catch((e) => toast.bad(apiError(e).message))}><Download /></IconButton>
    {onRemove && <IconButton label={`Remove ${file.name}`} onClick={onRemove}><Trash2 /></IconButton>}
  </li>
);
/** The same limit as on the server. */
const MAX_FILE = 15 * 1024 * 1024;
interface UploadProps { purpose: 'order' | 'product'; files: FileInfo[]; onChange: (update: (files: FileInfo[]) => FileInfo[]) => void; max: number; label?: string }
export const FileUpload = ({ purpose, files, onChange, max, label = 'Add files' }: UploadProps) => {
  const [progress, setProgress] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const accept = purpose === 'product' ? '.jpg,.jpeg,.png,.webp,.gif' : FILE_ACCEPT;
  const upload = async (picked: File[]) => {
    const wrong: string[] = [];
    // Known problems are told at once, not after a long upload.
    const usable = picked.filter((f) => {
      const problem = !accept.split(',').includes(f.name.slice(f.name.lastIndexOf('.')).toLowerCase()) ? 'this file type cannot be added' : f.size > MAX_FILE ? `too large (${bytes(f.size)}), the limit is 15 MB` : !f.size ? 'this file is empty' : '';
      if (problem) wrong.push(`${f.name}: ${problem}`);
      return !problem;
    });
    const list = usable.slice(0, max - files.length);
    if (list.length < usable.length) wrong.push(`Only ${max} files can be added here, so ${usable.length - list.length} ${usable.length - list.length === 1 ? 'was' : 'were'} left out`);
    setProblems(wrong);
    for (const [i, file] of list.entries()) {
      const form = new FormData();
      form.append('purpose', purpose);
      form.append('file', file);
      const prefix = list.length > 1 ? `${i + 1} of ${list.length}, ` : '';
      setProgress(`Uploading ${prefix}0%`);
      try {
        const res = await http.post<{ data: FileInfo }>('/files', form, { timeout: 300_000, onUploadProgress: (e) => setProgress(`Uploading ${prefix}${Math.round((e.progress ?? 0) * 100)}%`) });
        onChange((now) => [...now, res.data.data]);
      } catch (err) { const { message } = apiError(err); setProblems((now) => [...now, `${file.name}: ${message}`]); }
    }
    setProgress(null);
  };
  return (
    <div className="space-y-2">
      {files.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{files.map((f) => <FileRow key={f.id} file={f} onRemove={() => onChange((now) => now.filter((x) => x.id !== f.id))} />)}</ul>}
      <label className={cn(buttonClass('secondary', 'sm'), 'cursor-pointer focus-within:outline-2 focus-within:outline-offset-2', (progress || files.length >= max) && 'pointer-events-none opacity-50')}>
        <Paperclip className="size-4" /><span aria-live="polite">{progress ?? label}</span>
        <input type="file" multiple className="sr-only" accept={accept} disabled={Boolean(progress) || files.length >= max}
          onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ''; void upload(picked); }} />
      </label>
      <div role="alert">{problems.map((p) => <Problem key={p} className="break-words">{p}</Problem>)}</div>
      <p className="text-sm text-muted">{purpose === 'product' ? 'JPG, PNG, WebP or GIF' : 'Images, PDF, SVG, AI, EPS, PSD, STL or 3MF'}, up to 15 MB each.</p>
    </div>
  );
};
