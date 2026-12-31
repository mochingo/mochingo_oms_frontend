import { useLocation } from 'react-router';
import { LinkTabs } from '@/components/ui/data';
import { useNotices } from '@/hooks/useApi';
import { LABEL_PERMISSIONS } from '@/lib/constants';
import { useCan } from '@/stores/auth.store';

export const ShippingTabs = () => {
  const can = useCan();
  const { pathname } = useLocation();
  const waiting = useNotices().find((n) => n.key === 'labels')?.count;
  return (
    <LinkTabs label="Shipping" tabs={[
      ...(can('shipping.view') ? [{ to: '/shipping', label: 'Shipments' }] : []),
      ...(can(...LABEL_PERMISSIONS) ? [{ to: '/shipping/labels', label: 'Print queue', count: waiting, active: pathname === '/shipping/labels' }] : []),
      ...(can('shipping.view') ? [{ to: '/shipping/couriers', label: 'Couriers' }] : []),
    ]} />
  );
};
