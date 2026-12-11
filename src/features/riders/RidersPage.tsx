import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ridersQuery } from '@/api/riders';
import type { PublicRider } from '@/api/types';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Who } from '@/components/Avatar';
import { Badge, StatusBadge } from '@/components/Badge';
import { DataTable, type Column } from '@/components/DataTable';
import { ExportButton } from '@/components/ExportButton';
import { PageHead } from '@/components/PageHead';
import { Chips } from '@/components/Tabs';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { fday, toMs } from '@/lib/format';
import { matchesSearch } from '@/lib/search';
import { AddRiderModal } from './modals';
import { NOW_STATE } from './shared';

type Filter = 'all' | 'online' | 'active' | 'pending' | 'blocked' | 'her';

export function RidersPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const q = useQuery(ridersQuery());
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);

  const all = q.data ?? [];
  const rows = all
    .filter((r) =>
      filter === 'all'
        ? true
        : filter === 'online'
          ? r.online
          : filter === 'her'
            ? r.her
            : r.activationStatus === filter,
    )
    .filter((r) => matchesSearch(search, { text: [r.name, r.cnic, r.userId], phones: [r.phone] }));

  const cols: Column<PublicRider>[] = [
    {
      key: 'n',
      header: 'Rider',
      sortValue: (r) => r.name,
      cell: (r) => <Who person={r} sub={r.phone} online={r.online} />,
      csv: (r) => r.name,
    },
    { key: 'ph', header: 'Phone number', cell: (r) => r.phone, csv: (r) => r.phone },
    {
      key: 's',
      header: 'Status',
      sortValue: (r) => r.activationStatus,
      cell: (r) => (
        <>
          <StatusBadge status={r.activationStatus === 'offboarded' ? 'disabled' : r.activationStatus} />
          {r.her && <Badge tone="purple">Her</Badge>}
        </>
      ),
      csv: (r) => r.activationStatus,
    },
    {
      key: 'now',
      header: 'Now',
      cell: (r) =>
        r.activationStatus === 'active' ? (
          <StatusBadge status={r.online ? (NOW_STATE[r.rideState ?? 'idle'] ?? 'waiting') : 'offline'} />
        ) : (
          '—'
        ),
      csv: (r) => (r.online ? (r.rideState ?? 'idle') : 'offline'),
    },
    {
      key: 'j',
      header: 'Joined',
      sortValue: (r) => toMs(r.joinedAt),
      cell: (r) => <span className="small">{fday(lang, toMs(r.joinedAt))}</span>,
      csv: (r) => r.joinedAt,
    },
  ];

  const count = (f: (r: PublicRider) => boolean) => all.filter(f).length;
  const filters = [
    { key: 'all' as const, label: 'All', count: all.length },
    { key: 'online' as const, label: 'Online', count: count((r) => r.online) },
    { key: 'active' as const, label: 'Active', count: count((r) => r.activationStatus === 'active') },
    { key: 'pending' as const, label: 'Pending', count: count((r) => r.activationStatus === 'pending') },
    { key: 'blocked' as const, label: 'Blocked', count: count((r) => r.activationStatus === 'blocked') },
    { key: 'her' as const, label: 'RydeE Her', count: count((r) => !!r.her) },
  ];

  return (
    <>
      <PageHead
        title={t('Riders')}
        sub={t('Everyone who drives on the RydeE Pilot app.')}
        actions={
          <>
            <ExportButton
              dataset="riders"
              filters={filter === 'active' || filter === 'pending' || filter === 'blocked' ? { status: filter } : {}}
            />
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Icon name="plus" /> {t('Add rider')}
            </button>
          </>
        }
      />
      {q.isError && <QueryError error={q.error} onRetry={() => void q.refetch()} />}
      <Chips items={filters} value={filter} onChange={setFilter} style={{ marginBottom: 12 }} />
      <div className="bar">
        <label className="input" style={{ flex: 1, maxWidth: 340 }}>
          <Icon name="search" />
          <input
            aria-label={t('Name, phone or ID')}
            placeholder={t('Name, phone or ID')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <DataTable
        columns={cols}
        rows={rows}
        rowKey={(r) => r.userId}
        loading={q.isPending}
        onRowClick={(r) => navigate(paths.rider(r.userId))}
      />
      {adding && <AddRiderModal onClose={() => setAdding(false)} />}
    </>
  );
}
