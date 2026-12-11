import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ridesApi } from '@/api/rides';
import { paths } from '@/app/paths';
import { toast } from '@/components/toast-store';
import { useT } from '@/i18n';

export function useOpenRideByCode() {
  const t = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  return async (code: string) => {
    try {
      const ride = await qc.fetchQuery({
        queryKey: ['rides', 'by-code', code],
        queryFn: () => ridesApi.byCode(code),
        staleTime: 60_000,
      });
      navigate(paths.ride(ride.rideId));
    } catch {
      toast(t('Ride not found'), 'alert');
    }
  };
}
