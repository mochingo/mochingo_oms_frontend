import { linkProblem } from '@/lib/form';
import type { ItemLink } from '@/types';
import { LINK_LABELS, linksFor, toLink, typeOfLink } from './link-types';

type LinkType = ItemLink['type'];
/** `after` = how many products were already read when this link came. */
export interface FoundLink extends ItemLink { after: number }

const SITES = String.raw`instagram\.com|instagr\.am|g\.page|goo\.gl|g\.co|share\.google|google\.com|google\.co\.in|wa\.me|wa\.link|whatsapp\.com|facebook\.com|fb\.com|fb\.me|m\.me|youtube\.com|youtu\.be`;
/** A full address, or a well-known site without https. Two addresses with only a comma between them are two. */
const URL_TEXT = new RegExp(String.raw`(?:https?:\/\/|www\.|(?<![\w@./-])(?:[\w-]+\.)*(?:${SITES})\/)(?:(?![,;|]+(?:https?:\/\/|www\.))[^\s<>])+`, 'gi');
const HANDLE = /(?<=^|[\s:=(])@[a-z\d_.]{2,30}(?=$|[\s,;)])/gim;
/** "Insta id: rose_boutique", without the @. */
const NAMED_HANDLE = /^([^\p{L}\p{N}\n]*(?:insta(?:gram)?|ig)\b([^:=\n]*?)(?:\s*[:=]\s*|\s+[-–—]\s+))(?!\d+\s*$)([a-z\d_.]{2,30})[ \t]*$/gimu;
const TYPE_WORDS: [LinkType, RegExp][] = [['google', /\b(?:google|gmb)\b/i], ['instagram', /\b(?:insta(?:gram)?|ig)\b/i], ['whatsapp', /\b(?:whats ?app|wa)\b/i], ['facebook', /\b(?:facebook|fb)\b/i], ['youtube', /\b(?:youtube|yt)\b/i], ['website', /\b(?:website|web ?site)\b/i]];
const LINK_WORD = /\b(?:links?|urls?|ids?|username|handle)\b/i;
const MARK = /[\ue100-\ue1ff]/g;

export const typeNamed = (text: string) => TYPE_WORDS.find(([, rx]) => rx.test(text))?.[0];
export const saysLink = (text: string) => LINK_WORD.test(text);

/**
 * Takes the links out before the message is cleaned, because cleaning removes signs like _ that belong to a link.
 * One mark stays in the place of each, so it is still known where it stood.
 */
export const hideLinks = (message: string) => {
  const kept: { text: string; type?: LinkType }[] = [];
  const keep = (text: string, type?: LinkType) => {
    if (kept.length >= 256) return text;
    kept.push({ text, type });
    return ` ${String.fromCharCode(0xe100 + kept.length - 1)} `;
  };
  const text = message.replace(/[\ue100-\ue1ff\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(URL_TEXT, (found) => {
      const end = /[.,;:!?)\]}'"*~]+$/.exec(found)?.[0] ?? '';
      return `${keep(end ? found.slice(0, -end.length) : found)}${end}`;
    })
    .replace(HANDLE, (found) => keep(found.replace(/\.+$/, ''), 'instagram'))
    .replace(NAMED_HANDLE, (all, label: string, words: string, name: string) => (/\b(?:stand|card)s?\b/i.test(words) && !saysLink(words) ? all : `${label}${keep(`@${name}`, 'instagram')}`));
  return {
    text,
    /** The line without its links, and the links. */
    take: (line: string) => ({ bare: line.replace(MARK, ' '), found: [...line.matchAll(MARK)].map((m) => kept[m[0].charCodeAt(0) - 0xe100]).filter(Boolean) }),
    /** The line as it was written. */
    show: (line: string) => line.replace(MARK, (c) => kept[c.charCodeAt(0) - 0xe100]?.text ?? ''),
  };
};

/** What the address itself says counts most, then the words around it. */
export const makeLink = (found: { text: string; type?: LinkType }, named: LinkType | undefined, after: number): FoundLink => {
  const type = found.type ?? typeOfLink(found.text) ?? named ?? 'website';
  return { type, url: toLink(type, found.text), after };
};

