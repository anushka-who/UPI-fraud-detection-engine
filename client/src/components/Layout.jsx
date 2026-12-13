import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Badge, Button } from './ui.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/live', label: 'Live feed' },
  { to: '/alerts', label: 'Alerts' },
  { to: '/evaluation', label: 'Evaluation' },
  { to: '/rules', label: 'Rules', roles: ['admin'] },
  { to: '/simulator', label: 'Simulator', roles: ['admin'] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const items = NAV.filter((n) => !n.roles || n.roles.includes(user.role));
  const link = ({ isActive }) =>
    `block rounded-md px-3 py-1.5 text-sm font-medium ${
      isActive
        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-52 shrink-0 flex-col border-r border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 md:flex">
        <div className="mb-4 px-2">
          <p className="text-sm font-bold tracking-tight">UPI Fraud Engine</p>
          <p className="text-xs text-slate-500">Synthetic data only</p>
        </div>
        <nav className="flex-1 space-y-0.5" aria-label="Main">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <div className="mt-1 flex items-center justify-between">
            <Badge value={user.role} />
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Tablet/mobile: nav collapses into a top bar. */}
        <header className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900 md:hidden">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={link}>
              {n.label}
            </NavLink>
          ))}
          <Button variant="ghost" className="ml-auto px-2 py-1 text-xs" onClick={logout}>
            Sign out
          </Button>
        </header>
        <main className="mx-auto max-w-7xl p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
