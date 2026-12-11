import { useMemo, useState, type ReactNode } from 'react';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { Empty } from './Empty';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  csv?: (row: T) => string | number;
  align?: 'right';
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  empty?: string;
  loading?: boolean;
  footer?: ReactNode;
}

type Sort = { key: string; dir: 1 | -1 } | null;

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  pageSize = 10,
  empty,
  loading,
  footer,
}: DataTableProps<T>) {
  const t = useT();
  const [sort, setSort] = useState<Sort>(null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!sort || !col?.sortValue) return rows;
    const v = col.sortValue;
    return [...rows].sort((a, b) => {
      const x = v(a);
      const y = v(b);
      return (x > y ? 1 : x < y ? -1 : 0) * sort.dir;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pg = Math.min(page, pages - 1);
  const view = sorted.slice(pg * pageSize, pg * pageSize + pageSize);

  const toggleSort = (key: string) =>
    setSort((s) => (s?.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  return (
    <div className="card">
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    className={`${c.sortValue ? 'sort' : ''} ${c.align === 'right' ? 'r' : ''}`}
                    aria-sort={active ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}
                    onClick={c.sortValue ? () => toggleSort(c.key) : undefined}
                  >
                    {t(c.header)}
                    {active ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {view.length ? (
              view.map((r) => (
                <tr
                  key={rowKey(r)}
                  className={onRowClick ? 'click' : ''}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(r) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={c.align === 'right' ? 'r' : ''}>
                      {c.cell(r)}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length}>
                  <Empty text={loading ? 'Loading…' : empty} icon={loading ? 'clock' : 'search'} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {sorted.length > pageSize && (
        <div className="pager">
          <span>
            {t('{a}–{b} of {n}', {
              a: pg * pageSize + 1,
              b: Math.min(sorted.length, pg * pageSize + pageSize),
              n: sorted.length,
            })}
          </span>
          <span className="pg">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              aria-label={t('Previous page')}
              disabled={pg === 0}
              onClick={() => setPage(pg - 1)}
            >
              <Icon name="back" className="rflip" />
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              aria-label={t('Next page')}
              disabled={pg >= pages - 1}
              onClick={() => setPage(pg + 1)}
            >
              <Icon name="chev" className="rflip" />
            </button>
          </span>
        </div>
      )}
      {footer}
    </div>
  );
}
