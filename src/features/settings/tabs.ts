import { useAuth } from '@/stores/auth.store';

export const useSettingsTabs = () => {
  const admin = useAuth((s) => s.user?.role === 'admin');
  return [{ to: '/settings', label: 'Business' }, ...(admin ? [{ to: '/settings/sales', label: 'Sales persons and sources' }] : []), { to: '/settings/account', label: 'My account' }];
};
