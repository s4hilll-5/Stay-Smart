import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { ADMIN_EMAILS, auth, db, storage } from '../lib/firebase';
import type { AppUser, Booking, BookingStatus, Hotel, Reservation } from '../types';
import type { Backend, NewBooking } from './backend';
import { generateSampleBookings } from './sampleData';
import { bookingCode } from '../lib/random';

const A = () => auth!;
const D = () => db!;

let pendingName: string | null = null;

async function ensureUserDoc(u: User): Promise<AppUser> {
  const refUser = doc(D(), 'users', u.uid);
  const snap = await getDoc(refUser);
  if (snap.exists()) return snap.data() as AppUser;
  const email = (u.email ?? '').toLowerCase();
  const profile: AppUser = {
    uid: u.uid,
    name: pendingName || u.displayName || email.split('@')[0] || 'Traveller',
    email,
    role: ADMIN_EMAILS.includes(email) ? 'admin' : 'guest',
    photoURL: u.photoURL ?? null,
    createdAt: Date.now(),
  };
  try {
    await setDoc(refUser, profile);
  } catch (err) {
    // If the email is listed in .env but not in firestore.rules, the admin write is refused: fall back to guest.
    if (profile.role === 'admin') {
      profile.role = 'guest';
      await setDoc(refUser, profile);
      console.warn('[Stay-Smart] Admin role refused by Firestore rules. Add this email to adminEmails() in firestore.rules.', err);
    } else {
      throw err;
    }
  }
  pendingName = null;
  return profile;
}

function overlaps(aIn: string, aOut: string, bIn: string, bOut: string) {
  return aIn < bOut && bIn < aOut;
}

function reservationOf(b: Booking): Reservation {
  return { id: b.id, hotelId: b.hotelId, roomId: b.roomId, checkIn: b.checkIn, checkOut: b.checkOut, rooms: b.rooms, status: b.status };
}

