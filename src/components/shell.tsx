'use client';
import { SiteLink as Link } from './site-link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bolt,
  BookOpen,
  ChevronDown,
  Compass,
  LayoutDashboard,
  Menu,
  PlugZap,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import { User } from '@/lib/domain';
import { Button } from './ui/button';
import { Toast } from './toast';
import { NotificationBell } from './notifications';
export function Shell({
  children,
  user,
  mode,
  allowDemoAdmin = false,
}: {
  children: React.ReactNode;
  user: User | null;
  mode: string;
  allowDemoAdmin?: boolean;
}) {
  const path = usePathname(),
    router = useRouter();
  const [navigation, setNavigation] = useState({ path, open: false });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  const menuId = useId();
  // A persistent layout must not reopen an old disclosure when its route changes.
  if (navigation.path !== path) setNavigation({ path, open: false });
  const open = navigation.path === path && navigation.open;
  const currentPage = (href: string) => (path === href ? ('page' as const) : undefined);
  useEffect(() => {
    if (!open) return;
    function dismiss() {
      setNavigation({ path, open: false });
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      dismiss();
      trigger.current?.focus();
    }
    function onOutsideInteraction(event: Event) {
      if (
        event.target instanceof Node &&
        !menu.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        dismiss();
    }
    const desktop = window.matchMedia('(min-width: 1024px)');
    function onDesktop(event: MediaQueryListEvent) {
      if (!event.matches) return;
      dismiss();
      // The mobile trigger disappears at this breakpoint; keep focus on visible content.
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onOutsideInteraction);
    document.addEventListener('focusin', onOutsideInteraction);
    desktop.addEventListener('change', onDesktop);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onOutsideInteraction);
      document.removeEventListener('focusin', onOutsideInteraction);
      desktop.removeEventListener('change', onDesktop);
    };
  }, [open, path]);
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[1200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-teal-950 focus:shadow-lg"
      >
        Skip to main content
      </a>
      <div className="bg-teal-950 px-4 py-2 text-center text-[11px] tracking-wide text-teal-50">
        <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-lime-300" />
        {mode === 'demo'
          ? 'A little preview of a greener journey. Fictional chargers. Simulated payments only.'
          : 'Prelaunch · Zero booking commission. Reservations are not open yet.'}
        <Link href="/how-it-works" className="ml-3 underline underline-offset-4">
          How it works <ArrowUpRight size={11} className="inline" />
        </Link>
      </div>
      <header className="relative z-30 border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-[82px] max-w-[1400px] items-center justify-between gap-5 px-5 md:px-11">
          <Link
            href="/"
            className="flex items-center gap-2.5"
            aria-label="VoltNest home"
            aria-current={currentPage('/')}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-900 text-lime-200">
              <PlugZap size={25} />
            </span>
            <span className="text-[25px] font-extrabold tracking-[-1.3px]">
              volt<span className="text-teal-700">nest</span>
              <span className="ml-1 align-top text-[10px] font-normal tracking-normal">beta</span>
            </span>
          </Link>
          <nav
            className="hidden items-center gap-8 text-[13px] font-semibold lg:flex"
            aria-label="Main navigation"
          >
            <Link
              className={path === '/explore' || path === '/' ? 'text-teal-800' : 'muted'}
              href="/explore"
              aria-current={currentPage('/explore')}
            >
              Find a charger
            </Link>
            <Link href="/how-it-works" aria-current={currentPage('/how-it-works')}>
              How it works
            </Link>
            <a href="/host" aria-current={currentPage('/host')}>
              Become a host
            </a>
            <Link href="/guides" aria-current={currentPage('/guides')}>
              Charging guides
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-[11px] text-stone-500 xl:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-700" />
              Made for India
            </span>
            <NotificationBell enabled={mode === 'supabase' && !!user} />
            <Button asChild variant="outline" className="hidden sm:inline-flex">
              <a href={user ? '/dashboard' : '/login'}>
                {user ? (
                  <>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e4edd9] text-xs">
                      {user.name[0]}
                    </span>
                    {user.name}
                    <ChevronDown size={14} />
                  </>
                ) : mode === 'demo' ? (
                  'Explore the demo'
                ) : mode === 'preview' ? (
                  'Coming soon'
                ) : (
                  'Sign in'
                )}
              </a>
            </Button>
            <button
              ref={trigger}
              type="button"
              className="rounded-lg p-2 lg:hidden"
              aria-label={open ? 'Close navigation' : 'Open navigation'}
              aria-controls={menuId}
              aria-expanded={open}
              onClick={() => setNavigation({ path, open: !open })}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <nav
          ref={menu}
          id={menuId}
          hidden={!open}
          className={`absolute left-0 right-0 ${open ? 'grid' : 'hidden'} gap-1 border-b bg-white p-4 shadow-lg lg:hidden`}
          aria-label="Mobile menu"
        >
          {[
            ['Find a charger', '/explore'],
            ...(mode === 'demo'
              ? [['My bookings', '/bookings']]
              : [['Charging guides', '/guides']]),
            ['Host dashboard', '/host'],
            ...(mode === 'supabase' && user ? [['Notifications', '/notifications']] : []),
            [mode === 'demo' ? 'Admin demo' : 'Administration', '/admin'],
            ['How it works', '/how-it-works'],
            ['Join the waitlist', '/waitlist'],
            [
              user ? (mode === 'demo' ? 'Switch demo account' : 'Account settings') : 'Sign in',
              user && mode !== 'demo' ? '/account' : '/login',
            ],
          ]
            .filter(([, href]) => href !== '/admin' || allowDemoAdmin || user?.role === 'admin')
            .map(([name, href]) => (
              <a
                key={href}
                href={href}
                aria-current={currentPage(href)}
                onClick={() => setNavigation({ path, open: false })}
                className="rounded-lg px-4 py-3 hover:bg-stone-50"
              >
                {name}
              </a>
            ))}
          {user && (
            <button
              onClick={async () => {
                await fetch('/api/logout', { method: 'POST', body: '{}' });
                setNavigation({ path, open: false });
                router.push('/');
                router.refresh();
              }}
              className="p-3 text-left"
            >
              Sign out
            </button>
          )}
        </nav>
      </header>
      <Toast />
      <main id="main-content" tabIndex={-1} className="min-h-[70vh]">
        {children}
      </main>
      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-col justify-between gap-5 px-6 py-8 text-xs text-stone-500 md:flex-row md:px-11">
          <div>
            <span className="font-bold text-teal-900">voltnest</span>
            <span className="mx-3">/</span>Good energy. Shared.
            <p className="mt-2 max-w-lg text-[11px] leading-relaxed">
              A marketplace connecting drivers with independent hosts. Hosts provide and operate the
              charging facilities.{' '}
              {mode === 'demo'
                ? 'All demo locations are fictional.'
                : 'No VoltNest booking commission. Charging fees will be paid directly to hosts when reservations launch.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-5">
            <Link href="/waitlist">Join the waitlist</Link>
            <Link href="/privacy">Privacy & safety</Link>
            <Link href="/guides">Charging guides</Link>
            <Link href="/faq">Help & FAQs</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/terms">Terms</Link>
            <span>© {new Date().getFullYear()} VoltNest</span>
          </div>
        </div>
      </footer>
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex justify-around border-t border-stone-200 bg-white px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:hidden"
        aria-label="Bottom navigation"
      >
        {[
          [Compass, 'Explore', '/explore'],
          mode === 'demo' ? [Ticket, 'Bookings', '/bookings'] : [BookOpen, 'Guides', '/guides'],
          [Bolt, 'Host', '/host'],
          [LayoutDashboard, 'Account', '/dashboard'],
        ].map(([Icon, label, href]) => {
          const I = Icon as typeof Compass;
          return (
            <a
              key={String(href)}
              href={String(href)}
              aria-current={currentPage(String(href))}
              className={`flex min-w-16 flex-col items-center gap-1 rounded-lg p-1 text-[10px] ${path.startsWith(String(href)) ? 'text-teal-800' : 'text-stone-500'}`}
            >
              <I size={20} />
              {String(label)}
            </a>
          );
        })}
      </nav>
    </>
  );
}
export function TrustNote() {
  return (
    <div className="flex items-start gap-2 text-xs leading-relaxed text-stone-500">
      <ShieldCheck size={16} className="mt-0.5 shrink-0 text-teal-700" />
      Host-declared specifications. A reservation holds time, not a guaranteed amount of energy.
      Confirm compatibility with your vehicle.
    </div>
  );
}
