import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { candidatesQuery, dispatchQuery, liveApi, liveKeys } from '@/api/live';
import { ridesKeys } from '@/api/rides';
import type { DispatchCandidate, DispatchRequest } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Avatar } from '@/components/Avatar';
import { Badge, StatusBadge } from '@/components/Badge';
import { Empty } from '@/components/Empty';
import { Kpi } from '@/components/Kpi';
import { ConfirmModal, Modal } from '@/components/Overlay';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { errMsg } from '@/features/riders/shared';
import { useT } from '@/i18n';
import { pkr, place, toMs } from '@/lib/format';
import { RouteMini, TypeBadge } from '@/features/rides/RideBits';

function useRefresh() {
  const qc = useQueryClient();
  return () =>
    Promise.all([qc.invalidateQueries({ queryKey: liveKeys.all }), qc.invalidateQueries({ queryKey: ridesKeys.all })]);
}

function AssignModal({ req, onClose }: { req: DispatchRequest; onClose: () => void }) {
  const t = useT();
  const refresh = useRefresh();
  const candidates = useQuery(candidatesQuery(req.rideId));
  const assign = useMutation({
    mutationFn: (c: DispatchCandidate) => liveApi.assign(req.rideId, c.riderId).then(() => c),
    onSuccess: (c) => {
      toast(t('Offered {id} to {n} for 30 seconds', { n: c.name, id: req.rideCode }), 'checkCircle');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: refresh,
  });
  return (
    <Modal
      title={t('Reserve {id} for a rider', { id: req.rideCode })}
      sub={t('Only this rider gets the request for 30 seconds. Pickup: {p}.', { p: place(req.pickup) })}
      onClose={onClose}
      actions={
        <button type="button" className="btn btn-soft" onClick={onClose}>
          {t('Close')}
        </button>
      }
    >
      <div className="stack" style={{ gap: 8 }}>
        {candidates.isPending ? (
          <div className="empty">{t('Loading…')}</div>
        ) : candidates.isError ? (
          <QueryError error={candidates.error} onRetry={() => void candidates.refetch()} />
        ) : candidates.data.length ? (
          candidates.data.map((c) => (
            <button
              key={c.riderId}
              type="button"
              className="reason"
              disabled={assign.isPending}
              onClick={() => assign.mutate(c)}
            >
              <Avatar person={c} size="sm" />
              <span style={{ flex: 1, textAlign: 'start' }}>
                <b>{c.name}</b>
                <div className="small muted">
                  {c.her ? `${t('RydeE Her')} · ` : ''}
                  {c.declined ? t('Declined this request') : ''}
                </div>
              </span>
              {c.km !== null && <span className="badge">{t('{n} km away', { n: c.km.toFixed(1) })}</span>}
            </button>
          ))
        ) : (
          <div className="empty">{t('No free riders nearby.')}</div>
        )}
      </div>
    </Modal>
  );
}

function Ring({ left, total }: { left: number; total: number }) {
  const c = 2 * Math.PI * 19;
  return (
    <div className="ring">
      <svg viewBox="0 0 46 46" aria-hidden="true">
        <circle cx="23" cy="23" r="19" fill="none" stroke="var(--surface-3)" strokeWidth="5" />
        <circle
          cx="23"
          cy="23"
          r="19"
          fill="none"
          stroke={left < 8 ? 'var(--danger)' : 'var(--warn)'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, left / total))}
        />
      </svg>
      <b>{left}</b>
    </div>
  );
}

