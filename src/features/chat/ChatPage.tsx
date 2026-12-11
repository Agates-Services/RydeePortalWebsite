import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { demoApi, demoKeys, supportChatsQuery } from '@/api/demo';
import { chatApi, chatKeys, chatQuery } from '@/api/chat';
import { liveRidesQuery } from '@/api/rides';
import { ticketsApi, ticketsKeys } from '@/api/tickets';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { Avatar, Who } from '@/components/Avatar';
import { StatusBadge } from '@/components/Badge';
import { Empty } from '@/components/Empty';
import { PageHead } from '@/components/PageHead';
import { Chips } from '@/components/Tabs';
import { toast } from '@/components/toast-store';
import { Toggle } from '@/components/Toggle';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { pkr, place } from '@/lib/format';
import type { Ride } from '@/api/types';
import { NewTicketModal } from '../support/NewTicketModal';
import { TOPIC } from '../support/topics';

type Mode = 'support' | 'ride';
interface Msg {
  key: string;
  from: 'them' | 'agent' | 'sys';
  text: string;
  tm: string;
}

const QUICK = [
  'Thanks for waiting. Checking now.',
  'I have shared this with the rider.',
  'Your refund is on the way.',
  'Is there anything else?',
];

const hhmm = (ts: number) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function Thread({ msgs, placeholder, onSend }: { msgs: Msg[]; placeholder: string; onSend: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [msgs.length]);
  const send = (v: string) => {
    const s = v.trim();
    if (!s) return;
    onSend(s);
    setText('');
  };
  return (
    <>
      <div className="msgs" ref={box} aria-live="polite">
        {msgs.map((m) =>
          m.from === 'sys' ? (
            <div key={m.key} className="msg sys">
              {m.text}
            </div>
          ) : (
            <div key={m.key} className={`msg ${m.from}`}>
              {m.text}
              <span className="tm">{m.tm}</span>
            </div>
          ),
        )}
      </div>
      <div className="quick">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => send(t(q))}>
            {t(q)}
          </button>
        ))}
      </div>
      <div className="composer">
        <input
          value={text}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send(text)}
        />
        <button type="button" className="btn btn-primary" aria-label={t('Send')} onClick={() => send(text)}>
          <Icon name="send" className="rflip" />
        </button>
      </div>
    </>
  );
}

function RideThread({ ride }: { ride: Ride }) {
  const t = useT();
  const qc = useQueryClient();
  const hist = useQuery(chatQuery(ride.rideId));
  const send = useMutation({
    mutationFn: (text: string) => chatApi.send(ride.rideId, text),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatKeys.ride(ride.rideId) }),
    onError: () => toast(t('Could not send'), 'alert'),
  });
  if (hist.isError) return <QueryError error={hist.error} onRetry={() => void hist.refetch()} />;
  const msgs: Msg[] = [...(hist.data?.items ?? [])]
    .sort((a, b) => a.serverTs - b.serverTs)
    .map((m) => ({ key: m.msgId, from: m.role === 'staff' ? 'agent' : 'them', text: m.text, tm: hhmm(m.serverTs) }));
  return <Thread msgs={msgs} placeholder={t('Type a reply')} onSend={(v) => send.mutate(v)} />;
}

