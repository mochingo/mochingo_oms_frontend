import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { apiError, type ApiError } from './api';
import { isoDay } from './format';

/** Messages by field name, as the server names them: "email", "items.0.quantity". Empty means fine. */
export type Errors = Record<string, string | undefined | false | null>;

/** What the server said about single fields. */
const refusals = ({ data, message }: ApiError): [string, string][] => {
  if (Array.isArray(data)) return (data as { field?: string; message: string }[]).flatMap((d) => (d.field ? [[d.field, d.message] as [string, string]] : []));
  return typeof data?.field === 'string' ? [[data.field, message]] : [];
};
/**
 * Sorts a failed request into messages under fields and the rest. `place` turns the server's name into the form's,
 * or returns nothing when the form does not show that field: then the message belongs above the form.
 */
export const sortErrors = (err: unknown, place: (field: string) => string | undefined) => {
  const error = apiError(err);
  const fields: Record<string, string> = {};
  let rest = false;
  const all = refusals(error);
  for (const [field, message] of all) {
    const name = place(field);
    if (name) fields[name] ??= message; else rest = true;
  }
  return { error, fields, notice: rest || !all.length ? error.message : '' };
};

/** Takes the reader to the first problem, in the dialog on top if there is one. Waits until the messages are on screen. */
export const showFirstProblem = () => {
  setTimeout(() => {
    const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document;
    const first = [...root.querySelectorAll<HTMLElement>('[aria-invalid=true]')].find((x) => x.getClientRects().length);
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'center' });
  }, 40);
};

/** For react-hook-form: puts the server's messages under their fields and returns what is left for the top of the form. */
export const refuse = <T extends FieldValues>(form: UseFormReturn<T>, err: unknown, place: (field: string) => string | undefined = (f) => f): string => {
  const has = (name: string) => form.getValues(name as Path<T>) !== undefined;
  const { fields, notice } = sortErrors(err, (field) => { const name = place(field); return name && has(name) ? name : undefined; });
  for (const [name, message] of Object.entries(fields)) form.setError(name as Path<T>, { type: 'server', message });
  if (Object.keys(fields).length) showFirstProblem();
  return notice;
};

// ---- rules that several forms share
export const emailRule = (empty = 'Enter the email address') => z.string().trim().min(1, empty).max(200, 'At most 200 characters').pipe(z.email('Enter a valid email address, like name@example.com'));
/** Empty is fine, a typing mistake is not. */
export const optionalEmail = z.string().trim().superRefine((v, ctx) => { const message = v && emailRule().safeParse(v).error?.issues[0].message; if (message) ctx.addIssue({ code: 'custom', message }); });
export const newPassword = z.string().min(1, 'Enter a password').min(10, 'Use at least 10 characters').max(72, 'Use at most 72 characters').regex(/[A-Za-z]/, 'Add at least one letter').regex(/\d/, 'Add at least one number');

export const phoneProblem = (value: string) => {
  if (!value) return 'Enter the WhatsApp number';
  // People often type the local leading 0; the server removes it.
  const number = value.replace(/^\+910/, '+91');
  if (number.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(number)) return 'Indian mobile numbers have 10 digits and start with 6, 7, 8 or 9';
  return /^\+[1-9]\d{7,14}$/.test(number) ? '' : 'Enter the complete WhatsApp number';
};
/** The server accepts "mochingo.com/x" and adds https:// itself. */
export const linkProblem = (value: string) => {
  const text = value.trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.')) return text.length > 2000 ? 'This link is too long' : '';
  } catch { /* not a link */ }
  return 'Enter a valid web link, like https://mochingo.com';
};
export const dayProblem = (day: string, { future = false } = {}) =>
  !day ? 'Choose a date' : day < '2000-01-01' || day > '2100-01-01' ? 'Check the year' : !future && day > isoDay() ? 'This date is in the future' : '';
export const amountProblem = (text: string, empty: string) =>
  text.trim() === '' || Number.isNaN(Number(text)) ? empty : Number(text) < 0 ? 'Cannot be less than zero' : Number(text) > 1e9 ? 'This amount is too large' : '';
export const piecesProblem = (text: string, empty = 'Enter a number') =>
  text.trim() === '' || Number.isNaN(Number(text)) ? empty : Number(text) < 0 ? 'Cannot be less than zero' : !/^\d+$/.test(text) ? 'Whole pieces only' : Number(text) > 10_000_000 ? 'This number is too large' : '';
export const reasonProblem = (text: string) => (!text.trim() ? 'Enter a reason' : text.trim().length < 3 ? 'Write a little more, at least 3 letters' : '');
