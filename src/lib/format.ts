/** Set from OMS settings when the app loads, so everybody sees business days, wherever they are. */
let timeZone = 'Asia/Kolkata';
export const setTimeZone = (tz: string) => { timeZone = tz; };

const DECIMALS: Record<string, number> = { KWD: 3, OMR: 3, BHD: 3 };
const factor = (currency: string) => 10 ** (DECIMALS[currency] ?? 2);
/** Whole paise / cents, so sums on screen match the server exactly. */
export const minor = (n: number, currency: string) => Math.round(Number((n * factor(currency)).toFixed(4)));
export const major = (n: number, currency: string) => n / factor(currency);

/** ₹ for rupees; every other currency shows its code, so $, US$ and A$ are never confused. */
export const money = (n: number | null | undefined, currency: string) => {
  if (n === null || n === undefined) return '–';
  const digits = DECIMALS[currency] ?? 2;
  const text = Math.abs(n).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${n < 0 ? '−' : ''}${currency === 'INR' ? '₹' : `${currency} `}${text}`;
};
export const compact = (n: number) => n.toLocaleString('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

export const date = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d)) : '–');
export const dateTime = (d: string | null | undefined) =>
  d ? new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d)) : '–';
export const timeOfDay = (d: string) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d));
/** YYYY-MM-DD in the business time zone: what date inputs and the API use. */
export const isoDay = (d: Date | string = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(d));
/** The hour of the business day, 0 to 23. */
export const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
export const shiftDay = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

export const bytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const PLAIN: Record<string, string> = { 'auth.login': 'Signed in', 'auth.login_failed': 'Sign-in failed', 'auth.logout': 'Signed out', 'auth.password_changed': 'Password changed' };
export const words = (s: string) => PLAIN[s] ?? s.replace(/[_.]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

const names = new Intl.DisplayNames(['en'], { type: 'region' });
export const countryName = (code: string) => {
  try { return names.of(code) ?? code; } catch { return code; }
};
