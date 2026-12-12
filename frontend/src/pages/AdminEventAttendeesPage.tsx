import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  LoaderCircle,
  RefreshCw,
  Users,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { useAuth } from '../hooks/useAuth'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import { fetchEventAttendees } from '../services/bookingService'
import { fetchEventById } from '../services/eventService'
import type { EventAttendee } from '../types/booking'
import type { BackendEvent } from '../types/event'
import { formatEventDateTime } from '../utils/dateFormat'

export function AdminEventAttendeesPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const manageBasePath = user?.role === 'ADMIN' ? '/admin' : '/manage/events'
  const manageLabel =
    user?.role === 'ADMIN' ? 'Admin Dashboard' : 'Manage Events'
  const parsedId = Number(id)
  const isValidId = Number.isInteger(parsedId) && parsedId > 0

  const [event, setEvent] = useState<BackendEvent | null>(null)
  const [attendees, setAttendees] = useState<EventAttendee[]>([])
  const [isLoading, setIsLoading] = useState(isValidId)
  const [errorMessage, setErrorMessage] = useState<string | null>(
    isValidId ? null : 'Invalid event ID.',
  )
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    if (!isValidId) {
      return
    }

    const controller = new AbortController()

    Promise.all([
      fetchEventById(parsedId, controller.signal),
      fetchEventAttendees(parsedId, controller.signal),
    ])
      .then(([eventData, attendeeList]) => {
        if (!controller.signal.aborted) {
          setEvent(eventData)
          setAttendees(attendeeList)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(
              error,
              'Failed to load attendees for this event.',
            ),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [isValidId, parsedId, reloadCount])

  const handleRefresh = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadCount((prev) => prev + 1)
  }

  return (
    <PageContainer className="space-y-6">
      <Link
        to={manageBasePath}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to {manageLabel}</span>
      </Link>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Loading attendee list...</span>
        </div>
      ) : errorMessage || !event ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-xl border border-red-200 bg-red-50 p-8 text-center"
        >
          <AlertCircle className="h-6 w-6 text-red-600" aria-hidden="true" />
          <p className="text-sm text-red-700">
            {errorMessage ?? 'Event could not be found.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {isValidId ? (
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                Retry
              </Button>
            ) : null}
            <Link to={manageBasePath}>
              <Button variant="primary" size="sm">
                Return to {manageLabel}
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <SectionHeading
            title={event.name}
            subtitle={`Attendees (${event.event_code}) · ${formatEventDateTime(event.event_datetime)} · ${event.venue}`}
            action={
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            }
          />

          {attendees.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Users className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                No attendees yet
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                Nobody has booked tickets for {event.name} yet.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Booking ID</th>
                        <th className="px-4 py-3">Attendee Name</th>
                        <th className="px-4 py-3">Tickets Booked</th>
                        <th className="px-4 py-3">Booking Date & Time</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attendees.map((attendee) => {
                        const isConfirmed = attendee.status === 'CONFIRMED'
                        return (
                          <tr
                            key={attendee.booking_id}
                            className="hover:bg-slate-50/60"
                          >
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                              #{attendee.booking_id}
                            </td>
                            <td className="px-4 py-3.5 font-medium text-slate-900">
                              {attendee.user_name}
                            </td>
                            <td className="px-4 py-3.5 text-slate-700">
                              {attendee.tickets}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              {formatEventDateTime(attendee.booked_at)}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                                  isConfirmed
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {attendee.status}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {attendees.map((attendee) => {
                  const isConfirmed = attendee.status === 'CONFIRMED'
                  return (
                    <article
                      key={attendee.booking_id}
                      className="rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs text-slate-500">
                            Booking #{attendee.booking_id}
                          </span>
                          <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                            {attendee.user_name}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Booked {formatEventDateTime(attendee.booked_at)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                            isConfirmed
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {attendee.status}
                        </span>
                      </div>
                      <p className="mt-3 border-t border-slate-100 pt-2.5 text-sm font-medium text-slate-700">
                        {attendee.tickets}{' '}
                        {attendee.tickets === 1 ? 'ticket' : 'tickets'} booked
                      </p>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </>
      )}
    </PageContainer>
  )
}
