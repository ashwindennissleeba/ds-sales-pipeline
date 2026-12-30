import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  Award, BarChart3, Bell, Bot, Building2, CalendarDays, ChevronsLeft, ClipboardList, FileSpreadsheet, KanbanSquare,
  LayoutDashboard, LogOut, Menu, Moon, Search, Settings, ShieldCheck, Sun, Target, X, Languages, Briefcase,
} from 'lucide-react';
import { useAuth, type Module } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import { useRealtime, useRows } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import type { Activity } from '../lib/types';
import { Logo } from './Logo';
import { GlobalSearch } from './GlobalSearch';

const NAV: { to: string; key: string; icon: typeof LayoutDashboard; module: Module }[] = [
  { to: '/', key: 'dashboard', icon: LayoutDashboard, module: 'dashboard' },
  { to: '/pipeline', key: 'pipeline', icon: KanbanSquare, module: 'opportunities' },
  { to: '/clients', key: 'clients', icon: Building2, module: 'clients' },
  { to: '/opportunities', key: 'opportunities', icon: Briefcase, module: 'opportunities' },
  { to: '/tenders', key: 'tenders', icon: FileSpreadsheet, module: 'tenders' },
  { to: '/follow-ups', key: 'followUps', icon: ClipboardList, module: 'activities' },
  { to: '/calendar', key: 'calendar', icon: CalendarDays, module: 'activities' },
  { to: '/forecast', key: 'forecast', icon: Target, module: 'forecast' },
  { to: '/vendors', key: 'vendors', icon: ShieldCheck, module: 'vendors' },
  { to: '/awards', key: 'awards', icon: Award, module: 'awards' },
  { to: '/reports', key: 'reports', icon: BarChart3, module: 'reports' },
  { to: '/assistant', key: 'assistant', icon: Bot, module: 'ai' },
  { to: '/settings', key: 'settings', icon: Settings, module: 'settings' },
];

