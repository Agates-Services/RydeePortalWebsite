import { nf } from '@/lib/format';
import { Figure, Legend } from './Figure';
import { B, L, R, T, W, short, type Series } from './geometry';

interface Props {
  series: Series[];
  labels: string[];
  h?: number;
  sm?: boolean;
  stack?: boolean;
  legend?: boolean;
}

export function BarChart({ series, labels, h: H = 230, sm, stack, legend = true }: Props) {
  const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.data[i] ?? 0), 0));
  const max = Math.max(1, ...(stack ? totals : series.flatMap((s) => s.data))) * 1.12;
  const bw = (W - L - R) / Math.max(1, labels.length);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  return (
    <>
      <Figure h={H} sm={sm}>
        {(tip) => (
          <>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" />
                <text x={L - 8} y={y(max * f) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
                  {short(max * f)}
                </text>
              </g>
            ))}
            {labels.map((l, i) => {
              let acc = 0;
              return (
                <g key={i}>
                  {series.map((s, k) => {
                    const v = s.data[i] ?? 0;
                    const w = stack ? bw * 0.6 : (bw * 0.7) / series.length;
                    const x0 = L + i * bw + (stack ? bw * 0.2 : bw * 0.15 + k * w);
                    const top = stack ? y(acc + v) : y(v);
                    const hh = stack ? y(acc) - y(acc + v) : y(0) - y(v);
                    acc += v;
                    return (
                      <rect key={s.name} x={x0} y={top} width={w - 2} height={Math.max(0, hh)} rx={3} fill={s.color} />
                    );
                  })}
                  <rect
                    x={L + i * bw}
                    y={T}
                    width={bw}
                    height={H - T - B}
                    fill="transparent"
                    onMouseEnter={() =>
                      tip(`${l}: ${series.map((s) => `${s.name} ${nf(s.data[i] ?? 0)}`).join(' · ')}`)
                    }
                    onMouseLeave={() => tip(null)}
                  />
                  {(labels.length <= 14 || i % 2 === 0) && (
                    <text x={L + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--muted)">
                      {l}
                    </text>
                  )}
                </g>
              );
            })}
          </>
        )}
      </Figure>
      {legend && <Legend series={series} />}
    </>
  );
}
