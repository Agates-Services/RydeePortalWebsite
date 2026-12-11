import { useQuery } from '@tanstack/react-query';
import { auditQuery } from '@/api/audit';
import type { AuditEntry } from '@/api/types';
import { QueryError } from '@/app/Fallbacks';
import { DataTable, type Column } from '@/components/DataTable';
import { PageHead } from '@/components/PageHead';
import { useLang, useT } from '@/i18n';
import { fdate } from '@/lib/format';
import { actionLabel, auditSummary } from './actions';

export function AuditPage() {
  const t = useT();
  const lang = useLang();
  const audit = useQuery(auditQuery());

  const columns: Column<AuditEntry>[] = [
    {
      key: 'at',
      header: 'When',
      cell: (a) => <span className="small">{fdate(lang, Date.parse(a.at))}</span>,
      sortValue: (a) => a.at,
    },
    {
      key: 'who',
      header: 'Who',
      cell: (a) => (
        <>
          {a.actorName}
          {a.actorRole && <div className="small muted">{t(a.actorRole)}</div>}
        </>
      ),
      sortValue: (a) => a.actorName,
    },
    {
      key: 'action',
      header: 'Action',
      cell: (a) => <b>{t(actionLabel(a.action, a.label))}</b>,
      sortValue: (a) => a.action,
    },
    { key: 'details', header: 'Details', cell: (a) => <span className="small muted">{auditSummary(a)}</span> },
  ];

  return (
    <>
      <PageHead title={t('Activity log')} sub={t('Staff changes from the last 30 days, newest first.')} />
      {audit.isError && <QueryError error={audit.error} onRetry={() => void audit.refetch()} />}
      <DataTable
        columns={columns}
        rows={audit.data ?? []}
        rowKey={(a) => a.auditId}
        pageSize={15}
        loading={audit.isPending}
      />
    </>
  );
}