const PLAIN_LABEL = /^(?:\s|review|reviews|page|profile|maps?|business|channel|account|my|our|the|for|links?|urls?|ids?|username|handle|name|nfc|qr|stands?|cards?|no|number|\d{1,2}|google|gmb|insta|instagram|ig|whats ?app|wa|facebook|fb|youtube|yt|website|web ?site)+$/i;
/** "Google review link 2: …" with whatever follows. Null when the line is something else, like a product or the customer's number. */
export const linkLabel = (line: string): { type: LinkType; value: string } | null => {
  const m = /^([^:=]*?)\s*(?:[:=]+|\s[-–—]+(?=\s|$)|$)\s*(.*)$/.exec(line);
  const type = m && typeNamed(m[1]);
  if (!m || !type || !PLAIN_LABEL.test(m[1])) return null;
  // Without the word "link", "Google stand" is a product, and "WhatsApp" is how to reach the customer.
  if (!saysLink(m[1]) && (type === 'whatsapp' || /\b(?:stand|card|nfc|qr)s?\b/i.test(m[1]) || !/[:=]\s*/.test(line) || /^[\d\s.,₹/-]+$/.test(m[2]))) return null;
  return { type, value: m[2].trim() };
};

interface Line { p: { name: string }; quantity: number; links: ItemLink[] }
/** At most this many are saved with one product. */
const MOST = 20;

/** Puts every link into the product it is for: Google links into Google products, two of them into "2 × Google stand". */
export const shareLinks = (items: Line[], links: FoundLink[], problems: string[]) => {
  const give = (i: Line, l: ItemLink) => {
    if (i.links.some((x) => x.type === l.type && x.url === l.url)) return;
    if (i.links.length < MOST) i.links.push({ type: l.type, url: l.url });
    else problems.push(`${i.p.name} can hold ${MOST} links. This one was left out: ${l.url}`);
  };
  for (const type of new Set(links.map((l) => l.type))) {
    const all = links.filter((l) => l.type === type);
    const good = all.filter((l) => !linkProblem(l.url));
    all.filter((l) => !good.includes(l)).forEach((l) => problems.push(`“${l.url.replace(/^https:\/\//, '')}” is not a ${LINK_LABELS[type]} link. Please add the right one.`));
    if (!good.length) continue;
    const rows = items.map((item, at) => ({ item, at }));
    const named = rows.filter((r) => linksFor(r.item.p.name).some((l) => l.type === type));
    // A business card or a custom product can carry any link.
    const fits = named.length ? named : rows.filter((r) => !linksFor(r.item.p.name).length || /\ball in one\b/i.test(r.item.p.name));
    if (!fits.length) {
      if (items.length) problems.push(`The message has ${good.length > 1 ? `${good.length} ${LINK_LABELS[type]} links` : `a link for ${LINK_LABELS[type]}`}, but no product for it. ${good.length > 1 ? 'They are' : 'It is'} in ${items[0].p.name}. Please check it.`);
      else good.forEach((l) => problems.push(`The link ${l.url} needs a product. Please add it there.`));
      good.forEach((l) => items[0] && give(items[0], l));
      continue;
    }
    if (good.length === 1) { fits.forEach((r) => give(r.item, good[0])); continue; }
    const above = (l: FoundLink) => fits.filter((r) => r.at < l.after).length - 1;
    const places = good.map(above);
    // Written below their own products, not all together at the end.
    if (places.every((n) => n >= 0) && places.some((n) => n < fits.length - 1)) { good.forEach((l, n) => give(fits[places[n]].item, l)); continue; }
    const pieces = fits.reduce((n, r) => n + r.item.quantity, 0);
    if (good.length === fits.length && good.length !== pieces) { fits.forEach((r, n) => give(r.item, good[n])); continue; }
    let next = 0;
    fits.forEach((r, n) => { for (const end = n === fits.length - 1 ? good.length : Math.min(good.length, next + r.item.quantity); next < end; next++) give(r.item, good[next]); });
    if (fits.length > 1 && good.length !== pieces) problems.push(`There are ${good.length} ${LINK_LABELS[type]} links for ${pieces} products. Please check which link is in which product.`);
  }
};
