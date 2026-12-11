import { useMutation } from '@tanstack/react-query';
import { pkDay } from '@/api/adapters';
import type { AdminExportDataset } from '@/api/admin-types';
import { isApiError } from '@/api/client';
import { exportsApi, type ExportFilters } from '@/api/exports';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';
import { DAY_MS } from '@/lib/dates';

const CODE_TEXT: Record<string, string> = {
  EXPORT_TOO_LARGE: 'Too many rows to export. Narrow the filter and try again.',
  RANGE_TOO_LARGE: 'Exports cover at most 31 days.',
};

// The backend builds the file and logs the export, so the CSV holds the whole filtered set, not just this page.
type Props = { dataset: AdminExportDataset; filters?: ExportFilters; lastDays?: number };

export function ExportButton({ dataset, filters = {}, lastDays }: Props) {
  const t = useT();
  const run = useMutation({
    mutationFn: () =>
      exportsApi.create(
        dataset,
        lastDays ? { ...filters, from: pkDay(Date.now() - (lastDays - 1) * DAY_MS), to: pkDay(Date.now()) } : filters,
      ),
    onSuccess: ({ url, rows }) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${dataset}.csv`;
      a.rel = 'noopener';
      a.click();
      toast(t('Exported {n} rows', { n: rows }));
    },
    onError: (e) => toast(isApiError(e) && CODE_TEXT[e.code] ? t(CODE_TEXT[e.code]!) : e.message, 'alert'),
  });
  return (
    <button type="button" className="btn btn-soft" disabled={run.isPending} onClick={() => run.mutate()}>
      <Icon name="download" /> {t('Export CSV')}
    </button>
  );
}
