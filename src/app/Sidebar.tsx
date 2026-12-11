import { NavLink, useLocation } from 'react-router';
import { isDeferred } from '@/auth/permissions';
import { useRoleAllows } from '@/auth/useCan';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/design/Icon';
import { Logo } from '@/design/Logo';
import { useT } from '@/i18n';
import { useSession } from '@/stores/session';
import { NAV } from './nav';
import { ROUTE_PATH } from './paths';
import { useNavCounts } from './useNavCounts';

export function Sidebar({ onNavigate, onLogout }: { onNavigate: () => void; onLogout: () => void }) {
  const t = useT();
  const user = useSession((s) => s.user)!;
  const allows = useRoleAllows();
  const counts = useNavCounts(!user.mustChangePassword);
  const { pathname } = useLocation();

  return (
    <aside className="side" aria-label={t('Main menu')}>
      <div className="brand">
        <Logo />
        <span>
          RydeE<small>{t('Admin portal')}</small>
        </span>
      </div>
      <nav>
        {NAV.map(([group, items]) => {
          const visible = items.filter((i) => allows(i.route));
          if (!visible.length) return null;
          return (
            <div key={group}>
              <div className="grp">{t(group)}</div>
              {visible.map((i) => {
                if (isDeferred(i.route))
                  return (
                    <span key={i.route} className="locked" aria-disabled="true" title={t('Coming later')}>
                      <Icon name={i.icon} />
                      <span>{t(i.label)}</span>
                      <Icon name="lock" className="lk" />
                    </span>
                  );
                const to = ROUTE_PATH[i.route];
                const n = i.count ? counts[i.count] : 0;
                const on = pathname === to || pathname.startsWith(`${to}/`);
                return (
                  <NavLink key={i.route} to={to} className={on ? 'on' : ''} onClick={onNavigate}>
                    <Icon name={i.icon} />
                    <span>{t(i.label)}</span>
                    {n > 0 && <span className={`cnt ${i.hot ? 'hot' : ''}`}>{n}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="me">
        <Avatar person={{ name: user.name, color: '#00A499' }} />
        <div style={{ flex: 1 }}>
          <b>{user.name}</b>
          <span>{user.roleName && t(user.roleName)}</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.12)', color: 'var(--side-ink)' }}
          onClick={onLogout}
          aria-label={t('Log out')}
        >
          <Icon name="logout" className="rflip" />
        </button>
      </div>
    </aside>
  );
}
