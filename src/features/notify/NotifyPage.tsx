import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { demoApi, demoKeys, noticesQuery } from '@/api/demo';
import { ridesSummaryQuery } from '@/api/rides';
import { QueryError } from '@/app/Fallbacks';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { ago, nf } from '@/lib/format';

const TARGETS = ['All riders', 'Online riders', 'All customers', 'Customers in an area', 'Riders in an area'];

export function NotifyPage() {
  const t = useT();
  const lang = useLang();
  const qc = useQueryClient();
  const notices = useQuery(noticesQuery());
  const summary = useQuery(ridesSummaryQuery());
  const [to, setTo] = useState(TARGETS[0]!);
  const [area, setArea] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const send = useMutation({
    mutationFn: demoApi.sendNotice,
    onSuccess: () => {
      setTitle('');
      setBody('');
      toast(t('Notification sent'), 'send');
      return qc.invalidateQueries({ queryKey: demoKeys.notices });
    },
  });

  const submit = () => {
    if (!title.trim() || !body.trim()) {
      toast(t('Add a title and a message.'), 'alert');
      return;
    }
    send.mutate({
      to: to + (area ? ` · ${area}` : ''),
      title: title.trim(),
      body: body.trim(),
      sent: to.includes('ustomer') ? 4200 : 212,
    });
  };

  if (notices.isError) return <QueryError error={notices.error} onRetry={() => void notices.refetch()} />;

  return (
    <>
      <PageHead
        title={t('Notifications')}
        sub={t('Send a message to riders or customers. It arrives as a phone notification.')}
      />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-h">
            <h3>{t('New message')}</h3>
          </div>
          <div className="card-b">
            <div className="field">
              <label htmlFor="nTo">{t('Send to')}</label>
              <select id="nTo" value={to} onChange={(e) => setTo(e.target.value)}>
                {TARGETS.map((x) => (
                  <option key={x} value={x}>
                    {t(x)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="nArea">{t('Area (optional)')}</label>
              <select id="nArea" value={area} onChange={(e) => setArea(e.target.value)}>
                <option value="">{t('Any')}</option>
                {(summary.data?.areas ?? []).map((a) => (
                  <option key={a.label}>{a.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="nTitle">{t('Title')}</label>
              <input
                id="nTitle"
                maxLength={60}
                value={title}
                placeholder={t('e.g. Rain alert')}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="nBody">{t('Message')}</label>
              <textarea
                id="nBody"
                rows={4}
                maxLength={180}
                value={body}
                placeholder={t('Short and clear. Max 180 characters.')}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
            <button type="button" className="btn btn-primary" disabled={send.isPending} onClick={submit}>
              <Icon name="send" className="rflip" /> {t('Send')}
            </button>
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Sent')}</h3>
          </div>
          <div className="card-b" style={{ paddingTop: 4 }}>
            {(notices.data ?? []).map((n) => (
              <div key={n.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                <div className="between">
                  <b>{t(n.title)}</b>
                  <span className="small muted">{ago(lang, n.t)}</span>
                </div>
                <div className="small">{t(n.body)}</div>
                <div className="small muted">
                  {t(n.to)} · {t('{n} people', { n: nf(n.sent) })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
