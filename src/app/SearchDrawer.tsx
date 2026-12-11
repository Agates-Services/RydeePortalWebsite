import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { searchQuery } from '@/api/search';
import { QueryError } from '@/app/Fallbacks';
import { Empty } from '@/components/Empty';
import { Drawer } from '@/components/Overlay';
import { Icon } from '@/design/Icon';
import type { IconName } from '@/design/icons';
import { useT } from '@/i18n';
import { paths } from './paths';

interface Result {
  key: string;
  icon: IconName;
  title: string;
  sub: string;
  to: string;
}

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

// The backend returns only the lists the caller's areas allow; rides match an exact ride number or id.
export function SearchDrawer({ query, onClose }: { query: string; onClose: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const q = useDebounced(query.trim());
  const found = useQuery({ ...searchQuery(q), placeholderData: keepPreviousData });
  const data = found.data;

  const results: Result[] = [
    ...(data?.rides ?? []).map((r) => ({
      key: `ride:${r.rideId}`,
      icon: 'history' as const,
      title: r.rideCode,
      sub: `${r.pickup.address ?? '—'} → ${r.dropoff.address ?? '—'}`,
      to: paths.ride(r.rideId),
    })),
    ...(data?.riders ?? []).map((r) => ({
      key: `rider:${r.userId}`,
      icon: 'bike' as const,
      title: r.name,
      sub: `${t('Rider')} · ${r.phone}`,
      to: paths.rider(r.userId),
    })),
    ...(data?.customers ?? []).map((c) => ({
      key: `cust:${c.userId}`,
      icon: 'user' as const,
      title: c.name,
      sub: `${t('Customer')} · ${c.phone}`,
      to: paths.customer(c.userId),
    })),
  ];

  return (
    <Drawer title={t('Search results')} sub={t('"{q}" · {n} found', { q: query, n: results.length })} onClose={onClose}>
      {found.isError && <QueryError error={found.error} onRetry={() => void found.refetch()} />}
      {results.length ? (
        results.map((r) => (
          <button
            key={r.key}
            type="button"
            className="card card-b row"
            style={{ width: '100%', marginBottom: 8, textAlign: 'start' }}
            onClick={() => {
              onClose();
              navigate(r.to);
            }}
          >
            <Icon name={r.icon} />
            <span>
              <b>{r.title}</b>
              <div className="small muted">{r.sub}</div>
            </span>
          </button>
        ))
      ) : (
        <Empty />
      )}
    </Drawer>
  );
}