export function DispatchPage() {
  const t = useT();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [assign, setAssign] = useState<DispatchRequest | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const board = useQuery(dispatchQuery());

  const cancel = useMutation({
    mutationFn: (id: string) => liveApi.cancel(id),
    onSuccess: () => {
      toast(t('Request cancelled'), 'ban');
      setCancelId(null);
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: refresh,
  });
  const widen = useMutation({
    mutationFn: (r: DispatchRequest) => liveApi.widen(r.rideId),
    onSuccess: (r) => toast(t('{id} sent to more riders', { id: r.rideCode }), 'send'),
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: refresh,
  });

  if (board.isPending) return <PageLoading />;
  if (board.isError) return <QueryError error={board.error} onRetry={() => void board.refetch()} />;

  const { requests, recentlyMissed, timeoutSec } = board.data;
  const left = (r: DispatchRequest) => {
    const end = r.expiresAt ? toMs(r.expiresAt) : toMs(r.createdAt) + timeoutSec * 1000;
    return Math.max(0, Math.round((end - now) / 1000));
  };

  return (
    <>
      <PageHead
        title={t('Ride requests')}
        sub={t(
          'Each request goes to the nearest waiting riders. The first to accept gets the ride. Requests expire after {s} seconds.',
          { s: timeoutSec },
        )}
      />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="bolt" tone="o" label="Open now" value={requests.length} />
        <Kpi
          icon="send"
          label="Riders offered"
          value={requests.reduce((a, r) => a + r.sentTo.filter((s) => !s.declined).length, 0)}
        />
        <Kpi
          icon="user"
          tone="b"
          label="Reserved by staff"
          value={requests.filter((r) => r.reservedFor && toMs(r.reservedFor.until) > now).length}
        />
        <Kpi icon="ban" tone="r" label="Recently missed" value={recentlyMissed.length} delta={t('No rider accepted')} />
      </div>
      <div className="grid g-main" style={{ alignItems: 'start' }}>
        <div className="stack">
          {requests.length ? (
            requests.map((q) => {
              const reserved = q.reservedFor && toMs(q.reservedFor.until) > now ? q.reservedFor : null;
              return (
                <div className="req" key={q.rideId}>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <Ring left={left(q)} total={timeoutSec} />
                    <div style={{ flex: 1 }}>
                      <div className="between">
                        <b>{q.rideCode}</b>
                        <span className="row" style={{ gap: 6 }}>
                          {q.her ? <Badge tone="purple">Her</Badge> : <TypeBadge />}
                          <b className="num">{pkr(q.fare)}</b>
                        </span>
                      </div>
                      <div className="small muted" style={{ margin: '2px 0 8px' }}>
                        {q.customerName}
                      </div>
                      <RouteMini ride={q} />
                    </div>
                  </div>
                  {reserved && (
                    <div className="banner info" style={{ marginTop: 12 }}>
                      <Icon name="user" />
                      <div>{t('Reserved for {n}', { n: reserved.name })}</div>
                    </div>
                  )}
                  <div className="small muted" style={{ marginTop: 12 }}>
                    {t('Sent to')}
                  </div>
                  <div className="sent">
                    {q.sentTo.length ? (
                      q.sentTo.map((c) => (
                        <span className={`s ${c.declined ? 'muted' : ''}`} key={c.riderId}>
                          <Avatar person={c} size="sm" />
                          {c.name.split(' ')[0]}
                          {c.km !== null && ` · ${c.km.toFixed(1)} km`}
                          {c.declined && ` · ${t('Declined')}`}
                        </span>
                      ))
                    ) : (
                      <span className="small muted">{t('Not sent to any rider yet.')}</span>
                    )}
                  </div>
                  <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setAssign(q)}>
                      <Icon name="user" /> {t('Reserve for a rider')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      disabled={widen.isPending}
                      onClick={() => widen.mutate(q)}
                    >
                      <Icon name="send" /> {t('Send to more riders')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => navigate(paths.ride(q.rideId))}
                    >
                      {t('Details')}
                    </button>
                    <button type="button" className="btn btn-ghost-danger btn-sm" onClick={() => setCancelId(q.rideId)}>
                      {t('Cancel request')}
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="card">
              <Empty text="No open requests. Every customer has a rider." icon="checkCircle" />
            </div>
          )}
        </div>
        <div className="stack">
          <div className="card">
            <div className="card-h">
              <h3>{t('How it works')}</h3>
            </div>
            <div className="card-b small">
              <ol style={{ margin: 0, paddingInlineStart: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>{t('Customer books. The request goes to the nearest waiting riders.')}</li>
                <li>{t('If nobody accepts, send it to more riders, or reserve it for one rider for 30 seconds.')}</li>
                <li>
                  {t('If nobody accepts, the request expires after {s} seconds and the customer is told.', {
                    s: timeoutSec,
                  })}
                </li>
              </ol>
            </div>
          </div>
          <div className="card">
            <div className="card-h">
              <h3>{t('Recently missed')}</h3>
            </div>
            <div className="card-b" style={{ paddingTop: 4 }}>
              {recentlyMissed.map((r) => (
                <button
                  key={r.rideId}
                  type="button"
                  className="between"
                  style={{ width: '100%', padding: '8px 0', borderBottom: '1px solid var(--line)', textAlign: 'start' }}
                  onClick={() => navigate(paths.ride(r.rideId))}
                >
                  <span className="small">
                    <b>{r.rideCode}</b> · {place(r.pickup)}
                    <br />
                    <span className="muted">{r.cancelReason ? t(r.cancelReason) : ''}</span>
                  </span>
                  <StatusBadge status={r.status} />
                </button>
              ))}
              {!recentlyMissed.length && <div className="small muted">{t('Nothing found')}</div>}
            </div>
          </div>
        </div>
      </div>
      {assign && <AssignModal req={assign} onClose={() => setAssign(null)} />}
      {cancelId && (
        <ConfirmModal
          title="Cancel this request?"
          sub="The customer is told no rider is available. Nothing is charged."
          ok="Cancel request"
          danger
          busy={cancel.isPending}
          onConfirm={() => cancel.mutate(cancelId)}
          onClose={() => setCancelId(null)}
        />
      )}
    </>
  );
}
