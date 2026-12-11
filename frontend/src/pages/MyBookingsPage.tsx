import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  TicketCheck,
  XCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { useAuth } from '../hooks/useAuth'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import { cancelBooking, fetchMyBookings } from '../services/bookingService'
import { fetchEventById } from '../services/eventService'
import type { Booking } from '../types/booking'
import type { BackendEvent } from '../types/event'
import { formatEventDateTime } from '../utils/dateFormat'

async function loadEventsMap(
  bookings: Booking[],
  signal?: AbortSignal,
): Promise<Record<number, BackendEvent>> {
  const uniqueIds = Array.from(new Set(bookings.map((b) => b.event_id)))
  if (uniqueIds.length === 0) {
    return {}
  }

  const results = await Promise.allSettled(
    uniqueIds.map((eventId) => fetchEventById(eventId, signal)),
  )

  const map: Record<number, BackendEvent> = {}
  for (const result of results) {
    if (result.status === 'fulfilled') {
      map[result.value.id] = result.value
    }
  }
  return map
}

export function MyBookingsPage() {
  const { user } = useAuth()

  const [bookings, setBookings] = useState<Booking[]>([])
  const [eventsById, setEventsById] = useState<Record<number, BackendEvent>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [confirmingBookingId, setConfirmingBookingId] = useState<number | null>(
    null,
  )
  const [cancellingBookingId, setCancellingBookingId] = useState<number | null>(
    null,
  )
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [reloadCount, setReloadCount] = useState(0)

  const handleRetry = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadCount((prev) => prev + 1)
  }

  useEffect(() => {
    const controller = new AbortController()

    fetchMyBookings(controller.signal)
      .then(async (bookingList) => {
        const eventMap = await loadEventsMap(bookingList, controller.signal)
        if (!controller.signal.aborted) {
          setNowMs(Date.now())
          setBookings(bookingList)
          setEventsById(eventMap)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(error, 'Failed to load your bookings.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [reloadCount])

  const handleConfirmCancel = async (booking: Booking) => {
    setActionError(null)
    setActionSuccess(null)
    setCancellingBookingId(booking.id)

    try {
      const updatedBooking = await cancelBooking(booking.id)
      const refreshedEvent = await fetchEventById(booking.event_id).catch(
        () => null,
      )

      setBookings((prev) =>
        prev.map((item) =>
          item.id === updatedBooking.id ? updatedBooking : item,
        ),
      )
      if (refreshedEvent) {
        setEventsById((prev) => ({
          ...prev,
          [refreshedEvent.id]: refreshedEvent,
        }))
      }
      setConfirmingBookingId(null)
      setActionSuccess(
        `Booking #${updatedBooking.id} has been cancelled and your seats were released.`,
      )
    } catch (error) {
      setActionError(
        extractApiErrorMessage(error, 'Failed to cancel booking.'),
      )
      setConfirmingBookingId(null)
      setReloadCount((prev) => prev + 1)
    } finally {
      setCancellingBookingId(null)
    }
  }

  return (
    <PageContainer className="space-y-6">
      <SectionHeading
        title="My Bookings"
        subtitle={
          user
            ? `Reservations for ${user.name} (${user.email}).`
            : 'View and manage your reserved tickets.'
        }
        action={
          <Link to="/events">
            <Button variant="outline" size="sm">
              <span>Explore Events</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {actionSuccess ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle
              className="h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-medium text-red-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Loading your bookings...</span>
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-xl border border-red-200 bg-red-50 p-8 text-center"
        >
          <AlertCircle className="h-6 w-6 text-red-600" aria-hidden="true" />
          <p className="text-sm text-red-700">{errorMessage}</p>
          <Button variant="outline" size="sm" onClick={handleRetry}>
            Retry
          </Button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <TicketCheck className="h-6 w-6" aria-hidden="true" />
          </span>

          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            No bookings yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            You haven&apos;t reserved any tickets yet. Browse upcoming events to
            book your first seats.
          </p>

          <div className="mt-6">
            <Link to="/events">
              <Button variant="primary">
                <span>Explore Events</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const event = eventsById[booking.event_id]
            const isConfirmed = booking.status === 'CONFIRMED'
            const eventNotStarted = event
              ? new Date(event.event_datetime).getTime() > nowMs
              : true
            const canCancel = isConfirmed && eventNotStarted
            const isConfirmingThis = confirmingBookingId === booking.id
            const isCancellingThis = cancellingBookingId === booking.id

            return (
              <article
                key={booking.id}
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-slate-500">
                        Booking #{booking.id}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                          isConfirmed
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {booking.status}
                      </span>
                      {event ? (
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          {event.category}
                        </span>
                      ) : null}
                    </div>

                    <h2 className="text-lg font-semibold text-slate-900">
                      <Link
                        to={`/events/${booking.event_id}`}
                        className="hover:text-indigo-600"
                      >
                        {event ? event.name : `Event #${booking.event_id}`}
                      </Link>
                    </h2>

                    {event ? (
                      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar
                            className="h-4 w-4 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>{formatEventDateTime(event.event_datetime)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin
                            className="h-4 w-4 text-slate-400"
                            aria-hidden="true"
                          />
                          <span>{event.venue}</span>
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <div className="text-left sm:text-right">
                      <span className="block text-xs text-slate-500">
                        {booking.tickets}{' '}
                        {booking.tickets === 1 ? 'ticket' : 'tickets'}
                      </span>
                      <span className="text-lg font-bold text-slate-900">
                        ${Number(booking.total_price).toFixed(2)}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      Booked {formatEventDateTime(booking.booked_at)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <Link
                    to={`/events/${booking.event_id}`}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    View event details
                  </Link>

                  {canCancel ? (
                    isConfirmingThis ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <span>
                          Cancel {booking.tickets}{' '}
                          {booking.tickets === 1 ? 'ticket' : 'tickets'}?
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isCancellingThis}
                          onClick={() => void handleConfirmCancel(booking)}
                        >
                          {isCancellingThis ? (
                            <>
                              <LoaderCircle
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                              <span>Cancelling...</span>
                            </>
                          ) : (
                            <span>Confirm Cancel</span>
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isCancellingThis}
                          onClick={() => setConfirmingBookingId(null)}
                        >
                          Keep Booking
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActionError(null)
                          setConfirmingBookingId(booking.id)
                        }}
                      >
                        <XCircle className="h-4 w-4 text-red-600" aria-hidden="true" />
                        <span>Cancel Booking</span>
                      </Button>
                    )
                  ) : isConfirmed && !eventNotStarted ? (
                    <span className="text-xs text-slate-500">
                      Cancellation closed (event started)
                    </span>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </PageContainer>
  )
}
