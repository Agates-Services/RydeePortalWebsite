import { request } from './client';
import type { Ride, WalletTransaction } from './types';

export interface RefundBody {
  amount: number;
  reason: string;
}

export const walletApi = {
  refund: (rideId: string, b: RefundBody) =>
    request<{ ride: Ride; transaction: WalletTransaction; walletBalance: number }>(`/rides/${rideId}/refunds`, {
      method: 'POST',
      body: b,
    }),
};

export const refundable = (r: Ride) => Math.max(0, (r.payment?.fare ?? r.fare.amount) - (r.refunds?.total ?? 0));
