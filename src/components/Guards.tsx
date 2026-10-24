import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EmptyState, Spinner } from './ui';
import { isDemo } from '../services';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner label="Checking your account" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading, isAdmin } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner label="Checking your account" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (!isAdmin) {
    return (
      <div className="page py-16">
        <EmptyState
          title="This area is for Stay-Smart admins"
          body={
            <>
              <ShieldAlert className="mx-auto mb-3 h-8 w-8 text-marigold-500" />
              You’re logged in as {user.email}, which is a guest account.{' '}
              {isDemo
                ? 'In demo mode, log out and log in as admin@staysmart.in (password Admin@123).'
                : 'Ask the owner to add your email to VITE_ADMIN_EMAILS and firestore.rules, or set role to "admin" on your user document in Firestore.'}
            </>
          }
          action={
            <Link to="/" className="btn-dark">
              Back to stays
            </Link>
          }
        />
      </div>
    );
  }
  return <>{children}</>;
}
