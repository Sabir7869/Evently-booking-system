import { lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AdminRoute } from './components/AdminRoute'
import { EventManagerRoute } from './components/EventManagerRoute'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { MainLayout } from './layouts/MainLayout'
import { HomePage } from './pages/HomePage'

const EventsPage = lazy(() =>
  import('./pages/EventsPage').then((m) => ({ default: m.EventsPage })),
)
const EventDetailsPage = lazy(() =>
  import('./pages/EventDetailsPage').then((m) => ({
    default: m.EventDetailsPage,
  })),
)
const MyBookingsPage = lazy(() =>
  import('./pages/MyBookingsPage').then((m) => ({
    default: m.MyBookingsPage,
  })),
)
const BecomeOrganizerPage = lazy(() =>
  import('./pages/BecomeOrganizerPage').then((m) => ({
    default: m.BecomeOrganizerPage,
  })),
)
const ManageEventsPage = lazy(() =>
  import('./pages/ManageEventsPage').then((m) => ({
    default: m.ManageEventsPage,
  })),
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
)
const AdminApplicationsPage = lazy(() =>
  import('./pages/AdminApplicationsPage').then((m) => ({
    default: m.AdminApplicationsPage,
  })),
)
const AdminOrganizersPage = lazy(() =>
  import('./pages/AdminOrganizersPage').then((m) => ({
    default: m.AdminOrganizersPage,
  })),
)
const AdminCreateEventPage = lazy(() =>
  import('./pages/AdminCreateEventPage').then((m) => ({
    default: m.AdminCreateEventPage,
  })),
)
const AdminEditEventPage = lazy(() =>
  import('./pages/AdminEditEventPage').then((m) => ({
    default: m.AdminEditEventPage,
  })),
)
const AdminEventAttendeesPage = lazy(() =>
  import('./pages/AdminEventAttendeesPage').then((m) => ({
    default: m.AdminEventAttendeesPage,
  })),
)
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
)

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:id" element={<EventDetailsPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/my-bookings" element={<MyBookingsPage />} />
              <Route path="/become-organizer" element={<BecomeOrganizerPage />} />
            </Route>

            <Route element={<EventManagerRoute />}>
              <Route path="/manage/events" element={<ManageEventsPage />} />
              <Route
                path="/manage/events/create"
                element={<AdminCreateEventPage />}
              />
              <Route
                path="/manage/events/:id/edit"
                element={<AdminEditEventPage />}
              />
              <Route
                path="/manage/events/:id/attendees"
                element={<AdminEventAttendeesPage />}
              />
              <Route
                path="/admin/events/create"
                element={<AdminCreateEventPage />}
              />
              <Route
                path="/admin/events/:id/edit"
                element={<AdminEditEventPage />}
              />
              <Route
                path="/admin/events/:id/attendees"
                element={<AdminEventAttendeesPage />}
              />
            </Route>

            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route
                path="/admin/applications"
                element={<AdminApplicationsPage />}
              />
              <Route
                path="/admin/organizers"
                element={<AdminOrganizersPage />}
              />
            </Route>

            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
