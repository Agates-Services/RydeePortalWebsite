import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PageHead } from '@/components/PageHead';
import { toast } from '@/components/toast-store';
import { useT } from '@/i18n';
import { useSession } from '@/stores/session';

const MIN_PASSWORD = 8;

function passwordError(e: Error, t: ReturnType<typeof useT>) {
  if (isApiError(e, 'WRONG_PASSWORD')) return t('Current password is wrong.');
  if (isApiError(e, 'PASSWORD_UNCHANGED')) return t('New password must be different from the current one.');
  if (isApiError(e, 'WEAK_PASSWORD'))
    return t('New password needs at least {n} characters.', { n: Number(e.details?.minLength ?? MIN_PASSWORD) });
  return e.message;
}

export function ProfilePage() {
  const t = useT();
  const user = useSession((s) => s.user)!;
  const updateUser = useSession((s) => s.updateUser);
  const mustChange = user.mustChangePassword;

  const [name, setName] = useState(user.name);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');

  const saveName = useMutation({
    mutationFn: authApi.updateMe,
    onSuccess: (me) => {
      updateUser(me);
      toast(t('Saved'));
    },
    onError: (e) => toast(e.message, 'alert'),
  });

  const changePw = useMutation({
    mutationFn: async () => {
      await authApi.changePassword(current, next);
      return authApi.me();
    },
    onSuccess: (me) => {
      setCurrent('');
      setNext('');
      updateUser(me);
      toast(t('Password updated'), 'lock');
    },
    onError: (e) => toast(passwordError(e, t), 'alert'),
  });

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length > 1) saveName.mutate(n);
  };
  const submitPw = (e: FormEvent) => {
    e.preventDefault();
    if (next.length < MIN_PASSWORD) {
      toast(t('New password needs at least {n} characters.', { n: MIN_PASSWORD }), 'alert');
      return;
    }
    changePw.mutate();
  };

  return (
    <>
      <PageHead title={t('My profile')} />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <form className="card card-b" onSubmit={submitName}>
          <div className="row" style={{ marginBottom: 16 }}>
            <Avatar person={{ name: user.name, color: '#00A499' }} size="lg" />
            <div>
              <b style={{ fontSize: 18 }}>{user.name}</b>
              <div className="muted">
                {user.roleName && `${t(user.roleName)} · `}
                {user.phone}
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor="pName">{t('Full name')}</label>
            <input id="pName" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saveName.isPending || mustChange}>
            {t('Save')}
          </button>
        </form>
        <form className="card card-b" onSubmit={submitPw}>
          <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>
            {t(mustChange ? 'Set a new password to continue.' : 'Change password')}
          </h3>
          <div className="field">
            <label htmlFor="pw1">{t('Current password')}</label>
            <input
              id="pw1"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pw2">{t('New password')}</label>
            <input
              id="pw2"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-soft" disabled={changePw.isPending || !current || !next}>
            {t('Update password')}
          </button>
        </form>
      </div>
    </>
  );
}
