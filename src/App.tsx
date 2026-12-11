import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppStore } from './stores/useAppStore';
import { ToastContainer } from './components/ui';
import { AppShell } from './components/navigation/AppShell';
import { LandingPage } from './pages/public/LandingPage';
import { LoginPage, OnboardingPage, SignupPage } from './pages/public/AuthPages';
import { DashboardPage } from './pages/app/DashboardPage';
import { OfficePage } from './pages/app/OfficePage';
import { PeoplePage } from './pages/app/PeoplePage';
import { MeetingsPage } from './pages/app/MeetingsPage';
import { MessagesPage } from './pages/app/MessagesPage';
import { NotificationsPage } from './pages/app/NotificationsPage';
import { ProfilePage, SettingsPage } from './pages/app/ProfileAndSettingsPages';
import {
  AdminDashboardPage,
  AdminDepartmentsPage,
  AdminEmployeesPage,
  AdminRoomsPage,
} from './pages/admin/AdminPages';
import { AdminOfficeEditorPage } from './pages/admin/AdminOfficeEditorPage';
import { AdminGovernancePage } from './pages/admin/AdminGovernancePage';
import { WorkspaceHubPage } from './pages/app/WorkspaceHubPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirebaseProvider } from './contexts/FirebaseContext';
import { RequireAuth } from './components/auth/RequireAuth';

export default function App() {
  const theme = useAppStore((s) => s.preferences.theme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route
              path="/onboarding"
              element={
                <RequireAuth>
                  <OnboardingPage />
                </RequireAuth>
              }
            />

            {/* Main Application Workspace Routes (Strict Firebase Auth Wall) */}
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="office" element={<OfficePage />} />
              <Route path="projects" element={<WorkspaceHubPage />} />
              <Route path="people" element={<PeoplePage />} />
              <Route path="meetings" element={<MeetingsPage />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Administration Routes (Strict Firebase Auth Wall) */}
            <Route
              path="/admin"
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="office" element={<AdminOfficeEditorPage />} />
              <Route path="employees" element={<AdminEmployeesPage />} />
              <Route path="departments" element={<AdminDepartmentsPage />} />
              <Route path="rooms" element={<AdminRoomsPage />} />
              <Route path="invites" element={<AdminGovernancePage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ToastContainer />
        </BrowserRouter>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
