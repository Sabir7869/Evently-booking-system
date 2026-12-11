import { Plus } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../components/Button'
import { ManagedEventsSection } from '../components/ManagedEventsSection'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { useAuth } from '../hooks/useAuth'

interface ManageLocationState {
  successMessage?: string
}

export function ManageEventsPage() {
  const { user } = useAuth()
  const location = useLocation()
  const state = (location.state as ManageLocationState | null) ?? null

  const subtitle =
    user?.role === 'ADMIN'
      ? 'Create, edit, delete, manage seats, and review attendees across all platform events.'
      : 'Create, edit, delete, add seats, and view attendees for the events you organize.'

  return (
    <PageContainer className="space-y-6">
      <SectionHeading
        title="Manage Events"
        subtitle={subtitle}
        action={
          <Link to="/manage/events/create">
            <Button variant="primary" size="md">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Event</span>
            </Button>
          </Link>
        }
      />

      <ManagedEventsSection
        basePath="/manage/events"
        initialSuccessMessage={state?.successMessage ?? null}
        emptyTitle="You have not created any events yet"
        emptyDescription="Create your first event so attendees can browse tickets and book seats."
      />
    </PageContainer>
  )
}
