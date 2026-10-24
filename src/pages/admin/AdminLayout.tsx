import { NavLink, Outlet } from 'react-router-dom';
import { BarChart3, BedDouble, Building2, ClipboardList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isDemo } from '../../services';

const links = [
  { to: '/admin', end: true, label: 'Insights', icon: BarChart3 },
  { to: '/admin/properties', end: true, label: 'Your properties', icon: Building2 },
  { to: '/admin/properties/new', end: true, label: 'Host a property', icon: BedDouble },
  { to: '/admin/bookings', end: true, label: 'Bookings', icon: ClipboardList },
];

export default function AdminLayout() {
  const { user } = useAuth();
  return (
    <div className="lg:grid lg:min-h-[calc(100vh-64px)] lg:grid-cols-[240px_1fr]">
      <div className="bg-neel">
      <aside className="text-neel-100 lg:sticky lg:top-16 lg:h-[calc(100vh-64px)]">
        <div className="hidden px-5 pb-4 pt-6 lg:block">
          <p className="text-xs font-semibold text-neel-300">Admin console</p>
          <p className="mt-0.5 truncate font-bold text-white">{user?.name}</p>
          <p className="text-xs text-neel-300">{isDemo ? 'Demo data in this browser' : 'Live · Firebase'}</p>
        </div>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:py-0" aria-label="Admin">
          {links.map(({ to, end, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-[15px] font-semibold transition ${
                  isActive ? 'bg-white text-neel' : 'text-neel-100 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4" /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      </div>
      <div className="min-w-0 bg-paper">
        <Outlet />
      </div>
    </div>
  );
}
