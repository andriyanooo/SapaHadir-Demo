import React, { Suspense, lazy, useEffect, useState } from 'react';
import { getDefaultPageForRole, type PageId } from './config/navigation';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppLayout } from './components/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { Logo } from './components/Logo';
import { Skeleton } from './components/Primitives';
import { ToastProvider } from './components/Toaster';

// Employee pages
import { EmployeeHomePage } from './components/employee/EmployeeHomePage';
import { AttendancePage } from './components/employee/AttendancePage';
import { MyHistoryPage } from './components/employee/MyHistoryPage';
import { MySchedulePage } from './components/employee/MySchedulePage';
import { MyLeavesPage } from './components/employee/MyLeavesPage';
import { MyCorrectionsPage } from './components/employee/MyCorrectionsPage';
import { ProfilePage } from './components/employee/ProfilePage';

// Lazy-load admin pages, charts, and maps for fast initial load (Bagian 7)
const DashboardPage = lazy(() =>
  import('./components/admin/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AttendanceListPage = lazy(() =>
  import('./components/admin/AttendanceListPage').then((m) => ({ default: m.AttendanceListPage }))
);
const LeavesAdminPage = lazy(() =>
  import('./components/admin/LeavesAdminPage').then((m) => ({ default: m.LeavesAdminPage }))
);
const CorrectionsAdminPage = lazy(() =>
  import('./components/admin/CorrectionsAdminPage').then((m) => ({
    default: m.CorrectionsAdminPage,
  }))
);
const ReportsPage = lazy(() =>
  import('./components/admin/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const AuditLogPage = lazy(() =>
  import('./components/admin/AuditLogPage').then((m) => ({ default: m.AuditLogPage }))
);
const SettingsPage = lazy(() =>
  import('./components/admin/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const EmployeesPage = lazy(() =>
  import('./components/admin/EmployeesPage').then((m) => ({ default: m.EmployeesPage }))
);
const DepartmentsPage = lazy(() =>
  import('./components/admin/DepartmentsPage').then((m) => ({ default: m.DepartmentsPage }))
);
const OfficesGeofencePage = lazy(() =>
  import('./components/admin/OfficesGeofencePage').then((m) => ({
    default: m.OfficesGeofencePage,
  }))
);
const ShiftsPage = lazy(() =>
  import('./components/admin/ShiftsPage').then((m) => ({ default: m.ShiftsPage }))
);

const PageFallback: React.FC = () => (
  <div className="space-y-4 py-2">
    <Skeleton className="h-9 w-56" />
    <Skeleton className="h-[260px] w-full rounded-[16px]" />
  </div>
);

const AppShell: React.FC = () => {
  const { user, initializing } = useAuth();
  const [activePage, setActivePage] = useState<PageId>('emp-home');

  useEffect(() => {
    if (user) {
      setActivePage(getDefaultPageForRole(user.role));
    }
  }, [user?.id, user?.role]);

  if (initializing) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-laut-dalam text-white gap-4">
        <Logo variant="light" size="lg" />
        <p className="text-[14px] text-white/70">Menyiapkan ruang kerja Anda...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'emp-home':
        return <EmployeeHomePage onNavigate={setActivePage} />;
      case 'attendance':
        return <AttendancePage />;
      case 'my-history':
        return <MyHistoryPage />;
      case 'my-schedule':
        return <MySchedulePage />;
      case 'my-leaves':
        return <MyLeavesPage />;
      case 'my-corrections':
        return <MyCorrectionsPage />;
      case 'profile':
        return <ProfilePage />;
      case 'dashboard':
        return <DashboardPage mode="admin" onNavigate={setActivePage} />;
      case 'team-home':
        return <DashboardPage mode="manager" onNavigate={setActivePage} />;
      case 'monitoring':
        return <AttendanceListPage mode="monitoring" />;
      case 'leaves-admin':
        return <LeavesAdminPage />;
      case 'corrections-admin':
        return <CorrectionsAdminPage />;
      case 'reports':
        return <ReportsPage />;
      case 'audit':
        return <AuditLogPage />;
      case 'settings':
        return <SettingsPage />;
      case 'employees':
        return <EmployeesPage />;
      case 'departments':
        return <DepartmentsPage />;
      case 'offices':
        return <OfficesGeofencePage mode="offices" />;
      case 'shifts':
        return <ShiftsPage />;
      default:
        return <EmployeeHomePage onNavigate={setActivePage} />;
    }
  };

  return (
    <AppLayout activePage={activePage} onNavigate={setActivePage}>
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>{renderPage()}</Suspense>
      </ErrorBoundary>
    </AppLayout>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ErrorBoundary>
          <AppShell />
        </ErrorBoundary>
      </AuthProvider>
    </ToastProvider>
  );
}
