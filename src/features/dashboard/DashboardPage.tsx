import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { dashboardQuery } from '@/api/live';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { useCan } from '@/auth/useCan';
import { Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { Kpi } from '@/components/Kpi';
import { PageHead } from '@/components/PageHead';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { greetingKey } from '@/lib/dates';
import { ago, nf, pkr, place, toMs } from '@/lib/format';
import { useSession } from '@/stores/session';

export function DashboardPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const can = useCan();
  const user = useSession((s) => s.user)!;

  const q = useQuery(dashboardQuery());
  const d = q.data;

  const liveRides = d?.liveNow ?? [];
  const requests = liveRides.filter((r) => r.status === 'matching');
  const moving = liveRides.filter((r) => r.status !== 'matching');
  const dash = (v: number | null | undefined) => (v === null || v === undefined ? '—' : nf(v));

  return (
    <>
      {can('safety') &&
        d?.sosAlerts?.map((s) => (
          <div className="banner red" key={s.no}>
            <Icon name="sos" />
            <div>
              <b>{t('SOS from {who}', { who: s.who.name ?? s.who.phone ?? '—' })}</b>
              {s.rideNo && (
                <>
                  {' '}
                  · {t('Ride')} {s.rideNo}
                </>
              )}
              {s.createdAt && <> · {ago(lang, toMs(s.createdAt))}</>}
            </div>
            <button type="button" className="btn btn-danger btn-sm act" onClick={() => navigate(paths.safety)}>
              {t('Open')}
            </button>
          </div>
        ))}
      <PageHead
        title={t(greetingKey(), { n: user.name.split(' ')[0] ?? '' })}
        sub={t('Here is what is happening on RydeE right now.')}
        actions={
          can('live') && (
            <Link className="btn btn-primary" to={paths.live}>
              <Icon name="map" /> {t('Open live map')}
            </Link>
          )
        }
      />
      {q.isError && <QueryError error={q.error} onRetry={() => void q.refetch()} />}
      <div className="grid g3" style={{ marginBottom: 16 }}>
        {can('live') && (
          <Kpi
            icon="navigation"
            label="Live rides"
            value={d ? nf(liveRides.length) : '—'}
            delta={d?.live ? t('{a} on trip · {b} requesting', { a: d.live.onTrip, b: d.live.requesting }) : undefined}
            to={paths.live}
          />
        )}
        {can('riders') && (
          <Kpi
            icon="bike"
            tone="b"
            label="Riders online"
            value={
              d?.riders ? (
                <>
                  {nf(d.riders.online)}
                  <span className="muted" style={{ fontSize: 15 }}>
                    {' '}
                    / {nf(d.riders.active)}
                  </span>
                </>
              ) : (
                '—'
              )
            }
            to={paths.riders}
          />
        )}
        {can('rides') && (
          <>
            <Kpi
              icon="wallet"
              tone="v"
              label="Fares today"
              value={d?.today ? pkr(d.today.fareSum) : '—'}
              delta={d?.today ? t('{n} rides', { n: d.today.completed }) : undefined}
              to={paths.rides}
            />
            <Kpi
              icon="checkCircle"
              label="Completed today"
              value={dash(d?.today?.completed)}
              delta={d?.today ? t('{n}% cancelled', { n: d.today.cancelledPct }) : undefined}
              to={paths.rides}
            />
          </>
        )}
        {can('safety') && (
          <Kpi
            icon="sos"
            tone="r"
            label="SOS alerts"
            value={dash(d?.activeSos)}
            delta={d?.activeSos == null ? undefined : d.activeSos ? t('Needs action now') : t('All clear')}
            to={paths.safety}
          />
        )}
        {can('riders') && (
          <Kpi
            icon="fileCheck"
            tone="b"
            label="Rider applications"
            value={dash(d?.pendingApplications)}
            delta={t('Documents to check')}
            to={paths.applications}
          />
        )}
      </div>
      <div className="card">
        <div className="card-h">
          <h3>{t('Live now')}</h3>
          {can('live') && (
            <Link className="link small" to={paths.live}>
              {t('Map')} →
            </Link>
          )}
        </div>
        <div className="card-b" style={{ paddingTop: 6 }}>
          {moving.slice(0, 6).map((r) => (
            <button
              key={r.rideId}
              type="button"
              className="between"
              style={{ width: '100%', padding: '9px 0', borderBottom: '1px solid var(--line)', textAlign: 'start' }}
              onClick={() => navigate(paths.ride(r.rideId))}
            >
              <span>
                <Who person={r.rider ?? r.customer} sub={`${place(r.pickup)} → ${place(r.dropoff)}`} />
              </span>
              <StatusBadge status={r.status} />
            </button>
          ))}
          {requests.map((r) => (
            <button
              key={r.rideId}
              type="button"
              className="between"
              style={{ width: '100%', padding: '9px 0', borderBottom: '1px solid var(--line)', textAlign: 'start' }}
              onClick={() => navigate(paths.ride(r.rideId))}
            >
              <span className="who">
                <span className="avatar sm" style={{ background: 'var(--warn)' }}>
                  <Icon name="bolt" />
                </span>
                <span>
                  <b>{r.rideCode}</b>
                  <span>
                    {place(r.pickup)} · {r.customer.name}
                  </span>
                </span>
              </span>
              <span className="badge orange pulse">
                <i />
                {ago(lang, toMs(r.createdAt))}
              </span>
            </button>
          ))}
          {d && !liveRides.length && (
            <div className="small muted" style={{ padding: '9px 0' }}>
              {t('No live rides right now.')}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
