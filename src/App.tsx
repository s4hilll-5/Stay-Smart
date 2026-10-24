import { Suspense, lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { RequireAdmin, RequireAuth } from './components/Guards';
import { EmptyState, Spinner } from './components/ui';
import Home from './pages/Home';

const Search = lazy(() => import('./pages/Search'));
const HotelDetails = lazy(() => import('./pages/HotelDetails'));
const Checkout = lazy(() => import('./pages/Checkout'));
const MapExplore = lazy(() => import('./pages/MapExplore'));
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })));
const Signup = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Signup })));
const MyTrips = lazy(() => import('./pages/Trips').then((m) => ({ default: m.MyTrips })));
const BookingConfirmed = lazy(() => import('./pages/Trips').then((m) => ({ default: m.BookingConfirmed })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Properties = lazy(() => import('./pages/admin/Properties'));
const HotelForm = lazy(() => import('./pages/admin/HotelForm'));
const AdminBookings = lazy(() => import('./pages/admin/Bookings'));

function NotFound() {
  return (
    <div className="page py-16">
      <EmptyState
        title="That page isn’t here"
        body="The link may be old or mistyped."
        action={
          <Link to="/" className="btn-dark">
            Go to the home page
          </Link>
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="search" element={<Search />} />
          <Route path="map" element={<MapExplore />} />
          <Route path="stay/:id" element={<HotelDetails />} />
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />
          <Route
            path="checkout/:id"
            element={
              <RequireAuth>
                <Checkout />
              </RequireAuth>
            }
          />
          <Route
            path="booking/:id"
            element={
              <RequireAuth>
                <BookingConfirmed />
              </RequireAuth>
            }
          />
          <Route
            path="trips"
            element={
              <RequireAuth>
                <MyTrips />
              </RequireAuth>
            }
          />
          <Route
            path="admin"
            element={
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="properties" element={<Properties />} />
            <Route path="properties/new" element={<HotelForm key="new" />} />
            <Route path="properties/:id/edit" element={<HotelForm key="edit" />} />
            <Route path="bookings" element={<AdminBookings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
