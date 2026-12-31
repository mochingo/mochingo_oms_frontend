import { Boxes, CalendarCheck, ChartNoAxesColumn, CreditCard, LayoutDashboard, Package, Settings as SettingsIcon, ShoppingBag, Truck, Users, UsersRound } from 'lucide-react';
import { useAuth, useCan } from '@/stores/auth.store';

interface NavItem { to: string; label: string; icon: typeof Package; group: string; any?: string[]; admin?: boolean }
/** In the order of a working day: what to do, what it is about, how it went. */
const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Daily work', any: ['dashboard.view'] },
  { to: '/orders', label: 'Orders', icon: ShoppingBag, group: 'Daily work', any: ['orders.view'] },
  { to: '/shipping', label: 'Shipping', icon: Truck, group: 'Daily work', any: ['shipping.view'] },
  { to: '/payments', label: 'Payments', icon: CreditCard, group: 'Daily work', any: ['payments.view'] },
  { to: '/customers', label: 'Customers', icon: UsersRound, group: 'Records', any: ['customers.view'] },
  { to: '/products', label: 'Products', icon: Package, group: 'Records', any: ['products.view'] },
  { to: '/inventory', label: 'Inventory', icon: Boxes, group: 'Records', any: ['inventory.view'] },
  { to: '/day', label: 'Day summary', icon: CalendarCheck, group: 'Business', admin: true },
  { to: '/reports', label: 'Reports', icon: ChartNoAxesColumn, group: 'Business', any: ['reports.sales', 'reports.orders', 'reports.products', 'reports.shipping', 'reports.incentives'] },
  { to: '/team', label: 'Team', icon: Users, group: 'Business', any: ['activity.view'], admin: true },
  { to: '/settings', label: 'Settings', icon: SettingsIcon, group: 'Business' },
];
export const useNav = () => {
  const can = useCan();
  const admin = useAuth((s) => s.user?.role === 'admin');
  return NAV.filter((n) => (!n.any && !n.admin) || (n.admin && admin) || (n.any && can(...n.any)))
    // Employees who may only read activity start on that page.
    .map((n) => (n.to === '/team' && !admin ? { ...n, to: '/team/activity' } : n));
};
