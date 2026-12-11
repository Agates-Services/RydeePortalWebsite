import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ridersApi, ridersKeys } from '@/api/riders';
import type { DocumentType, Gender, PublicRider } from '@/api/types';
import { paths } from '@/app/paths';
import { Modal } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { Toggle } from '@/components/Toggle';
import { useT } from '@/i18n';
import { generatePin, pinProblem } from '@/lib/pin';
import { errMsg } from './shared';

const Back = ({ onClose }: { onClose: () => void }) => {
  const t = useT();
  return (
    <button type="button" className="btn btn-soft" onClick={onClose}>
      {t('Go back')}
    </button>
  );
};

function PinShown({ rider, pin, onClose }: { rider: PublicRider; pin: string; onClose: () => void }) {
  const t = useT();
  return (
    <Modal
      title={t('PIN for {n}', { n: rider.name })}
      sub={t('Share this PIN with {p}. It is shown only once.', { p: rider.phone })}
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              void navigator.clipboard?.writeText(pin);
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
          aria-label={t('PIN')}
          style={{ fontSize: 32, fontWeight: 800, letterSpacing: 8, textAlign: 'center' }}
        >
          {pin}
        </output>
      </div>
    </Modal>
  );
}

function PinField({
  id,
  pin,
  setPin,
  problem,
}: {
  id: string;
  pin: string;
  setPin: (p: string) => void;
  problem: string | null;
}) {
  const t = useT();
  return (
    <div className="field">
      <label htmlFor={id}>{t('New PIN')}</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          id={id}
          className="num"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="••••••"
          value={pin}
          aria-invalid={!!(pin && problem)}
          aria-describedby={`${id}-err`}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
        <button type="button" className="btn btn-soft" onClick={() => setPin(generatePin())}>
          {t('Generate')}
        </button>
      </div>
      <div id={`${id}-err`} className="small" style={{ color: 'var(--danger)', minHeight: 18 }} role="alert">
        {pin && problem ? t(problem) : ''}
      </div>
    </div>
  );
}

function usePinForm() {
  const [pin, setPin] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  return { pin, setPin, problem: pinProblem(pin), shown, setShown };
}

