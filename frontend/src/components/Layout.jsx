import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { watchlistService, watchedService } from '../services/api';

const NAV = [
  { section: 'Discover', items: [{ to: '/search', icon: '🔍', label: 'Search' }] },
  {
    section: 'My Lists',
    items: [
      { to: '/watchlist', icon: '🎬', label: 'Watchlist', badge: 'watchlist' },
      { to: '/watched', icon: '✅', label: 'Watched', badge: 'watched' },
    ],
  },
  {
    section: 'Intelligence',
    items: [
      { to: '/taste', icon: '🧠', label: 'Taste Profile' },
      { to: '/recommendations', icon: '⭐', label: 'For You' },
      { to: '/random', icon: '🎲', label: 'Random Pick' },
    ],
  },
  {
    section: 'Account',
    items: [{ to: '/settings', icon: '⚙️', label: 'Settings' }],
  },
];

const PAGE_TITLES = {
  '/search': 'Search',
  '/watchlist': 'Watchlist',
  '/watched': 'Watched',
  '/taste': 'Taste Profile',
  '/recommendations': 'For You',
  '/random': 'Random Pick',
  '/settings': 'Settings',
};

export default function Layout() {
  const { user, profile } = useAuth();
  const location = useLocation();

  const { data: wlData } = useQuery({
    queryKey: ['watchlist'],
    queryFn: () => watchlistService.getAll().then(r => r.data),
    staleTime: 1000 * 30,
  });

  const { data: watchedData } = useQuery({
    queryKey: ['watched'],
    queryFn: () => watchedService.getAll().then(r => r.data),
    staleTime: 1000 * 30,
  });

  const badges = {
    watchlist: wlData?.count || 0,
    watched: watchedData?.count || 0,
  };

  const displayName = profile?.displayName || user?.displayName || 'Cinephile';
  const initials = displayName.slice(0, 2).toUpperCase();
  const pageTitle = PAGE_TITLES[location.pathname] || 'CineVault';

  return (
    <div className="app-layout">
      {/* ── Sidebar ─────────────────────────── */}
      <nav className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-eyebrow">✦ Cinevault</div>
          <div className="logo-name">My Movie<span>Universe</span></div>
        </div>

        <div className="sidebar-nav">
          {NAV.map(({ section, items }) => (
            <div key={section}>
              <div className="nav-section-label">{section}</div>
              {items.map(({ to, icon, label, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  <span className="nav-icon">{icon}</span>
                  {label}
                  {badge && badges[badge] > 0 && (
                    <span className="nav-badge">{badges[badge]}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-avatar">
              {user?.photoURL
                ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" />
                : initials}
            </div>
            <div>
              <div className="user-name">{displayName}</div>
              <div className="user-email">{user?.email}</div>
            </div>
          </div>
        </div>
      </nav>

      {/* ── Main ─────────────────────────────── */}
      <div className="main-content">
        <header className="topbar">
          <div className="topbar-title">{pageTitle}</div>
          <div style={{ flex: 1 }} />
          <NavLink to="/settings" style={{ color: 'var(--text-muted)', fontSize: 20, textDecoration: 'none' }}>
            ⚙️
          </NavLink>
        </header>

        <div className="page-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
