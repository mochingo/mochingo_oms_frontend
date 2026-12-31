import { COUNTRIES, NO_POSTAL_CODE } from '@/lib/constants';
import { STATES, stateOfPin } from '@/lib/india';

export interface MessageDetails { name: string; business_name: string; business_category: string; whatsapp: string; email: string; country: string; state: string; city: string; address: string; postal_code: string }

const LABELS: [keyof MessageDetails, RegExp][] = [
  ['business_name', /^(?:business|shop|store|company|firm|brand)(?: name)?$/i],
  ['business_category', /^(?:(?:business |shop )?(?:category|type)|type of business|nature of business)$/i],
  ['name', /^(?:(?:full |customer |client |my |contact |owner )?name|(?:contact |concerned )person|owner)$/i],
  ['whatsapp', /^(?:whats ?app|phone|mobile|mob|contact|ph|cell|tel|(?:mobile|contact|whats ?app) phone)(?: ?(?:no|number|num))?\.?$/i],
  ['email', /^(?:e-?mail|mail)(?: ?(?:id|address))?$/i],
  ['postal_code', /^(?:pin|pin ?code|zip|zip ?code|postal ?code|post ?code)$/i],
  ['city', /^(?:city|town|district|dist)$/i],
  ['state', /^(?:state|emirate|province)$/i],
  ['country', /^country$/i],
  ['address', /^(?:(?:full|complete|delivery|shipping|home|office) )?address$/i],
];
const EMIRATES = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'];
const SPELLINGS: Record<string, string> = { tamilnadu: 'Tamil Nadu', orissa: 'Odisha', pondicherry: 'Puducherry', uttaranchal: 'Uttarakhand', 'jammu & kashmir': 'Jammu and Kashmir', 'new delhi': 'Delhi' };
/** Also names of cities, so the word stays in the address. */
const CITY_STATES = ['Delhi', 'Chandigarh', 'Puducherry', ...EMIRATES];
/** Signs people decorate their messages with, and marks that cannot be seen. */
export const plain = (message: string) => message.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|\ufe0f|\u20e3/g, '').replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[*_~\u00a0]/gu, ' ').replace(/^\[[^\]\n]*\d:\d\d[^\]\n]*\]\s*(?:[^:\n]{1,40}:)?/gm, '');
export const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s,.;:\-–—]+|[\s,;:\-–—]+$/g, '');

/** "City: Kochi", "Contact person - Rahul". */
export const labelled = (line: string) => {
  const m = /^\s*([a-z][a-z -]{1,24}?)\s*(?:[:=]|\s[-–]\s)\s*(.*)$/i.exec(line);
  const key = m && LABELS.find(([, rx]) => rx.test(m[1].trim()))?.[0];
  return m && key ? { key, value: tidy(m[2]) } : null;
};

const findState = (text: string) => {
  const low = tidy(text).toLowerCase();
  const names: [string, string][] = [...[...STATES, ...EMIRATES].map((s): [string, string] => [s.toLowerCase(), s]), ...Object.entries(SPELLINGS)];
  const hit = names.sort((a, b) => b[0].length - a[0].length).find(([n]) => low === n || low.endsWith(` ${n}`));
  return hit && { state: hit[1], rest: CITY_STATES.includes(hit[1]) ? tidy(text) : tidy(tidy(text).slice(0, -hit[0].length)) };
};

/**
 * Finds the customer in a pasted chat message: name, number, email and address, with or without labels.
 * It only fills in the form. Whatever it cannot tell stays empty, and the employee checks the rest.
 */
