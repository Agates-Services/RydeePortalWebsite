import { useState } from 'react';
import type { NewTicket } from '@/api/tickets';
import type { TicketCategory, TicketPriority } from '@/api/types';
import { Modal } from '@/components/Overlay';
import { useT } from '@/i18n';
import { TOPIC } from './topics';

export function NewTicketModal({
  rideCode = '',
  busy,
  onClose,
  onCreate,
}: {
  rideCode?: string;
  busy?: boolean;
  onClose: () => void;
  onCreate: (t: NewTicket) => void;
}) {
  const t = useT();
  const [subject, setSubject] = useState('');
  const [cat, setCat] = useState<TicketCategory>('ride');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [ride, setRide] = useState(rideCode);
  const [note, setNote] = useState('');

  const submit = () =>
    onCreate({
      from: 'customer',
      name: 'Walk-in customer',
      category: cat,
      priority,
      subject: subject.trim() || 'Ride did not go as expected',
      rideCode: ride.trim() || undefined,
      text: note.trim() || t('Ticket opened by support.'),
    });

  return (
    <Modal
      title={t('New ticket')}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Go back')}
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
            {t('Open ticket')}
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="ntSub">{t('Subject')}</label>
        <input
          id="ntSub"
          value={subject}
          placeholder={t('What is the problem?')}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="ntCat">{t('Topic')}</label>
          <select id="ntCat" value={cat} onChange={(e) => setCat(e.target.value as TicketCategory)}>
            {(Object.keys(TOPIC) as TicketCategory[]).map((c) => (
              <option key={c} value={c}>
                {t(TOPIC[c])}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ntPri">{t('Priority')}</label>
          <select id="ntPri" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
            <option value="medium">{t('Medium')}</option>
            <option value="high">{t('High')}</option>
            <option value="low">{t('Low')}</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="ntRide">{t('Ride ID (optional)')}</label>
        <input id="ntRide" value={ride} onChange={(e) => setRide(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="ntNote">{t('Note')}</label>
        <textarea id="ntNote" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}
