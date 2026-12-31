import { ListPlus, ListX, Printer } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { Button, Field, Select } from '@/components/ui/controls';
import { Modal } from '@/components/ui/feedback';
import { useSave, useSettings } from '@/hooks/useApi';
import { send } from '@/lib/api';
import { cn } from '@/lib/cn';
import { LABEL_PERMISSIONS } from '@/lib/constants';
import { countryName, date, plural } from '@/lib/format';
import { useAuth, useCan } from '@/stores/auth.store';
import type { LabelOrder, Settings } from '@/types';

interface Size { key: string; name: string; w: number; h: number; /** Set when several labels share one sheet of paper. */ sheet?: { w: number; h: number; cols: number; rows: number } }
/** All in mm. */
const SIZES: Size[] = [
  { key: '100x150', name: 'Label 100 × 150 mm (4 × 6 inch)', w: 100, h: 150 },
  { key: '100x100', name: 'Label 100 × 100 mm', w: 100, h: 100 },
  { key: '100x75', name: 'Label 100 × 75 mm', w: 100, h: 75 },
  { key: '75x50', name: 'Label 75 × 50 mm', w: 75, h: 50 },
  { key: 'a4', name: 'A4 paper, one address per page', w: 210, h: 297 },
  { key: 'a4x4', name: 'A4 paper, 4 addresses to cut', w: 105, h: 148.5, sheet: { w: 210, h: 297, cols: 2, rows: 2 } },
];
/** Kept on this computer, because the printer is connected to this computer. */
const SAVED = 'oms-label-size';
const savedSize = () => { try { return SIZES.find((s) => s.key === localStorage.getItem(SAVED)) ?? SIZES[0]; } catch { return SIZES[0]; } };

/** One address. The text is as large as the label allows, and gets smaller until a long address fits. */
const AddressLabel = ({ order: o, size, settings }: { order: LabelOrder; size: Size; settings: Settings }) => {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = size;
  const a = o.delivery_address;
  const from = settings.sender_address || settings.sender_phone;
  useLayoutEffect(() => {
    const el = box.current!;
    let mm = Math.min(w / 18, h / 17, 7);
    el.style.fontSize = `${mm}mm`;
    while (mm > 1.6 && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) { mm -= 0.15; el.style.fontSize = `${mm}mm`; }
  });
  return (
    <div ref={box} className="flex flex-col overflow-hidden bg-white leading-[1.25] break-words text-black" style={{ width: `${w}mm`, height: `${h}mm`, padding: `${Math.min(w, h) * 0.05}mm` }}>
      <p className="text-[0.8em] font-bold">TO</p>
      <p className="text-[1.35em] leading-tight font-bold">{o.customer_snapshot.name}</p>
      {o.customer_snapshot.business_name && o.customer_snapshot.business_name !== o.customer_snapshot.name && <p className="font-bold">{o.customer_snapshot.business_name}</p>}
      <p className="mt-[0.3em] whitespace-pre-line">{a.address}</p>
      <p>{a.city}, {a.state}</p>
      <p className="font-bold">{a.postal_code && <span className="num mr-[0.5em] text-[1.35em]">{a.country === 'IN' && 'PIN '}{a.postal_code}</span>}{(a.country !== 'IN' || !a.postal_code) && countryName(a.country).toUpperCase()}</p>
      <p className="num mt-[0.3em] text-[1.1em] font-bold">Phone {o.customer_snapshot.whatsapp}</p>
      <div className="mt-auto pt-[0.6em] text-[0.72em]">
        {from && <div className="border-t border-black pt-[0.5em]"><p className="font-bold">FROM {settings.business_name}</p><p className="whitespace-pre-line">{settings.sender_address}</p>{settings.sender_phone && <p className="num">Phone {settings.sender_phone}</p>}</div>}
        <div className="num mt-[0.5em] flex flex-wrap justify-between gap-x-[1em] border-t border-black pt-[0.4em]"><span className="font-bold">Order {o.order_number}</span>{o.shipping?.courier_name && <span>{o.shipping.courier_name}{o.shipping.tracking_id && ` ${o.shipping.tracking_id}`}</span>}</div>
      </div>
    </div>
  );
};

/** What goes to the printer. Lies next to the app in the page, so that printing leaves everything else out. */
const PrintPages = ({ orders, size, settings }: { orders: LabelOrder[]; size: Size; settings: Settings }) => {
  const paper = size.sheet ?? size;
  const per = size.sheet ? size.sheet.cols * size.sheet.rows : 1;
  const pages = Array.from({ length: Math.ceil(orders.length / per) }, (_, i) => orders.slice(i * per, (i + 1) * per));
  return createPortal(
    <div className="print-labels" aria-hidden>
      <style>{`@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }`}</style>
      {/* A hair shorter than the paper: rounding must never push out an empty label. */}
      {pages.map((page) => <div key={page[0]._id} className="print-page flex flex-wrap content-start" style={{ width: `${paper.w}mm`, height: `${paper.h - 0.3}mm` }}>{page.map((o) => <AddressLabel key={o._id} order={o} size={size.sheet ? { ...size, h: size.h - 0.2 } : { ...size, h: size.h - 0.3 }} settings={settings} />)}</div>)}
    </div>,
    document.body,
  );
};

