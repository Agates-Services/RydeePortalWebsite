import { useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { riderDocumentsQuery, ridersQuery } from '@/api/riders';
import type { PublicRider, RiderDocument } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Who } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Empty } from '@/components/Empty';
import { PageHead } from '@/components/PageHead';
import { Icon } from '@/design/Icon';
import { ApproveRiderModal } from '@/features/riders/modals';
import { DOC_SHORT, REQUIRED_DOCS } from '@/features/riders/shared';
import { useLang, useT } from '@/i18n';
import { ago, toMs } from '@/lib/format';

const tone = (d?: RiderDocument) => (d?.status === 'approved' ? 'green' : d?.status === 'pending' ? 'orange' : 'red');

export function ApplicationsPage() {
  const t = useT();
  const lang = useLang();
  const navigate = useNavigate();
  const q = useQuery(ridersQuery('pending'));
  const [approving, setApproving] = useState<PublicRider | null>(null);
  const apps = q.data ?? [];
  const docs = useQueries({ queries: apps.map((r) => riderDocumentsQuery(r.userId)) });

  return (
    <>
      <PageHead
        title={t('Rider applications')}
        sub={t('New riders who signed up in the Pilot app. Check their documents, then approve with a PIN.')}
      />
      {q.isPending && <PageLoading />}
      {q.isError && <QueryError error={q.error} onRetry={() => void q.refetch()} />}
      {q.isSuccess &&
        (apps.length ? (
          <div className="grid g3">
            {apps.map((r, i) => {
              const list = docs[i]?.data ?? [];
              const n = REQUIRED_DOCS.filter((k) => list.find((d) => d.type === k)?.status === 'approved').length;
              return (
                <div className="card card-b" key={r.userId}>
                  <div className="between">
                    <Who person={r} sub={r.phone} />
                    {r.her && <Badge tone="purple">Her</Badge>}
                  </div>
                  <div className="small muted" style={{ margin: '10px 0 6px' }}>
                    {t('Applied {a}', { a: ago(lang, toMs(r.joinedAt)) })}
                    {r.address ? ` · ${r.address}` : ''}
                  </div>
                  <div className="between small">
                    <span>{t('Documents checked')}</span>
                    <b>
                      {n} / {REQUIRED_DOCS.length}
                    </b>
                  </div>
                  <div className={`prog ${n < 3 ? 'o' : ''}`} style={{ margin: '6px 0 12px' }}>
                    <i style={{ width: `${(n / REQUIRED_DOCS.length) * 100}%` }} />
                  </div>
                  <div className="chips">
                    {REQUIRED_DOCS.map((k) => (
                      <Badge key={k} tone={tone(list.find((d) => d.type === k))}>
                        {t(DOC_SHORT[k])}
                      </Badge>
                    ))}
                  </div>
                  <div className="row" style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => navigate(`${paths.rider(r.userId)}?tab=docs`)}
                    >
                      <Icon name="eye" /> {t('Check documents')}
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setApproving(r)}>
                      {t('Approve')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card">
            <Empty text="No applications waiting." icon="checkCircle" />
          </div>
        ))}
      {approving && <ApproveRiderModal rider={approving} onClose={() => setApproving(null)} />}
    </>
  );
}
