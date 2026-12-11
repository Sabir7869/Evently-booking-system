import { LoaderCircle, ShieldAlert } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import type { UserRole } from '../types/auth'
import { Button } from './Button'
import { PageContainer } from './PageContainer'

interface RoleRouteProps {
  allowedRoles: readonly UserRole[]
  deniedTitle: string
  deniedMessage: string
}

export function RoleRoute({
  allowedRoles,
  deniedTitle,
  deniedMessage,
}: RoleRouteProps) {
  const { user, isAuthenticated, isInitializing } = useAuth()
  const location = useLocation()

  if (isInitializing) {
    return (
      <PageContainer className="py-16">
        <div className="flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Verifying permissions...</span>
        </div>
      </PageContainer>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return (
      <PageContainer className="py-16">
        <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            {deniedTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{deniedMessage}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link to="/">
              <Button variant="primary">Go Home</Button>
            </Link>
            <Link to="/events">
              <Button variant="outline">Explore Events</Button>
            </Link>
          </div>
        </div>
      </PageContainer>
    )
  }

  return <Outlet />
}
