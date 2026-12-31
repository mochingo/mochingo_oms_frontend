import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuth } from '@/stores/auth.store';
import type { SessionUser } from '@/types';

const origin = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

/** The only HTTP client in the app. */
export const http = axios.create({ baseURL: `${origin}/api/v1/oms`, withCredentials: true, timeout: 60_000 });

http.interceptors.request.use((config) => {
  const { token } = useAuth.getState();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<boolean> | null = null;
/** One refresh at a time, however many requests are waiting for it. */
export const refreshSession = (): Promise<boolean> => {
  refreshing ??= http
    .post<{ data: { access_token: string; user: SessionUser } }>('/auth/refresh')
    .then(({ data }) => {
      useAuth.getState().setSession(data.data.access_token, data.data.user);
      return true;
    })
    .catch((err: AxiosError) => {
      // Offline or a restarting server is not a sign-out.
      if (err.response) useAuth.getState().clear();
      else if (useAuth.getState().status === 'checking') useAuth.setState({ status: 'offline' });
      return false;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

http.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined;
  if (error.response?.status === 401 && config && !config.retried && !config.url?.startsWith('/auth/')) {
    config.retried = true;
    if (await refreshSession()) return http(config);
  }
  throw error;
});

export interface ApiError { message: string; status: number; code?: string; data?: Record<string, unknown> }
export const apiError = (err: unknown): ApiError => {
  if (err instanceof AxiosError) {
    const body = err.response?.data as { message?: string; data?: Record<string, unknown> } | undefined;
    if (!err.response) return { message: 'Cannot reach the server. Check your connection and try again.', status: 0 };
    return { message: body?.message ?? 'Something went wrong. Please try again.', status: err.response.status, code: body?.data?.code as string | undefined, data: body?.data };
  }
  return { message: err instanceof Error ? err.message : 'Something went wrong', status: 0 };
};

export type Params = Record<string, string | number | boolean | undefined | null>;
export const clean = (params: Params = {}) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const get = async <T>(path: string, params?: Params): Promise<T> => (await http.get<{ data: T }>(path, { params: clean(params) })).data.data;
export const send = async <T = unknown>(method: 'post' | 'patch' | 'put' | 'delete', path: string, body?: unknown): Promise<T> =>
  (await http.request<{ data: T }>({ method, url: path, data: body })).data.data;

export const fetchBlob = async (path: string, params?: Params): Promise<Blob> => {
  try {
    return (await http.get<Blob>(path, { params: clean(params), responseType: 'blob' })).data;
  } catch (err) {
    // Errors also arrive as a blob; unpack the message.
    if (err instanceof AxiosError && err.response?.data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await err.response.data.text());
      } catch { /* keep the original error */ }
    }
    throw err;
  }
};
export const saveBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
