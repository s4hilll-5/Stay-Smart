import type { AppUser, Booking, BookingStatus, HotelSummary, PaymentMethod } from '../types';
import { hotelDetails } from '../data/catalog';
import { quote } from '../lib/pricing';
import { addDays, toISODate } from '../lib/format';
import { mulberry32 } from '../lib/random';

const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Ishaan', 'Arjun', 'Reyansh', 'Kabir', 'Rohan', 'Karthik', 'Siddharth', 'Ananya', 'Diya', 'Saanvi',
  'Aadhya', 'Ira', 'Meera', 'Priya', 'Kavya', 'Nisha', 'Pooja', 'Rahul', 'Harpreet', 'Gurpreet', 'Fatima', 'Imran', 'Joseph', 'Anjali',
  'Lakshmi', 'Venkat', 'Suresh', 'Neha', 'Tanvi', 'Riya', 'Manish', 'Deepak', 'Sneha', 'Farhan', 'Zoya', 'Tenzin', 'Lalremruati'];
const LAST = ['Sharma', 'Verma', 'Iyer', 'Nair', 'Reddy', 'Patel', 'Shah', 'Singh', 'Gill', 'Khan', 'Fernandes', 'Das', 'Banerjee',
  'Mukherjee', 'Rao', 'Menon', 'Pillai', 'Joshi', 'Kulkarni', 'Chopra', 'Malhotra', 'Bhat', 'Naidu', 'Thomas', 'Sinha', 'Mishra', 'Bora'];

// Relative demand by month (Jan..Dec): peak winter season, summer hill rush, monsoon dip.
const SEASON = [1.25, 1.1, 1.0, 0.85, 0.95, 0.9, 0.6, 0.6, 0.7, 1.05, 1.2, 1.45];

/** Builds a realistic year of bookings so the admin insights have something to show. Marked isSample. */
export function generateSampleBookings(hotels: HotelSummary[], admin: AppUser, count = 240): Booking[] {
  const rnd = mulberry32(20261014);
  const today = new Date();
  const featured = hotels.filter((h) => h.source === 'featured' || h.source === 'hosted');
  const others = hotels.filter((h) => h.source === 'osm' && h.rating >= 4.0 && h.reviews > 60);
  const pool: HotelSummary[] = [...featured, ...featured, ...pickSome(others, 90, rnd)];
  if (!pool.length) return [];

  // Pre-compute booking dates weighted by season.
  const days: { date: Date; w: number }[] = [];
  for (let i = 365; i >= -10; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const growth = 0.75 + 0.5 * ((365 - i) / 375); // business grows over the year
    days.push({ date: d, w: SEASON[d.getMonth()] * growth * (d.getDay() === 5 || d.getDay() === 6 ? 1.2 : 1) });
  }
  const totalW = days.reduce((s, d) => s + d.w, 0);

  const out: Booking[] = [];
  for (let i = 0; i < count; i++) {
    let r = rnd() * totalW;
    let created = days[0].date;
    for (const d of days) {
      r -= d.w;
      if (r <= 0) {
        created = d.date;
        break;
      }
    }
    const h = pool[Math.floor(rnd() * pool.length)];
    const details = hotelDetails(h);
    const room = details.rooms[Math.floor(rnd() * details.rooms.length)] ?? details.rooms[0];
    if (!room) continue;
    const lead = Math.floor(2 + rnd() * rnd() * 70);
    const checkIn = addDays(toISODate(created), lead);
    const nights = h.type === 'Hostel' ? 1 + Math.floor(rnd() * 3) : h.type === 'Villa' ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * rnd() * 5);
    const checkOut = addDays(checkIn, nights);
    const rooms = h.type === 'Villa' ? 1 : rnd() < 0.82 ? 1 : 2;
    const guests = Math.min(room.capacity * rooms, 1 + Math.floor(rnd() * 3) + (rooms - 1));
    const q = quote(room.price, nights, rooms);
    const past = checkOut <= toISODate(today);
    const cancelRoll = rnd();
    const status: BookingStatus = past ? (cancelRoll < 0.11 ? 'cancelled' : 'completed') : cancelRoll < 0.07 ? 'cancelled' : 'confirmed';
    const pm: PaymentMethod = rnd() < 0.55 ? 'upi' : rnd() < 0.7 ? 'card' : 'pay_at_hotel';
    const first = FIRST[Math.floor(rnd() * FIRST.length)];
    const last = LAST[Math.floor(rnd() * LAST.length)];
    const createdAt = created.getTime() + Math.floor(rnd() * 12 * 3600_000) + 8 * 3600_000;
    const id = 'SX' + Math.floor(rnd() * 36 ** 8).toString(36).toUpperCase().padStart(8, '0');
    out.push({
      id,
      userId: admin.uid,
      userName: `${first} ${last}`,
      userEmail: `${first}.${last}`.toLowerCase() + '@example.com',
      hotelId: h.id,
      hotelName: h.name,
      hotelCity: h.city,
      hotelState: h.state,
      hotelType: h.type,
      hotelImage: h.cover,
      hotelSource: h.source,
      ownerId: h.ownerId ?? null,
      roomId: room.id,
      roomName: room.name,
      checkIn,
      checkOut,
      nights,
      rooms,
      guests,
      pricePerNight: q.pricePerNight,
      subtotal: q.subtotal,
      gstRate: q.gstRate,
      gst: q.gst,
      total: q.total,
      status,
      paymentMethod: pm,
      paymentStatus: status === 'cancelled' && pm !== 'pay_at_hotel' ? 'refunded' : pm === 'pay_at_hotel' && !past ? 'pay_at_hotel' : 'paid',
      paymentRef: pm === 'pay_at_hotel' ? 'PAY-AT-HOTEL' : `pay_sample_${id.toLowerCase()}`,
      guestName: `${first} ${last}`,
      guestPhone: `+91 9${Math.floor(100000000 + rnd() * 899999999)}`,
      createdAt,
      cancelledAt: status === 'cancelled' ? createdAt + Math.floor(rnd() * 5 * 86_400_000) : null,
      isSample: true,
    });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

function pickSome<T>(arr: T[], n: number, rnd: () => number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  while (copy.length && out.length < n) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  return out;
}
