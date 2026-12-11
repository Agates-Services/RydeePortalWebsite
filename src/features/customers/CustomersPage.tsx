import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { customersQuery } from '@/api/customers';
import type { Customer } from '@/api/types';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { DataTable, type Column } from '@/components/DataTable';
import { Kpi } from '@/components/Kpi';
import { ExportButton } from '@/components/ExportButton';
import { PageHead } from '@/components/PageHead';
import { Chips } from '@/components/Tabs';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { daysAgoIso } from '@/lib/dates';
import { ago, fday, nf, pkr, toMs } from '@/lib/format';
import { matchesSearch } from '@/lib/search';

type Filter = 'all' | 'active' | 'blocked' | 'her';

export function CustomersPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const q = useQuery(customersQuery());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const all = q.data ?? [];
  const since = daysAgoIso(29);
  const rows = all.filter(
    (c) =>
      (filter === 'all' || (filter === 'her' ? c.preferFemale : c.status === filter)) &&
      matchesSearch(search, { text: [c.name, c.email, c.userId], phones: [c.phone] }),
  );
  const filters = [
    { key: 'all' as const, label: 'All', count: all.length },
    { key: 'active' as const, label: 'Active', count: all.filter((c) => c.status === 'active').length },
    { key: 'blocked' as const, label: 'Blocked', count: all.filter((c) => c.status === 'blocked').length },
    { key: 'her' as const, label: 'Prefer female rider', count: all.filter((c) => c.preferFemale).length },
  ];
  const activeMonth = all.filter((c) => c.lastActiveAt && toMs(c.lastActiveAt) >= toMs(since)).length;
  const totalRides = all.reduce((a, c) => a + c.rides, 0);
  const spent = all.reduce((a, c) => a + c.spent, 0);

  const cols: Column<Customer>[] = [
    {
      key: 'n',
      header: 'Customer',
      sortValue: (c) => c.name,
      cell: (c) => <Who person={c} sub={c.phone} />,
      csv: (c) => c.name,
    },
    { key: 'ph', header: 'Phone number', cell: (c) => c.phone, csv: (c) => c.phone },
    { key: 'a', header: 'Area', sortValue: (c) => c.area ?? '', cell: (c) => c.area ?? '—', csv: (c) => c.area ?? '' },
    {
      key: 'r',
      header: 'Rides',
      align: 'right',
      sortValue: (c) => c.rides,
      cell: (c) => nf(c.rides),
      csv: (c) => c.rides,
    },
    {
      key: 'sp',
      header: 'Spent',
      align: 'right',
      sortValue: (c) => c.spent,
      cell: (c) => <span className="num">{pkr(c.spent)}</span>,
      csv: (c) => c.spent,
    },
    {
      key: 'l',
      header: 'Last active',
      sortValue: (c) => toMs(c.lastActiveAt),
      cell: (c) => (c.lastActiveAt ? <span className="small">{ago(lang, toMs(c.lastActiveAt))}</span> : '—'),
      csv: (c) => c.lastActiveAt ?? '',
    },
    {
      key: 's',
      header: 'Status',
      sortValue: (c) => c.status,
      cell: (c) => <StatusBadge status={c.status} />,
      csv: (c) => c.status,
    },
    {
      key: 'j',
      header: 'Joined',
      sortValue: (c) => toMs(c.joinedAt),
      cell: (c) => <span className="small">{fday(lang, toMs(c.joinedAt))}</span>,
      csv: (c) => c.joinedAt,
    },
  ];

  return (
    <>
      <PageHead
        title={t('Customers')}
        sub={t('Everyone who books rides in the Customer app.')}
        actions={<ExportButton dataset="customers" filters={filter === 'blocked' ? { status: 'blocked' } : {}} />}
      />
      {q.isError && <QueryError error={q.error} onRetry={() => void q.refetch()} />}
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="users" label="Customers" value={nf(all.length)} />
        <Kpi icon="user" tone="b" label="Active this month" value={nf(activeMonth)} />
        <Kpi
          icon="history"
          tone="o"
          label="Rides per customer"
          value={all.length ? (totalRides / all.length).toFixed(1) : '—'}
        />
        <Kpi icon="wallet" tone="v" label="Spent" value={pkr(spent)} />
      </div>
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
        rowKey={(c) => c.userId}
        loading={q.isPending}
        onRowClick={(c) => navigate(paths.customer(c.userId))}
      />
    </>
  );
}
