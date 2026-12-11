import { nf } from '@/lib/format';

export function Donut({ parts }: { parts: [string, number, string][] }) {
  const tot = parts.reduce((a, p) => a + p[1], 0) || 1;
  const p = (a: number, r: number) => [60 + r * Math.cos(a), 60 + r * Math.sin(a)] as const;
  const starts = parts.reduce<number[]>(
    (acc, [, v], i) => [...acc, (acc[i] ?? 0) + (v / tot) * Math.PI * 2],
    [-Math.PI / 2],
  );
  const arcs = parts.map(([label, v, c], i) => {
    const a0 = starts[i] ?? 0;
    const a1 = starts[i + 1] ?? a0;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = p(a0, 50);
    const [x1, y1] = p(a1, 50);
    const [x2, y2] = p(a1, 32);
    const [x3, y3] = p(a0, 32);
    return (
      <path
        key={label}
        d={`M${x0} ${y0}A50 50 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A32 32 0 ${large} 0 ${x3} ${y3}Z`}
        fill={c}
      >
        <title>{`${label}: ${nf(v)}`}</title>
      </path>
    );
  });
  return (
    <div className="row" style={{ gap: 20 }}>
      <svg viewBox="0 0 120 120" style={{ width: 120, height: 120 }}>
        {arcs}
      </svg>
      <div className="stack" style={{ gap: 6, fontSize: 13 }}>
        {parts.map(([label, v, c]) => (
          <span key={label}>
            <i
              style={{
                display: 'inline-block',
                width: 10,
                height: 10,
                borderRadius: 3,
                background: c,
                marginInlineEnd: 8,
              }}
            />
            {label} <b className="num">{Math.round((v / tot) * 100)}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}
