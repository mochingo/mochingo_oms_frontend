import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiError, clean, get, type Params } from '@/lib/api';
import { toast } from '@/stores/toast.store';
import type { EmployeeOption, Notice, OrderSource, SalesPerson, Settings } from '@/types';

/** Read data. The previous page stays on screen while the next one loads. */
export const useGet = <T>(path: string, params?: Params, options: { enabled?: boolean; refetchInterval?: number } = {}) =>
  useQuery({ queryKey: [path, clean(params)], queryFn: () => get<T>(path, params), placeholderData: keepPreviousData, ...options });

interface SaveOptions<R> { success?: string; onDone?: (result: R) => void; /** Shows the error itself, instead of a toast. */ inlineError?: boolean }

/**
 * Change data. One order touches stock, payments, dashboard and reports, so everything on screen is refreshed afterwards
 * rather than guessing which parts became stale.
 */
export const useSave = <V, R>(fn: (input: V) => Promise<R>, { success, onDone, inlineError }: SaveOptions<R> = {}) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => {
      void client.invalidateQueries();
      if (success) toast.good(success);
      onDone?.(result);
    },
    onError: (err) => {
      if (!inlineError) toast.bad(apiError(err).message);
    },
  });
};

export const useSettings = () => useGet<Settings>('/settings').data;
export const useEmployees = (enabled = true) => useGet<EmployeeOption[]>('/users/options', undefined, { enabled }).data ?? [];
/** Undefined while loading. Entries that are switched off are included: old orders still show them. */
export const useSalesPersons = (enabled = true) => useGet<SalesPerson[]>('/sales-persons', undefined, { enabled }).data;
export const useOrderSources = (enabled = true) => useGet<OrderSource[]>('/order-sources', undefined, { enabled }).data;
/** Work that is waiting, over all dates: the bell, the dashboard and the list tabs show the same numbers. */
export const useNotices = () => useGet<Notice[]>('/notifications', undefined, { refetchInterval: 60_000 }).data ?? [];
