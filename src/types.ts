export const STAY_TYPES = [
  'Hotel',
  'Resort',
  'Heritage',
  'Hostel',
  'Motel',
  'Lodge',
  'Guest house',
  'Homestay',
  'Villa',
  'Apartment',
] as const;
export type StayType = (typeof STAY_TYPES)[number];

export const STAY_TAGS = [
  'romantic',
  'hill',
  'beach',
  'heritage',
  'budget',
  'luxury',
  'family',
  'business',
  'wildlife',
  'pilgrimage',
  'workation',
  'pool',
] as const;
export type StayTag = (typeof STAY_TAGS)[number];

export type HotelSource = 'featured' | 'osm' | 'hosted';

export interface Photo {
  url: string;
  /** Who took it / where it came from, shown under the gallery. */
  credit?: string;
  /** true = a photo of this exact property. false = representative photo for the stay type. */
  actual: boolean;
}

/** Lightweight record used for lists, search and the map (19k+ of these live in memory). */
export interface HotelSummary {
  id: string;
  name: string;
  type: StayType;
  stars: number;
  city: string;
  state: string;
  lat: number;
  lng: number;
  /** Starting price per room per night, before GST (₹). */
  price: number;
  rating: number;
  reviews: number;
  tags: StayTag[];
  cover: string;
  source: HotelSource;
  ownerId?: string;
  isActive?: boolean;
  /** Pre-computed lowercase string for fast text search. */
  search: string;
}

export interface Room {
  id: string;
  name: string;
  /** Price per room per night before GST (₹). */
  price: number;
  capacity: number;
  beds: string;
  size?: number;
  total: number;
  refundable: boolean;
  breakfast: boolean;
}

export interface Hotel extends HotelSummary {
  address: string;
  description: string;
  photos: Photo[];
  amenities: string[];
  rooms: Room[];
  checkInTime: string;
  checkOutTime: string;
  policies: string[];
  highlights: string[];
  osmUrl?: string;
  createdAt?: number;
  updatedAt?: number;
}

export type Role = 'guest' | 'admin';

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: Role;
  photoURL?: string | null;
  createdAt: number;
}

export type BookingStatus = 'confirmed' | 'cancelled' | 'completed';
export type PaymentMethod = 'upi' | 'card' | 'pay_at_hotel';

export interface Booking {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  hotelId: string;
  hotelName: string;
  hotelCity: string;
  hotelState: string;
  hotelType: StayType;
  hotelImage: string;
  hotelSource: HotelSource;
  ownerId?: string | null;
  roomId: string;
  roomName: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  nights: number;
  rooms: number;
  guests: number;
  pricePerNight: number;
  subtotal: number;
  gstRate: number; // 5 or 18
  gst: number;
  total: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'pay_at_hotel' | 'refunded';
  paymentRef: string;
  guestName: string;
  guestPhone: string;
  specialRequests?: string;
  createdAt: number;
  cancelledAt?: number | null;
  isSample?: boolean;
}

export interface Reservation {
  id: string; // same as booking id
  hotelId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  status: BookingStatus;
}

export interface SearchParams {
  q?: string;
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
}
