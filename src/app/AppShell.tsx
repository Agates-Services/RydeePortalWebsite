import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { authApi } from '@/api/auth';
import { useSession } from '@/stores/session';
import { AlertsDrawer } from './AlertsDrawer';
import { paths } from './paths';
import { SearchDrawer } from './SearchDrawer';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function AppShell() {
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<'search' | 'alerts' | null>(null);
  const { pathname } = useLocation();
  const [navPath, setNavPath] = useState<string | null>(null);
  const navOpen = navPath === pathname;
  const setNavOpen = (open: boolean) => setNavPath(open ? pathname : null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavPath(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navOpen]);

  const logout = () => {
    void authApi.signOut().catch(() => undefined);
    useSession.getState().signOut();
    queryClient.clear();
    navigate(paths.login, { replace: true });
  };

  return (
    <>
      <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
        <Sidebar onNavigate={() => setNavOpen(false)} onLogout={logout} />
        <div className="main">
          <Topbar
            query={query}
            onQuery={setQuery}
            onSearch={() => query.trim() && setPanel('search')}
            onMenu={() => setNavOpen(!navOpen)}
            onAlerts={() => setPanel('alerts')}
          />
          <main className="content" id="content">
            <Outlet />
          </main>
        </div>
      </div>
      {navOpen && <div className="scrim" style={{ zIndex: 25 }} onClick={() => setNavOpen(false)} />}
      {panel === 'search' && <SearchDrawer query={query} onClose={() => setPanel(null)} />}
      {panel === 'alerts' && <AlertsDrawer onClose={() => setPanel(null)} />}
    </>
  );
}