export function ApproveRiderModal({ rider, onClose }: { rider: PublicRider; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const f = usePinForm();
  const [err, setErr] = useState('');
  const approve = useMutation({
    mutationFn: (pin: string) => ridersApi.activate(rider.userId, pin),
    onSuccess: (_, pin) => {
      f.setShown(pin);
      toast(t('{n} approved.', { n: rider.name }), 'checkCircle');
    },
    onError: (e) => setErr(errMsg(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });
  if (f.shown) return <PinShown rider={rider} pin={f.shown} onClose={onClose} />;
  return (
    <Modal
      title={t('Approve {n}', { n: rider.name })}
      sub={t('This activates the rider with the PIN you set for the Pilot app. Pass it on to the rider.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!!f.problem || approve.isPending}
            onClick={() => approve.mutate(f.pin)}
          >
            {t('Approve rider')}
          </button>
        </>
      }
    >
      <PinField id="apPin" pin={f.pin} setPin={f.setPin} problem={f.problem} />
      <div className="small" style={{ color: 'var(--danger)', minHeight: 18 }} role="alert">
        {err}
      </div>
    </Modal>
  );
}

export function ResetPinModal({ rider, onClose }: { rider: PublicRider; onClose: () => void }) {
  const t = useT();
  const f = usePinForm();
  const reset = useMutation({
    mutationFn: (pin: string) => ridersApi.resetPin(rider.userId, pin),
    onSuccess: (_, pin) => f.setShown(pin),
    onError: (e) => toast(errMsg(e), 'alert'),
  });
  if (f.shown) return <PinShown rider={rider} pin={f.shown} onClose={onClose} />;
  return (
    <Modal
      title={t('Reset PIN for {n}?', { n: rider.name })}
      sub={t('Their old PIN stops working. Set a new one and pass it on.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!!f.problem || reset.isPending}
            onClick={() => reset.mutate(f.pin)}
          >
            {t('Reset PIN')}
          </button>
        </>
      }
    >
      <PinField id="rpPin" pin={f.pin} setPin={f.setPin} problem={f.problem} />
    </Modal>
  );
}

const BLOCK_REASONS = [
  'Repeated cancellations',
  'Customer safety report',
  'Expired licence',
  'Payment problem',
  'Other',
];

export function BlockRiderModal({ rider, onClose }: { rider: PublicRider; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [why, setWhy] = useState(BLOCK_REASONS[0]!);
  const block = useMutation({
    mutationFn: () => ridersApi.block(rider.userId, why),
    onSuccess: () => {
      toast(t('{n} blocked', { n: rider.name }), 'ban');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });
  return (
    <Modal
      title={t('Block {n}?', { n: rider.name })}
      sub={t('They go offline and cannot get rides until unblocked.')}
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
        <label htmlFor="blkWhy">{t('Reason')}</label>
        <select id="blkWhy" value={why} onChange={(e) => setWhy(e.target.value)}>
          {BLOCK_REASONS.map((x) => (
            <option key={x} value={x}>
              {t(x)}
            </option>
          ))}
        </select>
      </div>
    </Modal>
  );
}

const DOC_REASONS = ['Photo is blurry', 'Document has expired', 'Name does not match'];

export function DocRejectModal({
  riderId,
  type,
  onClose,
}: {
  riderId: string;
  type: DocumentType;
  onClose: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [why, setWhy] = useState(DOC_REASONS[0]!);
  const reject = useMutation({
    mutationFn: () => ridersApi.rejectDocument(riderId, type, why),
    onSuccess: () => {
      toast(t('Rider asked to upload again'), 'send');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });
  return (
    <Modal
      title={t('Reject this document?')}
      sub={t('The rider sees the reason in the Pilot app and uploads it again.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button type="button" className="btn btn-danger" disabled={reject.isPending} onClick={() => reject.mutate()}>
            {t('Reject')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="dnWhy">{t('Reason')}</label>
        <select id="dnWhy" value={why} onChange={(e) => setWhy(e.target.value)}>
          {DOC_REASONS.map((x) => (
            <option key={x} value={x}>
              {t(x)}
            </option>
          ))}
        </select>
      </div>
    </Modal>
  );
}

export function MessageRiderModal({ rider, onClose }: { rider: PublicRider; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const send = useMutation({
    mutationFn: () => ridersApi.message(rider.userId, text.trim()),
    onSuccess: () => {
      toast(t("Message sent to the rider's app"), 'send');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
  });
  return (
    <Modal
      title={t('Message {n}', { n: rider.name })}
      sub={t("Shows in the rider's app as a notification.")}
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
        <label htmlFor="msgTx">{t('Message')}</label>
        <textarea id="msgTx" rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
    </Modal>
  );
}

export function AddRiderModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender>('m');
  const [her, setHer] = useState(false);
  const [cnic, setCnic] = useState('');
  const [license, setLicense] = useState('');
  const [err, setErr] = useState('');
  const add = useMutation({
    mutationFn: () =>
      ridersApi.create({
        phone: phone.replace(/\s|-/g, ''),
        name: name.trim(),
        her: gender === 'f' && her,
        gender,
        cnic: cnic.trim() || undefined,
        license: license.trim() || undefined,
      }),
    onSuccess: async (res) => {
      toast(t('{n} added. They can finish sign-up in the Pilot app.', { n: name.trim() }));
      onClose();
      navigate(paths.rider(res.userId));
    },
    onError: (e) => setErr(errMsg(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ridersKeys.all }),
  });
  const submit = () => {
    if (name.trim().length < 3 || !/^03\d{9}$/.test(phone.replace(/\D/g, ''))) {
      setErr(t('Enter a name and a phone number like 03001234567.'));
      return;
    }
    setErr('');
    add.mutate();
  };
  return (
    <Modal
      title={t('Add a rider')}
      sub={t('They get an SMS link to finish sign-up and upload documents in the Pilot app.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button type="button" className="btn btn-primary" disabled={add.isPending} onClick={submit}>
            {t('Add rider')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="arName">{t('Full name')}</label>
        <input id="arName" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="arPhone">{t('Phone number')}</label>
        <input
          id="arPhone"
          inputMode="tel"
          placeholder="03001234567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="arGender">{t('Gender')}</label>
        <select id="arGender" value={gender} onChange={(e) => setGender(e.target.value as Gender)}>
          <option value="m">{t('Male')}</option>
          <option value="f">{t('Female')}</option>
        </select>
      </div>
      {gender === 'f' && (
        <div className="field between">
          <b>RydeE Her</b>
          <Toggle on={her} label="RydeE Her" onChange={setHer} />
        </div>
      )}
      <div className="field">
        <label htmlFor="arCnic">{t('CNIC (optional)')}</label>
        <input id="arCnic" value={cnic} onChange={(e) => setCnic(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="arLic">{t('Driving licence number (optional)')}</label>
        <input id="arLic" value={license} onChange={(e) => setLicense(e.target.value)} />
      </div>
      <div className="small" style={{ color: 'var(--danger)', minHeight: 18 }} role="alert">
        {err}
      </div>
    </Modal>
  );
}
