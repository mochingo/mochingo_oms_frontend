import { linkProblem } from '@/lib/form';
import type { ItemLink, OrderSource, Product, SalesPerson, Variant } from '@/types';
import { LINK_LABELS, toLink } from './link-types';
import { hideLinks, linkLabel, makeLink, saysLink, shareLinks, typeNamed, type FoundLink } from './read-links';
import { labelled, plain, readMessage, tidy, type MessageDetails } from './read-message';

export interface Sellable { p: Product; v: Variant }
export interface ReadLine extends Sellable { quantity: number; price: number | null; links: ItemLink[] }
export interface ReadOrder {
  customer: MessageDetails;
  items: ReadLine[];
  /** For all products together, without shipping. Null = no discount was agreed. */
  final: number | null;
  shipping: number | null;
  /** The customer collects it at the office. */
  pickup: boolean;
  /** The total written in the message, to compare with the one that is calculated. */
  total: number | null;
  seller: string;
  source: string;
  paid: { kind: 'none' | 'full' } | { kind: 'part'; amount: number } | null;
  method: 'upi' | 'cash' | 'bank_transfer' | null;
  notes: string;
  /** What was in the message but could not be used, in words for the employee. */
  problems: string[];
}

/** What to send or fill in. Every line may be left out or stay empty. */
export const ORDER_FORMAT = `Business Name:
Business Category:
Contact Person:
Mobile Number:
Address:
City:
State:
PIN Code:

Product:
Quantity: 1
Price:
Google link:
Instagram link:
WhatsApp link:

Offer price:
Shipping:
Total:

Sales by:
Source: `;
export const ORDER_EXAMPLE = `Business Name: Rose Boutique
Business Category: Ladies wear
Contact Person: Rahul
Mobile Number: 98765 43210
Address: 12 Market Road
City: Kochi
State: Kerala
PIN Code: 682001

NFC GOOGLE STAND x 2
Google link: https://g.page/r/rose-kochi/review
Google link: https://g.page/r/rose-aluva/review
NFC INSTA CARD x 1
Instagram link: @rose_boutique

Offer price 1800
Shipping 80
Total 1880

Sales by Anjali
Source: Meta ads`;

const SAME: Record<string, string> = { instagram: 'insta', whatsapp: 'wa', stands: 'stand', cards: 'card', combo: 'combined', customised: 'custom', customized: 'custom' };
/** Words that say nothing about which product it is. */
const FILLER = new Set(['worth', 'price', 'rate', 'mrp', 'rs', 'inr', 'rupees', 'only', 'each', 'for', 'of', 'x', 'nos', 'no', 'pcs', 'pc', 'piece', 'pieces', 'qty', 'quantity', 'and', 'the', 'a', 'at', 'review', 'mochingo']);
const words = (s: string) => s.toLowerCase().replace(/whats ?app/g, 'wa').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).map((w) => SAME[w] ?? w);
const key = (s: string) => words(s).join(' ');

/** Exactly one product, or none: a guess between two would put the wrong thing in the parcel. */
const findProduct = (text: string, goods: Sellable[]) => {
  const said = words(text).filter((w) => !/^(?:x?\d+|\d+x)$/.test(w));
  const rows = goods.map((g) => ({ g, all: [...new Set(words(`${g.p.name} ${g.v.name}`))] }));
  // "ONLY" is part of some names, so filler is only dropped where no product uses the word.
  const used = new Set(rows.flatMap((r) => r.all));
  const asked = [...new Set(said.filter((w) => used.has(w) || !FILLER.has(w)))];
  if (!asked.length) return { hits: [], extra: [] };
  const inside = rows.filter((r) => r.all.every((w) => asked.includes(w)));
  const most = Math.max(0, ...inside.map((r) => r.all.length));
  const best = inside.filter((r) => r.all.length === most);
  if (best.length) return { hits: best.map((r) => r.g), extra: asked.filter((w) => !best[0].all.includes(w) && !FILLER.has(w)) };
  const known = asked.filter((w) => !FILLER.has(w));
  // Shortened: "all in one card". Every word has to belong to it, and one word alone is not enough.
  return { hits: known.length > 1 ? rows.filter((r) => known.every((w) => r.all.includes(w))).map((r) => r.g) : [], extra: [] };
};

