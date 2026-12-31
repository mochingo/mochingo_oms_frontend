import { Check, Copy, ExternalLink, Plus, QrCode, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { Button, buttonClass, IconButton, Input, Problem, Select } from '@/components/ui/controls';
import { Modal } from '@/components/ui/feedback';
import { linkProblem } from '@/lib/form';
import { qrMatrix } from '@/lib/qr';
import { toast } from '@/stores/toast.store';
import type { ItemLink, OrderItem } from '@/types';
import { LINK_LABELS, LINK_TYPES, toLink, typeOfLink } from './link-types';
import type { ItemsValues } from './order-form';

/** Orders from before links existed kept them with the customisation. */
export const linksOf = (item: Pick<OrderItem, 'links' | 'customisation'>): ItemLink[] => {
  const c = item.customisation;
  const old: ItemLink[] = [{ type: 'other', url: c.qr_url }, { type: 'instagram', url: c.instagram_url }, { type: 'google', url: c.google_review_url }];
  return [...(item.links ?? []), ...(c.required ? old.filter((l) => l.url) : [])];
};

const Qr = ({ url, className }: { url: string; className?: string }) => {
  const drawn = useMemo(() => {
    const m = qrMatrix(url);
    return m && { size: m.length + 8, path: m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('') };
  }, [url]);
  return drawn ? <svg viewBox={`0 0 ${drawn.size} ${drawn.size}`} shapeRendering="crispEdges" className={className} role="img" aria-label="QR code"><path fill="#fff" d={`M0 0h${drawn.size}v${drawn.size}H0z`} /><path fill="#000" d={drawn.path} /></svg> : null;
};

const CopyButton = ({ url }: { url: string }) => {
  const [done, setDone] = useState(false);
  const copy = () => navigator.clipboard.writeText(url).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => toast.bad('Could not copy. Open the link and copy it from there.'));
  return <Button size="sm" variant="secondary" onClick={() => void copy()}>{done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{done ? 'Copied' : 'Copy'}</Button>;
};
const GoButton = ({ url }: { url: string }) => <a href={url} target="_blank" rel="noreferrer" className={buttonClass('secondary', 'sm')}><ExternalLink className="size-3.5" />Go to link</a>;

/** "Google 1", "Google 2" when one product has several of a kind, so each piece gets its own. */
const nameOf = (links: ItemLink[], at: number) => {
  const same = links.filter((l) => l.type === links[at].type);
  return same.length > 1 ? `${LINK_LABELS[links[at].type]} ${same.indexOf(links[at]) + 1}` : LINK_LABELS[links[at].type];
};

/** One link: the QR code to scan, and buttons to open it or to copy it for the NFC tag. */
export const LinkCard = ({ link, title, name }: { link: ItemLink; title?: string; name?: string }) => {
  const [big, setBig] = useState(false);
  const label = name ?? LINK_LABELS[link.type];
  return (
    <div className="flex items-center gap-3 rounded-control border border-line bg-paper p-2.5">
      <button type="button" aria-label={`Show the ${label} QR code larger`} title="Show larger" onClick={() => setBig(true)} className="shrink-0 rounded-lg border border-line bg-white transition hover:border-ink"><Qr url={link.url} className="size-24 rounded-lg" /></button>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{label}</p>
        <p className="truncate text-sm text-muted" title={link.url}>{link.url.replace(/^https?:\/\/(www\.)?/, '')}</p>
        <div className="mt-2 flex flex-wrap gap-1.5"><GoButton url={link.url} /><CopyButton url={link.url} /></div>
      </div>
      {big && (
        <Modal title={label} size="sm" onClose={() => setBig(false)} footer={<><CopyButton url={link.url} /><GoButton url={link.url} /></>}>
          {title && <p className="text-soft">{title}</p>}
          <Qr url={link.url} className="mx-auto w-full max-w-80 rounded-control border border-line" />
          <p className="text-center text-sm break-all text-muted">{link.url}</p>
        </Modal>
      )}
    </div>
  );
};
export const ItemLinks = ({ item, className }: { item: OrderItem; className?: string }) => {
  const links = linksOf(item);
  return links.length ? <div className={className}>{links.map((l, i) => <LinkCard key={i} link={l} name={nameOf(links, i)} title={[item.product_name, item.variant_name].filter(Boolean).join(', ')} />)}</div> : null;
};

const LinkRow = ({ path, name, onRemove, error }: { path: `items.${number}.links.${number}`; name?: string; onRemove: () => void; error?: string }) => {
  const { register, setValue } = useFormContext<ItemsValues>();
  const link = useWatch<ItemsValues, `items.${number}.links.${number}`>({ name: path });
  if (!link) return null;
  const url = toLink(link.type, link.url);
  return (
    <li>
      <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[10rem_1fr_auto]">
        <Select aria-label="What the link opens" className="max-sm:col-start-1" {...register(`${path}.type`)}>{LINK_TYPES.map((t) => <option key={t} value={t}>{LINK_LABELS[t]}</option>)}</Select>
        <Input aria-label={`${LINK_LABELS[link.type]} link`} className="max-sm:col-span-full max-sm:row-start-2" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={error ? true : undefined}
          placeholder={link.type === 'whatsapp' ? 'Number or wa.me link' : link.type === 'instagram' ? 'Link or @name' : 'Paste the link'}
          {...register(`${path}.url`, { onChange: (e) => { const type = typeOfLink(e.target.value as string); if (type) setValue(`${path}.type`, type, { shouldDirty: true }); } })} />
        <IconButton label="Remove this link" className="max-sm:col-start-2 max-sm:row-start-1" onClick={onRemove}><X /></IconButton>
      </div>
      <Problem>{error}</Problem>
      {url && !linkProblem(url) && <div className="mt-2"><LinkCard link={{ type: link.type, url }} name={name} /></div>}
    </li>
  );
};
/** The customer's links for one product, with the finished QR code right below, to check it on the spot. */
export const LinksEditor = ({ index }: { index: number }) => {
  const { control, formState: { errors } } = useFormContext<ItemsValues>();
  const { fields, append, remove } = useFieldArray({ control, name: `items.${index}.links` });
  const links = useWatch<ItemsValues, `items.${number}.links`>({ name: `items.${index}.links` });
  const e = errors.items?.[index]?.links;
  return (
    <div className="mt-2">
      {fields.length > 0 && <ul className="mb-1 space-y-3">{fields.map((f, i) => <LinkRow key={f.id} path={`items.${index}.links.${i}`} name={links?.[i] && nameOf(links, i)} error={e?.[i]?.url?.message} onRemove={() => remove(i)} />)}</ul>}
      {fields.length < 20 && <Button variant="ghost" size="sm" className="-ml-3" onClick={() => append({ type: links?.at(-1)?.type ?? 'instagram', url: '' })}>{fields.length ? <Plus className="size-4" /> : <QrCode className="size-4" />}{fields.length ? 'Add another link' : 'Add a link'}</Button>}
    </div>
  );
};
