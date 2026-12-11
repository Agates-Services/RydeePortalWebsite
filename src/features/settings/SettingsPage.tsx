import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fareFor, faresQuery, settingsQuery, type FaresInput } from '@/api/settings';
import type { AppSettings, Fares } from '@/api/types';
import { PageLoading, QueryError } from '@/app/Fallbacks';
import { PageHead } from '@/components/PageHead';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { pkr } from '@/lib/format';
import { useSession } from '@/stores/session';
import { changedFields, useSaveSettings } from './useSaveSettings';

type NumKey =
  'riderAcceptSeconds' | 'maxVisibleRequests' | 'customerWaitSeconds' | 'noShowFeePkr' | 'freeCancelMinutes';
type TextKey = 'supportHours' | 'sosNumbers' | 'facebookUrl' | 'instagramUrl';
type FareKey = keyof FaresInput;
type Range = [number, number, boolean?];

// Ranges from rydee-backend src/lambdas/admin-config/logic.js; the third flag allows decimals.
const RANGE: Record<Exclude<NumKey, 'riderAcceptSeconds'> | FareKey, Range> = {
  maxVisibleRequests: [0, 1000],
  customerWaitSeconds: [0, 3600],
  noShowFeePkr: [0, 10000],
  freeCancelMinutes: [0, 120],
  baseFarePkr: [0, 500, true],
  perKmPkr: [1, 200, true],
  minFarePkr: [0, 1000],
};
const outOf = (v: number, [lo, hi, decimals]: Range) =>
  !Number.isFinite(v) || v < lo || v > hi || (!decimals && !Number.isInteger(v));

export function SettingsPage() {
  const canPrice = useSession((s) => s.user?.areas.includes('pricing') ?? false);
  const settings = useQuery(settingsQuery());
  const fares = useQuery({ ...faresQuery(), enabled: canPrice });
  const failed = settings.isError ? settings : fares.isError ? fares : null;
  if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!settings.data || (canPrice && fares.isPending)) return <PageLoading />;
  return (
    <SettingsForm
      key={`${settings.data.version}-${fares.data?.version}`}
      initial={settings.data}
      initialFares={fares.data ?? null}
    />
  );
}

