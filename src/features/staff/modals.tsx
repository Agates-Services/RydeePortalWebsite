import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { rolesApi, staffApi, staffKeys, type Role, type Staff } from '@/api/staff';
import { Modal } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { staffErr } from './shared';

const Back = ({ onClose }: { onClose: () => void }) => {
  const t = useT();
  return (
    <button type="button" className="btn btn-soft" onClick={onClose}>
      {t('Go back')}
    </button>
  );
};

const Err = ({ text }: { text: string }) => (
  <div className="small" role="alert" style={{ color: 'var(--danger)', minHeight: 18 }}>
    {text}
  </div>
);

const RoleOptions = ({ roles }: { roles: Role[] }) => {
  const t = useT();
  return (
    <>
      {roles.map((r) => (
        <option key={r.id} value={r.id}>
          {t(r.name)}
        </option>
      ))}
    </>
  );
};

export function AddStaffModal({ roles, pwMinLen, onClose }: { roles: Role[]; pwMinLen: number; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', phone: '', email: '', roleId: roles[0]?.id ?? '', password: '' });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const create = useMutation({
    mutationFn: () =>
      staffApi.create({
        name: f.name.trim(),
        phone: f.phone.replace(/\s/g, ''),
        roleId: f.roleId,
        temporaryPassword: f.password,
        ...(f.email.trim() ? { email: f.email.trim() } : {}),
      }),
    onSuccess: async (s) => {
      await qc.invalidateQueries({ queryKey: staffKeys.all });
      onClose();
      toast(t('Added {n}. They must change this password at first sign-in.', { n: s.name }), 'send');
    },
    onError: (e) => setErr(t(staffErr(e))),
  });

  const submit = () => {
    if (f.name.trim().length < 3 || !/^03\d{9}$/.test(f.phone.replace(/\D/g, ''))) {
      setErr(t('Enter a name and an 11-digit phone number like 03001234567.'));
      return;
    }
    if (f.password.length < pwMinLen) {
      setErr(t('The temporary password needs at least {n} characters.', { n: pwMinLen }));
      return;
    }
    setErr('');
    create.mutate();
  };

  return (
    <Modal
      title={t('Add staff')}
      sub={t('They sign in with this phone number and change the password themselves.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button type="button" className="btn btn-primary" disabled={create.isPending} onClick={submit}>
            <Icon name="send" className="rflip" /> {t('Add staff')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="stName">{t('Full name')}</label>
        <input id="stName" value={f.name} onChange={set('name')} />
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="stPhone">{t('Phone number')}</label>
          <input id="stPhone" inputMode="tel" placeholder="03001234567" value={f.phone} onChange={set('phone')} />
        </div>
        <div className="field">
          <label htmlFor="stEmail">{t('Email (optional)')}</label>
          <input id="stEmail" type="email" placeholder="name@rydee.pk" value={f.email} onChange={set('email')} />
        </div>
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="stRole">{t('Role')}</label>
          <select id="stRole" value={f.roleId} onChange={set('roleId')}>
            <RoleOptions roles={roles} />
          </select>
        </div>
        <div className="field">
          <label htmlFor="stPw">{t('Temporary password')}</label>
          <input id="stPw" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} />
          <span className="hint">{t('At least {n} characters.', { n: pwMinLen })}</span>
        </div>
      </div>
      <Err text={err} />
    </Modal>
  );
}

export function EditStaffModal({
  staff,
  roles,
  isSelf,
  onClose,
}: {
  staff: Staff;
  roles: Role[];
  isSelf: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [name, setName] = useState(staff.name);
  const [email, setEmail] = useState(staff.email);
  const [roleId, setRoleId] = useState(staff.roleId);
  const [err, setErr] = useState('');

  const save = useMutation({
    mutationFn: () =>
      staffApi.patch(staff.id, {
        name: name.trim(),
        email: email.trim(),
        ...(isSelf || roleId === staff.roleId ? {} : { roleId }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: staffKeys.all });
      toast(t('Saved'));
      onClose();
    },
    onError: (e) => setErr(t(staffErr(e))),
  });

  return (
    <Modal
      title={t('Edit {n}', { n: staff.name })}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={save.isPending}
            onClick={() => (name.trim().length < 3 ? setErr(t('Enter a name.')) : save.mutate())}
          >
            {t('Save')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="esName">{t('Full name')}</label>
        <input id="esName" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="esEmail">{t('Email')}</label>
        <input id="esEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="esRole">{t('Role')}</label>
        <select id="esRole" value={roleId} disabled={isSelf} onChange={(e) => setRoleId(e.target.value)}>
          <RoleOptions roles={roles} />
        </select>
        {isSelf && <span className="hint">{t('You cannot change your own role. Ask another admin.')}</span>}
      </div>
      <Err text={err} />
    </Modal>
  );
}

export function ResetPasswordModal({
  staff,
  pwMinLen,
  onClose,
}: {
  staff: Staff;
  pwMinLen: number;
  onClose: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');

  const reset = useMutation({
    mutationFn: () => staffApi.resetPassword(staff.id, pw),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: staffKeys.all });
      toast(t('New password set. {n} must change it at the next sign-in.', { n: staff.name }), 'lock');
      onClose();
    },
    onError: (e) => setErr(t(staffErr(e))),
  });

  return (
    <Modal
      title={t('Reset password for {n}', { n: staff.name })}
      sub={t('Tell them this password yourself. All their other sign-ins end now.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={reset.isPending}
            onClick={() =>
              pw.length < pwMinLen
                ? setErr(t('The temporary password needs at least {n} characters.', { n: pwMinLen }))
                : reset.mutate()
            }
          >
            {t('Reset password')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="rsPw">{t('Temporary password')}</label>
        <input id="rsPw" type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} />
        <span className="hint">{t('At least {n} characters.', { n: pwMinLen })}</span>
      </div>
      <Err text={err} />
    </Modal>
  );
}

export function RoleModal({ role, onClose }: { role?: Role; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [name, setName] = useState(role?.name ?? '');
  const [desc, setDesc] = useState(role?.description ?? '');
  const [copyFrom, setCopyFrom] = useState('');
  const [err, setErr] = useState('');

  const save = useMutation({
    mutationFn: () =>
      role
        ? rolesApi.patch(role.id, { name: name.trim(), description: desc.trim() })
        : rolesApi.create({ name: name.trim(), description: desc.trim(), ...(copyFrom && { copyFrom }) }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: staffKeys.roles });
      toast(t('Role {r} saved', { r: r.name }), 'shield');
      onClose();
    },
    onError: (e) => setErr(t(staffErr(e))),
  });

  const roles = qc.getQueryData<Role[]>(staffKeys.roles) ?? [];

  return (
    <Modal
      title={role ? t('Edit role') : t('New role')}
      sub={t('After saving, switch its areas on in the table.')}
      onClose={onClose}
      actions={
        <>
          <Back onClose={onClose} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={save.isPending}
            onClick={() => (name.trim().length < 3 ? setErr(t('Enter a role name.')) : save.mutate())}
          >
            {t('Save')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="roName">{t('Role name')}</label>
        <input
          id="roName"
          value={name}
          placeholder={t('e.g. Area manager')}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="roDesc">{t('What this role is for')}</label>
        <input id="roDesc" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>
      {!role && (
        <div className="field">
          <label htmlFor="roCopy">{t('Start with the same access as')}</label>
          <select id="roCopy" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            <option value="">{t('Nothing (only the live map)')}</option>
            {roles
              .filter((r) => r.id !== 'admin')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {t(r.name)}
                </option>
              ))}
          </select>
        </div>
      )}
      <Err text={err} />
    </Modal>
  );
}
