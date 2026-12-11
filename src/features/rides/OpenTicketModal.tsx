import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ticketsApi, ticketsKeys } from '@/api/tickets';
import type { Ride } from '@/api/types';
import { Modal } from '@/components/Overlay';
import { toast } from '@/components/toast-store';
import { useT } from '@/i18n';

export function OpenTicketModal({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const create = useMutation({
    mutationFn: () =>
      ticketsApi.create({
        from: 'customer',
        userId: ride.customer.userId,
        rideId: ride.rideId,
        category: 'ride',
        priority: 'medium',
        subject: subject.trim(),
        text: text.trim() || subject.trim(),
      }),
    onSuccess: (ticket) => {
      void qc.invalidateQueries({ queryKey: ticketsKeys.all });
      toast(t('Ticket {id} created', { id: ticket.code }), 'ticket');
      onClose();
    },
    onError: (e) => toast(e.message, 'alert'),
  });
  return (
    <Modal
      title={t('New ticket')}
      sub={t('Ride') + ' ' + ride.rideCode}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Go back')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!subject.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {t('Create ticket')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="tkSubject">{t('Subject')}</label>
        <input id="tkSubject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="tkText">{t('Details')}</label>
        <textarea id="tkText" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
    </Modal>
  );
}
