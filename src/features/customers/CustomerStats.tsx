import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AdminStatsRange } from '@/api/admin-types';
import { customerStatsQuery } from '@/api/customers';
import { QueryError } from '@/app/Fallbacks';
import { BarChart } from '@/components/charts';
import { Kpi } from '@/components/Kpi';
import { Chips } from '@/components/Tabs';
import { useLang, useT } from '@/i18n';
import { fday, nf, pkr } from '@/lib/format';
import type { Lang } from '@/stores/prefs';

const RANGES: { key: AdminStatsRange; label: string }[] = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All time' },
];

// Day buckets are yyyy-mm-dd and month buckets yyyy-mm, both on the Karachi calendar.
function bucketLabel(lang: Lang, bucket: string) {
  if (bucket.length === 10) return fday(lang, Date.parse(`${bucket}T12:00:00+05:00`));
  return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-GB', { month: 'short', year: '2-digit' }).format(
    Date.parse(`${bucket}-15T12:00:00+05:00`),
  );
}

export function CustomerStats({ customerId }: { customerId: string }) {
  const t = useT();
  const lang = useLang();
  const [range, setRange] = useState<AdminStatsRange>('all');
  const stats = useQuery(customerStatsQuery(customerId, range));
  const s = stats.data;
  const rate = s?.cancellationRatePct;
  const given = s?.ratingGiven;

  return (
    <div style={{ marginBottom: 16 }}>
      <Chips items={RANGES} value={range} onChange={setRange} style={{ marginBottom: 12 }} />
      {stats.isError ? (
        <QueryError error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <>
          <div className="grid g4" style={{ marginBottom: 16 }}>
            <Kpi icon="history" label="Completed rides" value={s ? nf(s.rides.completed) : '…'} />
            <Kpi icon="wallet" tone="v" label="Spent" value={s ? pkr(s.spend) : '…'} />
            <Kpi
              icon="ban"
              tone="r"
              label="Cancelled"
              value={s ? `${nf(s.rides.cancelled)}${rate == null ? '' : ` · ${rate}%`}` : '…'}
            />
            <Kpi
              icon="starF"
              tone="o"
              label="Ratings given"
              value={given ? (given.average == null ? '—' : `★ ${given.average.toFixed(1)} · ${nf(given.count)}`) : '…'}
            />
          </div>
          {s && s.trend.length > 0 && (
            <div className="card card-b">
              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>{t('Rides over time')}</h3>
              <BarChart
                sm
                stack
                labels={s.trend.map((b) => bucketLabel(lang, b.bucket))}
                series={[
                  { name: t('Completed'), color: 'var(--brand)', data: s.trend.map((b) => b.completed) },
                  { name: t('Cancelled'), color: 'var(--danger)', data: s.trend.map((b) => b.cancelled) },
                ]}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
