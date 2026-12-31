import { useState } from 'react';
import { showFirstProblem, sortErrors, type Errors } from '@/lib/form';

/**
 * Messages for forms that keep their values in useState. Nothing is shown before the first try. After it, a message
 * disappears as soon as its field is right. A refusal from the server stays until that field is changed.
 * The keys of `values` are the names the server uses.
 */
export const useChecked = <V extends Record<string, unknown>>(values: V, check: (v: V) => Errors) => {
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<{ fields: Record<string, string>; values: V; notice: string } | null>(null);
  const top = (name: string) => name.split('.')[0];
  const found = check(values);
  const wrong = Object.values(found).some(Boolean);
  const errors: Record<string, string | undefined> = {};
  for (const [name, message] of Object.entries(refused?.fields ?? {})) if (JSON.stringify(refused!.values[top(name)]) === JSON.stringify(values[top(name)])) errors[name] = message;
  if (tried) for (const [name, message] of Object.entries(found)) if (message) errors[name] = message;
  return {
    errors,
    /** What belongs to no field. */
    notice: refused?.notice ?? '',
    submit: (save: () => void) => () => {
      setTried(true);
      setRefused(null);
      if (wrong) showFirstProblem(); else save();
    },
    refuse: (err: unknown) => {
      const result = sortErrors(err, (field) => {
        const last = field.split('.').at(-1)!;
        return field in values || top(field) in values ? field : last in values ? last : undefined;
      });
      setRefused({ ...result, values });
      // Without a field to correct, what the form asks for next counts as a first try again.
      if (Object.keys(result.fields).length) showFirstProblem(); else setTried(false);
      return result.error;
    },
  };
};
