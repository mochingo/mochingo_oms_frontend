import { Bell, ChevronDown, ChevronRight, KeyRound, LayoutDashboard, LogOut, Menu, PackageCheck, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { Fragment, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import logo from '@/assets/logo-oat.svg';
import monogram from '@/assets/monogram-black.svg';
import { Avatar } from '@/components/shared';
import { buttonClass, IconButton } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/feedback';
import { Dropdown, menuItem } from '@/components/ui/menu';
import { ShippedMessage } from '@/features/shipping/ShippedMessage';
import { useNotices, useSettings } from '@/hooks/useApi';
import { cn } from '@/lib/cn';
import { ROLES } from '@/lib/constants';
import { plural, setTimeZone } from '@/lib/format';
import { signOut } from '@/services/auth';
import { useAuth, useCan } from '@/stores/auth.store';
import { AppStatus, InstallApp } from './AppStatus';
import { useNav } from './nav';
import { QuickSearch } from './QuickSearch';

const SideNav = ({ onPick }: { onPick?: () => void }) => {
  const nav = useNav();
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 [scrollbar-width:none]">
      {[...new Set(nav.map((n) => n.group))].map((group) => (
        <div key={group} className="mb-5">
          <p className="mb-1.5 px-3 text-[13px] text-oat/60">{group}</p>
          {nav.filter((n) => n.group === group).map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={onPick}
              className={({ isActive }) => cn('mb-0.5 flex h-12 items-center gap-3 rounded-control px-3 font-medium transition-colors md:h-10', isActive ? 'bg-oat text-ink' : 'text-oat/80 hover:bg-oat/10 hover:text-oat')}>
              <Icon className="size-[18px]" aria-hidden />{label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
};

const Notifications = () => {
  const data = useNotices();
  return (
    <Dropdown label={data.length ? `Needs attention: ${data.length}` : 'Notifications'} button={<span className="relative"><Bell className="size-5" />{data.length > 0 && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-oat bg-bad" />}</span>}>
      <p className="px-4 pt-4 pb-2 text-[17px] font-bold tracking-tight">Needs attention</p>
      {data.length === 0 && <p className="px-4 pt-2 pb-6 text-muted">All caught up.</p>}
      <ul className="pb-2">
        {data.map((n) => (
          <li key={n.key}><Link to={n.link} className={menuItem}><strong className={cn('num grid h-8 min-w-8 place-items-center rounded-full px-2 text-sm', n.key === 'delayed' ? 'bg-bad-bg text-bad' : 'bg-oat')}>{n.count}</strong><span className="flex-1 leading-snug">{n.key === 'delayed' ? `${plural(n.count, 'order').replace(/^\S+ /, '').replace(/^o/, 'O')} ${n.text}` : n.text.replace(/^\w/, (c) => c.toUpperCase())}</span><ChevronRight className="size-4 text-muted" aria-hidden /></Link></li>
        ))}
      </ul>
    </Dropdown>
  );
};

const PageSkeleton = () => <div className="space-y-4" role="status" aria-label="Loading"><Skeleton className="h-10 w-56" /><Skeleton className="h-64 rounded-card" /></div>;

export const AppShell = () => {
  const user = useAuth((s) => s.user)!;
  const can = useCan();
  const settings = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); setSearching(true); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  if (settings) setTimeZone(settings.timezone);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  const creates = can('orders.create') && can('orders.view_amounts');
  const bottom = [
    { to: can('dashboard.view') ? '/' : '/orders', label: can('dashboard.view') ? 'Home' : 'Orders', icon: can('dashboard.view') ? LayoutDashboard : ShoppingBag },
    ...(can('dashboard.view') ? [{ to: '/orders', label: 'Orders', icon: ShoppingBag }] : []),
    ...(can('orders.pack') ? [{ to: '/orders?queue=to_pack', label: 'Pack', icon: PackageCheck }] : []),
  ];
  const here = location.pathname + (location.search.includes('queue=to_pack') ? '?queue=to_pack' : '');
  // The order form has its own bar with the total and the save button in this place.
  const form = /^\/orders\/(new|[^/]+\/edit)$/.test(location.pathname);
  const tab = 'flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-medium';
  return (
    <div className="min-h-dvh bg-oat md:mr-2 md:ml-60">
      <a href="#main" className="sr-only z-50 focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:rounded-control focus:bg-ink focus:px-4 focus:py-2 focus:text-oat">Skip to content</a>
      <div className="app-frame" aria-hidden />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-ink pb-2 md:flex">
        <Link to="/" className="block px-6 pt-7 pb-8"><img src={logo} alt="mochingo. home" className="-ml-3 h-10" /></Link>
        <SideNav />
      </aside>
      {menu && (
        <div className="fixed inset-0 z-40 flex flex-col bg-ink pb-4 md:hidden" role="dialog" aria-label="Menu" aria-modal="true">
          <div className="mb-3 flex items-center justify-between px-4 py-3"><img src={logo} alt="mochingo." className="h-10" /><IconButton label="Close menu" className="text-oat hover:bg-oat/10 hover:text-oat" onClick={() => setMenu(false)}><X /></IconButton></div>
          <SideNav onPick={() => setMenu(false)} />
          <InstallApp className="mx-3 flex h-12 items-center gap-3 rounded-control px-3 font-medium text-oat" />
        </div>
      )}
      <div className="sticky top-0 z-20">
      <AppStatus />
      <header className="flex h-16 items-center gap-1.5 bg-oat px-4 sm:px-6 md:h-20 md:pt-2 lg:px-10">
        <Link to="/" className="md:hidden"><img src={monogram} alt="mochingo. home" className="-ml-2 h-9" /></Link>
        <button type="button" onClick={() => setSearching(true)} className="hidden h-10 w-full max-w-sm items-center gap-2.5 rounded-full bg-paper px-4 text-left text-muted ring-1 ring-line transition hover:ring-edge md:flex">
          <Search className="size-4" aria-hidden /><span className="flex-1 truncate">Search anything</span><kbd className="font-sans text-[13px]">Ctrl K</kbd>
        </button>
        <div className="flex-1" />
        <IconButton label="Search" className="rounded-full text-ink md:hidden" onClick={() => setSearching(true)}><Search /></IconButton>
        {creates && location.pathname !== '/orders/new' && <Link to="/orders/new" className={buttonClass('primary', 'md', 'mr-1 rounded-full max-md:hidden')}><Plus className="size-4" />New order</Link>}
        <Notifications />
        <Dropdown label="Your account" button={<><Avatar name={user.name} size="sm" dark /><span className="hidden font-medium sm:block">{user.name.split(' ')[0]}</span><ChevronDown className="hidden size-4 text-muted sm:block" /></>}>
          <div className="flex items-center gap-3 border-b border-line p-4"><Avatar name={user.name} dark /><div className="min-w-0"><p className="truncate font-bold">{user.name}</p><p className="truncate text-sm text-muted">{user.email}</p><p className="text-sm text-muted">{ROLES[user.role]}</p></div></div>
          <div className="py-1.5">
            <Link to="/settings/account" className={menuItem}><KeyRound className="size-4 text-muted" />Change password</Link>
            <InstallApp className={menuItem} />
            <button type="button" className={menuItem} onClick={() => void signOut().then(() => navigate('/login'))}><LogOut className="size-4 text-muted" />Sign out</button>
          </div>
        </Dropdown>
      </header>
      </div>
      <main id="main" className={cn('mx-auto max-w-[1400px] px-4 pt-4 sm:px-6 lg:px-10', form ? 'xl:pb-16' : 'pb-28 md:pb-16')}><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></main>
      <nav aria-label="Quick" className={cn('fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden', form && 'hidden')}>
        {bottom.map(({ to, label, icon: Icon }, i) => (
          <Fragment key={to}>
            {i === 2 && creates && <Create />}
            <Link to={to} aria-current={here === to ? 'page' : undefined} className={cn(tab, here === to ? 'text-ink' : 'text-muted')}><Icon className="size-5" strokeWidth={here === to ? 2.5 : 2} />{label}</Link>
          </Fragment>
        ))}
        {bottom.length < 3 && creates && <Create />}
        <button type="button" onClick={() => setMenu(true)} className={cn(tab, 'text-muted')}><Menu className="size-5" />Menu</button>
      </nav>
      <ShippedMessage />
      {searching && <QuickSearch onClose={() => setSearching(false)} />}
    </div>
  );
};
const Create = () => <Link to="/orders/new" aria-label="New order" className="grid h-16 flex-1 place-items-center"><span className="grid size-12 place-items-center rounded-full bg-ink text-oat"><Plus className="size-6" /></span></Link>;
