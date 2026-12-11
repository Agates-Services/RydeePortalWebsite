import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/design/Icon';
import type { IconName } from '@/design/icons';
import { useT } from '@/i18n';

interface KpiProps {
  icon: IconName;
  tone?: string;
  label: string;
  value: ReactNode;
  delta?: string;
  to?: string;
}

export function Kpi({ icon, tone = '', label, value, delta, to }: KpiProps) {
  const t = useT();
  const navigate = useNavigate();
  const down = delta?.startsWith('-') || delta?.startsWith('▼');
  const body = (
    <>
      <span className={`ki ${tone}`}>
        <Icon name={icon} />
      </span>
      <div>
        <div className="kl">{t(label)}</div>
        <div className="kv">{value}</div>
        {delta && <div className={`kd ${down ? 'down' : ''}`}>{delta}</div>}
      </div>
    </>
  );
  if (!to) return <div className="card kpi">{body}</div>;
  return (
    <button type="button" className="card kpi click" style={{ textAlign: 'start' }} onClick={() => navigate(to)}>
      {body}
    </button>
  );
}
