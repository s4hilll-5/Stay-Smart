import type { AppUser, Booking, BookingStatus, Hotel, HotelSummary } from '../types';
import type { Backend, NewBooking } from './backend';
import { generateSampleBookings } from './sampleData';
import { bookingCode } from '../lib/random';
import { ADMIN_EMAILS } from '../lib/firebase';

/**
 * Demo backend: same contract as Firebase, stored in this browser's localStorage.
 * Passwords are SHA-256 hashed, but this is for local demos only — use Firebase for real users.
 */
interface StoredUser extends AppUser {
  passHash: string;
}

const K = {
  users: 'ss:users',
  session: 'ss:session',
  hotels: 'ss:hotels',
  bookings: 'ss:bookings',
  seeded: 'ss:seeded-v1',
};

export const DEMO_ADMIN = { email: 'admin@staysmart.in', password: 'Admin@123', name: 'Stay-Smart Admin' };
export const DEMO_GUEST = { email: 'guest@staysmart.in', password: 'Guest@123', name: 'Riya Sharma' };

const mem = new Map<string, string>();
function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key) ?? mem.get(key) ?? null;
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    const raw = mem.get(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  }
}
function write(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  mem.set(key, raw);
  try {
    localStorage.setItem(key, raw);
  } catch (e) {
    if ((e as DOMException)?.name === 'QuotaExceededError') {
      throw new Error('This browser’s storage is full. Remove some uploaded photos or connect Firebase.');
    }
  }
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const AUTH_EVENT = 'ss-auth-change';

function publicUser(u: StoredUser): AppUser {
  const { passHash: _omit, ...rest } = u;
  void _omit;
  return rest;
}

async function ensureSeedUsers() {
  const users = read<StoredUser[]>(K.users, []);
  let changed = false;
  for (const [acct, role] of [
    [DEMO_ADMIN, 'admin'],
    [DEMO_GUEST, 'guest'],
  ] as const) {
    if (!users.some((u) => u.email === acct.email)) {
      users.push({
        uid: role === 'admin' ? 'demo-admin' : 'demo-guest',
        name: acct.name,
        email: acct.email,
        role,
        createdAt: Date.now(),
        passHash: await sha256(acct.password),
      });
      changed = true;
    }
  }
  if (changed) write(K.users, users);
}

function currentUser(): AppUser | null {
  const uid = read<string | null>(K.session, null);
  if (!uid) return null;
  const u = read<StoredUser[]>(K.users, []).find((x) => x.uid === uid);
  return u ? publicUser(u) : null;
}

function emit() {
  window.dispatchEvent(new Event(AUTH_EVENT));
}

function overlaps(aIn: string, aOut: string, bIn: string, bOut: string) {
  return aIn < bOut && bIn < aOut;
}

async function resizeToDataUrl(file: File, max = 1280): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('That file is not an image we can read. Use JPG, PNG or WebP.'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const localBackend: Backend & { ensureDemoData(hotels: HotelSummary[]): Promise<void> } = {
  mode: 'demo',

  onAuthChange(cb) {
    let alive = true;
    ensureSeedUsers().then(() => alive && cb(currentUser()));
    const handler = () => cb(currentUser());
    window.addEventListener(AUTH_EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      alive = false;
      window.removeEventListener(AUTH_EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  },

  async signUp(name, email, password) {
    await wait(350);
    email = email.trim().toLowerCase();
    if (password.length < 6) throw Object.assign(new Error(), { code: 'auth/weak-password' });
    const users = read<StoredUser[]>(K.users, []);
    if (users.some((u) => u.email === email)) throw Object.assign(new Error(), { code: 'auth/email-already-in-use' });
    const user: StoredUser = {
      uid: 'u-' + crypto.randomUUID(),
      name: name.trim(),
      email,
      role: ADMIN_EMAILS.includes(email) ? 'admin' : 'guest',
      createdAt: Date.now(),
      passHash: await sha256(password),
    };
    write(K.users, [...users, user]);
    write(K.session, user.uid);
    emit();
    return publicUser(user);
  },

  async signIn(email, password) {
    await wait(350);
    await ensureSeedUsers();
    const users = read<StoredUser[]>(K.users, []);
    const u = users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || u.passHash !== (await sha256(password))) throw Object.assign(new Error(), { code: 'auth/invalid-credential' });
    write(K.session, u.uid);
    emit();
    return publicUser(u);
  },

  async signInWithGoogle() {
    throw new Error('Google sign-in works once Firebase is connected. In demo mode, use email and password.');
  },

  async signOut() {
    write(K.session, null);
    emit();
  },

  async resetPassword(email) {
    await wait(300);
    const users = read<StoredUser[]>(K.users, []);
    if (!users.some((u) => u.email === email.trim().toLowerCase())) throw Object.assign(new Error(), { code: 'auth/user-not-found' });
  },

  async listHostedHotels() {
    return read<Hotel[]>(K.hotels, []);
  },

  async getHostedHotel(id) {
    return read<Hotel[]>(K.hotels, []).find((h) => h.id === id) ?? null;
  },

  async saveHostedHotel(hotel) {
    const me = currentUser();
    if (me?.role !== 'admin') throw Object.assign(new Error(), { code: 'permission-denied' });
    const all = read<Hotel[]>(K.hotels, []);
    const i = all.findIndex((h) => h.id === hotel.id);
    const saved = { ...hotel, updatedAt: Date.now(), createdAt: hotel.createdAt ?? Date.now() };
    if (i >= 0) all[i] = saved;
    else all.push(saved);
    write(K.hotels, all);
    return saved;
  },

  async deleteHostedHotel(id) {
    const me = currentUser();
    if (me?.role !== 'admin') throw Object.assign(new Error(), { code: 'permission-denied' });
    write(
      K.hotels,
      read<Hotel[]>(K.hotels, []).filter((h) => h.id !== id),
    );
  },

  async uploadHotelImage(file) {
    if (file.size > 12 * 1024 * 1024) throw new Error('Choose a photo smaller than 12 MB.');
    return resizeToDataUrl(file);
  },

  async createBooking(input: NewBooking) {
    await wait(500);
    const me = currentUser();
    if (!me) throw new Error('Log in to book.');
    const booking: Booking = {
      ...input,
      id: bookingCode(),
      status: input.status ?? 'confirmed',
      paymentStatus: input.paymentStatus ?? (input.paymentMethod === 'pay_at_hotel' ? 'pay_at_hotel' : 'paid'),
      createdAt: Date.now(),
      cancelledAt: null,
    };
    write(K.bookings, [booking, ...read<Booking[]>(K.bookings, [])]);
    return booking;
  },

  async getBooking(id) {
    return read<Booking[]>(K.bookings, []).find((b) => b.id === id) ?? null;
  },

  async listMyBookings(uid) {
    return read<Booking[]>(K.bookings, []).filter((b) => b.userId === uid && !b.isSample);
  },

  async listAllBookings() {
    if (currentUser()?.role !== 'admin') throw Object.assign(new Error(), { code: 'permission-denied' });
    return read<Booking[]>(K.bookings, []);
  },

  async cancelBooking(booking) {
    await this.setBookingStatus(booking, 'cancelled');
  },

  async setBookingStatus(booking, status: BookingStatus) {
    const all = read<Booking[]>(K.bookings, []);
    const b = all.find((x) => x.id === booking.id);
    if (!b) throw new Error('Booking not found.');
    const me = currentUser();
    if (!me || (me.role !== 'admin' && (b.userId !== me.uid || status !== 'cancelled'))) {
      throw Object.assign(new Error(), { code: 'permission-denied' });
    }
    b.status = status;
    if (status === 'cancelled') {
      b.cancelledAt = Date.now();
      if (b.paymentStatus === 'paid') b.paymentStatus = 'refunded';
    }
    write(K.bookings, all);
  },

  async bookedRooms(hotelId, roomId, checkIn, checkOut) {
    return read<Booking[]>(K.bookings, [])
      .filter((b) => b.hotelId === hotelId && b.roomId === roomId && b.status !== 'cancelled' && overlaps(b.checkIn, b.checkOut, checkIn, checkOut))
      .reduce((s, b) => s + b.rooms, 0);
  },

  async seedSampleBookings(hotels, admin) {
    const fresh = generateSampleBookings(hotels, admin);
    const real = read<Booking[]>(K.bookings, []).filter((b) => !b.isSample);
    write(K.bookings, [...real, ...fresh].sort((a, b) => b.createdAt - a.createdAt));
    write(K.seeded, true);
    return fresh.length;
  },

  async clearSampleBookings() {
    const all = read<Booking[]>(K.bookings, []);
    const keep = all.filter((b) => !b.isSample);
    write(K.bookings, keep);
    write(K.seeded, true);
    return all.length - keep.length;
  },

  /** First run in demo mode: create a year of sample bookings so the insights page is populated. */
  async ensureDemoData(hotels) {
    if (read<boolean>(K.seeded, false)) return;
    await ensureSeedUsers();
    const admin = read<StoredUser[]>(K.users, []).find((u) => u.role === 'admin');
    if (!admin) return;
    await this.seedSampleBookings(hotels, publicUser(admin));
  },
};
