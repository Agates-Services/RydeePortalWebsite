import { useQuery } from '@tanstack/react-query';
import { ticketsQuery } from '@/api/tickets';
import { sosQuery } from '@/api/safety';
import { useCan } from '@/auth/useCan';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { usePrefs } from '@/stores/prefs';
import { LangSwitch } from './LangSwitch';

interface TopbarProps {
  query: string;
  onQuery: (q: string) => void;
  onSearch: () => void;
  onMenu: () => void;
  onAlerts: () => void;
}

export function Topbar({ query, onQuery, onSearch, onMenu, onAlerts }: TopbarProps) {
  const t = useT();
  const theme = usePrefs((s) => s.theme);
  const toggleTheme = usePrefs((s) => s.toggleTheme);
  const can = useCan();
  const sos = useQuery({ ...sosQuery(), enabled: can('safety') });
  const tickets = useQuery({ ...ticketsQuery(), enabled: can('support') });
  const alerts =
    (sos.data?.filter((s) => s.status === 'active').length ?? 0) +
    (tickets.data?.filter((x) => x.status === 'open' && x.priority === 'high').length ?? 0);

  return (
    <header className="top">
      <button type="button" className="icon-btn menu-btn" onClick={onMenu} aria-label={t('Menu')}>
        <Icon name="menu" />
      </button>
      {can('dashboard') && (
        <label className="search">
          <Icon name="search" />
          <input
            id="gsearch"
            placeholder={t('Search rides, riders, customers…')}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            type="search"
            autoComplete="off"
            aria-label={t('Search')}
          />
        </label>
      )}
      <span className="sp" />
      <span className="badge green pulse" style={{ height: 30, padding: '0 12px' }}>
        <i />
        {t('Live')}
      </span>
      <LangSwitch />
      <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={t('Switch theme')}>
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      </button>
      {can('dashboard') && (
        <button type="button" className="icon-btn" onClick={onAlerts} aria-label={t('Alerts')}>
          <Icon name="bell" />
          {alerts > 0 && <span className="dot" />}
        </button>
      )}
    </header>
  );
}
