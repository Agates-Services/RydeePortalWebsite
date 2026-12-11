import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { supportChatsQuery } from '@/api/demo';
import { ticketsApi, ticketsKeys, ticketsQuery } from '@/api/tickets';
import type { Ticket } from '@/api/types';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { useCan } from '@/auth/useCan';
import { Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { Chips } from '@/components/Tabs';
import { type Column, DataTable } from '@/components/DataTable';
import { Kpi } from '@/components/Kpi';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { ago } from '@/lib/format';
import { NewTicketModal } from './NewTicketModal';
import { TicketDrawer } from './TicketDrawer';
import { TOPIC } from './topics';

type StFilter = 'open' | 'pending' | 'resolved' | 'all';
type FromFilter = 'all' | 'customer' | 'rider';
const PRIORITY = { high: 0, medium: 1, low: 2 };

export function SupportPage() {
  const t = useT();
  const lang = useLang();
  const can = useCan();
  const qc = useQueryClient();
  const tickets = useQuery(ticketsQuery());
  const chats = useQuery({ ...supportChatsQuery(), enabled: can('chat') });
  const [st, setSt] = useState<StFilter>('open');
  const [from, setFrom] = useState<FromFilter>('all');
  const [params, setParams] = useSearchParams();
  const openId = params.get('ticket');
  const setOpenId = (id: string | null) =>
    setParams(
      (p) => {
        if (id) p.set('ticket', id);
        else p.delete('ticket');
        return p;
      },
      { replace: true },
    );
  const [creating, setCreating] = useState(false);

  const all = tickets.data ?? [];
  const rows = all.filter((x) => (st === 'all' || x.status === st) && (from === 'all' || x.from === from));
  const unread = (chats.data ?? []).reduce((a, c) => a + c.unread, 0);

  const create = useMutation({
    mutationFn: ticketsApi.create,
    onSuccess: (ticket) => {
      void qc.invalidateQueries({ queryKey: ticketsKeys.all });
      setCreating(false);
      setOpenId(ticket.ticketId);
      toast(t('Ticket {id} opened', { id: ticket.code }), 'ticket');
    },
    onError: (e) => toast(e.message, 'alert'),
  });

  const columns: Column<Ticket>[] = [
    {
      key: 'code',
      header: 'Ticket',
      sortValue: (x) => x.createdAt,
      cell: (x) => (
        <>
          <b>{x.code}</b>
          <div className="small muted">{ago(lang, Date.parse(x.createdAt))}</div>
        </>
      ),
    },
    {
      key: 'from',
      header: 'From',
      sortValue: (x) => x.name,
      cell: (x) => <Who person={x} sub={t(x.from === 'rider' ? 'Rider' : 'Customer')} />,
    },
    {
      key: 'topic',
      header: 'Topic',
      sortValue: (x) => x.category,
      cell: (x) => (
        <>
          <b className="small">{t(x.subject)}</b>
          <div className="small muted">
            {t(TOPIC[x.category])}
            {x.rideCode ? ` · ${x.rideCode}` : ''}
          </div>
        </>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      sortValue: (x) => PRIORITY[x.priority],
      cell: (x) => <StatusBadge status={x.priority} />,
    },
    {
      key: 'agent',
      header: 'Agent',
      sortValue: (x) => x.agentName ?? '',
      cell: (x) =>
        x.agentName ? (
          <span className="small">{x.agentName}</span>
        ) : (
          <span className="small muted">{t('Unassigned')}</span>
        ),
    },
    { key: 'status', header: 'Status', sortValue: (x) => x.status, cell: (x) => <StatusBadge status={x.status} /> },
  ];

  if (tickets.isError) return <QueryError error={tickets.error} onRetry={() => void tickets.refetch()} />;

  return (
    <>
      <PageHead
        title={t('Support tickets')}
        sub={t(
          'Tickets from the Help & Support screen in both apps. When no agent is online, customers leave a ticket here.',
        )}
        actions={
          <>
            {can('chat') && (
              <Link className="btn btn-soft" to={paths.chat}>
                <Icon name="chat" /> {t('Live chat')} <span className="badge red">{unread}</span>
              </Link>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" /> {t('New ticket')}
            </button>
          </>
        }
      />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="ticket" tone="r" label="Open" value={all.filter((x) => x.status === 'open').length} />
        <Kpi
          icon="clock"
          tone="o"
          label="Waiting on customer"
          value={all.filter((x) => x.status === 'pending').length}
        />
        <Kpi icon="checkCircle" label="Resolved this week" value={all.filter((x) => x.status === 'resolved').length} />
        <Kpi icon="bolt" tone="b" label="First reply" value="6 min" delta={t('Goal: under 10 min')} />
      </div>
      <div className="bar">
        <Chips
          value={st}
          onChange={setSt}
          items={[
            { key: 'open', label: 'Open' },
            { key: 'pending', label: 'Pending' },
            { key: 'resolved', label: 'Resolved' },
            { key: 'all', label: 'All' },
          ]}
        />
        <span className="sp" style={{ flex: 1 }} />
        <Chips
          value={from}
          onChange={setFrom}
          items={[
            { key: 'all', label: 'Everyone' },
            { key: 'customer', label: 'Customers' },
            { key: 'rider', label: 'Riders' },
          ]}
        />
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(x) => x.ticketId}
        onRowClick={(x) => setOpenId(x.ticketId)}
        loading={tickets.isPending}
        empty="No tickets here"
      />
      {openId && <TicketDrawer ticketId={openId} onClose={() => setOpenId(null)} />}
      {creating && (
        <NewTicketModal busy={create.isPending} onClose={() => setCreating(false)} onCreate={(v) => create.mutate(v)} />
      )}
    </>
  );
}
