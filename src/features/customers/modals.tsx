import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CUSTOMER_BLOCK_CODES, customersApi, customersKeys, type PasswordResetReason } from '@/api/customers';
import type { Customer, CustomerLanguage } from '@/api/types';
import { Modal } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { Toggle } from '@/components/Toggle';
import { errMsg } from '@/features/riders/shared';
import { useLang, useT } from '@/i18n';
import { fdate, toMs } from '@/lib/format';
import { changedFields, formOf, type CustomerForm } from './customerForm';

const BLOCK_REASONS = Object.keys(CUSTOMER_BLOCK_CODES);

const Back = ({ onClose }: { onClose: () => void }) => {
  const t = useT();
  return (
    <button type="button" className="btn btn-soft" onClick={onClose}>
      {t('Go back')}
    </button>
  );
};

export function BlockCustomerModal({
  customer,
  onBlocked,
  onClose,
}: {
  customer: Customer;
  onBlocked: (liveRideId: string | null) => void;
  onClose: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [why, setWhy] = useState(BLOCK_REASONS[0]!);
  const [note, setNote] = useState('');
  const block = useMutation({
    mutationFn: () => customersApi.block(customer.userId, why, note.trim() || undefined),
    onSuccess: ({ liveRideId }) => {
      toast(t('{n} blocked', { n: customer.name }), 'ban');
      onBlocked(liveRideId);
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: customersKeys.all }),
  });
  return (
    <Modal
      title={t('Block {n}?', { n: customer.name })}
      sub={t('They cannot sign in or book rides until unblocked.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button type="button" className="btn btn-danger" disabled={block.isPending} onClick={() => block.mutate()}>
            {t('Block')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="cblkWhy">{t('Reason')}</label>
        <select id="cblkWhy" value={why} onChange={(e) => setWhy(e.target.value)}>
          {BLOCK_REASONS.map((x) => (
            <option key={x} value={x}>
              {t(x)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="cblkNote">{t('Note (optional)')}</label>
        <textarea id="cblkNote" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}

export function MessageCustomerModal({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const send = useMutation({
    mutationFn: () => customersApi.message(customer.userId, text.trim()),
    onSuccess: () => {
      toast(t("Message sent to the customer's app"), 'send');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
  });
  return (
    <Modal
      title={t('Message {n}', { n: customer.name })}
      sub={t("Shows in the customer's app as a notification.")}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!text.trim() || send.isPending}
            onClick={() => send.mutate()}
          >
            {t('Send')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="cmsgTx">{t('Message')}</label>
        <textarea id="cmsgTx" rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
    </Modal>
  );
}

const RESET_REASONS: [PasswordResetReason, string][] = [
  ['forgot', 'Forgot their password'],
  ['security', 'Security concern'],
  ['other', 'Other'],
];

export function ResetPasswordModal({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [reason, setReason] = useState<PasswordResetReason>('forgot');
  const [note, setNote] = useState('');
  const reset = useMutation({
    mutationFn: () => customersApi.resetPassword(customer.userId, reason, note.trim() || undefined),
    onError: (e) => toast(errMsg(e), 'alert'),
  });

  if (reset.data) {
    const { tempPassword, expiresAt } = reset.data;
    return (
      <Modal
        title={t('Temporary password for {n}', { n: customer.name })}
        sub={t('Share this with {p}. It is shown only once and works until {d}.', {
          p: customer.phone,
          d: fdate(lang, toMs(expiresAt)),
        })}
        onClose={onClose}
        actions={
          <>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => {
                void navigator.clipboard?.writeText(tempPassword);
                toast(t('Copied'), 'copy');
              }}
            >
              {t('Copy')}
            </button>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              {t('Done')}
            </button>
          </>
        }
      >
        <div className="field">
          <output
            className="num"
            aria-label={t('Temporary password')}
            style={{ fontSize: 28, fontWeight: 800, letterSpacing: 4, textAlign: 'center' }}
          >
            {tempPassword}
          </output>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={t('Reset password for {n}?', { n: customer.name })}
      sub={t(
        'Their current password stops working and they are signed out. They choose a new password at next sign-in.',
      )}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button type="button" className="btn btn-danger" disabled={reset.isPending} onClick={() => reset.mutate()}>
            {t('Reset password')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="cpwWhy">{t('Reason')}</label>
        <select id="cpwWhy" value={reason} onChange={(e) => setReason(e.target.value as PasswordResetReason)}>
          {RESET_REASONS.map(([k, label]) => (
            <option key={k} value={k}>
              {t(label)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="cpwNote">{t('Note (optional)')}</label>
        <textarea id="cpwNote" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}

export function EditCustomerModal({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [f, setF] = useState(() => formOf(customer));
  const set = <K extends keyof CustomerForm>(k: K, v: CustomerForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const changed = changedFields(formOf(customer), f);
  const save = useMutation({
    mutationFn: () => customersApi.patch(customer.userId, changed, customer.version),
    onSuccess: () => {
      toast(t('Saved'));
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: customersKeys.all }),
  });
  const text = (k: 'name' | 'phone' | 'email' | 'address', label: string, type = 'text') => (
    <div className="field">
      <label htmlFor={`ced-${k}`}>{t(label)}</label>
      <input id={`ced-${k}`} type={type} value={f[k]} onChange={(e) => set(k, e.target.value)} />
    </div>
  );
  return (
    <Modal
      title={t('Edit {n}', { n: customer.name })}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!Object.keys(changed).length || !f.name.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {t('Save')}
          </button>
        </>
      }
    >
      {text('name', 'Name')}
      {text('phone', 'Phone number', 'tel')}
      {text('email', 'Email', 'email')}
      {text('address', 'Address')}
      <div className="field">
        <label htmlFor="ced-dob">{t('Date of birth')}</label>
        <input id="ced-dob" type="date" value={f.dob} onChange={(e) => set('dob', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="ced-lang">{t('App language')}</label>
        <select id="ced-lang" value={f.language} onChange={(e) => set('language', e.target.value as CustomerLanguage)}>
          <option value="en">English</option>
          <option value="ur">اردو</option>
        </select>
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span>{t('Prefers a female rider')}</span>
        <Toggle on={f.preferFemale} onChange={(v) => set('preferFemale', v)} label={t('Prefers a female rider')} />
      </div>
    </Modal>
  );
}
