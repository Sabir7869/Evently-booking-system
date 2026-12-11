import { Suspense } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { Footer } from '../components/Footer'
import { Navbar } from '../components/Navbar'
import { PageContainer } from '../components/PageContainer'

function RouteLoadingFallback() {
  return (
    <PageContainer className="py-16">
      <div className="flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
        <LoaderCircle
          className="h-6 w-6 animate-spin text-indigo-600"
          aria-hidden="true"
        />
        <span>Loading page...</span>
      </div>
    </PageContainer>
  )
}

export function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}
