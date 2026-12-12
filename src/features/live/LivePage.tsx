import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { LIVE_POLL_MS, liveMapQuery } from '@/api/live';
import type { DispatchRequest, LiveRider, Ride } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { useCan } from '@/auth/useCan';
import { Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { MapView, type MapMarker, type MapRoute } from '@/components/map/MapView';
import { PageHead } from '@/components/PageHead';
import { Chips } from '@/components/Tabs';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { nf, pkr, place } from '@/lib/format';
import { RouteMini } from '@/features/rides/RideBits';

type Filter = 'all' | 'rides' | 'riders' | 'requests';

const KIND = { accepted: 'pick', arrived: 'arr', in_progress: 'trip' } as const;

export function LivePage() {
  const t = useT();
  const navigate = useNavigate();
  const can = useCan();
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const live = useQuery(liveMapQuery());

  if (live.isPending) return <PageLoading />;
  if (live.isError) return <QueryError error={live.error} onRetry={() => void live.refetch()} />;

  const { riders, requests, truncated } = live.data;
  const moving = live.data.rides.filter((r) => r.status !== 'matching');
  const waiting = riders.filter((l) => l.state === 'waiting');
  const riderOf = (id?: string) => riders.find((x) => x.riderId === id);
  const locOf = (r: Ride) => {
    const l = riderOf(r.rider?.riderId);
    return l ? { lat: l.lat, lng: l.lng } : null;
  };

  const show = (k: Filter) => filter === 'all' || filter === k;
  const markers: MapMarker[] = [];
  if (show('riders'))
    waiting.forEach((l: LiveRider) =>
      markers.push({
        id: `r:${l.riderId}`,
        kind: 'idle',
        lat: l.lat,
        lng: l.lng,
        title: l.name,
        selected: sel === `r:${l.riderId}`,
        onClick: () => setSel(`r:${l.riderId}`),
      }),
    );
  if (show('rides'))
    moving.forEach((x) => {
      const p = locOf(x);
      if (p)
        markers.push({
          id: `x:${x.rideId}`,
          kind: KIND[x.status as keyof typeof KIND],
          lat: p.lat,
          lng: p.lng,
          title: x.rider?.name,
          selected: sel === `x:${x.rideId}`,
          onClick: () => setSel(`x:${x.rideId}`),
        });
    });
  if (show('requests'))
    requests.forEach((q) =>
      markers.push({
        id: `q:${q.rideId}`,
        kind: 'req',
        icon: 'user',
        lat: q.pickup.lat,
        lng: q.pickup.lng,
        title: q.rideCode,
        selected: sel === `q:${q.rideId}`,
        onClick: () => setSel(`q:${q.rideId}`),
      }),
    );

  const routes: MapRoute[] = [];
  let side: React.ReactNode = null;
  const selRide = sel?.startsWith('x:') ? moving.find((r) => r.rideId === sel.slice(2)) : undefined;
  const selReq: DispatchRequest | undefined = sel?.startsWith('q:')
    ? requests.find((r) => r.rideId === sel.slice(2))
    : undefined;
  if (selReq) {
    routes.push({ id: 'sel', from: selReq.pickup, to: selReq.dropoff });
    markers.push(
      { id: 'sp', kind: 'pickup', lat: selReq.pickup.lat, lng: selReq.pickup.lng },
      { id: 'sd', kind: 'drop', lat: selReq.dropoff.lat, lng: selReq.dropoff.lng },
    );
    selReq.sentTo.forEach((c) => {
      const l = riderOf(c.riderId);
      if (l && !c.declined) routes.push({ id: `c:${c.riderId}`, from: l, to: selReq.pickup, color: 'var(--warn)' });
    });
    side = (
      <div className="card card-b" style={{ marginBottom: 12 }}>
        <div className="between">
          <b>{selReq.rideCode}</b>
          <StatusBadge status="matching" />
        </div>
        <p className="small muted">
          {selReq.reservedFor
            ? t('Reserved for {n}', { n: selReq.reservedFor.name })
            : t('Sent to {n} riders', { n: selReq.sentTo.length })}
        </p>
        <RouteMini ride={selReq} />
        <div className="hr" />
        <dl className="kv-list">
          <dt>{t('Customer')}</dt>
          <dd>{selReq.customerName}</dd>
          <dt>{t('Fare')}</dt>
          <dd>{pkr(selReq.fare)}</dd>
        </dl>
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => navigate(paths.ride(selReq.rideId))}>
            {t('Details')}
          </button>
          {can('dispatch') && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(paths.dispatch)}>
              {t('Ride requests')}
            </button>
          )}
        </div>
      </div>
    );
  } else if (selRide) {
    routes.push({ id: 'sel', from: selRide.pickup, to: selRide.dropoff });
    markers.push(
      { id: 'sp', kind: 'pickup', lat: selRide.pickup.lat, lng: selRide.pickup.lng },
      { id: 'sd', kind: 'drop', lat: selRide.dropoff.lat, lng: selRide.dropoff.lng },
    );
    side = (
      <div className="card card-b" style={{ marginBottom: 12 }}>
        <div className="between">
          <b>{selRide.rideCode}</b>
          <StatusBadge status={selRide.status} />
        </div>
        {selRide.rider && (
          <div style={{ margin: '10px 0' }}>
            <Who person={selRide.rider} online />
          </div>
        )}
        <RouteMini ride={selRide} />
        <div className="hr" />
        <dl className="kv-list">
          <dt>{t('Customer')}</dt>
          <dd>{selRide.customer.name}</dd>
          <dt>{t('Fare')}</dt>
          <dd>{pkr(selRide.fare.amount)}</dd>
        </dl>
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => navigate(paths.ride(selRide.rideId))}>
            {t('Details')}
          </button>
          {selRide.rider && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => navigate(paths.rider(selRide.rider!.riderId))}
            >
              {t('Rider')}
            </button>
          )}
        </div>
      </div>
    );
  } else if (sel?.startsWith('r:')) {
    const l = riderOf(sel.slice(2));
    if (l)
      side = (
        <div className="card card-b" style={{ marginBottom: 12 }}>
          <Who person={l} sub={t('Waiting for rides')} online />
          <div className="hr" />
          <div className="row">
            <button type="button" className="btn btn-soft btn-sm" onClick={() => navigate(paths.rider(l.riderId))}>
              {t('Profile')}
            </button>
          </div>
        </div>
      );
  }

  const legend = (
    <div className="map-legend">
      <span>
        <i style={{ background: 'var(--surface)', border: '2px solid var(--brand)' }} />
        {t('Waiting')}
      </span>
      <span>
        <i style={{ background: 'var(--info)' }} />
        {t('To pickup')}
      </span>
      <span>
        <i style={{ background: 'var(--accent)' }} />
        {t('Arrived')}
      </span>
      <span>
        <i style={{ background: 'var(--brand)' }} />
        {t('On trip')}
      </span>
      <span>
        <i style={{ background: 'var(--warn)', borderRadius: 3 }} />
        {t('Request')}
      </span>
    </div>
  );

  const items: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: waiting.length + moving.length + requests.length },
    { key: 'rides', label: 'Live rides', count: moving.length },
    { key: 'riders', label: 'Riders waiting', count: waiting.length },
    { key: 'requests', label: 'Requests', count: requests.length },
  ];

  return (
    <>
      <PageHead
        title={t('Live map')}
        sub={t('Every online rider, live ride and open request. Updates every few seconds.')}
        actions={
          can('dispatch') && (
            <Link className="btn btn-soft" to={paths.dispatch}>
              <Icon name="bolt" /> {t('Ride requests')}
            </Link>
          )
        }
      />
      <Chips items={items} value={filter} onChange={setFilter} style={{ marginBottom: 14 }} />
      {truncated && (
        <div className="banner warn">
          <Icon name="info" />
          <div>{t('Showing part of the map. More riders appear on the next update.')}</div>
        </div>
      )}
      <div
        className="grid"
        style={{ gridTemplateColumns: 'minmax(280px,400px) minmax(0,1fr)', alignItems: 'start' }}
        id="liveGrid"
      >
        <div>
          <MapView
            markers={markers}
            routes={routes}
            legend={legend}
            glideMs={LIVE_POLL_MS}
            style={{ maxHeight: 'calc(100vh - 220px)' }}
          />
        </div>
        <div>
          {side ?? (
            <div className="card card-b small muted" style={{ marginBottom: 12 }}>
              <Icon name="info" /> {t('Tap a rider, ride or request on the map to see details.')}
            </div>
          )}
          <div className="card">
            <div className="card-h">
              <h3>{t('Live rides')}</h3>
              <span className="sub">{nf(moving.length + requests.length)}</span>
            </div>
            <div className="card-b" style={{ paddingTop: 4, maxHeight: 420, overflow: 'auto' }}>
              {requests.map((x) => (
                <button
                  key={x.rideId}
                  type="button"
                  className="between"
                  style={{ width: '100%', padding: '9px 0', borderBottom: '1px solid var(--line)', textAlign: 'start' }}
                  onClick={() => setSel(`q:${x.rideId}`)}
                >
                  <span>
                    <Who person={{ name: x.customerName }} sub={`${x.rideCode} · ${place(x.pickup)}`} />
                  </span>
                  <StatusBadge status="matching" />
                </button>
              ))}
              {moving.map((x) => (
                <button
                  key={x.rideId}
                  type="button"
                  className="between"
                  style={{ width: '100%', padding: '9px 0', borderBottom: '1px solid var(--line)', textAlign: 'start' }}
                  onClick={() => setSel(`x:${x.rideId}`)}
                >
                  <span>
                    <Who person={x.rider ?? x.customer} sub={`${x.rideCode} · ${place(x.pickup)}`} />
                  </span>
                  <StatusBadge status={x.status} />
                </button>
              ))}
              {!moving.length && !requests.length && (
                <div className="small muted" style={{ padding: '9px 0' }}>
                  {t('No live rides right now.')}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <style>{'@media(max-width:1000px){#liveGrid{grid-template-columns:minmax(0,1fr)!important}}'}</style>
    </>
  );
}
