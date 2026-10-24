import type { AppUser, Booking, BookingStatus, Hotel, HotelSummary } from '../types';

export type NewBooking = Omit<Booking, 'id' | 'createdAt' | 'status' | 'paymentStatus' | 'cancelledAt'> & {
  status?: BookingStatus;
  paymentStatus?: Booking['paymentStatus'];
};

/**
 * Everything the UI needs from the server. Two implementations:
 *  - firebaseBackend: Firebase Auth + Cloud Firestore + Cloud Storage (production)
 *  - localBackend:    the same contract backed by localStorage (demo mode, no setup)
 */
export interface Backend {
  mode: 'firebase' | 'demo';

  onAuthChange(cb: (user: AppUser | null) => void): () => void;
  signUp(name: string, email: string, password: string): Promise<AppUser>;
  signIn(email: string, password: string): Promise<AppUser>;
  signInWithGoogle(): Promise<AppUser>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;

  listHostedHotels(): Promise<Hotel[]>;
  getHostedHotel(id: string): Promise<Hotel | null>;
  saveHostedHotel(hotel: Hotel): Promise<Hotel>;
  deleteHostedHotel(id: string): Promise<void>;
  uploadHotelImage(file: File): Promise<string>;

  createBooking(input: NewBooking): Promise<Booking>;
  getBooking(id: string): Promise<Booking | null>;
  listMyBookings(uid: string): Promise<Booking[]>;
  listAllBookings(): Promise<Booking[]>;
  cancelBooking(booking: Booking): Promise<void>;
  setBookingStatus(booking: Booking, status: BookingStatus): Promise<void>;
  /** Rooms of this type already booked for any night overlapping [checkIn, checkOut). */
  bookedRooms(hotelId: string, roomId: string, checkIn: string, checkOut: string): Promise<number>;

  seedSampleBookings(hotels: HotelSummary[], admin: AppUser): Promise<number>;
  clearSampleBookings(): Promise<number>;
}

export function friendlyError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'That email and password don’t match. Check both and try again.',
    'auth/wrong-password': 'That email and password don’t match. Check both and try again.',
    'auth/user-not-found': 'No account uses that email. Create one instead.',
    'auth/email-already-in-use': 'An account already uses that email. Log in instead.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/popup-closed-by-user': 'The Google window was closed before signing in.',
    'auth/too-many-requests': 'Too many attempts. Wait a minute, then try again.',
    'auth/network-request-failed': 'You appear to be offline. Check your connection and try again.',
    'auth/operation-not-allowed': 'This sign-in method is turned off in Firebase. Enable it under Authentication → Sign-in method.',
    'permission-denied': 'You don’t have permission to do that. Admin actions need an admin account.',
    unavailable: 'The server could not be reached. Check your connection and try again.',
  };
  if (map[code]) return map[code];
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Try again.';
}