export function ChatPage() {
  const t = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>('support');
  const [selChat, setSelChat] = useState<string | null>(null);
  const [selRide, setSelRide] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [ticketFrom, setTicketFrom] = useState(false);

  const chats = useQuery({ ...supportChatsQuery(), refetchInterval: 10_000 });
  const live = useQuery(liveRidesQuery());

  const list = chats.data ?? [];
  const chat = list.find((c) => c.id === selChat) ?? list[0];
  const rides = (live.data ?? []).filter((r) => r.rider);
  const ride = rides.find((r) => r.rideId === selRide) ?? rides[0];
  const linked = mode === 'ride' ? ride : undefined;

  const refresh = () => qc.invalidateQueries({ queryKey: demoKeys.chats });
  const reply = useMutation({ mutationFn: (v: string) => demoApi.sendSupportChat(chat!.id, v), onSuccess: refresh });
  const read = useMutation({ mutationFn: (id: string) => demoApi.readSupportChat(id), onSuccess: refresh });
  const createTicket = useMutation({
    mutationFn: ticketsApi.create,
    onSuccess: (ticket) => {
      setTicketFrom(false);
      void qc.invalidateQueries({ queryKey: ticketsKeys.all });
      toast(t('Ticket {id} opened', { id: ticket.code }), 'ticket');
    },
    onError: (e) => toast(e.message, 'alert'),
  });

  if (chats.isError) return <QueryError error={chats.error} onRetry={() => void chats.refetch()} />;

  const unread = list.reduce((a, c) => a + c.unread, 0);
  const closeChat = () => {
    toast(t('Chat closed. Customer can rate the help.'));
  };

  return (
    <>
      <PageHead
        title={t('Live chat')}
        sub={t(
          'Live conversations from the Help & Support screen. Customers see "Agents online" while someone is here.',
        )}
        actions={
          <span className="btn btn-soft">
            <Icon name="user" /> {online ? t('You are online') : t('You are offline')}
            <Toggle
              on={online}
              label={t('You are online')}
              onChange={(v) => {
                setOnline(v);
                toast(v ? t('Customers now see "Agents online".') : t('Customers now see "leave a ticket".'));
              }}
            />
          </span>
        }
      />
      <div className="card console">
        <div className="col list-col">
          <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--line)' }}>
            <Chips
              value={mode}
              onChange={setMode}
              items={[
                { key: 'support', label: 'Support', count: unread },
                { key: 'ride', label: 'Ride chats', count: rides.length },
              ]}
            />
          </div>
          <div className="list">
            {mode === 'support' &&
              list.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`conv ${k.id === chat?.id ? 'on' : ''}`}
                  onClick={() => {
                    setSelChat(k.id);
                    if (k.unread) read.mutate(k.id);
                  }}
                >
                  <Avatar person={k.who} size="sm" />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="between">
                      <b className="small">{k.who.name}</b>
                      {k.unread > 0 && <span className="u">{k.unread}</span>}
                    </span>
                    <span
                      className="small muted"
                      style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {k.msgs[k.msgs.length - 1]?.text}
                    </span>
                  </span>
                </button>
              ))}
            {mode === 'ride' &&
              rides.map((r) => (
                <button
                  key={r.rideId}
                  type="button"
                  className={`conv ${r.rideId === ride?.rideId ? 'on' : ''}`}
                  onClick={() => setSelRide(r.rideId)}
                >
                  <Avatar person={r.customer} size="sm" />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="between">
                      <b className="small">{r.customer.name}</b>
                      <span className="small muted">{r.rideCode}</span>
                    </span>
                    <span className="small muted" style={{ display: 'block' }}>
                      {r.rider?.name}
                    </span>
                  </span>
                </button>
              ))}
            {mode === 'support' && !list.length && <Empty text="No chats waiting" icon="chat" />}
            {mode === 'ride' && !rides.length && <Empty text="No live rides right now." icon="chat" />}
          </div>
        </div>
        {mode === 'support' && chat ? (
          <>
            <div className="col">
              <div className="between" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
                <Who person={chat.who} sub={`${t(chat.from === 'rider' ? 'Rider' : 'Customer')} · ${chat.who.phone}`} />
                <button type="button" className="btn btn-soft btn-sm" onClick={closeChat}>
                  <Icon name="check" /> {t('Close chat')}
                </button>
              </div>
              <Thread
                msgs={chat.msgs.map((m, i) => ({ key: String(i), from: m.from, text: m.text, tm: m.tm }))}
                placeholder={t('Type a reply')}
                onSend={(v) => reply.mutate(v)}
              />
            </div>
            <div className="col info">
              <div style={{ padding: 16, overflow: 'auto' }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 14 }}>{t('Details')}</h3>
                <dl className="kv-list">
                  <dt>{t('Topic')}</dt>
                  <dd>{t(TOPIC[chat.cat as keyof typeof TOPIC] ?? 'Other')}</dd>
                  {chat.rideCode && (
                    <>
                      <dt>{t('Ride')}</dt>
                      <dd>{chat.rideCode}</dd>
                    </>
                  )}
                </dl>
                <div className="hr" />
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => setTicketFrom(true)}
                >
                  <Icon name="ticket" /> {t('Turn into ticket')}
                </button>
              </div>
            </div>
          </>
        ) : linked ? (
          <>
            <div className="col">
              <div className="between" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
                <Who person={linked.customer} sub={`${t('Ride')} ${linked.rideCode} · ${linked.rider?.name ?? ''}`} />
              </div>
              <RideThread key={linked.rideId} ride={linked} />
            </div>
            <div className="col info">
              <div style={{ padding: 16, overflow: 'auto' }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 14 }}>{t('Details')}</h3>
                <div className="between">
                  <b className="small">{linked.rideCode}</b>
                  <StatusBadge status={linked.status} />
                </div>
                <div className="small muted" style={{ margin: '8px 0' }}>
                  {place(linked.pickup)} → {place(linked.dropoff)}
                </div>
                <div className="small muted">
                  {linked.rider ? `${linked.rider.name} · ` : ''}
                  {pkr(linked.fare.amount)}
                </div>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  style={{ marginTop: 10, width: '100%' }}
                  onClick={() => navigate(paths.ride(linked.rideId))}
                >
                  {t('Open ride')}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="col">
            <Empty text="Pick a conversation" icon="chat" />
          </div>
        )}
      </div>
      {ticketFrom && chat && (
        <NewTicketModal
          rideCode={chat.rideCode ?? ''}
          busy={createTicket.isPending}
          onClose={() => setTicketFrom(false)}
          onCreate={(v) =>
            createTicket.mutate({
              ...v,
              from: chat.from,
              name: chat.who.name,
              phone: chat.who.phone || undefined,
              text:
                chat.msgs
                  .filter((m) => m.from !== 'sys')
                  .map((m) => m.text)
                  .join('\n') || v.text,
            })
          }
        />
      )}
    </>
  );
}
