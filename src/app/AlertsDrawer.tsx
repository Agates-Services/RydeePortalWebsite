import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { stationsQuery } from '@/api/demo';
import { ticketsQuery } from '@/api/tickets';
import { sosQuery } from '@/api/safety';
import { ridesQuery } from '@/api/rides';
import { useCan } from '@/auth/useCan';
import { Empty } from '@/components/Empty';
import { Drawer } from '@/components/Overlay';
import { Icon } from '@/design/Icon';
import type { IconName } from '@/design/icons';
import { useLang, useT } from '@/i18n';
import { ago } from '@/lib/format';
import { paths } from './paths';

export function AlertsDrawer({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const can = useCan();
  const sos = useQuery({ ...sosQuery(), enabled: can('safety') });
  const tickets = useQuery({ ...ticketsQuery(), enabled: can('support') });
  const requests = useQuery({ ...ridesQuery({ status: ['matching'] }, true), enabled: can('dispatch') });
  const stations = useQuery({ ...stationsQuery(), enabled: can('pricing') });

  const items: [IconName, string, string, string][] = [
    ...(sos.data ?? [])
      .filter((s) => s.status === 'active')
      .map((s): [IconName, string, string, string] => [
        'sos',
        t('SOS from {who}', { who: s.name }),
        ago(lang, Date.parse(s.createdAt)),
        paths.safety,
      ]),
    ...(tickets.data ?? [])
      .filter((x) => x.status === 'open' && x.priority === 'high')
      .map((x): [IconName, string, string, string] => [
        'ticket',
        `${x.code} · ${t(x.subject)}`,
        ago(lang, Date.parse(x.createdAt)),
        `${paths.support}?ticket=${x.ticketId}`,
      ]),
    ...(requests.data ?? []).map((r): [IconName, string, string, string] => [
      'bolt',
      t('{id} waiting for a rider', { id: r.rideCode }),
      ago(lang, Date.parse(r.createdAt)),
      paths.dispatch,
    ]),
    ...(stations.data ?? [])
      .filter((s) => s.ready < 4)
      .map((s): [IconName, string, string, string] => [
        'bolt',
        t('{s}: only {n} batteries ready', { s: s.name, n: s.ready }),
        '',
        paths.pricing,
      ]),
  ];

  return (
    <Drawer title={t('Alerts')} sub={t('{n} need attention', { n: items.length })} onClose={onClose}>
      {items.length ? (
        items.map(([icon, label, sub, to], i) => (
          <button
            key={i}
            type="button"
            className="card card-b row"
            style={{ width: '100%', marginBottom: 8, textAlign: 'start' }}
            onClick={() => {
              onClose();
              navigate(to);
            }}
          >
            <Icon name={icon} />
            <span style={{ flex: 1 }}>
              <b className="small">{label}</b>
            </span>
            <span className="small muted">{sub}</span>
          </button>
        ))
      ) : (
        <Empty text="Nothing needs attention" icon="checkCircle" />
      )}
    </Drawer>
  );
}
