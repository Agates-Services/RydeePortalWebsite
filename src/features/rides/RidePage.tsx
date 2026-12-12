import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { rideQuery } from '@/api/rides';
import { isLive, type Ride, type RideStatus } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { useCan } from '@/auth/useCan';
import { paths } from '@/app/paths';
import { Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { MapView, type MapMarker } from '@/components/map/MapView';
import { PageHead } from '@/components/PageHead';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { fdate, pkr, toMs } from '@/lib/format';
import { CancelRideModal } from './CancelRideModal';
import { OpenTicketModal } from './OpenTicketModal';
import { RouteMini, TypeBadge } from './RideBits';

const ORDER: RideStatus[] = ['matching', 'accepted', 'arrived', 'in_progress', 'completed'];

type Step = { label: string; sub?: ReactNode; cls?: string };

function timeline(ride: Ride, t: ReturnType<typeof useT>, lang: ReturnType<typeof useLang>): Step[] {
  const idx = ORDER.indexOf(ride.status);
  const cancelled = ride.status === 'cancelled';
  const reached = (s: RideStatus) => !cancelled && idx >= ORDER.indexOf(s);
  const steps: Step[] = [
    {
      label: 'Requested',
      sub: `${fdate(lang, toMs(ride.createdAt))}${ride.candidates?.length ? ' · ' + t('{n} riders accepted', { n: ride.candidates.length }) : ''}`,
    },
  ];
  const accepted = !!ride.rider;
  steps.push({
    label: 'Accepted',
    sub: [ride.rider?.name, ride.acceptedAt && fdate(lang, toMs(ride.acceptedAt))].filter(Boolean).join(' · '),
    cls: accepted ? '' : 'wait',
  });
  if (cancelled) {
    const by = ride.cancelledBy;
    steps.push({
      label: by === 'customer' ? 'Cancelled by customer' : by === 'rider' ? 'Cancelled by rider' : 'Cancelled by RydeE',
      sub: ride.cancelReason
        ? `${t(ride.cancelReason)} · ${fdate(lang, toMs(ride.updatedAt))}`
        : fdate(lang, toMs(ride.updatedAt)),
      cls: 'bad',
    });
    return steps;
  }
  steps.push({
    label: 'Arrived at pickup',
    sub: ride.arrivedAt ? fdate(lang, toMs(ride.arrivedAt)) : '',
    cls: ride.status === 'arrived' ? 'now' : reached('arrived') ? '' : 'wait',
  });
  steps.push({
    label: 'Trip started',
    sub: ride.startedAt ? fdate(lang, toMs(ride.startedAt)) : '',
    cls: ride.status === 'in_progress' ? 'now' : reached('in_progress') ? '' : 'wait',
  });
  steps.push({
    label: 'Completed',
    sub: ride.completedAt
      ? `${fdate(lang, toMs(ride.completedAt))} · ${t('{km} km · {m} min', { km: ride.distanceKm, m: ride.etaMinutes })}`
      : '',
    cls: ride.status === 'completed' ? '' : 'wait',
  });
  return steps;
}

export function RidePage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const can = useCan();
  const { rideId = '' } = useParams();
  const [modal, setModal] = useState<'cancel' | 'ticket' | null>(null);
  const ride = useQuery(rideQuery(rideId));

  if (ride.isPending) return <PageLoading />;
  if (ride.isError) return <QueryError error={ride.error} onRetry={() => void ride.refetch()} />;

  const r = ride.data;
  const live = isLive(r.status);
  const markers: MapMarker[] = [
    { id: 'p', kind: 'pickup', lat: r.pickup.lat, lng: r.pickup.lng, title: t('Pickup') },
    { id: 'd', kind: 'drop', lat: r.dropoff.lat, lng: r.dropoff.lng, title: t('Drop-off') },
  ];
  if (live && r.riderLocation && r.rider)
    markers.push({
      id: 'rider',
      kind: r.status === 'in_progress' ? 'trip' : 'pick',
      lat: r.riderLocation.lat,
      lng: r.riderLocation.lng,
      title: r.rider.name,
    });
  const steps = timeline(r, t, lang);
  const pay = r.payment;

  return (
    <>
      <PageHead
        title={
          <>
            {r.rideCode} <StatusBadge status={r.status} />
          </>
        }
        sub={
          <>
            {fdate(lang, toMs(r.createdAt))} · <TypeBadge />
          </>
        }
        crumb={
          <>
            <Link to={paths.rides}>{t('Rides')}</Link> / {r.rideCode}
          </>
        }
        actions={
          <>
            {live && (
              <button
                type="button"
                className="btn btn-ghost-danger"
                disabled={r.status === 'in_progress'}
                title={r.status === 'in_progress' ? t('A trip in progress cannot be cancelled.') : undefined}
                onClick={() => setModal('cancel')}
              >
                {t('Cancel ride')}
              </button>
            )}
            {can('support') && (
              <button type="button" className="btn btn-soft" onClick={() => setModal('ticket')}>
                <Icon name="ticket" /> {t('Open ticket')}
              </button>
            )}
          </>
        }
      />
      <div
        className="grid"
        style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr) 300px', alignItems: 'start' }}
        id="rideGrid"
      >
        <div className="stack">
          <div className="card">
            <div className="card-h">
              <h3>{t('Route')}</h3>
              <span className="sub">
                {r.distanceKm} km · {r.etaMinutes} {t('min')}
              </span>
            </div>
            <div className="card-b">
              <RouteMini ride={r} />
              <div style={{ marginTop: 12 }}>
                <MapView
                  markers={markers}
                  routes={[{ id: 'route', from: r.pickup, to: r.dropoff }]}
                  className="wide"
                  style={{ height: 420 }}
                />
              </div>
            </div>
          </div>
        </div>
        <div className="stack">
          <div className="card">
            <div className="card-h">
              <h3>{t('What happened')}</h3>
            </div>
            <div className="card-b">
              <ul className="tl">
                {steps.map((s) => (
                  <li key={s.label} className={s.cls}>
                    <i />
                    <b>{t(s.label)}</b>
                    <span>{s.sub}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {r.rating != null && (
            <div className="card">
              <div className="card-h">
                <h3>{t('Ratings')}</h3>
              </div>
              <div className="card-b">
                <div className="between">
                  <span className="muted small">{t('Customer rated rider')}</span>
                  <b>
                    {'★'.repeat(r.rating)}
                    <span className="muted">{'★'.repeat(5 - r.rating)}</span>
                  </b>
                </div>
              </div>
            </div>
          )}
          {!!r.riderCancels?.length && (
            <div className="card">
              <div className="card-h">
                <h3>{t('Rider cancels')}</h3>
              </div>
              <div className="card-b stack" style={{ gap: 8 }}>
                {r.riderCancels.map((c) => (
                  <div key={`${c.riderId}-${c.at}`} className="small">
                    <b>{c.name}</b> · {fdate(lang, toMs(c.at))}
                    {c.reason && <div className="muted">{c.reason}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="stack">
          <div className="card card-b">
            <div className="small muted" style={{ marginBottom: 6 }}>
              {t('Customer')}
            </div>
            <button
              type="button"
              style={{ textAlign: 'start' }}
              onClick={() => navigate(paths.customer(r.customer.userId))}
            >
              <Who person={r.customer} sub={r.customer.phone} />
            </button>
            <div className="hr" />
            <div className="small muted" style={{ marginBottom: 6 }}>
              {t('Rider')}
            </div>
            {r.rider ? (
              <button
                type="button"
                style={{ textAlign: 'start' }}
                onClick={() => navigate(paths.rider(r.rider!.riderId))}
              >
                <Who
                  person={r.rider}
                  sub={`${r.rider.rating ? `★ ${r.rider.rating} · ` : ''}${r.rider.plate ?? r.rider.phone}`}
                />
              </button>
            ) : (
              <span className="muted small">{t('Not assigned')}</span>
            )}
            <div className="row" style={{ marginTop: 12 }}>
              {r.customer.phone && (
                <a className="btn btn-soft btn-sm" href={`tel:${r.customer.phone}`}>
                  <Icon name="phone" /> {t('Customer')}
                </a>
              )}
              {r.rider?.phone && (
                <a className="btn btn-soft btn-sm" href={`tel:${r.rider.phone}`}>
                  <Icon name="phone" /> {t('Rider')}
                </a>
              )}
            </div>
          </div>
          <div className="card card-b">
            <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>{t('Fare')}</h3>
            <div className="bill">
              <span>{t('Ride fare')}</span>
              <span>{pkr(r.fare.amount)}</span>
            </div>
            {pay && pay.walletApplied > 0 && (
              <div className="bill" style={{ color: 'var(--brand-600)' }}>
                <span>{t('Paid from wallet')}</span>
                <span>−{pkr(pay.walletApplied)}</span>
              </div>
            )}
            {pay?.platformFee != null && pay.riderNet != null && (
              <>
                <div className="bill small">
                  <span className="muted">
                    {t('RydeE fee')} ({pay.commissionPct ?? 0}%)
                  </span>
                  <span>{pkr(pay.platformFee)}</span>
                </div>
                <div className="bill small">
                  <span className="muted">{t('Rider earns')}</span>
                  <span>{pkr(pay.riderNet)}</span>
                </div>
              </>
            )}
            <div className="bill total">
              <span>{t(live ? 'Customer will pay' : 'Customer paid')}</span>
              <span>{pkr(r.status === 'cancelled' ? 0 : (pay?.cashDue ?? r.fare.amount))}</span>
            </div>
            {r.refunds && (
              <div className="bill small" style={{ color: 'var(--brand-600)' }}>
                <span>{t('Refunded to wallet')}</span>
                <span>{pkr(r.refunds.total)}</span>
              </div>
            )}
            {r.walletCredit && (
              <div className="bill small">
                <span className="muted">{t('Cashback credited')}</span>
                <span>{pkr(r.walletCredit.amount)}</span>
              </div>
            )}
            <div className="bill small">
              <span className="muted">{t('Paid with')}</span>
              <span>{t((pay?.walletApplied ?? 0) > 0 ? 'Wallet' : 'Cash')}</span>
            </div>
          </div>
        </div>
      </div>
      <style>{'@media(max-width:1180px){#rideGrid{grid-template-columns:minmax(0,1fr)!important}}'}</style>
      {modal === 'cancel' && <CancelRideModal rideId={r.rideId} rideCode={r.rideCode} onClose={() => setModal(null)} />}
      {modal === 'ticket' && <OpenTicketModal ride={r} onClose={() => setModal(null)} />}
    </>
  );
}
