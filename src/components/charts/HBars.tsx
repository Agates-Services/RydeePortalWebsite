import { nf } from '@/lib/format';

export function HBars({ rows, format = nf }: { rows: [string, number][]; format?: (v: number) => string }) {
  const m = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <>
      {rows.map(([label, v]) => (
        <div className="hbar" key={label}>
          <span>{label}</span>
          <span className="t">
            <i style={{ width: `${(v / m) * 100}%` }} />
          </span>
          <b className="num right">{format(v)}</b>
        </div>
      ))}
    </>
  );
}
