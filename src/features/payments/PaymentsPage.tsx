import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { faresQuery } from '@/api/settings';
import { rideFee, riderNet, ridesQuery } from '@/api/rides';
import type { Ride } from '@/api/types';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Who } from '@/components/Avatar';
import { BarChart } from '@/components/charts';
import { type Column, DataTable } from '@/components/DataTable';
import { Kpi } from '@/components/Kpi';
import { PageHead } from '@/components/PageHead';
import { Chips } from '@/components/Tabs';
import { Icon } from '@/design/Icon';
import { useLang, useLocale, useT } from '@/i18n';
import { downloadCsv, toCsv } from '@/lib/csv';
import { daysAgoIso, dayKey, lastNDays } from '@/lib/dates';
import { fdate, nf, pkr, toMs } from '@/lib/format';
import { RefundModal } from '../rides/RefundModal';

type Method = 'all' | 'cash' | 'wallet';
const paidBy = (r: Ride): 'cash' | 'wallet' => ((r.payment?.walletApplied ?? 0) > 0 ? 'wallet' : 'cash');

export function PaymentsPage() {
  const t = useT();
  const lang = useLang();
  const locale = useLocale();
  const navigate = useNavigate();
  const [method, setMethod] = useState<Method>('all');
  const [refundId, setRefundId] = useState<string | null>(null);

  const rides = useQuery(ridesQuery({ status: ['completed'], from: daysAgoIso(29) }));
  const fares = useQuery(faresQuery());

  if (rides.isError) return <QueryError error={rides.error} onRetry={() => void rides.refetch()} />;

  const done = rides.data ?? [];
  const rows = done.filter((r) => method === 'all' || paidBy(r) === method);
  const feePct = fares.data?.feePct ?? 0;
  const fare = done.reduce((a, r) => a + r.fare.amount, 0);
  const walletTotal = done.reduce((a, r) => a + (r.payment?.walletApplied ?? 0), 0);
  const cashTotal = done.reduce((a, r) => a + (r.payment?.cashDue ?? r.fare.amount), 0);
  const fee = (r: Ride) => rideFee(r, feePct);
  const net = (r: Ride) => riderNet(r, feePct);
  const feeTotal = done.reduce((a, r) => a + fee(r), 0);

  const days = lastNDays(30, locale);
  const byDay = new Map(days.map((d) => [d.key, 0]));
  for (const r of done) {
    const k = dayKey(r.completedAt ?? r.createdAt);
    if (byDay.has(k)) byDay.set(k, (byDay.get(k) ?? 0) + r.fare.amount);
  }

  const columns: Column<Ride>[] = [
    {
      key: 'id',
      header: 'Ride',
      sortValue: (r) => r.rideCode,
      csv: (r) => r.rideCode,
      cell: (r) => (
        <>
          <b>{r.rideCode}</b>
          <div className="small muted">{fdate(lang, toMs(r.completedAt ?? r.createdAt))}</div>
        </>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      sortValue: (r) => r.customer.name,
      csv: (r) => r.customer.name,
      cell: (r) => <Who person={r.customer} />,
    },
    {
      key: 'method',
      header: 'Method',
      sortValue: paidBy,
      csv: paidBy,
      cell: (r) => (paidBy(r) === 'wallet' ? t('Wallet') : t('Cash')),
    },
    {
      key: 'fare',
      header: 'Fare',
      align: 'right',
      sortValue: (r) => r.fare.amount,
      csv: (r) => r.fare.amount,
      cell: (r) => pkr(r.fare.amount),
    },
    { key: 'fee', header: 'RydeE fee', align: 'right', sortValue: fee, csv: fee, cell: (r) => pkr(fee(r)) },
    { key: 'net', header: 'Rider earns', align: 'right', sortValue: net, csv: net, cell: (r) => pkr(net(r)) },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        paidBy(r) === 'cash' ? (
          <span className="badge">{t('Cash to rider')}</span>
        ) : (
          <span className="badge green">{t('Received')}</span>
        ),
    },
    {
      key: 'refund',
      header: '',
      cell: (r: Ride) => (
        <button
          type="button"
          className="btn btn-soft btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            setRefundId(r.rideId);
          }}
        >
          <Icon name="undo" /> {t('Refund')}
        </button>
      ),
    } satisfies Column<Ride>,
  ];

  return (
    <>
      <PageHead
        title={t('Payments')}
        sub={t('Every fare and RydeE fee. Cash is collected by riders.')}
        actions={
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => downloadCsv('payments.csv', toCsv(columns, rows))}
          >
            <Icon name="download" /> {t('Export CSV')}
          </button>
        }
      />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="wallet" label="Fares (30 days)" value={pkr(fare)} delta={t('{n} rides', { n: done.length })} />
        <Kpi icon="percent" tone="v" label="RydeE fee (30 days)" value={pkr(feeTotal)} />
        <Kpi icon="card" tone="o" label="Paid from wallet" value={pkr(walletTotal)} />
        <Kpi icon="cash" tone="b" label="Cash to riders" value={pkr(cashTotal)} />
      </div>
      <div className="grid g-main" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <h3>{t('Fares per day')}</h3>
            <span className="sub">PKR</span>
          </div>
          <div className="card-b">
            <BarChart
              series={[{ name: t('Fares'), color: 'var(--brand)', data: days.map((d) => byDay.get(d.key) ?? 0) }]}
              labels={days.map((d) => d.label)}
              legend={false}
            />
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Wallet payments')}</h3>
          </div>
          <div className="card-b">
            <div className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <b>{t('Wallet')}</b>
              <span className="small">
                {nf(done.filter((r) => paidBy(r) === 'wallet').length)} {t('rides')}
              </span>
            </div>
            <div className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <b>{t('Cash')}</b>
              <span className="small">
                {nf(done.filter((r) => paidBy(r) === 'cash').length)} {t('rides')}
              </span>
            </div>
            <p className="small muted">
              {t('Failed wallet payments fall back to cash. The customer sees a message in the app.')}
            </p>
            <div className="hr" />
            <div className="between small">
              <span className="muted">{t('Cash held by riders')}</span>
              <b>
                {pkr(
                  done
                    .filter((r) => paidBy(r) === 'cash')
                    .reduce((a, r) => a + (r.payment?.cashDue ?? r.fare.amount), 0),
                )}
              </b>
            </div>
          </div>
        </div>
      </div>
      <Chips
        style={{ marginBottom: 12 }}
        value={method}
        onChange={setMethod}
        items={[
          { key: 'all', label: 'All' },
          { key: 'cash', label: 'Cash' },
          { key: 'wallet', label: 'Wallet' },
        ]}
      />
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.rideId}
        onRowClick={(r) => navigate(paths.ride(r.rideId))}
        loading={rides.isPending}
        empty="Nothing found"
      />
      {refundId && <RefundModal rideId={refundId} onClose={() => setRefundId(null)} />}
    </>
  );
}
