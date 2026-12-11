import { ClipboardCheck, Plus, ShieldCheck } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../components/Button'
import { ManagedEventsSection } from '../components/ManagedEventsSection'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'

interface AdminLocationState {
  successMessage?: string
}

export function AdminDashboardPage() {
  const location = useLocation()
  const state = (location.state as AdminLocationState | null) ?? null

  return (
    <PageContainer className="space-y-6">
      <SectionHeading
        title="Admin Dashboard"
        subtitle="Manage all platform events, review organizer applications, and oversee organizers."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/admin/applications">
              <Button variant="outline" size="md">
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>Organizer Applications</span>
              </Button>
            </Link>
            <Link to="/admin/organizers">
              <Button variant="outline" size="md">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Manage Organizers</span>
              </Button>
            </Link>
            <Link to="/admin/events/create">
              <Button variant="primary" size="md">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Event</span>
              </Button>
            </Link>
          </div>
        }
      />

      <ManagedEventsSection
        basePath="/admin"
        initialSuccessMessage={state?.successMessage ?? null}
        emptyTitle="No events on the platform yet"
        emptyDescription="Create your first event so attendees can discover and book tickets."
      />
    </PageContainer>
  )
}
