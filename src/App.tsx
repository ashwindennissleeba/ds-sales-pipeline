import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { PageLoader } from './components/ui';
import { useAuth, type Module } from './lib/auth';
import { isConfigured } from './lib/supabase';
import Login from './pages/Login';
import SetupNeeded from './pages/SetupNeeded';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Pipeline = lazy(() => import('./pages/Pipeline'));
const Clients = lazy(() => import('./pages/Clients'));
const ClientDetail = lazy(() => import('./pages/ClientDetail'));
const Opportunities = lazy(() => import('./pages/Opportunities'));
const OpportunityDetail = lazy(() => import('./pages/OpportunityDetail'));
const Tenders = lazy(() => import('./pages/Tenders'));
const TenderDetail = lazy(() => import('./pages/TenderDetail'));
const FollowUps = lazy(() => import('./pages/FollowUps'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Forecast = lazy(() => import('./pages/Forecast'));
const Vendors = lazy(() => import('./pages/Vendors'));
const Awards = lazy(() => import('./pages/Awards'));
const Reports = lazy(() => import('./pages/Reports'));
const Assistant = lazy(() => import('./pages/Assistant'));
const SettingsPage = lazy(() => import('./pages/Settings'));

function Guard({ module, children }: { module: Module; children: ReactNode }) {
  const { can, profile } = useAuth();
  if (!profile) return <PageLoader />;
  if (!profile.is_active) return <p className="p-8 text-center text-slate-500">Your account has been deactivated. Contact your administrator.</p>;
  if (!can(module)) return <p className="p-8 text-center text-slate-500">You don't have permission to view this page.</p>;
  return <>{children}</>;
}

export default function App() {
  const { session, loading } = useAuth();
  if (!isConfigured) return <SetupNeeded />;
  if (loading) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>;
  if (!session) return <Login />;
  const g = (m: Module, el: ReactNode) => <Guard module={m}><Suspense fallback={<PageLoader />}>{el}</Suspense></Guard>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={g('dashboard', <Dashboard />)} />
        <Route path="pipeline" element={g('opportunities', <Pipeline />)} />
        <Route path="clients" element={g('clients', <Clients />)} />
        <Route path="clients/:id" element={g('clients', <ClientDetail />)} />
        <Route path="opportunities" element={g('opportunities', <Opportunities />)} />
        <Route path="opportunities/:id" element={g('opportunities', <OpportunityDetail />)} />
        <Route path="tenders" element={g('tenders', <Tenders />)} />
        <Route path="tenders/:id" element={g('tenders', <TenderDetail />)} />
        <Route path="follow-ups" element={g('activities', <FollowUps />)} />
        <Route path="calendar" element={g('activities', <CalendarPage />)} />
        <Route path="forecast" element={g('forecast', <Forecast />)} />
        <Route path="vendors" element={g('vendors', <Vendors />)} />
        <Route path="awards" element={g('awards', <Awards />)} />
        <Route path="reports" element={g('reports', <Reports />)} />
        <Route path="assistant" element={g('ai', <Assistant />)} />
        <Route path="settings" element={g('settings', <SettingsPage />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
