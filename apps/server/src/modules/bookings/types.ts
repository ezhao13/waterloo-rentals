import type { BookingRow } from '../../db/types.js';

export interface CheckoutSessionParent {
  booking: BookingRow;
  url: string;
}
