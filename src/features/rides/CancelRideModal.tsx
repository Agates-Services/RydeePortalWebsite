import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ridesApi, ridesKeys } from '@/api/rides';
import { Modal } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { useT } from '@/i18n';

const REASONS = ['Customer asked support to cancel', 'Rider has a problem', 'Safety concern', 'Other'];

export function CancelRideModal({
  rideId,
  rideCode,
  onClose,
}: {
  rideId: string;
  rideCode: string;
  onClose: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [reason, setReason] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => ridesApi.cancel(rideId, reason ?? undefined),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ridesKeys.all });
      toast(t('Ride {id} cancelled', { id: rideCode }), 'ban');
      onClose();
    },
    onError: (e) => toast(e instanceof Error ? e.message : t('Could not load data.'), 'alert'),
  });
  return (
    <Modal
      title={t('Cancel ride {id}?', { id: rideCode })}
      sub={t('The rider and the customer are told straight away.')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Keep ride')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!reason || cancel.isPending}
            onClick={() => cancel.mutate()}
          >
            {t('Cancel ride')}
          </button>
        </>
      }
    >
      <div className="stack" style={{ gap: 8 }}>
        {REASONS.map((r) => (
          <button
            key={r}
            type="button"
            className={`reason ${reason === r ? 'on' : ''}`}
            aria-pressed={reason === r}
            onClick={() => setReason(r)}
          >
            <span className="radio" />
            {t(r)}
          </button>
        ))}
      </div>
    </Modal>
  );
}