export const readMessage = (message: string): MessageDetails => {
  const out: MessageDetails = { name: '', business_name: '', business_category: '', whatsapp: '', email: '', country: '', state: '', city: '', address: '', postal_code: '' };
  let text = plain(message);

  text = text.replace(/[^\s<>,;:()]+@[^\s<>,;:()]+\.[a-z]{2,}/i, (m) => { out.email = m.toLowerCase(); return ' '; });
  text = text.replace(/(?<![\w/])(?:\+|00)?\(?\d[\d ()-]{7,17}\d(?!\w)/g, (m) => {
    const plus = /^\(?(\+|00)/.test(m);
    const digits = m.replace(/\D/g, '').replace(/^00/, '');
    const indian = /^(?:91|0)?([6-9]\d{9})$/.exec(digits);
    if (!indian && !plus) return m;
    // A second number is usually an alternative contact: it stays in the address for the courier.
    if (out.whatsapp) return m;
    out.whatsapp = indian ? `+91${indian[1]}` : `+${digits}`;
    return ' ';
  });

  const lines: string[] = [];
  let addressNext = false;
  for (const raw of text.split(/\r?\n/)) {
    const known = labelled(raw);
    if (known) {
      const { key, value } = known;
      addressNext = key === 'address';
      if (key === 'address') { if (value) lines.push(value); }
      else if (key !== 'whatsapp' && key !== 'email' && value) out[key] = value;
      continue;
    }
    const line = tidy(raw);
    if (!line || LABELS.some(([, rx]) => rx.test(line))) { if (/address$/i.test(line)) addressNext = true; continue; }
    // The first short line without numbers is the name, unless an address was announced.
    if (!out.name && !lines.length && !addressNext && !/[\d,/]/.test(line) && line.split(' ').length <= 5 && !findState(line)) out.name = line.replace(/^(?:hi|hello|hey|dear|sir|madam)\b[\s,!]*/i, '').replace(/^(?:my name is|i am|i'm|this is)\s+/i, '');
    else lines.push(line);
  }

  const dialled = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => out.whatsapp.startsWith(`+${c.dial}`));
  const named = (s: string) => (/^(?:u\.?a\.?e\.?|emirates)$/i.test(s) ? 'AE' : /^(?:ksa)$/i.test(s) ? 'SA' : /^(?:u\.?k\.?)$/i.test(s) ? 'GB' : /^(?:u\.?s\.?a?\.?)$/i.test(s) ? 'US' : COUNTRIES.find((c) => c.name.toLowerCase() === s.toLowerCase())?.code);
  out.country = named(out.country) ?? '';

  let parts = lines.flatMap((l) => l.split(',')).map(tidy).filter(Boolean);
  parts = parts.filter((p) => { const c = p.length > 1 && named(p); if (c && !out.country) out.country = c; return !c; });
  // Everything on one line: the name comes first.
  if (!out.name && lines.length === 1 && !addressNext && parts.length > 2 && !/\d/.test(parts[0]) && parts[0].split(' ').length <= 4) out.name = parts.shift()!;
  if (out.country !== 'GB' && /^[1-9]\d{2} \d{3}$/.test(out.postal_code)) out.postal_code = out.postal_code.replace(' ', '');
  const pinAt = out.postal_code ? -1 : parts.reduce((found, p, i) => (/(?<!\d)[1-9]\d{2} ?\d{3}(?!\d)/.test(p) ? i : found), -1);
  if (!out.country) out.country = pinAt >= 0 || stateOfPin(out.postal_code) ? 'IN' : (dialled?.code ?? 'IN');
  if (pinAt >= 0 && out.country === 'IN') {
    parts[pinAt] = tidy(parts[pinAt].replace(/(?:pin ?code|pin|zip)?\s*[:-]?\s*(?<!\d)([1-9]\d{2}) ?(\d{3})(?!\d)/i, (_, a, b) => { out.postal_code = a + b; return ' '; }));
  }
  // "Chennai 600040": the word next to the PIN is the city.
  const beside = pinAt >= 0 ? parts[pinAt] : '';
  if (!out.city && pinAt > 0 && beside && !/\d/.test(beside) && beside.split(' ').length <= 3 && (!findState(beside) || CITY_STATES.includes(findState(beside)!.state))) {
    out.city = beside;
    out.state ||= findState(beside)?.state ?? '';
    parts[pinAt] = '';
  }
  parts = parts.filter(Boolean);
  if (out.state) out.state = findState(out.state)?.state ?? out.state;
  else for (let i = parts.length - 1; i >= Math.max(0, parts.length - 3); i--) {
    const hit = findState(parts[i]);
    if (!hit) continue;
    out.state = hit.state;
    if (hit.rest) parts[i] = hit.rest; else parts.splice(i, 1);
    break;
  }
  if (!out.state && out.country === 'IN') out.state = stateOfPin(out.postal_code);
  if (NO_POSTAL_CODE.includes(out.country) && !out.city && EMIRATES.includes(out.state)) {
    out.city = out.state;
    if (parts.length > 1 && parts.at(-1)!.toLowerCase() === out.state.toLowerCase()) parts.pop();
  }
  // "…, Kochi": what is left at the end is the city, as long as something remains as the address.
  const last = parts.at(-1);
  if (!out.city && last && parts.length > 1 && !/\d/.test(last) && last.split(' ').length <= 3) out.city = parts.pop()!;
  out.address = parts.join(', ');
  // A parcel needs a name. Without a contact person that is the shop.
  out.name ||= out.business_name;
  return out;
};
