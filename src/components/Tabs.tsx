import { useT } from '@/i18n';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

interface SegmentProps<K extends string> {
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
}

export function Tabs<K extends string>({ items, value, onChange }: SegmentProps<K>) {
  const t = useT();
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          role="tab"
          aria-selected={value === it.key}
          className={value === it.key ? 'on' : ''}
          onClick={() => onChange(it.key)}
        >
          {t(it.label)} {it.count !== undefined && <span className="c">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Chips<K extends string>({
  items,
  value,
  onChange,
  style,
}: SegmentProps<K> & { style?: React.CSSProperties }) {
  const t = useT();
  return (
    <div className="chips" style={style}>
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          aria-pressed={value === it.key}
          className={`chip ${value === it.key ? 'on' : ''}`}
          onClick={() => onChange(it.key)}
        >
          {t(it.label)} {it.count !== undefined && <span className="c">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}
