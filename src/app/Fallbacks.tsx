import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Empty } from '@/components/Empty';
import { useT } from '@/i18n';

export function PageLoading() {
  return <Empty text="Loading…" icon="clock" />;
}

export function NotFound() {
  const t = useT();
  return (
    <div className="card card-b">
      <Empty text="Page not found" />
      <div style={{ textAlign: 'center' }}>
        <Link to="/">{t('Go to dashboard')}</Link>
      </div>
    </div>
  );
}

export function ErrorPage() {
  const t = useT();
  const err = useRouteError();
  const msg = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : err instanceof Error ? err.message : '';
  return (
    <div className="content">
      <div className="card card-b">
        <Empty text="Something went wrong" icon="alert" />
        <p className="small muted" style={{ textAlign: 'center' }}>
          {msg}
        </p>
        <div style={{ textAlign: 'center' }}>
          <a href="/">{t('Reload')}</a>
        </div>
      </div>
    </div>
  );
}

export function QueryError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useT();
  return (
    <div className="banner red" role="alert">
      <span style={{ flex: 1 }}>
        {t('Could not load data.')} <span className="small">{error instanceof Error ? error.message : ''}</span>
      </span>
      {onRetry && (
        <button type="button" className="btn btn-soft btn-sm" onClick={onRetry}>
          {t('Try again')}
        </button>
      )}
    </div>
  );
}