function SettingsForm({ initial, initialFares }: { initial: AppSettings; initialFares: Fares | null }) {
  const t = useT();
  const [form, setForm] = useState(initial);
  const [fare, setFare] = useState(initialFares);
  const save = useSaveSettings();
  const patch = changedFields(initial, {
    riderAcceptSeconds: form.riderAcceptSeconds,
    maxVisibleRequests: form.maxVisibleRequests,
    customerWaitSeconds: form.customerWaitSeconds,
    noShowFeePkr: form.noShowFeePkr,
    freeCancelMinutes: form.freeCancelMinutes,
    supportHours: form.supportHours,
    sosNumbers: form.sosNumbers,
    facebookUrl: form.facebookUrl,
    instagramUrl: form.instagramUrl,
  });
  const faresChanged = !!fare && !!initialFares && Object.keys(changedFields<Fares>(initialFares, fare)).length > 0;
  const range = (k: NumKey): Range => (k === 'riderAcceptSeconds' ? [10, initial.riderAcceptMax] : RANGE[k]);
  const bad =
    (Object.keys(RANGE) as (keyof typeof RANGE)[]).some((k) =>
      k in form ? outOf(form[k as NumKey], RANGE[k]) : !!fare && outOf(fare[k as FareKey], RANGE[k]),
    ) || outOf(form.riderAcceptSeconds, range('riderAcceptSeconds'));
  const canSave = (Object.keys(patch).length > 0 || faresChanged) && !bad && !save.isPending;

  const numInput = (id: string, value: number, r: Range, label: string, onChange: (n: number) => void) => {
    const invalid = outOf(value, r);
    return (
      <>
        <input
          id={id}
          type="number"
          min={r[0]}
          max={r[1]}
          step={r[2] ? 'any' : 1}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-err` : undefined}
          aria-label={label}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
          style={{ flex: 1 }}
        />
        {invalid && (
          <span id={`${id}-err`} className="err">
            {t('Use {lo} to {hi}.', { lo: r[0], hi: r[1] })}
          </span>
        )}
      </>
    );
  };
  const num = (k: NumKey, label: string, hint: string, unit: string) => (
    <div className="field">
      <label htmlFor={`s_${k}`}>{t(label)}</label>
      <div className="row">
        {numInput(`s_${k}`, form[k], range(k), t(label), (n) => setForm({ ...form, [k]: n }))}
        <span className="small muted">{t(unit)}</span>
      </div>
      {hint && <span className="hint">{t(hint)}</span>}
    </div>
  );
  const fareField = (k: FareKey, label: string) =>
    fare && (
      <div className="field" key={k}>
        <label htmlFor={`f_${k}`}>{t(label)}</label>
        {numInput(`f_${k}`, fare[k], RANGE[k], t(label), (n) => setFare({ ...fare, [k]: n }))}
      </div>
    );
  const text = (k: TextKey, id: string, label: string, placeholder?: string) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={form[k]}
        placeholder={placeholder}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
      />
    </div>
  );

  return (
    <>
      <PageHead
        title={t('App settings')}
        sub={t('Rules used by both apps. Changes apply to new rides.')}
        actions={
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSave}
            onClick={() => save.mutate({ version: initial.version, patch, fares: faresChanged ? fare : null })}
          >
            <Icon name="check" /> {t('Save changes')}
          </button>
        }
      />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        {fare && (
          <div className="card">
            <div className="card-h">
              <h3>{t('Fare formula')}</h3>
            </div>
            <div className="card-b">
              <div className="grid g3" style={{ gap: 12 }}>
                {fareField('baseFarePkr', 'Base fare (PKR)')}
                {fareField('perKmPkr', 'Per km (PKR)')}
                {fareField('minFarePkr', 'Minimum fare (PKR)')}
              </div>
              <div className="small muted" style={{ marginBottom: 8 }}>
                {t('Example fares')}
              </div>
              {[2, 5, 8, 12].map((km) => (
                <div className="bill" key={km}>
                  <span>{km} km</span>
                  <b>{pkr(fareFor(fare, km))}</b>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="card">
          <div className="card-h">
            <h3>{t('Ride requests (Pilot app)')}</h3>
          </div>
          <div className="card-b">
            {num(
              'riderAcceptSeconds',
              'Time a rider has to accept',
              "The ring on the rider's request card.",
              'seconds',
            )}
            {num(
              'maxVisibleRequests',
              'Requests a rider can see at once',
              'Extra requests wait as chips on the card.',
              'requests',
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Pickup and cancelling')}</h3>
          </div>
          <div className="card-b">
            {num(
              'customerWaitSeconds',
              'Rider waits for customer',
              'After this the rider can mark a no-show.',
              'seconds',
            )}
            {num('noShowFeePkr', 'No-show fee', '', 'PKR')}
            {num('freeCancelMinutes', 'Free cancelling after booking', '', 'minutes')}
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Support & safety')}</h3>
          </div>
          <div className="card-b">
            {text('supportHours', 's_sup', t('Support hours shown in the app'))}
            {text('sosNumbers', 's_sos', t('Emergency numbers on the SOS screen'))}
          </div>
        </div>
        <div className="card">
          <div className="card-h">
            <h3>{t('Social links (side menu)')}</h3>
          </div>
          <div className="card-b">
            {text('facebookUrl', 's_fb', 'Facebook', 'https://facebook.com/…')}
            {text('instagramUrl', 's_ig', 'Instagram', 'https://instagram.com/…')}
            <span className="hint">
              {t('Add the official RydeE pages. Until then the app shows a "coming soon" message.')}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
