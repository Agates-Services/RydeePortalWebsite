import { nf } from '@/lib/format';
import { Figure, Legend } from './Figure';
import { B, L, R, T, W, short, type Series } from './geometry';

interface Props {
  series: Series[];
  labels: string[];
  h?: number;
  sm?: boolean;
  legend?: boolean;
}

export function LineChart({ series, labels, h: H = 230, sm, legend = true }: Props) {
  const max = Math.max(1, ...series.flatMap((s) => s.data)) * 1.15;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, labels.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const step = Math.ceil(labels.length / 8);
  const slot = (W - L - R) / Math.max(1, labels.length);
  return (
    <>
      <Figure h={H} sm={sm}>
        {(tip) => (
          <>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <g key={f}>
                <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" />
                <text x={L - 8} y={y(max * f) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
                  {short(max * f)}
                </text>
              </g>
            ))}
            {series.map((s) => {
              const d = s.data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
              return (
                <g key={s.name}>
                  {s.fill && (
                    <path d={`${d} L${x(s.data.length - 1)} ${y(0)} L${x(0)} ${y(0)}Z`} fill={s.color} opacity={0.12} />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
            {labels.map((l, i) =>
              (i % step === 0 && labels.length - 1 - i >= step / 2) || i === labels.length - 1 ? (
                <text key={`l${i}`} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--muted)">
                  {l}
                </text>
              ) : null,
            )}
            {labels.map((l, i) => (
              <rect
                key={`h${i}`}
                x={x(i) - slot / 2}
                y={T}
                width={slot}
                height={H - T - B}
                fill="transparent"
                onMouseEnter={() => tip(`${l}: ${series.map((s) => `${s.name} ${nf(s.data[i] ?? 0)}`).join(' · ')}`)}
                onMouseLeave={() => tip(null)}
              />
            ))}
          </>
        )}
      </Figure>
      {legend && <Legend series={series} />}
    </>
  );
}