/** Preview, print, then ask: a browser cannot tell whether paper came out, so only a person can take addresses out of the queue. */
export const PrintDialog = ({ orders, onClose }: { orders: LabelOrder[]; onClose: () => void }) => {
  const settings = useSettings();
  const admin = useAuth((s) => s.user?.role === 'admin');
  // The queue refreshes in the background. What was chosen for printing stays.
  const [chosen] = useState(orders);
  const [size, setSize] = useState(savedSize);
  const [asked, setAsked] = useState(false);
  const printed = useSave(() => send('post', '/labels/printed', { orders: chosen.map((o) => o._id) }), { success: chosen.length === 1 ? 'Marked as printed' : `${chosen.length} addresses marked as printed`, onDone: onClose });
  if (!settings) return null;
  const n = plural(chosen.length, 'address', 'addresses');
  const print = () => { window.print(); setAsked(true); };
  const scale = Math.min(1, 270 / (size.w * 3.78), 330 / (size.h * 3.78));
  return (
    <>
      <PrintPages orders={chosen} size={size} settings={settings} />
      <Modal title={asked ? 'Did it print correctly?' : `Print ${n}`} onClose={onClose} footer={asked
        ? <><Button variant="ghost" onClick={print}><Printer className="size-4" />Print again</Button><Button variant="secondary" onClick={onClose}>No</Button><Button busy={printed.isPending} onClick={() => printed.mutate(undefined)}>Yes, printed</Button></>
        : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={print}><Printer className="size-4" />Print</Button></>}>
        {asked ? <p className="text-soft">{chosen.length === 1 ? 'Yes marks this address as printed and takes it out of the print queue.' : `Yes marks all ${n} as printed and takes them out of the print queue.`} With No, nothing changes and you can print again later.</p> : (
          <>
            <Field label="Paper size" hint="Choose what is in your printer. This computer remembers it.">{(a) => (
              <Select {...a} value={size.key} onChange={(e) => { const next = SIZES.find((s) => s.key === e.target.value)!; setSize(next); try { localStorage.setItem(SAVED, next.key); } catch { /* only not remembered */ } }}>{SIZES.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</Select>
            )}</Field>
            <div className="grid place-items-center rounded-card bg-oat p-5">
              <div className="overflow-hidden shadow-pop" style={{ width: `${size.w * scale}mm`, height: `${size.h * scale}mm` }}><div className="origin-top-left" style={{ width: `${size.w}mm`, scale }}><AddressLabel key={size.key} order={chosen[0]} size={size} settings={settings} /></div></div>
              {chosen.length > 1 && <p className="mt-3 text-sm text-muted">First of {n}. {size.sheet ? `${size.sheet.cols * size.sheet.rows} on each page.` : 'Each one gets its own page.'}</p>}
            </div>
            {!settings.sender_address && <p className="text-sm text-muted">Your own address is not on the label yet. {admin ? <Link to="/settings" className="underline">Add it in Settings</Link> : 'An admin can add it in Settings.'}</p>}
          </>
        )}
      </Modal>
    </>
  );
};

const useQueue = (order: LabelOrder) => {
  const queued = Boolean(order.label?.queued_at);
  const save = useSave(() => send('post', '/labels/queue', { orders: [order._id], queued: !queued }), { success: queued ? `${order.order_number} taken out of the print queue` : `${order.order_number} added to the print queue` });
  return { queued, toggle: () => save.mutate(undefined), busy: save.isPending };
};
/** For the packing cards: one press puts the address in the queue, another takes it out. */
export const QueueButton = ({ order, className }: { order: LabelOrder; className?: string }) => {
  const { queued, toggle, busy } = useQueue(order);
  const label = queued ? 'Take the address out of the print queue' : 'Add the address to the print queue';
  return <Button variant="secondary" aria-label={label} title={label} aria-pressed={queued} busy={busy} className={cn(queued && 'border-ink bg-ink text-oat hover:bg-coal', className)} onClick={toggle}>{!busy && <Printer className="size-4" />}</Button>;
};
/** For the order page: print now, or later together with others. */
export const LabelButtons = ({ order }: { order: LabelOrder }) => {
  const can = useCan();
  const { queued, toggle, busy } = useQueue(order);
  const [printing, setPrinting] = useState(false);
  if (!can(...LABEL_PERMISSIONS)) return null;
  const l = order.label;
  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="primary" onClick={() => setPrinting(true)}><Printer className="size-4" />Print</Button>
        <Button variant="secondary" busy={busy} onClick={toggle}>{!busy && (queued ? <ListX className="size-4" /> : <ListPlus className="size-4" />)}{queued ? 'Cancel print' : 'Print later'}</Button>
      </div>
      {(queued || l?.printed_at) && <p className="mt-2 text-sm text-muted">{queued ? <>In the <Link to="/shipping/labels" className="underline">print queue</Link></> : `Address printed ${date(l!.printed_at)} by ${l!.printed_by_name}`}</p>}
      {printing && <PrintDialog orders={[order]} onClose={() => setPrinting(false)} />}
    </>
  );
};
