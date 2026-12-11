import { useRef, useState, type ReactNode } from 'react';
import { W, type Series } from './geometry';

export function Figure({
  h,
  sm,
  children,
}: {
  h: number;
  sm?: boolean;
  children: (tip: (text: string | null) => void) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  return (
    <div
      ref={ref}
      className={`fig ${sm ? 'sm' : ''}`}
      onMouseMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (r) setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onMouseLeave={() => setTip(null)}
    >
      <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none">
        {children(setTip)}
      </svg>
      <div className="tip" style={tip ? { display: 'block', left: pos.x, top: pos.y } : undefined}>
        {tip}
      </div>
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <div className="legend">
      {series.map((s) => (
        <span key={s.name}>
          <i style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}
