import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';

import { initAuth } from './store/slices/authSlice';
import { fetchMyOrgs } from './store/slices/orgSlice';
import { fetchProjects } from './store/slices/projectSlice';
import useAuth from './hooks/useAuth';
import useOrg from './hooks/useOrg';

// Public pages
import LandingPage from './pages/LandingPage.jsx';
import BrandLoader from './components/common/BrandLoader.jsx';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';

const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

// Auth pages (lazy-loaded)
const LoginPage = lazy(() => import('./pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage.jsx'));
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage.jsx'));

// App pages (lazy-loaded)
const AppShell = lazy(() => import('./components/layout/AppShell.jsx'));
const OnboardingPage = lazy(() => import('./pages/app/OnboardingPage.jsx'));
const OrgSettingsPage = lazy(() => import('./pages/app/OrgSettingsPage.jsx'));
const AcceptInvitePage = lazy(() => import('./pages/app/AcceptInvitePage.jsx'));

const DashboardPage = lazy(() => import('./pages/app/DashboardPage.jsx'));
const ProjectListPage = lazy(() => import('./pages/app/ProjectListPage.jsx'));
const ProjectDetailPage = lazy(() => import('./pages/app/ProjectDetailPage.jsx'));
const CalendarPage = lazy(() => import('./pages/app/CalendarPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/app/AnalyticsPage.jsx'));
const ActivityPage = lazy(() => import('./pages/app/ActivityPage.jsx'));
const SettingsPage = lazy(() => import('./pages/app/SettingsPage.jsx'));
const MyTasksPage = lazy(() => import('./pages/app/MyTasksPage.jsx'));

import { socket } from './services/socket';

// ── Guest Route — redirect authenticated users away from auth pages ──
function GuestRoute({ children }) {
  const { isAuthenticated, isInitialized } = useAuth();
  if (!isInitialized) return null;
  if (isAuthenticated) return <Navigate to="/app" replace />;
  return children;
}

function OnboardingGate({ children }) {
  const dispatch = useDispatch();
  const { hasOrgs, isLoading, hasFetchedOnce } = useOrg();

  useEffect(() => {
    if (!hasFetchedOnce && !isLoading) {
      dispatch(fetchMyOrgs());
    }
  }, [hasFetchedOnce, isLoading, dispatch]);

  if (isLoading || !hasFetchedOnce) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <BrandLoader label="Loading workspace…" />
      </div>
    );
  }

  if (hasOrgs) {
    return <Navigate to="/app" replace />;
  }

  return children;
}

// ── App shell wrapper with org loading ─────────────────────────
function AppWithOrgs() {
  const dispatch = useDispatch();
  const { isAuthenticated, user } = useAuth();
  const accessToken = useSelector((state) => state.auth.accessToken);
  const { activeOrg, isLoading, hasFetchedOnce } = useOrg();

  useEffect(() => {
    if (isAuthenticated && accessToken) {
      dispatch(fetchMyOrgs());
    }
  }, [isAuthenticated, accessToken, dispatch]);

  useEffect(() => {
    if (isAuthenticated && activeOrg?._id) {
      dispatch(fetchProjects(activeOrg._id));
    }
  }, [isAuthenticated, activeOrg?._id, dispatch]);

  useEffect(() => {
    if (isAuthenticated && user && accessToken) {
      socket.auth = {
        token: accessToken,
        orgId: activeOrg?._id || undefined,
      };
      if (socket.connected) {
        socket.disconnect();
      }
      socket.connect();
      return () => socket.disconnect();
    }
  }, [isAuthenticated, user, accessToken, activeOrg?._id]);

  // While orgs are being restored (or not yet fetched), show a neutral loading screen
  // inside the protected app shell. Gating on hasFetchedOnce prevents child routes
  // (e.g. DashboardPage) from mounting before the org list is available, which
  // otherwise races and briefly sends org-owning users to the onboarding screen.
  if (isLoading || !hasFetchedOnce) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <BrandLoader label="Restoring workspace…" />
      </div>
    );
  }

  return <AppShell />;
}

function RouteMeta() {
  const { pathname } = useLocation();
  const isPublicIndexable = pathname === '/';

  useEffect(() => {
    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', isPublicIndexable ? 'index, follow' : 'noindex, nofollow');
  }, [isPublicIndexable]);

  return null;
}

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <BrandLoader label="Loading SprintHive…" />
    </div>
  );
}

export default function App() {
  const dispatch = useDispatch();

  // Restore session from httpOnly cookie on every page load
  useEffect(() => {
    dispatch(initAuth());
  }, [dispatch]);
 
  return (
    <>
      <RouteMeta />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
      {/* ── Public ────────────────────────────────────────── */}
      <Route path="/" element={<LandingPage />} />

      {/* ── Auth (guest only) ─────────────────────────────── */}
      <Route path="/login"             element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/register"          element={<GuestRoute><RegisterPage /></GuestRoute>} />
      <Route path="/forgot-password"   element={<GuestRoute><ForgotPasswordPage /></GuestRoute>} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path="/verify-email/:token"   element={<VerifyEmailPage />} />

      {/* ── Invite acceptance (public + authenticated) ──────── */}
      <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />

      {/* ── Standalone protected pages (own layout) ─────────── */}
      <Route path="/app/profile" element={<ProtectedRoute><Navigate to="/app/settings" replace /></ProtectedRoute>} />
      <Route
        path="/app/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingGate>
              <OnboardingPage />
            </OnboardingGate>
          </ProtectedRoute>
        }
      />

      {/* ── App Shell + nested routes ─────────────────────── */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppWithOrgs />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="settings/organization" element={<OrgSettingsPage />} />
        <Route path="projects" element={<ProjectListPage />} />
        <Route path="projects/:projectId" element={<ProjectDetailPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="tasks" element={<MyTasksPage />} />
      </Route>

      {/* ── 404 ──────────────────────────────────────────── */}
      <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
