/**
 * GST on hotel accommodation in India (effective 22 September 2025):
 *  - room tariff up to ₹7,500 per unit per day  -> 5% (without input tax credit)
 *  - room tariff above ₹7,500 per unit per day  -> 18%
 * The slab is decided by the price of one room for one night.
 * Keep this in sync with validMoney() in firestore.rules.
 */
export const GST_THRESHOLD = 7500;

export function gstRateFor(pricePerNight: number): 5 | 18 {
  return pricePerNight <= GST_THRESHOLD ? 5 : 18;
}

export interface Quote {
  pricePerNight: number;
  nights: number;
  rooms: number;
  subtotal: number;
  gstRate: 5 | 18;
  gst: number;
  total: number;
}

export function quote(pricePerNight: number, nights: number, rooms: number): Quote {
  const subtotal = Math.round(pricePerNight) * nights * rooms;
  const gstRate = gstRateFor(pricePerNight);
  const gst = Math.round((subtotal * gstRate) / 100);
  return { pricePerNight: Math.round(pricePerNight), nights, rooms, subtotal, gstRate, gst, total: subtotal + gst };
}

/** Stay-Smart's commission on partner stays, used in admin insights. Your own hosted stays keep 100%. */
export const PLATFORM_COMMISSION = 0.15;
