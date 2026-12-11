import type { ReactNode } from 'react';

interface PageHeadProps {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  crumb?: ReactNode;
}

export function PageHead({ title, sub, actions, crumb }: PageHeadProps) {
  return (
    <>
      {crumb && <div className="crumb">{crumb}</div>}
      <div className="ph">
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="acts">{actions}</div>}
      </div>
    </>
  );
}
