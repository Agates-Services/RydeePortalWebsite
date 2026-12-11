import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ridesQuery, ridesSummaryQuery } from '@/api/rides';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import type { Column } from '@/components/DataTable';
import { HBars, LineChart } from '@/components/charts';
import { Kpi } from '@/components/Kpi';
import { PageHead } from '@/components/PageHead';
import { Icon } from '@/design/Icon';
import { useLocale, useT } from '@/i18n';
import { downloadCsv, toCsv } from '@/lib/csv';
import { daysAgoIso, dayKey, lastNDays } from '@/lib/dates';
import { nf } from '@/lib/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

interface DayRow {
  label: string;
  done: number;
  canc: number;
  fares: number;
}

const dayColumns: Column<DayRow>[] = [
  { key: 'day', header: 'day', cell: (d) => d.label, csv: (d) => d.label },
  { key: 'done', header: 'completed', cell: (d) => d.done, csv: (d) => d.done },
  { key: 'canc', header: 'cancelled', cell: (d) => d.canc, csv: (d) => d.canc },
  { key: 'fares', header: 'fares', cell: (d) => d.fares, csv: (d) => d.fares },
];

export function ReportsPage() {
  const t = useT();
  const locale = useLocale();
  const month = useQuery(ridesQuery({ from: daysAgoIso(29) }));
  const summary = useQuery(ridesSummaryQuery());

  const stats = useMemo(() => {
    const rides = month.data ?? [];
    const days = lastNDays(30, locale);
    const byDay = new Map(days.map((d) => [d.key, { done: 0, canc: 0, fares: 0 }]));
    const heat = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    const reasons = new Map<string, number>();
    for (const r of rides) {
      const created = new Date(r.createdAt);
      const row = heat[(created.getDay() + 6) % 7];
      if (row) row[created.getHours()] = (row[created.getHours()] ?? 0) + 1;
      const b = byDay.get(dayKey(r.createdAt));
      if (r.status === 'completed') {
        if (b) {
          b.done++;
          b.fares += r.fare.amount;
        }
      }
      if (r.status === 'cancelled') {
        if (b) b.canc++;
        const key = r.cancelReason || 'Other';
        reasons.set(key, (reasons.get(key) ?? 0) + 1);
      }
    }
    const done = rides.filter((r) => r.status === 'completed');
    const canc = rides.filter((r) => r.status === 'cancelled').length;
    const distance = done.reduce((a, r) => a + r.distanceKm, 0);
    return {
      days,
      byDay,
      heat,
      heatMax: Math.max(1, ...heat.flat()),
      reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
      canc,
      total: rides.length,
      done: done.length,
      distance,
    };
  }, [month.data, locale]);

  if (month.isPending) return <PageLoading />;
  if (month.isError) return <QueryError error={month.error} onRetry={() => void month.refetch()} />;

  const rows: DayRow[] = stats.days.map((d) => ({ label: d.label, ...stats.byDay.get(d.key)! }));
  const avgPickup = summary.data?.dispatch.avgPickupMinutes ?? null;
  const cancelRate = stats.done + stats.canc ? (stats.canc / (stats.done + stats.canc)) * 100 : 0;

  return (
    <>
      <PageHead
        title={t('Reports')}
        sub={t('How RydeE is growing. Last 30 days.')}
        actions={
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => downloadCsv('daily.csv', toCsv(dayColumns, rows))}
          >
            <Icon name="download" /> {t('Export CSV')}
          </button>
        }
      />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="checkCircle" label="Rides completed" value={nf(stats.done)} />
        <Kpi icon="ban" tone="r" label="Cancel rate" value={`${cancelRate.toFixed(1)}%`} />
        <Kpi
          icon="clock"
          tone="b"
          label="Avg. pickup time"
          value={avgPickup === null ? '—' : t('{n} min', { n: avgPickup.toFixed(1) })}
        />
        <Kpi icon="leaf" label="CO₂ avoided" value={`${nf((stats.distance * 15) / 1000)} kg`} />
      </div>
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <h3>{t('Busy hours')}</h3>
            <span className="sub">{t('Darker = more ride requests')}</span>
          </div>
          <div className="card-b">
            <div className="heat">
              {WEEKDAYS.map((d, di) => (
                <HeatRow key={d} day={t(d)} counts={stats.heat[di] ?? []} max={stats.heatMax} />
              ))}
              <span />
              {HOURS.map((h) => (
                <span key={h} style={{ textAlign: 'center' }}>
                  {h % 6 === 0 ? h : ''}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Why rides are cancelled')}</h3>
          </div>
          <div className="card-b">
            <HBars
              rows={stats.reasons.map(([l, n]): [string, number] => [
                t(l),
                Math.round((n / Math.max(1, stats.canc)) * 100),
              ])}
              format={(v) => `${v}%`}
            />
          </div>
        </div>
      </div>
      <div className="grid g2">
        <div className="card">
          <div className="card-h">
            <h3>{t('Rides, last 30 days')}</h3>
          </div>
          <div className="card-b">
            <LineChart
              series={[
                { name: t('Completed'), color: 'var(--brand)', data: rows.map((d) => d.done), fill: true },
                { name: t('Cancelled'), color: 'var(--danger)', data: rows.map((d) => d.canc) },
              ]}
              labels={rows.map((d) => d.label)}
              sm
            />
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Rides by area')}</h3>
          </div>
          <div className="card-b">
            {summary.isError ? (
              <QueryError error={summary.error} />
            ) : (
              <HBars rows={(summary.data?.areas ?? []).map((a): [string, number] => [a.label, a.rides])} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function HeatRow({ day, counts, max }: { day: string; counts: number[]; max: number }) {
  return (
    <>
      <span>{day}</span>
      {counts.map((n, h) => (
        <i key={h} style={{ opacity: (n / max) * 0.95 + 0.05 }} title={`${day} ${h}:00 · ${n}`} />
      ))}
    </>
  );
}
