import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BedDouble, ChevronDown, LayoutDashboard, LogOut, Map, Menu, Search, Ticket, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Logo } from './ui';
import { useAuth } from '../context/AuthContext';
import { isDemo } from '../services';
import { DEMO_ADMIN } from '../services/localBackend';

function DemoBanner() {
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem('ss:demo-banner') === 'hidden';
    } catch {
      return false;
    }
  });
  if (!isDemo || hidden) return null;
  return (
    <div className="bg-neel-950 text-[13px] text-neel-100">
      <div className="page flex items-center justify-between gap-3 py-2">
        <p>
          <span className="font-semibold text-marigold-300">Demo mode.</span> Bookings and accounts are saved in this browser. Add your
          Firebase keys to <code className="rounded bg-white/10 px-1">.env</code> to go live. Admin login:{' '}
          <span className="font-semibold text-white">{DEMO_ADMIN.email}</span> / <span className="font-semibold text-white">{DEMO_ADMIN.password}</span>
        </p>
        <button
          className="shrink-0 rounded p-1 hover:bg-white/10"
          aria-label="Hide demo notice"
          onClick={() => {
            setHidden(true);
            try {
              sessionStorage.setItem('ss:demo-banner', 'hidden');
            } catch {
              /* ignore */
            }
          }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function UserMenu() {
  const { user, isAdmin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!user) return null;
  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button
        className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-2.5 hover:border-neel-300"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-neel text-sm font-bold text-white">{initials}</span>
        <span className="hidden max-w-[120px] truncate text-sm font-semibold sm:block">{user.name.split(' ')[0]}</span>
        <ChevronDown className="h-4 w-4 text-ink-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-[1200] mt-2 w-60 overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-sm text-ink-muted">{user.email}</p>
            {isAdmin && <span className="mt-1.5 inline-block rounded-full bg-marigold-100 px-2 py-0.5 text-xs font-bold text-marigold-700">Admin</span>}
          </div>
          <MenuLink to="/trips" icon={<Ticket className="h-4 w-4" />} onClick={() => setOpen(false)}>
            My trips
          </MenuLink>
          {isAdmin && (
            <MenuLink to="/admin" icon={<LayoutDashboard className="h-4 w-4" />} onClick={() => setOpen(false)}>
              Admin console
            </MenuLink>
          )}
          <button
            role="menuitem"
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-sindoor hover:bg-sindoor-50"
            onClick={async () => {
              setOpen(false);
              await signOut();
              toast.success('Logged out');
              nav('/');
            }}
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

function MenuLink({ to, icon, children, onClick }: { to: string; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <Link role="menuitem" to={to} onClick={onClick} className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium hover:bg-neel-50">
      {icon}
      {children}
    </Link>
  );
}

const navCls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-lg px-3 py-2 text-[15px] font-semibold transition ${
    isActive ? 'bg-neel-50 text-neel' : 'text-ink-soft hover:bg-neel-50 hover:text-neel'
  }`;

export function Header() {
  const { user, isAdmin, loading } = useAuth();
  const [mobile, setMobile] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobile(false), [loc.pathname]);
  const next = encodeURIComponent(loc.pathname + loc.search);
  return (
    <header className="sticky top-0 z-[1100] border-b border-line bg-white/95 backdrop-blur">
      <div className="page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            <NavLink to="/search" className={navCls}>
              <Search className="h-4 w-4" /> Stays
            </NavLink>
            <NavLink to="/map" className={navCls}>
              <Map className="h-4 w-4" /> Map
            </NavLink>
            {user && (
              <NavLink to="/trips" className={navCls}>
                <Ticket className="h-4 w-4" /> My trips
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navCls}>
                <LayoutDashboard className="h-4 w-4" /> Admin
              </NavLink>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link to="/admin/properties/new" className="btn-ghost hidden lg:inline-flex">
              <BedDouble className="h-4 w-4" /> Host a property
            </Link>
          )}
          {!loading && !user && (
            <>
              <Link to={`/login?next=${next}`} className="btn-ghost hidden sm:inline-flex">
                Log in
              </Link>
              <Link to={`/signup?next=${next}`} className="btn-primary">
                Sign up
              </Link>
            </>
          )}
          <UserMenu />
          <button className="rounded-lg p-2 hover:bg-neel-50 md:hidden" aria-label="Open menu" onClick={() => setMobile((m) => !m)}>
            {mobile ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {mobile && (
        <nav className="border-t border-line bg-white md:hidden" aria-label="Mobile">
          <div className="page flex flex-col py-2">
            <NavLink to="/search" className={navCls}>
              <Search className="h-4 w-4" /> Stays
            </NavLink>
            <NavLink to="/map" className={navCls}>
              <Map className="h-4 w-4" /> Map
            </NavLink>
            {user && (
              <NavLink to="/trips" className={navCls}>
                <Ticket className="h-4 w-4" /> My trips
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navCls}>
                <LayoutDashboard className="h-4 w-4" /> Admin console
              </NavLink>
            )}
            {!user && (
              <NavLink to={`/login?next=${next}`} className={navCls}>
                Log in
              </NavLink>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-20 bg-neel text-neel-100">
      <div className="page grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-neel-200">
            Hotels, hostels, homestays, villas, heritage palaces and hill-station lodges across all 28 states and 8 union territories. Prices in
            rupees, with GST shown before you pay.
          </p>
        </div>
        <FooterCol
          title="Explore"
          links={[
            ['Goa', '/search?q=Goa'],
            ['Jaipur', '/search?q=Jaipur'],
            ['Manali', '/search?q=Manali'],
            ['Munnar', '/search?q=Munnar'],
            ['Stays near me', '/map?near=1'],
          ]}
        />
        <FooterCol
          title="Stay types"
          links={[
            ['Heritage & palaces', '/search?tag=heritage'],
            ['Hostels', '/search?type=Hostel'],
            ['Villas', '/search?type=Villa'],
            ['Hill stations', '/search?tag=hill'],
            ['Romantic stays', '/search?tag=romantic'],
          ]}
        />
        <FooterCol
          title="Account"
          links={[
            ['Log in', '/login'],
            ['Create account', '/signup'],
            ['My trips', '/trips'],
            ['Host a property', '/admin/properties/new'],
          ]}
        />
      </div>
      <div className="border-t border-white/10">
        <div className="page flex flex-col gap-2 py-5 text-xs leading-relaxed text-neel-300 md:flex-row md:items-center md:justify-between">
          <p>
            Listings and locations ©{' '}
            <a className="underline hover:text-white" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>{' '}
            (ODbL). Property photos from Wikimedia Commons (CC licences); representative photos from Unsplash. Prices and ratings for
            catalogue listings are estimates.
          </p>
          <p className="shrink-0">© {new Date().getFullYear()} Stay-Smart</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="mb-3 text-sm font-bold text-white">{title}</h3>
      <ul className="space-y-2 text-sm">
        {links.map(([label, to]) => (
          <li key={to}>
            <Link to={to} className="text-neel-200 hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  const bare = pathname.startsWith('/map');
  return (
    <div className="flex min-h-screen flex-col">
      <DemoBanner />
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      {!bare && <Footer />}
    </div>
  );
}
