import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ticketQuery, ticketsApi, ticketsKeys, type TicketPatch } from '@/api/tickets';
import type { TicketStatus } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { Drawer } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { ago } from '@/lib/format';
import { useSession } from '@/stores/session';
import { RefundModal } from '../rides/RefundModal';
import { RideCodeLink } from './RideCodeLink';

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function TicketDrawer({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const detail = useQuery(ticketQuery(ticketId));
  const [text, setText] = useState('');
  const [refundRide, setRefundRide] = useState<string | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ticketsKeys.all });
  const reply = useMutation({
    mutationFn: (v: string) => ticketsApi.reply(ticketId, v),
    onSuccess: () => {
      setText('');
      return refresh();
    },
    onError: (e) => toast(e.message, 'alert'),
  });
  const patch = useMutation({
    mutationFn: (body: TicketPatch) => ticketsApi.patch(ticketId, body),
    onSuccess: (_, body) => {
      if (body.status) toast(body.status === 'resolved' ? t('Ticket resolved. Customer told in the app.') : t('Saved'));
      return refresh();
    },
    onError: (e) => toast(e.message, 'alert'),
  });
  const setStatus = (status: TicketStatus) => patch.mutate({ status });

  if (detail.isError)
    return (
      <Drawer title={t('Support tickets')} onClose={onClose}>
        <QueryError error={detail.error} onRetry={() => void detail.refetch()} />
      </Drawer>
    );
  if (!detail.data)
    return (
      <Drawer title={t('Loading…')} onClose={onClose}>
        <PageLoading />
      </Drawer>
    );

  const { ticket, messages } = detail.data;
  const send = () => {
    const v = text.trim();
    if (v) reply.mutate(v);
  };

  return (
    <>
      <Drawer
        title={`${ticket.code} · ${t(ticket.subject)}`}
        sub={`${t(ticket.from === 'rider' ? 'Rider' : 'Customer')} · ${ago(lang, Date.parse(ticket.createdAt))}`}
        onClose={onClose}
        after={
          <div className="composer" style={{ background: 'var(--surface)' }}>
            <input
              value={text}
              placeholder={t('Reply to the customer')}
              aria-label={t('Reply')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()}
            />
            <button
              type="button"
              className="btn btn-primary"
              aria-label={t('Send')}
              disabled={reply.isPending}
              onClick={send}
            >
              <Icon name="send" className="rflip" />
            </button>
          </div>
        }
        footer={
          <>
            {ticket.status !== 'resolved' ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={patch.isPending}
                onClick={() => setStatus('resolved')}
              >
                <Icon name="check" /> {t('Resolve')}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-soft"
                disabled={patch.isPending}
                onClick={() => setStatus('open')}
              >
                {t('Reopen')}
              </button>
            )}
            {ticket.rideId && (
              <button type="button" className="btn btn-soft" onClick={() => setRefundRide(ticket.rideId)}>
                <Icon name="undo" /> {t('Refund')}
              </button>
            )}
            {ticket.phone && (
              <a className="btn btn-soft" href={`tel:${ticket.phone}`}>
                <Icon name="phone" /> {t('Call')}
              </a>
            )}
          </>
        }
      >
        <div className="card card-b" style={{ marginBottom: 14 }}>
          <div className="between">
            <Who person={ticket} sub={ticket.phone ?? undefined} />
            <StatusBadge status={ticket.status} />
          </div>
          <div className="row small" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <StatusBadge status={ticket.priority} />
            {ticket.rideCode && (
              <span>
                {t('Ride')} <RideCodeLink code={ticket.rideCode} />
              </span>
            )}
            <span className="muted">
              {ticket.agentName ? t('Agent: {n}', { n: ticket.agentName }) : t('Unassigned')}
            </span>
            {ticket.agentId !== me?.userId && me && (
              <button
                type="button"
                className="link"
                disabled={patch.isPending}
                onClick={() => patch.mutate({ agentId: me.userId })}
              >
                {t('Assign to me')}
              </button>
            )}
          </div>
        </div>
        <div className="msgs" style={{ borderRadius: 14, maxHeight: 'none' }} aria-live="polite">
          {messages.map((m) => (
            <div key={m.msgId} className={`msg ${m.from === 'staff' ? 'agent' : 'them'}`}>
              {t(m.text)}
              <span className="tm">
                {m.from === 'staff' ? `${m.authorName} · ` : ''}
                {hhmm(m.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </Drawer>
      {refundRide && <RefundModal rideId={refundRide} onClose={() => setRefundRide(null)} />}
    </>
  );
}
