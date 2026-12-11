import { MutationCache, QueryClient } from '@tanstack/react-query';
import { isApiError } from '@/api/client';
import { toast } from '@/components/toast-store';
import { translate } from '@/i18n';
import { usePrefs } from '@/stores/prefs';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (count, err) => !(isApiError(err) && err.status >= 400 && err.status < 502) && count < 2,
        refetchOnWindowFocus: true,
      },
    },
    mutationCache: new MutationCache({
      onError: (err, _vars, _ctx, mutation) => {
        if (mutation.options.meta?.silent) return;
        const lang = usePrefs.getState().lang;
        toast(`${translate(lang, 'Could not save.')} ${err instanceof Error ? err.message : ''}`.trim(), 'alert');
      },
    }),
  });
}
