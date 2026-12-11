import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { customersKeys } from '@/api/customers';
import { rideQuery, ridesKeys } from '@/api/rides';
import { refundable, walletApi } from '@/api/wallet';
import { Modal } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { errMsg } from '@/features/riders/shared';
import { useT } from '@/i18n';
import { pkr } from '@/lib/format';

export function RefundModal({ rideId, onClose }: { rideId: string; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const { data: ride } = useQuery(rideQuery(rideId));
  const fare = ride?.payment?.fare ?? ride?.fare.amount ?? 0;
  const left = ride ? refundable(ride) : 0;
  const [amount, setAmount] = useState<string>('');
  const [reason, setReason] = useState('');
  const value = amount === '' ? Math.min(left, 40) : Number(amount);
  const valid = !!ride && Number.isInteger(value) && value > 0 && value <= left && reason.trim() !== '';

  const send = useMutation({
    mutationFn: () => walletApi.refund(rideId, { amount: value, reason: reason.trim() }),
    onSuccess: (out) => {
      qc.setQueryData(rideQuery(rideId).queryKey, out.ride);
      void qc.invalidateQueries({ queryKey: ridesKeys.all });
      void qc.invalidateQueries({ queryKey: customersKeys.all });
      toast(t('Refund of PKR {a} sent to {n}', { a: value, n: out.ride.customer.name }), 'undo');
      onClose();
    },
    onError: (e) => toast(errMsg(e), 'alert'),
  });

  return (
    <Modal
      title={t('Refund for {id}', { id: ride?.rideCode ?? '' })}
      sub={t('Paid {a}. The refund goes to their RydeE wallet.', { a: pkr(fare) })}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Go back')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!valid || send.isPending}
            onClick={() => send.mutate()}
          >
            {t('Send refund')}
          </button>
        </>
      }
    >
      {ride?.refunds && <p className="small muted">{t('Already refunded {a}.', { a: pkr(ride.refunds.total) })}</p>}
      <div className="field">
        <label htmlFor="rfAmt">{t('Amount (PKR)')}</label>
        <input
          id="rfAmt"
          type="number"
          min={1}
          max={left}
          value={amount === '' ? value : amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="rfWhy">{t('Reason')}</label>
        <input
          id="rfWhy"
          maxLength={200}
          placeholder={t('e.g. Longer route')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </Modal>
  );
}
