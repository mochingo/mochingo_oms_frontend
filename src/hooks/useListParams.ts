import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** Filters live in the address bar: lists can be linked, bookmarked and survive the back button. */
export const useListParams = () => {
  const [search, setSearch] = useSearchParams();
  const params = Object.fromEntries(search);
  const set = useCallback(
    (changes: Record<string, string | undefined | null>) =>
      setSearch((prev) => {
        const next = new URLSearchParams(prev);
        if (!('page' in changes)) next.delete('page');
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      }, { replace: true }),
    [setSearch],
  );
  return { params, set };
};
