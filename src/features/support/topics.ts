import type { TicketCategory } from '@/api/types';

export const TOPIC: Record<TicketCategory, string> = {
  ride: 'Ride issue',
  payment: 'Payment',
  rider: 'About rider',
  lost: 'Lost item',
  account: 'Account',
  other: 'Other',
};
