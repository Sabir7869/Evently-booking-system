import { AlertCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'

export function NotFoundPage() {
  return (
    <PageContainer className="py-16">
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </span>

        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-indigo-600">
          404 Error
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you are looking for does not exist or may have been moved.
        </p>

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