export function Layout() {
  const { profile, can, signOut, session } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ds-sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const loc = useLocation();
  useRealtime(Boolean(session));
  useEffect(() => setMobileOpen(false), [loc.pathname]);
  useEffect(() => { try { localStorage.setItem('ds-sidebar', collapsed ? '1' : '0'); } catch { /* ignore */ } }, [collapsed]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(true); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);

  const nav = NAV.filter((n) => can(n.module));
  const initials = (profile?.full_name || profile?.email || '?').split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase();

  const sidebar = (isMobile: boolean) => (
    <aside className={clsx('flex h-full flex-col bg-navy-900 text-slate-200', !isMobile && 'transition-[width] duration-200', !isMobile && (collapsed ? 'w-[72px]' : 'w-64'))}>
      <div className="flex h-16 items-center justify-between px-4">
        <Logo collapsed={!isMobile && collapsed} light />
        {isMobile && <button onClick={() => setMobileOpen(false)} className="rounded p-1 hover:bg-navy-800"><X className="h-5 w-5" /></button>}
      </div>
      <div className="mx-4 mb-2 h-px bg-gradient-to-r from-brand-red/80 via-brand-red/30 to-transparent" />
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {nav.map(({ to, key, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} title={collapsed ? t(key) : undefined}
            className={({ isActive }) => clsx('group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
              isActive ? 'bg-white/10 text-white shadow-inner ring-1 ring-white/10' : 'text-slate-300 hover:bg-white/5 hover:text-white')}>
            {({ isActive }) => (<>
              <Icon className={clsx('h-[18px] w-[18px] shrink-0', isActive ? 'text-red-400' : 'text-slate-400 group-hover:text-slate-200')} />
              {(isMobile || !collapsed) && <span className="truncate">{t(key)}</span>}
            </>)}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        {(isMobile || !collapsed) && <p className="mb-2 px-1 text-[10px] uppercase tracking-[0.2em] text-slate-500">{t('tagline')}</p>}
        {!isMobile && (
          <button onClick={() => setCollapsed(!collapsed)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-white">
            <ChevronsLeft className={clsx('h-[18px] w-[18px] transition rtl:rotate-180', collapsed && 'rotate-180 rtl:rotate-0')} />{!collapsed && 'Collapse'}
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <div className="flex h-[100dvh] overflow-hidden">
      <div className="hidden lg:block">{sidebar(false)}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-72">{sidebar(true)}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 bg-white/90 px-3 backdrop-blur dark:border-navy-800 dark:bg-navy-900/90 sm:px-5">
          <button className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-navy-800 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Menu"><Menu className="h-5 w-5" /></button>
          <button onClick={() => setSearchOpen(true)} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-400 hover:border-slate-300 dark:border-navy-700 dark:bg-navy-950 sm:max-w-md">
            <Search className="h-4 w-4 shrink-0" /><span className="truncate">{t('searchPlaceholder')}</span>
            <kbd className="ms-auto hidden rounded border border-slate-200 px-1.5 text-[10px] dark:border-navy-700 sm:inline">Ctrl K</kbd>
          </button>
          <div className="ms-auto flex items-center gap-1">
            <button onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className="flex items-center gap-1 rounded-lg p-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-navy-800" title="Language">
              <Languages className="h-4 w-4" /><span className="hidden sm:inline">{t('language')}</span>
            </button>
            <button onClick={toggle} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-navy-800" title={theme === 'dark' ? t('lightMode') : t('darkMode')}>
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Notifications />
            <UserMenu initials={initials} name={profile?.full_name || profile?.email || ''} role={profile?.role ?? ''} onSignOut={signOut} />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto px-3 py-5 sm:px-6 lg:px-8"><Outlet /></main>
      </div>
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function UserMenu({ initials, name, role, onSignOut }: { initials: string; name: string; role: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="ms-1 flex h-9 w-9 items-center justify-center rounded-full bg-brand-red text-xs font-bold text-white ring-2 ring-white dark:ring-navy-900">{initials}</button>
      {open && (
        <div className="absolute end-0 top-11 z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-navy-700 dark:bg-navy-900">
          <div className="px-3 py-2"><div className="truncate text-sm font-semibold">{name}</div><div className="text-xs capitalize text-slate-400">{role}</div></div>
          <button className="w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-slate-100 dark:hover:bg-navy-800" onClick={() => { setOpen(false); nav('/settings'); }}>{t('settings')}</button>
          <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950" onClick={onSignOut}><LogOut className="h-4 w-4" />{t('signOut')}</button>
        </div>
      )}
    </div>
  );
}

/** Bell with overdue/today counts + browser notifications for activities due within their reminder window. */
function Notifications() {
  const { session } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data = [] } = useRows<Activity>('activities', { filters: [{ col: 'status', val: 'pending' }, { col: 'owner_id', val: session?.user.id }], order: ['due_at'], enabled: Boolean(session) });
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(i); }, []);
  useEffect(() => { const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const endOfDay = useMemo(() => { const d = new Date(now); d.setUTCHours(20, 59, 59, 999); if (d.getTime() < now) d.setUTCDate(d.getUTCDate() + 1); return d.getTime(); }, [now]);
  const overdue = data.filter((a) => new Date(a.due_at).getTime() < now);
  const today = data.filter((a) => { const t = new Date(a.due_at).getTime(); return t >= now && t <= endOfDay; });

  // Browser notifications
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    let notified: string[] = [];
    try { notified = JSON.parse(localStorage.getItem('ds-notified') || '[]'); } catch { /* ignore */ }
    for (const a of data) {
      const due = new Date(a.due_at).getTime();
      const lead = (a.reminder_min ?? 30) * 60000;
      if (due - lead <= now && due > now - 3600000 && !notified.includes(a.id)) {
        new Notification('Reminder · Dennis Sleeba Sales Pipeline', { body: `${a.title} — ${fmtDateTime(a.due_at)}`, icon: '/logo.svg', tag: a.id });
        notified.push(a.id);
      }
    }
    try { localStorage.setItem('ds-notified', JSON.stringify(notified.slice(-300))); } catch { /* ignore */ }
  }, [data, now]);

  const count = overdue.length + today.length;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="relative rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-navy-800" aria-label="Notifications">
        <Bell className="h-4 w-4" />
        {count > 0 && <span className={clsx('absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white', overdue.length ? 'bg-red-600' : 'bg-navy-600')}>{count}</span>}
      </button>
      {open && (
        <div className="absolute end-0 top-11 z-50 w-80 rounded-xl border border-slate-200 bg-white shadow-xl dark:border-navy-700 dark:bg-navy-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-navy-800">
            <span className="text-sm font-semibold">Reminders</span>
            {'Notification' in window && Notification.permission !== 'granted' && (
              <button className="text-xs font-medium text-navy-600 hover:underline dark:text-sky-300" onClick={() => Notification.requestPermission()}>Enable alerts</button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto p-2">
            {[...overdue, ...today].slice(0, 15).map((a) => (
              <button key={a.id} onClick={() => { setOpen(false); nav('/follow-ups'); }} className="block w-full rounded-lg px-2.5 py-2 text-start hover:bg-slate-50 dark:hover:bg-navy-800">
                <div className={clsx('text-sm font-medium', new Date(a.due_at).getTime() < now ? 'text-red-600' : 'text-navy-900 dark:text-slate-100')}>{a.title}</div>
                <div className="text-xs text-slate-400">{fmtDateTime(a.due_at)}</div>
              </button>
            ))}
            {count === 0 && <p className="py-6 text-center text-sm text-slate-400">You're all caught up.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
