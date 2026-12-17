import { Navigate, useLocation } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import BrandLoader from '../common/BrandLoader';

/**
 * ProtectedRoute — wraps routes that require authentication.
 * Shows a branded loading state while auth is initializing (on page load/refresh).
 * Redirects to /login with returnTo state if not authenticated.
 */
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitialized } = useAuth();
  const location = useLocation();

  if (!isInitialized) {
    return (
      <div className="min-h-screen bg-surface-900 bg-mesh flex items-center justify-center p-6"
           aria-live="polite"
           aria-busy="true">
        <BrandLoader label="Initializing workspace…" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
