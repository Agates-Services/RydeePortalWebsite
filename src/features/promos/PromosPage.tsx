import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { demoApi, demoKeys, promosQuery } from '@/api/demo';
import { QueryError } from '@/app/Fallbacks';
import { StatusBadge } from '@/components/Badge';
import { Empty } from '@/components/Empty';
import { Modal } from '@/components/Overlay';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useLang, useT } from '@/i18n';
import { fday, nf, pkr } from '@/lib/format';
import type { Promo } from '@/mocks/db';

const TARGETS = ['All customers', 'New customers', 'RydeE Her rides', 'Clifton pickups'];
const BLANK: Promo = {
  code: '',
  pct: 20,
  cap: 60,
  uses: 0,
  limit: 1000,
  ends: '2026-12-31',
  status: 'active',
  target: 'All customers',
  newOnly: false,
};

function PromoModal({
  promo,
  busy,
  onClose,
  onSave,
}: {
  promo: Promo | null;
  busy: boolean;
  onClose: () => void;
  onSave: (p: Promo) => void;
}) {
  const t = useT();
  const base = promo ?? BLANK;
  const [code, setCode] = useState(base.code);
  const [pct, setPct] = useState(String(base.pct));
  const [cap, setCap] = useState(String(base.cap));
  const [limit, setLimit] = useState(String(base.limit));
  const [ends, setEnds] = useState(base.ends);
  const [target, setTarget] = useState(base.target);
  const [err, setErr] = useState('');

  const save = () => {
    const c = code.toUpperCase().replace(/\s/g, '');
    const p = Number(pct);
    if (!c || !(p > 0 && p <= 90)) {
      setErr(t('Enter a code and a discount between 1 and 90%.'));
      return;
    }
    onSave({
      ...base,
      code: c,
      pct: p,
      cap: Number(cap) || 50,
      limit: Number(limit) || 1000,
      ends: ends || '2026-12-31',
      target: target || 'All customers',
      newOnly: target === 'New customers',
    });
  };

  return (
    <Modal
      title={promo ? t('Edit {c}', { c: promo.code }) : t('New promo code')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Go back')}
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            {t('Save')}
          </button>
        </>
      }
    >
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="prCode">{t('Code')}</label>
          <input
            id="prCode"
            value={code}
            readOnly={!!promo}
            style={{ textTransform: 'uppercase' }}
            placeholder="SUMMER20"
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="prPct">{t('Discount (%)')}</label>
          <input id="prPct" type="number" value={pct} onChange={(e) => setPct(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="prCap">{t('Max discount (PKR)')}</label>
          <input id="prCap" type="number" value={cap} onChange={(e) => setCap(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="prLimit">{t('Total uses')}</label>
          <input id="prLimit" type="number" value={limit} onChange={(e) => setLimit(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="prEnds">{t('Ends')}</label>
          <input id="prEnds" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="prTarget">{t('Who can use it')}</label>
          <select id="prTarget" value={target} onChange={(e) => setTarget(e.target.value)}>
            {TARGETS.map((x) => (
              <option key={x} value={x}>
                {t(x)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="small" style={{ color: 'var(--danger)', minHeight: 18 }} role="alert">
        {err}
      </div>
    </Modal>
  );
}

export function PromosPage() {
  const t = useT();
  const lang = useLang();
  const qc = useQueryClient();
  const promos = useQuery(promosQuery());
  const [editing, setEditing] = useState<{ promo: Promo | null } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: demoKeys.promos });

  const save = useMutation({
    mutationFn: demoApi.savePromo,
    onSuccess: (_, p) => {
      setEditing(null);
      toast(t('Promo {c} saved', { c: p.code }), 'gift');
      return refresh();
    },
  });
  const end = useMutation({
    mutationFn: (code: string) => demoApi.endPromo(code),
    onSuccess: (_, code) => {
      toast(t('Promo {c} ended', { c: code }));
      return refresh();
    },
  });

  if (promos.isError) return <QueryError error={promos.error} onRetry={() => void promos.refetch()} />;
  const list = promos.data ?? [];

  return (
    <>
      <PageHead
        title={t('Promotions')}
        sub={t('Promo codes customers enter in the app. Changes show in the app straight away.')}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing({ promo: null })}>
            <Icon name="plus" /> {t('New promo code')}
          </button>
        }
      />
      {promos.isSuccess && !list.length && <Empty text="Nothing found" icon="gift" />}
      <div className="grid g3">
        {list.map((p) => (
          <div key={p.code} className="card card-b">
            <div className="between">
              <span
                className="badge"
                style={{ font: '800 14px var(--f)', padding: '5px 12px', letterSpacing: '.06em' }}
              >
                {p.code}
              </span>
              <StatusBadge status={p.status} />
            </div>
            <div style={{ font: '800 30px var(--f)', margin: '12px 0 0' }}>
              {p.pct}%{' '}
              <span className="small muted" style={{ fontWeight: 600 }}>
                {t('off, up to {c}', { c: pkr(p.cap) })}
              </span>
            </div>
            <div className="small muted">
              {t(p.target)} · {t('ends {d}', { d: fday(lang, new Date(p.ends).getTime()) })}
            </div>
            <div className="between small" style={{ marginTop: 12 }}>
              <span>{t('Used')}</span>
              <b>
                {nf(p.uses)} / {nf(p.limit)}
              </b>
            </div>
            <div className="prog" style={{ marginTop: 6 }}>
              <i style={{ width: `${Math.min(100, (p.uses / p.limit) * 100)}%` }} />
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => setEditing({ promo: p })}>
                <Icon name="edit" /> {t('Edit')}
              </button>
              {p.status === 'active' && (
                <button type="button" className="btn btn-ghost-danger btn-sm" onClick={() => end.mutate(p.code)}>
                  {t('End now')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <PromoModal
          promo={editing.promo}
          busy={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(p) => save.mutate(p)}
        />
      )}
    </>
  );
}
