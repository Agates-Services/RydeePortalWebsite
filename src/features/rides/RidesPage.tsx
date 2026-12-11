import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ridesQuery } from '@/api/rides';
import { isLive, type Ride } from '@/api/types';
import { paths } from '@/app/paths';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { Who } from '@/components/Avatar';
import { DataTable, type Column } from '@/components/DataTable';
import { ExportButton } from '@/components/ExportButton';
import { PageHead } from '@/components/PageHead';
import { Tabs } from '@/components/Tabs';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { fdate, pkr } from '@/lib/format';
import { matchesSearch } from '@/lib/search';
import { RideStatusBadge, RouteMini } from './RideBits';

type Tab = 'live' | 'completed' | 'cancelled' | 'all';
type Pay = 'all' | 'cash' | 'wallet';

const GROUPS: Record<Tab, (r: Ride) => boolean> = {
  live: (r) => isLive(r.status),
  completed: (r) => r.status === 'completed',
  cancelled: (r) => r.status === 'cancelled',
  all: () => true,
};

const payOf = (r: Ride): Exclude<Pay, 'all'> => ((r.payment?.walletApplied ?? 0) > 0 ? 'wallet' : 'cash');

export function RidesPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('live');
  const [q, setQ] = useState('');
  const [pay, setPay] = useState<Pay>('all');
  const rides = useQuery(ridesQuery());

  const columns: Column<Ride>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'Ride',
        cell: (r) => (
          <>
            <b>{r.rideCode}</b>
            <div className="small muted">{fdate(lang, Date.parse(r.createdAt))}</div>
          </>
        ),
        sortValue: (r) => r.createdAt,
        csv: (r) => r.rideCode,
      },
      {
        key: 'route',
        header: 'Route',
        cell: (r) => <RouteMini ride={r} />,
        csv: (r) => `${r.pickup.address ?? ''} → ${r.dropoff.address ?? ''}`,
      },
      {
        key: 'c',
        header: 'Customer',
        cell: (r) => <Who person={r.customer} />,
        sortValue: (r) => r.customer.name,
        csv: (r) => r.customer.name,
      },
      {
        key: 'r',
        header: 'Rider',
        cell: (r) =>
          r.rider ? (
            <Who person={r.rider} sub={r.rider.rating ? `★ ${r.rider.rating}` : undefined} />
          ) : (
            <span className="muted small">{t('Not assigned')}</span>
          ),
        sortValue: (r) => r.rider?.name ?? '',
        csv: (r) => r.rider?.name ?? '',
      },
      {
        key: 'fare',
        header: 'Fare',
        align: 'right',
        cell: (r) => (
          <>
            <b className="num">{pkr(r.fare.amount)}</b>
            <div className="small muted">{t(payOf(r) === 'wallet' ? 'Wallet' : 'Cash')}</div>
          </>
        ),
        sortValue: (r) => r.fare.amount,
        csv: (r) => r.fare.amount,
      },
      {
        key: 'st',
        header: 'Status',
        cell: (r) => <RideStatusBadge ride={r} />,
        sortValue: (r) => r.status,
        csv: (r) => r.status,
      },
    ],
    [lang, t],
  );

  if (rides.isPending) return <PageLoading />;
  if (rides.isError) return <QueryError error={rides.error} onRetry={() => void rides.refetch()} />;

  const all = rides.data;
  const rows = all
    .filter(GROUPS[tab])
    .filter((r) => pay === 'all' || payOf(r) === pay)
    .filter((r) =>
      matchesSearch(q, {
        text: [r.rideCode, r.pickup.address, r.dropoff.address, r.customer.name, r.rider?.name],
        phones: [r.customer.phone, r.rider?.phone],
      }),
    );

  return (
    <>
      <PageHead
        title={t('Rides')}
        sub={t('Every ride from both apps: who booked, who rode, the route, the fare and what happened.')}
        actions={<ExportButton dataset="rides" lastDays={7} />}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: 'live', label: 'Live', count: all.filter(GROUPS.live).length },
          { key: 'completed', label: 'Completed', count: all.filter(GROUPS.completed).length },
          { key: 'cancelled', label: 'Cancelled', count: all.filter(GROUPS.cancelled).length },
          { key: 'all', label: 'All', count: all.length },
        ]}
      />
      <div className="bar">
        <label className="input" style={{ flex: 1, maxWidth: 340 }}>
          <Icon name="search" />
          <input
            aria-label={t('Ride ID, place, customer or rider')}
            placeholder={t('Ride ID, place, customer or rider')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label className="input">
          {t('Payment')}
          <select value={pay} onChange={(e) => setPay(e.target.value as Pay)}>
            <option value="all">{t('All')}</option>
            <option value="cash">{t('Cash')}</option>
            <option value="wallet">{t('Wallet')}</option>
          </select>
        </label>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.rideId}
        onRowClick={(r) => navigate(paths.ride(r.rideId))}
        empty="No rides match these filters"
      />
    </>
  );
}
