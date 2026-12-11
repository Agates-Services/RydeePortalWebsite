import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { customerQuery, customersApi, customersKeys } from '@/api/customers';
import { ridesQuery } from '@/api/rides';
import type { Customer, Ride } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Avatar } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { DataTable, type Column } from '@/components/DataTable';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { errMsg } from '@/features/riders/shared';
import { useLang, useT } from '@/i18n';
import { ago, fdate, fday, pkr, place, toMs } from '@/lib/format';
import { CustomerStats } from './CustomerStats';
import { BlockCustomerModal, EditCustomerModal, MessageCustomerModal, ResetPasswordModal } from './modals';

type Dialog = 'block' | 'message' | 'password' | 'edit' | null;

export function CustomerPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const { customerId = '' } = useParams();
  const user = useQuery(customerQuery(customerId));
  const rides = useQuery(ridesQuery({ customerId }));
  const [dialog, setDialog] = useState<Dialog>(null);
  const [liveRideId, setLiveRideId] = useState<string | null>(null);

  if (user.isPending) return <PageLoading />;
  if (user.isError) return <QueryError error={user.error} onRetry={() => void user.refetch()} />;
  const c = user.data;
  const blocked = c.status === 'blocked';
  const close = () => setDialog(null);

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
    { key: 'rd', header: 'Rider', cell: (x) => x.rider?.name ?? '—' },
    { key: 'f', header: 'Fare', align: 'right', cell: (x) => pkr(x.fare.amount) },
    { key: 's', header: 'Status', cell: (x) => <StatusBadge status={x.status} /> },
  ];

  return (
    <>
      <PageHead
        crumb={
          <>
            <Link to={paths.customers}>{t('Customers')}</Link> / {c.name}
          </>
        }
        title={
          <span className="row">
            <Avatar person={c} size="lg" />
            <span>
              {c.name}
              <div className="small muted" style={{ fontWeight: 500 }}>
                {c.userId} · {c.phone} · {t('since {d}', { d: fday(lang, toMs(c.joinedAt)) })}
              </div>
            </span>
          </span>
        }
        actions={
          <>
            {blocked ? (
              <UnblockButton customer={c} />
            ) : (
              <button type="button" className="btn btn-ghost-danger" onClick={() => setDialog('block')}>
                <Icon name="ban" /> {t('Block')}
              </button>
            )}
            <button type="button" className="btn btn-soft" onClick={() => setDialog('password')}>
              <Icon name="lock" /> {t('Reset password')}
            </button>
            <button type="button" className="btn btn-soft" onClick={() => setDialog('message')}>
              <Icon name="send" /> {t('Message')}
            </button>
            <button type="button" className="btn btn-soft" onClick={() => setDialog('edit')}>
              <Icon name="edit" /> {t('Edit')}
            </button>
            <a className="btn btn-soft" href={`tel:${c.phone}`}>
              <Icon name="phone" /> {t('Call')}
            </a>
          </>
        }
      />
      {blocked && (
        <div className="banner red">
          <Icon name="ban" />
          <div>
            <b>{t('Blocked')}</b>
            {c.blockReason && <div className="small">{t(c.blockReason)}</div>}
          </div>
        </div>
      )}
      {blocked && liveRideId && (
        <div className="banner warn">
          <Icon name="alert" />
          <div>
            {t('They still have a ride in progress. Blocking does not cancel it.')}{' '}
            <Link to={paths.ride(liveRideId)}>{t('Open ride')}</Link>
          </div>
        </div>
      )}
      <CustomerStats customerId={c.userId} />
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px', alignItems: 'start' }} id="custGrid">
        <DataTable
          columns={cols}
          rows={rides.data ?? []}
          rowKey={(x) => x.rideId}
          pageSize={8}
          loading={rides.isPending}
          empty="No rides yet"
          onRowClick={(x) => navigate(paths.ride(x.rideId))}
        />
        <div className="stack">
          <div className="card card-b">
            <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>{t('Details')}</h3>
            <dl className="kv-list">
              <dt>{t('Last active')}</dt>
              <dd>{c.lastActiveAt ? ago(lang, toMs(c.lastActiveAt)) : '—'}</dd>
              <dt>{t('Phone number')}</dt>
              <dd>{c.phone}</dd>
              <dt>{t('Email')}</dt>
              <dd>{c.email ?? '—'}</dd>
              <dt>{t('Address')}</dt>
              <dd>{c.address ?? '—'}</dd>
              <dt>{t('Date of birth')}</dt>
              <dd>{c.dob ?? '—'}</dd>
              <dt>{t('Area')}</dt>
              <dd>{c.area ?? '—'}</dd>
              <dt>{t('App language')}</dt>
              <dd>{c.language === 'ur' ? 'اردو' : c.language === 'en' ? 'English' : '—'}</dd>
              <dt>{t('Prefers a female rider')}</dt>
              <dd>{c.preferFemale ? t('Yes') : t('No')}</dd>
            </dl>
          </div>
        </div>
      </div>
      <style>{'@media(max-width:1000px){#custGrid{grid-template-columns:minmax(0,1fr)!important}}'}</style>
      {dialog === 'block' && <BlockCustomerModal customer={c} onBlocked={setLiveRideId} onClose={close} />}
      {dialog === 'message' && <MessageCustomerModal customer={c} onClose={close} />}
      {dialog === 'password' && <ResetPasswordModal customer={c} onClose={close} />}
      {dialog === 'edit' && <EditCustomerModal customer={c} onClose={close} />}
    </>
  );
}

function UnblockButton({ customer }: { customer: Customer }) {
  const t = useT();
  const qc = useQueryClient();
  const unblock = useMutation({
    mutationFn: () => customersApi.unblock(customer.userId),
    onSuccess: () => toast(t('{n} unblocked', { n: customer.name })),
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: customersKeys.all }),
  });
  return (
    <button type="button" className="btn btn-soft" disabled={unblock.isPending} onClick={() => unblock.mutate()}>
      <Icon name="undo" /> {t('Unblock')}
    </button>
  );
}
