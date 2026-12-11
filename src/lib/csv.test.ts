import { expect, it } from 'vitest';
import type { Column } from '@/components/DataTable';
import { toCsv } from './csv';

it('exports only csv columns and escapes quotes', () => {
  const cols: Column<{ n: string; v: number }>[] = [
    { key: 'n', header: 'Name', cell: (r) => r.n, csv: (r) => r.n },
    { key: 'x', header: 'Hidden', cell: () => null },
    { key: 'v', header: 'Value', cell: (r) => r.v, csv: (r) => r.v },
  ];
  expect(toCsv(cols, [{ n: 'Ali "A"', v: 3 }])).toBe('"Name","Value"\n"Ali ""A""","3"');
});
