import { queryClient } from '@/app/queryClient';
import { http, send } from '@/lib/api';
import { useAuth } from '@/stores/auth.store';
import type { SessionUser } from '@/types';

export const signIn = async (input: { email: string; password: string }) => {
  const { access_token, user } = await send<{ access_token: string; user: SessionUser }>('post', '/auth/login', input);
  // Nothing from an earlier employee on this computer may stay on screen.
  queryClient.clear();
  useAuth.getState().setSession(access_token, user);
};
export const signOut = async () => {
  await http.post('/auth/logout').catch(() => undefined);
  useAuth.getState().clear();
  queryClient.clear();
};
