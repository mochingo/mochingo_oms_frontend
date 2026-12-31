import { Check, Copy, MessageCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, buttonClass, Field, Textarea } from '@/components/ui/controls';
import { Modal } from '@/components/ui/feedback';
import { useSettings } from '@/hooks/useApi';
import { date } from '@/lib/format';
import { useShippedMessage, type ShippedParcel } from '@/stores/message.store';
import type { Settings } from '@/types';

const readyOf = (p: ShippedParcel, s: Settings) => [
  `Hi ${p.name},`, '',
  `Your ${s.business_name} order ${p.order_number} is ready. You can pick it up at our office.`, '',
  ...(s.sender_address ? [`Address: ${s.sender_address}`] : []), ...(s.sender_phone ? [`Phone: ${s.sender_phone}`] : []), ...(s.sender_address || s.sender_phone ? [''] : []),
  'Please tell us your order number when you come. Thank you!',
].join('\n');
const messageOf = (p: ShippedParcel, business: string) => [
  `Hi ${p.name},`, '',
  `Your ${business} order ${p.order_number} has been shipped.`, '',
  ...(p.courier ? [`Courier: ${p.courier}`] : []), ...(p.tracking_id ? [`Tracking ID: ${p.tracking_id}`] : []), ...(p.tracking_url ? [`Track it here: ${p.tracking_url}`] : []), ...(p.expected ? [`Expected delivery: ${date(p.expected)}`] : []), '',
  'Thank you for your order!',
].join('\n');

const Message = ({ parcel, settings, onClose }: { parcel: ShippedParcel; settings: Settings; onClose: () => void }) => {
  const [text, setText] = useState(() => (parcel.pickup ? readyOf(parcel, settings) : messageOf(parcel, settings.business_name)));
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    let done = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Browsers refuse it on addresses without https. The older way still works there.
      box.current?.select();
      done = document.execCommand('copy');
    }
    setProblem(done ? '' : 'Could not copy. The text is selected, copy it from there.');
    setCopied(done);
    if (done) setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Modal title="Message for the customer" onClose={onClose} footer={<>
      <a href={`https://wa.me/${parcel.whatsapp.slice(1)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={buttonClass('secondary', 'md', 'max-sm:flex-1')}><MessageCircle className="size-4" />Open WhatsApp</a>
      <Button data-first onClick={() => void copy()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? 'Copied' : 'Copy message'}</Button>
    </>}>
      <Field label={`To ${parcel.name}, ${parcel.whatsapp}`} hint="Copy it and paste it in the chat, or open WhatsApp with the message already typed." error={problem}>{(a) => <Textarea ref={box} rows={11} {...a} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    </Modal>
  );
};
export const ShippedMessage = () => {
  const { parcel, close } = useShippedMessage();
  const settings = useSettings();
  return parcel && settings ? <Message key={parcel.order_number} parcel={parcel} settings={settings} onClose={close} /> : null;
};
