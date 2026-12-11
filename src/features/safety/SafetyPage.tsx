import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { isApiError } from '@/api/client';
import { rideQuery } from '@/api/rides';
import { reportsQuery, safetyApi, safetyKeys, sosQuery } from '@/api/safety';
import type { ReportParty, SafetyReport, Sos } from '@/api/types';
import { QueryError } from '@/app/Fallbacks';
import { paths } from '@/app/paths';
import { StatusBadge } from '@/components/Badge';
import { Empty } from '@/components/Empty';
import { Modal } from '@/components/Overlay';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { errMsg } from '@/features/riders/shared';
import { useLang, useT } from '@/i18n';
import { ago } from '@/lib/format';

// rydee-backend admin-safety error codes in words staff can act on.
const CODE_TEXT: Record<string, string> = {
  INVALID_STATE: 'Someone else already updated this. The list is up to date now.',
  NOT_FOUND: 'This item no longer exists.',
  VALIDATION_ERROR: 'Check the details and try again.',
};
const safetyErr = (e: unknown) => (isApiError(e) ? CODE_TEXT[e.code] : undefined) ?? errMsg(e);

const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

function SosCard({
  sos,
  onNote,
  onResolve,
  busy,
}: {
  sos: Sos;
  onNote: (text: string) => void;
  onResolve: () => void;
  busy: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const narrow = useNarrow();
  const ride = useQuery({ ...rideQuery(sos.rideId), retry: false });
  const rider = ride.data?.rider;
  const [note, setNote] = useState('');
  const call = (who: string, tel: string) => (
    <a className="btn btn-soft" href={tel} onClick={() => onNote(`Called ${who}`)}>
      <Icon name="phone" /> {t('Call {n}', { n: who })}
    </a>
  );
  return (
    <div className="card" style={{ borderColor: 'var(--danger)', marginBottom: 16 }}>
      <div className="card-h">
        <h3 style={{ color: 'var(--danger)' }}>
          <Icon name="sos" /> {t('SOS · {id}', { id: sos.code })}{' '}
          <span className="badge red pulse">
            <i />
            {t('Active')}
          </span>
        </h3>
        <span className="sub">{ago(lang, Date.parse(sos.createdAt))}</span>
      </div>
      <div
        className="card-b grid"
        style={{ gridTemplateColumns: narrow ? 'minmax(0,1fr)' : 'minmax(0,1fr) 260px', gap: 18 }}
      >
        <div>
          <dl className="kv-list" style={{ maxWidth: 420 }}>
            <dt>{t('Pressed by')}</dt>
            <dd>
              {sos.name} ({t(sos.by === 'rider' ? 'Rider' : 'Customer')}) · {sos.phone}
            </dd>
            <dt>{t('Ride')}</dt>
            <dd>
              <Link to={paths.ride(sos.rideId)}>{ride.data?.rideCode ?? t('Open ride')}</Link>
            </dd>
            {rider && (
              <>
                <dt>{t('Rider')}</dt>
                <dd>
                  {rider.name}
                  {rider.plate ? ` · ${rider.plate}` : ''}
                </dd>
              </>
            )}
            <dt>{t('Last known place')}</dt>
            <dd>
              {sos.location ? (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${sos.location.lat}&mlon=${sos.location.lng}#map=17/${sos.location.lat}/${sos.location.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {sos.location.lat.toFixed(5)}, {sos.location.lng.toFixed(5)}
                </a>
              ) : (
                (ride.data?.pickup.address ?? '—')
              )}
            </dd>
            <dt>{t('Trusted contacts')}</dt>
            <dd>{t('Live trip shared')}</dd>
          </dl>
          <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            {sos.phone && (
              <a className="btn btn-danger" href={telOf(sos.phone)} onClick={() => onNote(`Called ${sos.name}`)}>
                <Icon name="phone" /> {t('Call {n}', { n: sos.name.split(' ')[0] ?? '' })}
              </a>
            )}
            {rider?.phone && sos.by === 'customer' && call(rider.name, telOf(rider.phone))}
            {call('15 (Police)', 'tel:15')}
            {call('1122 (Rescue)', 'tel:1122')}
            <button type="button" className="btn btn-primary" disabled={busy} onClick={onResolve}>
              <Icon name="check" /> {t('Mark safe')}
            </button>
          </div>
        </div>
        <div>
          <h4 style={{ margin: '0 0 8px', fontSize: 13 }}>{t('Call log and notes')}</h4>
          {sos.notes.length === 0 && <div className="small muted">{t('Nothing logged yet.')}</div>}
          {sos.notes.map((n) => (
            <div key={`${n.at}-${n.text}`} className="small" style={{ padding: '4px 0' }}>
              {n.text}
              <span className="muted"> · {ago(lang, Date.parse(n.at))}</span>
            </div>
          ))}
          <form
            className="row"
            style={{ marginTop: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!note.trim()) return;
              onNote(note.trim());
              setNote('');
            }}
          >
            <input
              aria-label={t('Add a note')}
              placeholder={t('Add a note')}
              value={note}
              maxLength={2000}
              onChange={(e) => setNote(e.target.value)}
            />
            <button type="submit" className="btn btn-soft btn-sm" disabled={!note.trim()}>
              {t('Add')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

const partyText = (t: ReturnType<typeof useT>, p: ReportParty) =>
  `${p.name} (${t(p.role === 'rider' ? 'Rider' : 'Customer')})`;

function WarnModal({ report, onClose }: { report: SafetyReport; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const warn = useMutation({
    mutationFn: () => safetyApi.warn(report.reportId, text.trim()),
    onSuccess: () => {
      toast(t('Warning sent to {n}', { n: report.about.name }), 'alert');
      onClose();
    },
    onError: (e) => toast(t(safetyErr(e)), 'alert'),
  });
  return (
    <Modal
      title={t('Warn {n}', { n: report.about.name })}
      sub={t('They see this in their app inbox as a safety warning.')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Go back')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!text.trim() || warn.isPending}
            onClick={() => warn.mutate()}
          >
            <Icon name="send" className="rflip" /> {t('Send warning')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="warnText">{t('Message')}</label>
        <textarea id="warnText" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
    </Modal>
  );
}

function ReportRow({ report, onStep, onWarn }: { report: SafetyReport; onStep: () => void; onWarn: () => void }) {
  const t = useT();
  const lang = useLang();
  return (
    <div style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
      <div className="between">
        <b>{report.category}</b>
        <StatusBadge status={report.status} />
      </div>
      <div className="small muted">
        {report.code} · {t('{a} about {b}', { a: partyText(t, report.from), b: partyText(t, report.about) })}
        {' · '}
        <Link to={paths.ride(report.rideId)}>{t('Open ride')}</Link> · {ago(lang, Date.parse(report.createdAt))}
      </div>
      <p className="small" style={{ margin: '6px 0' }}>
        {report.text}
      </p>
      {report.status !== 'closed' && (
        <div className="row">
          <button type="button" className="btn btn-soft btn-sm" onClick={onStep}>
            {report.status === 'open' ? t('Start review') : t('Close report')}
          </button>
          <button type="button" className="btn btn-ghost-danger btn-sm" onClick={onWarn}>
            {t('Warn {n}', { n: report.about.name })}
          </button>
        </div>
      )}
    </div>
  );
}

export function SafetyPage() {
  const t = useT();
  const lang = useLang();
  const qc = useQueryClient();
  const sos = useQuery(sosQuery());
  const reports = useQuery(reportsQuery());
  const [warning, setWarning] = useState<SafetyReport | null>(null);
  const refreshSos = () => qc.invalidateQueries({ queryKey: safetyKeys.sos() });

  const resolve = useMutation({
    mutationFn: (s: Sos) => safetyApi.resolve(s.sosId),
    onSuccess: () => toast(t('Marked safe')),
    onError: (e) => toast(t(safetyErr(e)), 'alert'),
    onSettled: refreshSos,
  });
  const note = useMutation({
    mutationFn: ({ s, text }: { s: Sos; text: string }) => safetyApi.addNote(s.sosId, text),
    onError: (e) => toast(t(safetyErr(e)), 'alert'),
    onSettled: refreshSos,
  });
  const step = useMutation({
    mutationFn: (r: SafetyReport) =>
      safetyApi.setReportStatus(r.reportId, r.status === 'open' ? 'reviewing' : 'closed'),
    onError: (e) => toast(t(safetyErr(e)), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: safetyKeys.reports() }),
  });

  if (sos.isError) return <QueryError error={sos.error} onRetry={() => void sos.refetch()} />;
  const all = sos.data ?? [];
  const active = all.filter((s) => s.status === 'active');
  const past = all.filter((s) => s.status !== 'active');

  return (
    <>
      <PageHead
        title={t('Safety & SOS')}
        sub={t('SOS alerts from both apps, safety reports about rides, and shared live trips.')}
      />
      {active.map((s) => (
        <SosCard
          key={s.sosId}
          sos={s}
          busy={resolve.isPending}
          onNote={(text) => note.mutate({ s, text })}
          onResolve={() => resolve.mutate(s)}
        />
      ))}
      {sos.isSuccess && !active.length && (
        <div className="banner info">
          <Icon name="shieldCheck" />
          <div>{t('No active SOS right now.')}</div>
        </div>
      )}
      <div className="grid g2">
        <div className="card">
          <div className="card-h">
            <h3>{t('Safety reports')}</h3>
            <span className="sub">{t('From ratings and the Report issue button')}</span>
          </div>
          <div className="card-b" style={{ paddingTop: 4 }}>
            {reports.isError && <QueryError error={reports.error} onRetry={() => void reports.refetch()} />}
            {reports.isSuccess && !reports.data.length && <Empty text="Nothing found" />}
            {(reports.data ?? []).map((r) => (
              <ReportRow key={r.reportId} report={r} onStep={() => step.mutate(r)} onWarn={() => setWarning(r)} />
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Past SOS alerts')}</h3>
          </div>
          <div className="card-b" style={{ paddingTop: 4 }}>
            {past.map((s) => (
              <div key={s.sosId} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                <div className="between">
                  <b>{s.code}</b>
                  <StatusBadge status="resolved" />
                </div>
                <div className="small muted">
                  {s.name}
                  {' · '}
                  <Link to={paths.ride(s.rideId)}>{t('Open ride')}</Link> · {ago(lang, Date.parse(s.createdAt))}
                </div>
                {s.notes.length > 0 && (
                  <p className="small" style={{ margin: '6px 0 0' }}>
                    {s.notes[s.notes.length - 1]!.text}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      {warning && <WarnModal report={warning} onClose={() => setWarning(null)} />}
    </>
  );
}
