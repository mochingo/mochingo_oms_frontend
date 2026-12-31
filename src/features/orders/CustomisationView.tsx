import type { Customisation } from '@/types';

export const CUSTOM_FIELDS: { key: Exclude<keyof Customisation, 'required' | 'qr_url' | 'instagram_url' | 'google_review_url'>; label: string; kind?: 'long'; hint?: string }[] = [
  { key: 'type', label: 'Customisation type', hint: 'Logo print, engraving, colour…' },
  { key: 'customer_text', label: 'Name or text to print' },
  { key: 'logo_info', label: 'Logo information' },
  { key: 'design_instructions', label: 'Design instructions', kind: 'long' },
  { key: 'reference_info', label: 'Reference information', kind: 'long' },
  { key: 'notes', label: 'Additional notes', kind: 'long' },
];

/** Shows only the fields that were filled in. */
export const CustomisationView = ({ value }: { value: Customisation }) => {
  const filled = CUSTOM_FIELDS.filter((f) => value[f.key]);
  return (
    <dl className="space-y-1.5 rounded-control bg-craft-bg/50 px-4 py-3 text-[15px]">
      {!filled.length && <dt className="text-muted">Customised, no details entered yet.</dt>}
      {filled.map((f) => <div key={f.key}><dt className="text-sm text-muted">{f.label}</dt><dd className="break-words whitespace-pre-line">{value[f.key]}</dd></div>)}
    </dl>
  );
};