export const firebaseBackend: Backend = {
  mode: 'firebase',

  onAuthChange(cb) {
    return onAuthStateChanged(A(), async (u) => {
      if (!u) return cb(null);
      try {
        cb(await ensureUserDoc(u));
      } catch (err) {
        console.error('[Stay-Smart] Could not load the user profile', err);
        cb({ uid: u.uid, name: u.displayName || 'Traveller', email: u.email || '', role: 'guest', createdAt: Date.now() });
      }
    });
  },

  async signUp(name, email, password) {
    pendingName = name.trim();
    const cred = await createUserWithEmailAndPassword(A(), email.trim(), password);
    await updateProfile(cred.user, { displayName: name.trim() });
    return ensureUserDoc(cred.user);
  },

  async signIn(email, password) {
    const cred = await signInWithEmailAndPassword(A(), email.trim(), password);
    return ensureUserDoc(cred.user);
  },

  async signInWithGoogle() {
    const cred = await signInWithPopup(A(), new GoogleAuthProvider());
    return ensureUserDoc(cred.user);
  },

  async signOut() {
    await fbSignOut(A());
  },

  async resetPassword(email) {
    await sendPasswordResetEmail(A(), email.trim());
  },

  async listHostedHotels() {
    const snap = await getDocs(collection(D(), 'hotels'));
    return snap.docs.map((d) => ({ ...(d.data() as Hotel), id: d.id }));
  },

  async getHostedHotel(id) {
    const snap = await getDoc(doc(D(), 'hotels', id));
    return snap.exists() ? ({ ...(snap.data() as Hotel), id: snap.id } as Hotel) : null;
  },

  async saveHostedHotel(hotel) {
    const saved: Hotel = { ...hotel, updatedAt: Date.now(), createdAt: hotel.createdAt ?? Date.now() };
    await setDoc(doc(D(), 'hotels', hotel.id), saved);
    return saved;
  },

  async deleteHostedHotel(id) {
    await deleteDoc(doc(D(), 'hotels', id));
  },

  async uploadHotelImage(file) {
    if (!storage) {
      throw new Error('Cloud Storage is not set up. Add VITE_FIREBASE_STORAGE_BUCKET to .env, or paste an image link instead.');
    }
    if (file.size > 8 * 1024 * 1024) throw new Error('Choose a photo smaller than 8 MB.');
    const uid = A().currentUser?.uid ?? 'anon';
    const safe = file.name.replace(/[^a-z0-9.\-_]/gi, '_').slice(-60);
    const r = ref(storage, `hotel-images/${uid}/${Date.now()}-${safe}`);
    await uploadBytes(r, file, { contentType: file.type });
    return getDownloadURL(r);
  },

  async createBooking(input: NewBooking) {
    const id = bookingCode();
    const booking: Booking = {
      ...input,
      id,
      status: input.status ?? 'confirmed',
      paymentStatus: input.paymentStatus ?? (input.paymentMethod === 'pay_at_hotel' ? 'pay_at_hotel' : 'paid'),
      createdAt: Date.now(),
      cancelledAt: null,
    };
    const batch = writeBatch(D());
    batch.set(doc(D(), 'bookings', id), booking);
    batch.set(doc(D(), 'reservations', id), reservationOf(booking));
    await batch.commit();
    return booking;
  },

  async getBooking(id) {
    const snap = await getDoc(doc(D(), 'bookings', id));
    return snap.exists() ? (snap.data() as Booking) : null;
  },

  async listMyBookings(uid) {
    const snap = await getDocs(query(collection(D(), 'bookings'), where('userId', '==', uid)));
    return snap.docs.map((d) => d.data() as Booking).filter((b) => !b.isSample);
  },

  async listAllBookings() {
    const snap = await getDocs(collection(D(), 'bookings'));
    return snap.docs.map((d) => d.data() as Booking);
  },

  async cancelBooking(booking) {
    const batch = writeBatch(D());
    const cancelledAt = Date.now();
    batch.update(doc(D(), 'bookings', booking.id), {
      status: 'cancelled',
      cancelledAt,
      paymentStatus: booking.paymentStatus === 'paid' ? 'refunded' : booking.paymentStatus,
    });
    batch.update(doc(D(), 'reservations', booking.id), { status: 'cancelled' });
    await batch.commit();
  },

  async setBookingStatus(booking, status: BookingStatus) {
    const batch = writeBatch(D());
    batch.update(doc(D(), 'bookings', booking.id), {
      status,
      cancelledAt: status === 'cancelled' ? Date.now() : null,
      paymentStatus: status === 'cancelled' && booking.paymentStatus === 'paid' ? 'refunded' : booking.paymentStatus,
    });
    batch.set(doc(D(), 'reservations', booking.id), { ...reservationOf(booking), status });
    await batch.commit();
  },

  async bookedRooms(hotelId, roomId, checkIn, checkOut) {
    const snap = await getDocs(
      query(collection(D(), 'reservations'), where('hotelId', '==', hotelId), where('roomId', '==', roomId)),
    );
    return snap.docs
      .map((d) => d.data() as Reservation)
      .filter((r) => r.status !== 'cancelled' && overlaps(r.checkIn, r.checkOut, checkIn, checkOut))
      .reduce((s, r) => s + r.rooms, 0);
  },

  async seedSampleBookings(hotels, admin) {
    const list = generateSampleBookings(hotels, admin);
    for (let i = 0; i < list.length; i += 200) {
      const batch = writeBatch(D());
      for (const b of list.slice(i, i + 200)) {
        batch.set(doc(D(), 'bookings', b.id), b);
        batch.set(doc(D(), 'reservations', b.id), reservationOf(b));
      }
      await batch.commit();
    }
    return list.length;
  },

  async clearSampleBookings() {
    const snap = await getDocs(query(collection(D(), 'bookings'), where('isSample', '==', true)));
    const ids = snap.docs.map((d) => d.id);
    for (let i = 0; i < ids.length; i += 200) {
      const batch = writeBatch(D());
      for (const id of ids.slice(i, i + 200)) {
        batch.delete(doc(D(), 'bookings', id));
        batch.delete(doc(D(), 'reservations', id));
      }
      await batch.commit();
    }
    return ids.length;
  },
};
