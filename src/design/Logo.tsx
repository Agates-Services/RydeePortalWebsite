import type { CSSProperties } from 'react';
import { LOGO_PATHS, LOGO_VIEWBOX } from './logo-paths';

export function Logo({ className = 'logo', style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg
      className={className}
      style={style}
      viewBox={LOGO_VIEWBOX}
      role="img"
      aria-label="RydeE"
      dangerouslySetInnerHTML={{ __html: LOGO_PATHS }}
    />
  );
}
