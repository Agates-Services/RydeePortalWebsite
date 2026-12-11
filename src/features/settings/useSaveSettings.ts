import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@/api/client';
import { settingsApi, settingsKeys, type FaresInput, type SettingsPatch } from '@/api/settings';
import { toast } from '@/components/toast-store';
import { useT } from '@/i18n';

export function changedFields<T extends object>(initial: T, next: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => initial[k as keyof T] !== v)) as Partial<T>;
}

type Save = { version: number; patch: SettingsPatch; fares: FaresInput | null };

// Settings and fares share one version, so the fares save uses the version the settings save returned.
export function useSaveSettings() {
  const t = useT();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ version, patch, fares }: Save) => {
      let v = version;
      if (Object.keys(patch).length > 0) v = (await settingsApi.update(v, patch)).version;
      if (fares) await settingsApi.saveFares(v, fares);
    },
    onSuccess: () => toast(t('Settings saved')),
    onError: (e) => {
      if (isApiError(e, 'CONFLICT') || isApiError(e, 'VERSION_CONFLICT'))
        toast(t('Someone else changed these settings. The latest values are shown.'), 'alert');
      else toast(e.message, 'alert');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}
