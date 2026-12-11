import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ridersApi, ridersKeys, type PatchRiderBody } from '@/api/riders';
import { ridesKeys } from '@/api/rides';
import type { PublicRider } from '@/api/types';
import { toast } from '@/components/toast-store';
import { Toggle } from '@/components/Toggle';
import { useT } from '@/i18n';
import { changes, validate, type Field, type Values } from './profileForm';
import { errMsg } from './shared';

export function RiderProfile({ rider }: { rider: PublicRider }) {
  const initial: Values = {
    name: rider.name,
    phone: rider.phone,
    gender: rider.gender ?? '',
    email: rider.email ?? '',
    dob: rider.dob ?? '',
    address: rider.address ?? '',
    cnic: rider.cnic ?? '',
    license: rider.license ?? '',
    vehicle: rider.vehicle ?? '',
    plate: rider.plate ?? '',
    her: rider.her ?? false,
  };
  return <ProfileForm key={JSON.stringify(initial)} rider={rider} initial={initial} />;
}

function ProfileForm({ rider, initial }: { rider: PublicRider; initial: Values }) {
  const t = useT();
  const qc = useQueryClient();
  const [base, setBase] = useState(initial);
  const [v, setV] = useState(initial);
  const [tried, setTried] = useState(false);
  const errors = validate(v);
  const patch = changes(base, v);
  const dirty = Object.keys(patch).length > 0;

  const save = useMutation({
    mutationFn: async (body: PatchRiderBody) => {
      const updated = await ridersApi.patch(rider.userId, body, rider.version);
      return updated;
    },
    onSuccess: (updated) => {
      qc.setQueryData(ridersKeys.detail(rider.userId), updated);
      setBase(v);
      setTried(false);
      toast(t('Profile saved'));
    },
    onError: (e) => toast(errMsg(e), 'alert'),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ridersKeys.all }),
        qc.invalidateQueries({ queryKey: ridesKeys.all }),
      ]),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length || !dirty) return;
    save.mutate(patch);
  };

  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const err = (k: keyof Values) => (tried ? errors[k] : undefined);
  const input = (k: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const id = `rp-${k}`;
    const msg = err(k);
    return (
      <div className="field">
        <label htmlFor={id}>{t(label)}</label>
        <input
          id={id}
          value={v[k]}
          onChange={set(k)}
          aria-invalid={msg ? true : undefined}
          aria-describedby={msg ? `${id}-err` : undefined}
          {...props}
        />
        {msg && (
          <span id={`${id}-err`} className="err">
            {t(msg)}
          </span>
        )}
      </div>
    );
  };

  return (
    <form className="card card-b" onSubmit={submit} noValidate>
      <div className="grid g2" style={{ gap: '0 16px' }}>
        {input('name', 'Full name', { autoComplete: 'off', required: true })}
        <div className="field between">
          <b>RydeE Her</b>
          <Toggle on={v.her} label="RydeE Her" onChange={(her) => setV((s) => ({ ...s, her }))} />
        </div>
        {input('phone', 'Phone number', { type: 'tel', inputMode: 'tel', autoComplete: 'off', required: true })}
        <div className="field">
          <label htmlFor="rp-gender">{t('Gender')}</label>
          <select id="rp-gender" value={v.gender} onChange={set('gender')}>
            {base.gender === '' && <option value="">—</option>}
            <option value="m">{t('Male')}</option>
            <option value="f">{t('Female')}</option>
          </select>
        </div>
        {input('email', 'Email', { type: 'email', inputMode: 'email' })}
        {input('dob', 'Date of birth', { type: 'date' })}
        {input('cnic', 'CNIC', { placeholder: '35202-1234567-1', inputMode: 'numeric' })}
        {input('license', 'Driving licence number')}
        {input('vehicle', 'Vehicle', { placeholder: 'Honda CD 70' })}
        {input('plate', 'Number plate', { placeholder: 'LE21-1234' })}
        {input('address', 'Address')}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="btn btn-primary" disabled={!dirty || save.isPending}>
          {t('Save changes')}
        </button>
        <button type="button" className="btn btn-soft" disabled={!dirty || save.isPending} onClick={() => setV(base)}>
          {t('Discard')}
        </button>
      </div>
    </form>
  );
}
