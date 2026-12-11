import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  DOC_FILE_TYPES,
  DOC_MAX_BYTES,
  riderDocumentsQuery,
  riderFeedbackQuery,
  riderQuery,
  ridersApi,
  ridersKeys,
} from '@/api/riders';
import { ridesQuery } from '@/api/rides';
import type { DocumentType, PublicRider, Ride } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Avatar } from '@/components/Avatar';
import { Badge, StatusBadge } from '@/components/Badge';
import { DataTable, type Column } from '@/components/DataTable';
import { Empty } from '@/components/Empty';
import { Kpi } from '@/components/Kpi';
import { PageHead } from '@/components/PageHead';
import { Tabs } from '@/components/Tabs';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { ago, fdate, fday, nf, pkr, place, toMs } from '@/lib/format';
import { ApproveRiderModal, BlockRiderModal, DocRejectModal, MessageRiderModal, ResetPinModal } from './modals';
import { RiderProfile } from './RiderProfile';
import { DOC_LABEL, REQUIRED_DOCS, errMsg } from './shared';

type Tab = 'overview' | 'profile' | 'rides' | 'docs' | 'reviews';
type Modal = 'approve' | 'block' | 'pin' | 'message' | null;

function Documents({ rider }: { rider: PublicRider }) {
  const t = useT();
  const qc = useQueryClient();
  const q = useQuery(riderDocumentsQuery(rider.userId));
  const [rejecting, setRejecting] = useState<DocumentType | null>(null);
  const review = useMutation({
    mutationFn: (type: DocumentType) => ridersApi.approveDocument(rider.userId, type),
    onSuccess: () => toast(t('Document approved')),
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });
  const upload = useMutation({
    mutationFn: ({ type, file }: { type: DocumentType; file: File }) =>
      ridersApi.uploadDocument(rider.userId, type, file),
    onSuccess: () => toast(t('Document uploaded')),
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });
  const pickFile = (type: DocumentType, input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!DOC_FILE_TYPES.includes(file.type) || file.size > DOC_MAX_BYTES) {
      toast(t('Use a JPEG, PNG, WebP or PDF file up to 10 MB.'), 'alert');
      return;
    }
    upload.mutate({ type, file });
  };

  if (q.isPending) return <PageLoading />;
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} />;

  return (
    <>
      <div className="docs">
        {REQUIRED_DOCS.map((type) => {
          const doc = q.data.find((d) => d.type === type);
          const uploading = upload.isPending && upload.variables.type === type;
          const replace = doc && doc.status !== 'rejected';
          return (
            <div className="doc" key={type}>
              <div className="img">
                <Icon name="fileCheck" />
              </div>
              <b>{t(DOC_LABEL[type])}</b>
              {doc?.status === 'rejected' && doc.reason && <div className="small muted">{doc.reason}</div>}
              <div className="between" style={{ marginTop: 6 }}>
                <StatusBadge status={doc?.status ?? 'missing'} />
                <span className="row" style={{ gap: 4 }}>
                  <label
                    className={`btn btn-sm btn-soft${upload.isPending ? ' disabled' : ''}`}
                    aria-label={t(uploading ? 'Uploading…' : replace ? 'Replace' : 'Upload')}
                    title={t(replace ? 'Replace' : 'Upload')}
                  >
                    <Icon name={replace ? 'refresh' : 'plus'} />
                    {!replace && <span>{t(uploading ? 'Uploading…' : 'Upload')}</span>}
                    <input
                      type="file"
                      hidden
                      accept={DOC_FILE_TYPES.join(',')}
                      disabled={upload.isPending}
                      onChange={(e) => pickFile(type, e.currentTarget)}
                    />
                  </label>
                  {doc?.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-soft"
                        aria-label={t('Approve')}
                        disabled={review.isPending}
                        onClick={() => review.mutate(type)}
                      >
                        <Icon name="check" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost-danger"
                        aria-label={t('Reject')}
                        onClick={() => setRejecting(type)}
                      >
                        <Icon name="close" />
                      </button>
                    </>
                  )}
                  {doc?.downloadUrl && (
                    <a
                      className="btn btn-sm btn-soft"
                      aria-label={t('Open')}
                      href={doc.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Icon name="eye" />
                    </a>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {rejecting && <DocRejectModal riderId={rider.userId} type={rejecting} onClose={() => setRejecting(null)} />}
    </>
  );
}

const pct = (n: number | null | undefined) => (typeof n === 'number' ? `${n}%` : '—');

function Overview({ rider }: { rider: PublicRider }) {
  const t = useT();
  const lang = useLang();
  return (
    <>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="starF" tone="o" label="Rating" value={rider.rating ? `★ ${rider.rating.toFixed(1)}` : '—'} />
        <Kpi icon="history" label="Rides" value={nf(rider.rides ?? 0)} />
        <Kpi icon="checkCircle" tone="b" label="Accept rate" value={pct(rider.acceptPct)} />
        <Kpi icon="ban" tone="r" label="Cancel rate" value={pct(rider.cancelPct)} />
      </div>
      <div className="card">
        <div className="card-h">
          <h3>{t('Details')}</h3>
        </div>
        <div className="card-b">
          <dl className="kv-list">
            <dt>{t('Phone number')}</dt>
            <dd>{rider.phone}</dd>
            <dt>{t('Email')}</dt>
            <dd>{rider.email ?? '—'}</dd>
            <dt>{t('CNIC')}</dt>
            <dd>{rider.cnic ?? '—'}</dd>
            <dt>{t('Driving licence number')}</dt>
            <dd>{rider.license ?? '—'}</dd>
            <dt>{t('Address')}</dt>
            <dd>{rider.address ?? '—'}</dd>
            <dt>{t('Joined')}</dt>
            <dd>{rider.joinedAt ? fday(lang, toMs(rider.joinedAt)) : '—'}</dd>
          </dl>
        </div>
      </div>
    </>
  );
}

function RiderRides({ riderId }: { riderId: string }) {
  const lang = useLang();
  const navigate = useNavigate();
  const q = useQuery(ridesQuery({ riderId }));
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} />;
  const cols: Column<Ride>[] = [
    {
      key: 'id',
      header: 'Ride',
      cell: (x) => (
        <>
          <b>{x.rideCode}</b>
          <div className="small muted">{fdate(lang, toMs(x.createdAt))}</div>
        </>
      ),
    },
    { key: 'r', header: 'Route', cell: (x) => `${place(x.pickup)} → ${place(x.dropoff)}` },
    { key: 'f', header: 'Fare', align: 'right', cell: (x) => pkr(x.fare.amount) },
    { key: 's', header: 'Status', cell: (x) => <StatusBadge status={x.status} /> },
  ];
  return (
    <DataTable
      columns={cols}
      rows={q.data ?? []}
      rowKey={(x) => x.rideId}
      pageSize={8}
      loading={q.isPending}
      empty="No rides yet"
      onRowClick={(x) => navigate(paths.ride(x.rideId))}
    />
  );
}

function Reviews({ riderId }: { riderId: string }) {
  const t = useT();
  const lang = useLang();
  const q = useQuery(riderFeedbackQuery(riderId));
  if (q.isPending) return <PageLoading />;
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div className="card card-b">
      {q.data.length ? (
        q.data.slice(0, 20).map((f) => (
          <div key={`${f.rideId}${f.createdAt}`} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <div className="between">
              <b>
                {'★'.repeat(f.rating)}
                <span className="muted">{'★'.repeat(5 - f.rating)}</span>
              </b>
              <span className="small muted">{fdate(lang, toMs(f.createdAt))}</span>
            </div>
            <div className="small" style={{ marginTop: 4 }}>
              {f.comment ?? <span className="muted">{t('No comment')}</span>}
              {f.customerName && <span className="muted"> · {f.customerName}</span>}
            </div>
          </div>
        ))
      ) : (
        <Empty text="No ratings yet" />
      )}
    </div>
  );
}

export function RiderPage() {
  const t = useT();
  const lang = useLang();
  const { riderId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const q = useQuery(riderQuery(riderId));
  const [modal, setModal] = useState<Modal>(null);
  const tab = (params.get('tab') as Tab | null) ?? 'overview';

  const unblock = useMutation({
    mutationFn: async (r: PublicRider) => {
      await ridersApi.unblock(r.userId);
      return r;
    },
    onSuccess: (r) => toast(t('{n} unblocked', { n: r.name })),
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });

  if (q.isPending) return <PageLoading />;
  if (q.isError) return <QueryError error={q.error} onRetry={() => void q.refetch()} />;
  const r = q.data;
  const st = r.activationStatus;
  const close = () => setModal(null);

  return (
    <>
      <PageHead
        crumb={
          <>
            <Link to={paths.riders}>{t('Riders')}</Link> / {r.name}
          </>
        }
        title={
          <span className="row">
            <Avatar person={r} size="lg" online={r.online} />
            <span>
              {r.name} {r.her && <Badge tone="purple">RydeE Her</Badge>}
              <div className="small muted" style={{ fontWeight: 500 }}>
                {r.userId} · {r.phone}
              </div>
            </span>
          </span>
        }
        actions={
          <>
            {st === 'pending' && (
              <button type="button" className="btn btn-primary" onClick={() => setModal('approve')}>
                <Icon name="checkCircle" /> {t('Approve rider')}
              </button>
            )}
            {st === 'active' && (
              <button type="button" className="btn btn-ghost-danger" onClick={() => setModal('block')}>
                <Icon name="ban" /> {t('Block')}
              </button>
            )}
            {st === 'blocked' && (
              <button
                type="button"
                className="btn btn-soft"
                disabled={unblock.isPending}
                onClick={() => unblock.mutate(r)}
              >
                <Icon name="undo" /> {t('Unblock')}
              </button>
            )}
            {st === 'active' && (
              <button type="button" className="btn btn-soft" onClick={() => setModal('pin')}>
                <Icon name="key" /> {t('Reset PIN')}
              </button>
            )}
            <a className="btn btn-soft" href={`tel:${r.phone}`}>
              <Icon name="phone" /> {t('Call')}
            </a>
            <button type="button" className="btn btn-soft" onClick={() => setModal('message')}>
              <Icon name="chat" /> {t('Message')}
            </button>
          </>
        }
      />
      {st === 'blocked' && (
        <div className="banner red">
          <Icon name="ban" />
          <div>
            {t('Blocked')}
            {r.blockReason && ` · ${t(r.blockReason)}`}
          </div>
        </div>
      )}
      {st === 'pending' && (
        <div className="banner warn">
          <Icon name="fileCheck" />
          <div>{t('Applied {a}. Check the documents, then approve.', { a: ago(lang, toMs(r.joinedAt)) })}</div>
        </div>
      )}
      <Tabs<Tab>
        items={[
          { key: 'overview', label: 'Overview' },
          { key: 'profile', label: 'Profile' },
          { key: 'rides', label: 'Rides' },
          { key: 'docs', label: 'Documents' },
          { key: 'reviews', label: 'Ratings' },
        ]}
        value={tab}
        onChange={(k) => setParams(k === 'overview' ? {} : { tab: k }, { replace: true })}
      />
      {tab === 'overview' && <Overview rider={r} />}
      {tab === 'profile' && <RiderProfile rider={r} />}
      {tab === 'rides' && <RiderRides riderId={r.userId} />}
      {tab === 'docs' && <Documents rider={r} />}
      {tab === 'reviews' && <Reviews riderId={r.userId} />}
      {modal === 'approve' && <ApproveRiderModal rider={r} onClose={close} />}
      {modal === 'block' && <BlockRiderModal rider={r} onClose={close} />}
      {modal === 'pin' && <ResetPinModal rider={r} onClose={close} />}
      {modal === 'message' && <MessageRiderModal rider={r} onClose={close} />}
    </>
  );
}
