# Stay-Smart

Stay-Smart is an all-India hotel booking app built with React, TypeScript, Vite, Tailwind and Firebase. It lists **19,000+ stays** across 36 states and union territories: hotels, resorts, heritage palaces, hostels, motels, lodges, guest houses, homestays, villas and apartments. All prices are in ₹, and GST is shown before the guest pays.

| For guests | For the admin (you) |
| --- | --- |
| Search by city, state or name, with filters for stay type, price, "good for" (romantic, hill station, beach, heritage, wildlife, pilgrimage…), star class and rating | **Business insights in ₹**: gross booking value, room revenue, GST collected (5% and 18% slabs), Stay-Smart earnings, average daily rate (ADR), room nights, cancellation rate, payment mix, revenue over time, revenue by stay type and city, top properties, CSV export |
| **Map tab**: uses your location to show stays within 2–50 km, nearest first. It clusters all 19k stays and shows a price pin on each one when you zoom in | **Host a property**: set rooms and prices, upload photos (Firebase Storage), pick the location on a map, then publish, hide or delete it |
| Stay pages with a photo gallery, room types and live availability, amenities, a map, directions and house rules | **Bookings**: search all bookings, mark a guest checked out, cancel or restore a booking |
| Checkout with UPI, card or pay at property (test mode), a ticket-style booking ID, My trips, and cancellation | Sample data: one click adds or removes a year of realistic bookings so the charts have something to show |
| Sign up, log in and log out, Google sign-in, password reset | Admin-only routes and Firestore security rules |

---

## 1. Run it (no setup needed)

```bash
npm install
npm run dev
```

Open http://localhost:5173. With no Firebase keys, the app runs in **demo mode**: accounts, bookings and hosted properties are saved in your browser's localStorage.

| Demo account | Email | Password |
| --- | --- | --- |
| Admin | `admin@staysmart.in` | `Admin@123` |
| Guest | `guest@staysmart.in` | `Guest@123` |

You need Node 18.18 or later (20+ recommended).

## 2. Connect Firebase (go live)

The project is already pointed at the Firebase project **`stay-smart-f726e`** (see `.firebaserc`). To use a different project, change the ID there.

1. **Firebase console → Build → Authentication → Sign-in method**: enable **Email/Password** and **Google**.
2. **Build → Firestore Database**: create a database (production mode).
3. **Build → Storage**: create the default bucket. This is only needed for photo uploads; on new projects it requires the Blaze plan. Without it, admins can paste image links instead.
4. **Project settings → Your apps → Web app (`</>`)**: copy the config values, then create your env file:
   ```bash
   cp .env.example .env
   ```
   Fill in the `VITE_FIREBASE_*` values.
5. **Make yourself admin**: put your email in `VITE_ADMIN_EMAILS` in `.env` **and** in `adminEmails()` at the top of `firestore.rules`. Then sign up with that email. (You can also edit `users/{yourUid}` in the console and set `role` to `"admin"`.)
6. **Deploy the rules and the site**:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules,firestore:indexes,storage   # rules
   npm run deploy                                                       # build + hosting + rules
   ```
7. Log in as admin, open **Admin → Insights**, and click **Add sample bookings** if you want demo numbers. You can remove them later with one click.

> 🔐 Never put a **service account / Admin SDK JSON key** in this project or in `.env`. The web app only uses the public web config. `.gitignore` already excludes `.env`.

### What the backend does

| Piece | Where | Notes |
| --- | --- | --- |
| Auth | Firebase Authentication | Email/password, Google, password reset. Profile and role are stored in `users/{uid}`. |
| Hosted properties | Firestore `hotels/{id}` | Anyone can read them; only admins can write. Validated in the rules. |
| Bookings | Firestore `bookings/{id}` | Only the guest and admins can read a booking. The rules recompute subtotal, the GST slab and the total, so a tampered price is rejected. Guests can only cancel their own bookings. |
| Availability | Firestore `reservations/{id}` | A public copy of each booking with no personal data. Rooms left = units − overlapping reservations. |
| Photos | Cloud Storage `hotel-images/{uid}/…` | Only admins can upload. Images only, under 8 MB. |
| Catalogue | `public/data/hotels-india.json` (≈550 KB gzipped) | Served as a static file from Firebase Hosting and cached. This means 19k listings cost no Firestore reads. |

Everything server-facing goes through one interface (`src/services/backend.ts`). It has two implementations: `firebaseBackend.ts` and `localBackend.ts` (demo).

## 3. Where the data comes from

* **Listings and locations**: 19,017 named stays from **OpenStreetMap** (© OpenStreetMap contributors, ODbL), downloaded through the Overpass API on 14 Oct 2026. The pipeline removes student hostels, PGs, government rest houses, eateries tagged as "hotel", residential apartment blocks and duplicates. It then assigns each stay to a city and state.
* **43 signature stays** (Taj Mahal Palace, Rambagh, Umaid Bhawan, Lake Palace, Falaknuma, Windamere, Brunton Boatyard, Neemrana and more) use **photos of the actual property** from Wikimedia Commons, credited in the photo viewer. Their prices are indicative starting rates per room per night.
* **Other photos** are real photographs from Unsplash, matched to the stay type and setting (hill, beach, wildlife). They are labelled *representative* on every page. Hosted properties use the host's own uploads.
* **Prices, ratings and review counts** for OpenStreetMap listings are **estimates**. They are derived from the stay type, star class, city tier and destination (for example, a Manali dorm bed is about ₹500 and a Udaipur lake-view heritage room is ₹10k+). Treat them as realistic demo data, not live rates.
* **GST**: 5% for room tariffs up to ₹7,500 per night and 18% above, effective 22 September 2025 (`src/lib/pricing.ts`, mirrored in `firestore.rules`).

Rebuilding the catalogue (optional):

```bash
npm run data:fetch      # re-download from Overpass (3–6 min)
npm run data:build      # python: filter, classify, price → public/data/hotels-india.json
npm run data:featured   # python: regenerate src/data/featured.ts
```

## 4. Project structure

```
src/
  App.tsx, main.tsx            routes (lazy-loaded pages), providers
  types.ts                     Hotel, Room, Booking, AppUser…
  lib/                         firebase init, pricing/GST, INR formatting, geo, insights maths
  data/                        catalogue loader, signature stays, photo pools, destinations
  services/                    Backend interface + Firebase and demo implementations, sample data
  context/                     AuthContext (user/role), CatalogContext (19k stays + hosted)
  components/                  Layout (header/footer), SearchTicket, HotelCards, maps, guards
  pages/                       Home, Search, HotelDetails, Checkout, Trips, MapExplore, Auth
  pages/admin/                 Dashboard (insights), Properties, HotelForm (host), Bookings
public/data/hotels-india.json  the catalogue
scripts/                       data pipeline (Overpass fetch, Python builders, source data)
firestore.rules, storage.rules, firebase.json, .firebaserc
```

## 5. Before taking real money

* Payments are **simulated**. UPI and card fields are validated, but nothing is charged or stored. For real payments, add Razorpay (or Stripe) through a Cloud Function: create the order on the server, verify the signature in the function, and then write the booking.
* Two guests can still race for the last room. To fully prevent double booking, move booking creation into a Cloud Function transaction.
* Map tiles come from `tile.openstreetmap.org`, which is fine for development and light use. For production traffic, switch the `TileLayer` URL to a tile provider (MapTiler, Stadia, Thunderforest) and follow their attribution rules.
