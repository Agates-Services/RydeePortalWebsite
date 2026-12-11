import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { LangSwitch } from '@/app/LangSwitch';
import { CityArt } from '@/components/map/CityArt';
import { Logo } from '@/design/Logo';
import { useT } from '@/i18n';
import { useSession } from '@/stores/session';
import { loginErrorKey, useLogin } from './useLogin';

const DEV_ACCOUNTS = [
  ['03007654321', 'admin1234', 'Admin', 'Everything, including staff, money and settings'],
  ['03007654322', 'operator1234', 'Operator', 'Live operations, riders, customers, support'],
] as const;

export function LoginPage() {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSession((s) => s.user);
  const token = useSession((s) => s.token);
  const [phone, setPhone] = useState('');
  const [secret, setSecret] = useState('');
  const login = useLogin();

  useEffect(() => {
    document.title = `${t('Sign in')} · RydeE Admin`;
  }, [t]);

  if (token && user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/' ? from : paths.dashboard} replace />;
  }

  const submit = (p: string, s: string) =>
    login.mutate({ phone: p.trim(), secret: s }, { onSuccess: () => navigate(paths.dashboard, { replace: true }) });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(phone, secret);
  };

  return (
    <div className="login">
      <div className="art">
        <div className="row" style={{ gap: 12, font: '800 22px var(--f)' }}>
          <Logo className="" style={{ width: 44, height: 44, background: '#fff', borderRadius: 12, padding: 4 }} />
          RydeE
        </div>
        <div>
          <h2>{t('Run every ride, rider and customer from one place.')}</h2>
          <p>{t('Live rides, ride requests, riders, customers, support, safety and payments for the RydeE apps.')}</p>
        </div>
        <div className="small" style={{ color: 'var(--side-muted)' }} />
        <div className="mapdeco">
          <CityArt />
        </div>
      </div>
      <div className="form">
        <form className="box" onSubmit={onSubmit} noValidate>
          <LangSwitch style={{ width: 'max-content', marginBottom: 28 }} />
          <h1>{t('Sign in')}</h1>
          <p className="muted" style={{ margin: '0 0 22px' }}>
            {t('Use your RydeE staff phone number.')}
          </p>
          <div className="field">
            <label htmlFor="lgPhone">{t('Phone number')}</label>
            <input
              id="lgPhone"
              inputMode="tel"
              autoComplete="username"
              placeholder="03XX XXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="lgPass">{t('Password')}</label>
            <input
              id="lgPass"
              type="password"
              autoComplete="current-password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          </div>
          <div className="small" role="alert" style={{ color: 'var(--danger)', minHeight: 18 }}>
            {login.isError ? t(loginErrorKey(login.error)) : ''}
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', height: 46 }}
            disabled={login.isPending}
          >
            {t(login.isPending ? 'Signing in…' : 'Sign in')}
          </button>
          {import.meta.env.DEV && (
            <div className="demo">
              <div className="small muted" style={{ marginTop: 6 }}>
                {t('Demo accounts (tap to sign in)')}
              </div>
              {DEV_ACCOUNTS.map(([p, pw, role, desc]) => (
                <button key={p} type="button" onClick={() => submit(p, pw)} disabled={login.isPending}>
                  <span className="avatar sm" style={{ background: 'var(--brand)' }}>
                    {role[0]}
                  </span>
                  <span>
                    <b>
                      {t(role)} · {p}
                    </b>
                    <span>{t(desc)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