const MONEY = String.raw`(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d{1,2})?)`;
const REST = String.raw`\s*(?:\/[-=]*|rs\.?|inr|rupees|only|each|\s)*\.?$`;
const SEP = String.raw`[\s:=\-–—]*`;
const amountLine = (label: string) => new RegExp(`^(?:${label})${SEP}(?:${MONEY}${REST}|$)`, 'i');
const OFFER = amountLine('(?:our |special |offer(?:ed)?|deal|discount(?:ed)?|final|agreed|net|selling)\\s*(?:price|rate|amount)|offer');
const SHIPPING = amountLine('(?:shipping|delivery|courier|postage)(?:\\s*(?:charged?|charges|fee|cost|price|amount))?');
const FREE = /^(?:free\s+(?:shipping|delivery|courier)|(?:shipping|delivery|courier)(?:\s*(?:charges?|fee|cost))?[\s:=\-–—]*(?:free|nil|included))\.?$/i;
/** "Pickup", "Office pickup", "Delivery: self pick up", "Pickup from office". */
const PICKUP = /^(?:(?:delivery|shipping|mode|type)(?:\s*(?:mode|type|method|by))?[\s:=\-–—]*)?(?:(?:office|store|shop|self|customer)\s*)?pick(?:ing)?[\s-]?up(?:\s*(?:from|at|in)?\s*(?:the |our )?(?:office|store|shop))?(?:[\s:=\-–—]*yes)?\.?$/i;
const TOTAL = amountLine('(?:grand |order |net )?total(?:\\s*(?:amount|price|payable))?');
const DISCOUNT = amountLine('discount|less');
const PRICE = amountLine('(?:product |unit |actual |original |regular )?(?:price|rate|amount|mrp)|worth');
const PAID = amountLine('(?:amount |advance )?(?:paid|received)(?:\\s*amount)?|advance(?:\\s*(?:amount|payment))?');
const IGNORED = amountLine('balance(?:\\s*(?:amount|due|to pay))?|to pay');
const QUANTITY = /^(?:qty|quantity|nos|pcs|pieces|count)[\s:=\-–—]*(\d{0,5})\s*(?:nos?|pcs?|pieces?)?\.?$/i;
const PRODUCT = /^(?:products?|items?|orders?|ordered)(?:\s*(?:name|details?))?\s*[:=\-–—]+\s*(.*)$/i;
const SELLER = /^(?:sales?\s*(?:by|person|man|staff|executive|rep)|sold\s*by)[\s:=\-–—]*(.*)$/i;
const SOURCE = /^(?:(?:order|lead)\s*)?source[\s:=\-–—]*(.*)$/i;
const NOTES = /^(?:notes?|remarks?|instructions?)\s*[:=\-–—]\s*(.*)$/i;
const PAYMENT = /^payment(?:\s*(?:status|mode|method|by))?\s*[:=\-–—]*\s*(.*)$/i;
const ADDRESS = /^(?:location|landmark|live location|delivery location)\b/i;

const num = (s: string | undefined) => (s ? Number(s.replace(/,/g, '')) : null);
/** To the paisa, so 0.1 + 0.2 never makes a difference. */
const same = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100);

/** The name from the message in the admin's list: exactly, or as its first word when only one fits. */
const findName = (said: string, list: (SalesPerson | OrderSource)[]) => {
  const active = list.filter((x) => x.is_active);
  const exact = active.find((x) => key(x.name) === key(said));
  if (exact) return exact._id;
  const near = active.filter((x) => key(x.name).split(' ')[0] === key(said) || key(said).split(' ')[0] === key(x.name));
  return near.length === 1 ? near[0]._id : '';
};

/**
 * Reads a whole order from one pasted message: customer, products, prices, sales person.
 * It only fills in the form. What it is not sure about is left out and named in `problems`.
 */
