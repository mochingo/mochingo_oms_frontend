import type { ItemLink } from '@/types';

/** The same list as on the server. */
export const LINK_TYPES = ['instagram', 'google', 'whatsapp', 'facebook', 'youtube', 'website', 'other'] as const;
export const LINK_LABELS: Record<ItemLink['type'], string> = { instagram: 'Instagram', google: 'Google', whatsapp: 'WhatsApp', facebook: 'Facebook', youtube: 'YouTube', website: 'Website', other: 'Other link' };

/** What people really type, as a full link: a WhatsApp number or an Instagram name is enough. */
export const toLink = (type: ItemLink['type'], value: string) => {
  const text = value.trim();
  if (!text) return '';
  if (type === 'whatsapp' && /^\+?[\d\s()-]+$/.test(text)) {
    const digits = text.replace(/\D/g, '').replace(/^0+/, '');
    // Too short for a number: left as typed, so the form says that it is not a link.
    return digits.length < 8 ? text : `https://wa.me/${/^[6-9]\d{9}$/.test(digits) && !text.startsWith('+') ? `91${digits}` : digits}`;
  }
  if (type === 'instagram' && /^@?[\w.]{1,30}$/.test(text) && (text.startsWith('@') || !/^www\.|\.(com|in|net|org|me|co)$/i.test(text))) return `https://www.instagram.com/${text.replace('@', '')}`;
  return /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
};

const HOSTS: [ItemLink['type'], RegExp][] = [
  ['instagram', /(^|\.)(instagram\.com|instagr\.am)$/], ['whatsapp', /(^|\.)(wa\.me|whatsapp\.com|wa\.link)$/], ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|m\.me)$/],
  ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/], ['google', /(^|\.)(g\.page|goo\.gl|g\.co|share\.google|google(\.[a-z]{2,3}){1,2})$/],
];
/** A pasted link says itself what it opens. */
export const typeOfLink = (value: string) => {
  if (!/[./]/.test(value.trim()) || value.trim().startsWith('@')) return undefined;
  try { const { hostname } = new URL(toLink('other', value)); return HOSTS.find(([, rx]) => rx.test(hostname))?.[0]; } catch { return undefined; }
};
/** The links a product usually needs, from its name: "NFC INSTA STAND" asks for Instagram. */
export const linksFor = (product: string): ItemLink[] => {
  const all = /\ball in one\b/i.test(product);
  return ([['google', /\bgoogle\b/i], ['instagram', /\binsta(gram)?\b/i], ['whatsapp', /\b(wa|whats ?app)\b/i], ['facebook', /\b(fb|facebook)\b/i], ['youtube', /\b(yt|youtube)\b/i]] as const)
    .filter(([type, rx]) => rx.test(product) || (all && ['google', 'instagram', 'whatsapp'].includes(type))).map(([type]) => ({ type, url: '' }));
};
