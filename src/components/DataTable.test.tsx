import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DataTable, type Column } from './DataTable';

type Row = { id: string; name: string; n: number };
const rows: Row[] = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, name: `Name ${i}`, n: 12 - i }));
const cols: Column<Row>[] = [
  { key: 'name', header: 'Name', cell: (r) => r.name },
  { key: 'n', header: 'Count', cell: (r) => r.n, sortValue: (r) => r.n },
];

const bodyRows = () => within(screen.getAllByRole('rowgroup')[1]!).getAllByRole('row');

it('pages rows', async () => {
  render(<DataTable columns={cols} rows={rows} rowKey={(r) => r.id} pageSize={5} />);
  expect(bodyRows()).toHaveLength(5);
  expect(screen.getByText('1–5 of 12')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByText('Name 5')).toBeInTheDocument();
});

it('sorts by a sortable column and flips direction', async () => {
  render(<DataTable columns={cols} rows={rows} rowKey={(r) => r.id} pageSize={20} />);
  const header = screen.getByRole('columnheader', { name: 'Count' });
  await userEvent.click(header);
  expect(header).toHaveAttribute('aria-sort', 'ascending');
  expect(within(bodyRows()[0]!).getByText('1')).toBeInTheDocument();
  await userEvent.click(header);
  expect(header).toHaveAttribute('aria-sort', 'descending');
  expect(within(bodyRows()[0]!).getByText('12')).toBeInTheDocument();
});

it('opens rows by click and keyboard', async () => {
  const onRowClick = vi.fn();
  render(<DataTable columns={cols} rows={rows.slice(0, 1)} rowKey={(r) => r.id} onRowClick={onRowClick} />);
  const row = bodyRows()[0]!;
  await userEvent.click(row);
  row.focus();
  await userEvent.keyboard('{Enter}');
  expect(onRowClick).toHaveBeenCalledTimes(2);
});

it('shows the empty state', () => {
  render(<DataTable columns={cols} rows={[]} rowKey={(r) => r.id} empty="Nothing here" />);
  expect(screen.getByText('Nothing here')).toBeInTheDocument();
});