export const readOrder = (message: string, goods: Sellable[], sellers: SalesPerson[], sources: OrderSource[]): ReadOrder => {
  const out: ReadOrder = { customer: readMessage(''), items: [], final: null, shipping: null, total: null, seller: '', source: '', paid: null, method: null, pickup: false, notes: '', problems: [] };
  const rest: string[] = [];
  const links: FoundLink[] = [];
  /** "Google link:" with the link itself on the next line. */
  let named: ItemLink['type'] | undefined;
  const offers: number[] = [];
  let discount: number | null = null;
  // "worth 699 offer price 549 shipping 80" on one line is read like three lines.
  const hidden = hideLinks(message);
  const text = plain(hidden.text).replace(/(?<=\d)[ \t,;|/\-+]*(?=\b(?:offer|discount|shipping|delivery charge|courier|total|sales? by|sold by)\b)/gi, '\n');

  const clean = (s: string) => tidy(s).replace(/^(?:\d{1,2}[.)]|[•·▪>])\s+/, '');
  for (const written of text.split(/\r?\n/)) {
    const { bare: raw, found } = hidden.take(written);
    let line = clean(raw);
    let m: RegExpExecArray | null;
    if (found.length) {
      if ((m = NOTES.exec(tidy(hidden.show(written))))) { out.notes = [out.notes, m[1]].filter(Boolean).join('\n'); continue; }
      if (labelled(raw)?.key === 'address' || ADDRESS.test(line)) {
        if (labelled(raw)) rest.push(raw);
        out.problems.push('The link next to the address was not used.');
        continue;
      }
      // "NFC GOOGLE STAND https://…": the product and its link on one line.
      const product = !saysLink(line) && (PRODUCT.test(line) || findProduct(line, goods).hits.length > 0);
      links.push(...found.map((f) => makeLink(f, typeNamed(line) ?? named, out.items.length + (product ? 1 : 0))));
      if (!product) continue;
    }
    if (!line) { if (!found.length) rest.push(raw); continue; }
    // "Google link:" keeps its colon here, because it tells a label from a product.
    const label = linkLabel(raw.trim().replace(/^(?:\d{1,2}[.)]|[•·▪>])\s+/, ''));
    named = undefined;
    if (label) {
      const { type, value } = label;
      if (!value) { named = type; continue; }
      const url = toLink(type, value);
      if (linkProblem(url)) out.problems.push(`“${value}” is not a link for ${LINK_LABELS[type]}. Please add the right one.`);
      else links.push({ type, url, after: out.items.length });
      continue;
    }
    const last = out.items.at(-1);

    if (labelled(raw)) { rest.push(raw); continue; }
    if ((m = SELLER.exec(line))) {
      if (!m[1]) continue;
      out.seller = findName(m[1], sellers);
      if (!out.seller) out.problems.push(`Sales person “${m[1]}” is not in your list.`);
      continue;
    }
    if ((m = SOURCE.exec(line))) {
      if (!m[1]) continue;
      out.source = findName(m[1], sources);
      if (!out.source) out.problems.push(`Order source “${m[1]}” is not in your list.`);
      continue;
    }
    if ((m = NOTES.exec(line))) { if (m[1]) out.notes = [out.notes, m[1]].filter(Boolean).join('\n'); continue; }
    if (PICKUP.test(line)) { out.pickup = true; continue; }
    if (FREE.test(line)) { out.shipping = 0; continue; }
    if ((m = SHIPPING.exec(line))) { out.shipping = num(m[1]) ?? out.shipping; continue; }
    if ((m = TOTAL.exec(line))) { out.total = num(m[1]) ?? out.total; continue; }
    if ((m = OFFER.exec(line))) { if (m[1]) offers.push(num(m[1])!); continue; }
    if ((m = DISCOUNT.exec(line))) { discount = num(m[1]) ?? discount; continue; }
    if ((m = QUANTITY.exec(line))) { if (last && Number(m[1]) > 0) last.quantity = Number(m[1]); continue; }
    if ((m = PRICE.exec(line))) { if (last && m[1]) last.price = num(m[1]); continue; }
    if (/^(?:not paid|unpaid|cod|cash on delivery)\.?$/i.test(line)) { out.paid = { kind: 'none' }; continue; }
    if (/^(?:fully |full )?paid(?: in full)?\.?$/i.test(line)) { out.paid = { kind: 'full' }; continue; }
    if ((m = PAID.exec(line))) { if (m[1]) out.paid = { kind: 'part', amount: num(m[1])! }; continue; }
    if (IGNORED.test(line)) continue;
    if ((m = PAYMENT.exec(line))) {
      const said = m[1];
      if (/\b(?:cod|not paid|unpaid|pending|cash on delivery)\b/i.test(said)) out.paid = { kind: 'none' };
      else if (/\b(?:paid|full|done|received)\b/i.test(said)) out.paid = { kind: 'full' };
      out.method = /\b(?:upi|gpay|google ?pay|phone ?pe|paytm)\b/i.test(said) ? 'upi' : /\bbank|neft|imps\b/i.test(said) ? 'bank_transfer' : /\bcash\b(?! on)/i.test(said) ? 'cash' : null;
      continue;
    }

    if (/^(?:products?|items?|orders?)(?: (?:name|details?))?$/i.test(line)) continue;
    m = PRODUCT.exec(line);
    const announced = Boolean(m);
    if (m) line = tidy(m[1]);
    if (!line) continue;
    const priced = /\bworth\b|\bmrp\b|₹|\brs\b/i.test(line) || (/\b(?:stands?|cards?)\b/i.test(line) && /\d\s*(?:\/-)?$/.test(line));
    const { hits, extra } = findProduct(line, goods);
    if (hits.length !== 1) {
      if (!announced && !priced) rest.push(raw);
      else out.problems.push(hits.length ? `“${line}” fits ${hits.length} products. Please choose the right one.` : `No product found for “${line}”. Please choose it.`);
      continue;
    }
    const { p, v } = hits[0];
    // Digits in the product's own name are neither a quantity nor a price.
    let left = ` ${line} `;
    words(`${p.name} ${v.name}`).filter((w) => /\d/.test(w)).forEach((w) => { left = left.replace(new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, 'iu'), ' '); });
    let quantity = 0;
    const count = (rx: RegExp) => { if (!quantity) left = left.replace(rx, (_, n: string) => { quantity = Number(n); return ' '; }); };
    count(/(?<![\p{L}\p{N}])(?:x|×|qty|quantity)\s*[:=-]?\s*(\d{1,4})(?!\d)/iu);
    count(/(?<![\d.,])(\d{1,4})\s*(?:x|×|nos?|pcs?|pieces?|qty)(?![\p{L}\p{N}])/iu);
    count(/^\s*(\d{1,3})\s+(?=\p{L})/u);
    const amounts = [...left.matchAll(/(?<![\p{L}\d])(\d[\d,]*(?:\.\d{1,2})?)(?![\p{L}\d])/gu)].map((x) => num(x[1])!);
    // "STAND 2" at the end, with nothing that says it is money.
    if (!quantity && amounts.length === 1 && amounts[0] > 0 && amounts[0] <= 20 && Number.isInteger(amounts[0]) && !/\bworth\b|\bprice\b|\brate\b|₹|\brs\b/i.test(line)) quantity = amounts.pop()!;
    out.items.push({ p, v, quantity: quantity || 1, price: amounts.at(-1) ?? null, links: [] });
    if (extra.length) out.problems.push(`“${line}” was read as ${[p.name, v.name].filter(Boolean).join(', ')}. Please check it.`);
  }

  // "2 × … worth 1398": the price of both together.
  out.items.forEach((i) => { if (i.price !== null && i.quantity > 1 && i.v.price > 0 && same(i.price, i.v.price * i.quantity)) i.price = i.v.price; });
  const priceOf = (i: ReadLine) => i.price ?? i.v.price;
  const subtotal = out.items.reduce((sum, i) => sum + priceOf(i) * i.quantity, 0);
  const pieces = out.items.reduce((sum, i) => sum + i.quantity, 0);
  const shipping = out.shipping ?? 0;
  if (offers.length) {
    const sum = offers.reduce((a, b) => a + b, 0);
    // With several pieces the offer can be for one of them. The total in the message tells.
    const each = offers.length === 1 && pieces > 1 && out.total !== null && !same(sum + shipping, out.total) && same(sum * pieces + shipping, out.total);
    out.final = each ? sum * pieces : sum;
  } else if (discount !== null && discount < subtotal) out.final = subtotal - discount;
  else if (out.total !== null && out.items.length && out.total - shipping > 0) out.final = out.total - shipping;
  if (out.final !== null) {
    const [only] = out.items;
    // No price in the message, and the product has none or a lower one: then the offer is its price.
    if (out.items.length === 1 && only.price === null && out.final > subtotal && Number.isInteger((out.final * 100) / only.quantity)) only.price = out.final / only.quantity;
    const sum = out.items.reduce((n, i) => n + priceOf(i) * i.quantity, 0);
    if (offers.length && sum > 0 && out.final > sum) out.problems.push('The offer price is higher than the product price. Please check both.');
    if (out.final >= sum || same(out.final, sum)) out.final = null;
  }

  shareLinks(out.items, links, out.problems);
  out.customer = readMessage(rest.join('\n'));
  return out;
};
