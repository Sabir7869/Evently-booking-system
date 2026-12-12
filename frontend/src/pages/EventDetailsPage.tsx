import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  Minus,
  Plus,
  Ticket,
  Users,
} from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { useAuth } from '../hooks/useAuth'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import { bookEventTickets } from '../services/bookingService'
import { fetchEventById } from '../services/eventService'
import type { Booking } from '../types/booking'
import type { BackendEvent } from '../types/event'
import { formatEventDateTime } from '../utils/dateFormat'

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const parsedId = Number(id)
  const isValidId = Number.isInteger(parsedId) && parsedId > 0

  const { isAuthenticated } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [event, setEvent] = useState<BackendEvent | null>(null)
  const [isLoading, setIsLoading] = useState(isValidId)
  const [errorMessage, setErrorMessage] = useState<string | null>(
    isValidId ? null : 'Invalid event ID.',
  )

  const [tickets, setTickets] = useState(1)
  const [isBooking, setIsBooking] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const refreshEvent = useCallback(async () => {
    if (!isValidId) {
      return
    }
    const updated = await fetchEventById(parsedId)
    setNowMs(Date.now())
    setEvent(updated)
    setTickets((prev) =>
      updated.available_seats <= 0
        ? 1
        : Math.min(Math.max(1, prev), updated.available_seats),
    )
  }, [isValidId, parsedId])

  useEffect(() => {
    if (!isValidId) {
      return
    }

    const controller = new AbortController()
    fetchEventById(parsedId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setNowMs(Date.now())
          setEvent(data)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(error, 'Event could not be found.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [isValidId, parsedId])

  if (isLoading) {
    return (
      <PageContainer className="py-16">
        <div className="flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Loading event details...</span>
        </div>
      </PageContainer>
    )
  }

  if (errorMessage || !event) {
    return (
      <PageContainer>
        <div
          role="alert"
          className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center"
        >
          <AlertCircle
            className="mx-auto h-8 w-8 text-red-500"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-semibold text-slate-900">
            Event not found
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {errorMessage ?? 'The requested event does not exist.'}
          </p>
          <div className="mt-6">
            <Link to="/events">
              <Button variant="primary">Back to Explore Events</Button>
            </Link>
          </div>
        </div>
      </PageContainer>
    )
  }

  const unitPrice = Number(event.ticket_price)
  const formattedUnitPrice =
    unitPrice === 0 ? 'Free' : `₹${unitPrice.toFixed(2)}`
  const totalPrice = unitPrice * tickets
  const formattedTotalPrice =
    totalPrice === 0 ? 'Free' : `₹${totalPrice.toFixed(2)}`

  const hasStarted = new Date(event.event_datetime).getTime() <= nowMs
  const isSoldOut = event.available_seats <= 0
  const isBookingDisabled = hasStarted || isSoldOut || isBooking

  const handleQuantityChange = (nextValue: number) => {
    if (!Number.isFinite(nextValue)) {
      return
    }
    const maxSeats = Math.max(1, event.available_seats)
    const clamped = Math.min(Math.max(1, Math.trunc(nextValue)), maxSeats)
    setTickets(clamped)
  }

  const handleBookTickets = async () => {
    setBookingError(null)

    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } })
      return
    }

    if (hasStarted) {
      setBookingError('Cannot book tickets for an event that has already started.')
      return
    }

    if (tickets < 1 || tickets > event.available_seats) {
      setBookingError(
        `Please select between 1 and ${event.available_seats} tickets.`,
      )
      return
    }

    setIsBooking(true)
    try {
      const booking = await bookEventTickets(event.id, { tickets })
      setConfirmedBooking(booking)
      try {
        await refreshEvent()
      } catch {
        // Optimistically reflect deducted seats if refresh fails.
        setEvent((prev) =>
          prev
            ? {
                ...prev,
                available_seats: Math.max(0, prev.available_seats - booking.tickets),
              }
            : prev,
        )
      }
    } catch (error) {
      setBookingError(
        extractApiErrorMessage(error, 'Could not complete your booking.'),
      )
      try {
        await refreshEvent()
      } catch {
        // Keep current error displayed if refresh fails.
      }
    } finally {
      setIsBooking(false)
    }
  }

  return (
    <PageContainer className="space-y-6">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to events</span>
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                {event.category}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-600">
                {event.event_code}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {event.name}
            </h1>

            <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <Calendar
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                  aria-hidden="true"
                />
                <div>
                  <dt className="font-medium text-slate-900">Date & Time</dt>
                  <dd className="text-slate-600">
                    {formatEventDateTime(event.event_datetime)}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                  aria-hidden="true"
                />
                <div>
                  <dt className="font-medium text-slate-900">Venue</dt>
                  <dd className="text-slate-600">{event.venue}</dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Users
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                  aria-hidden="true"
                />
                <div>
                  <dt className="font-medium text-slate-900">Availability</dt>
                  <dd className="text-slate-600">
                    {event.available_seats} seats available
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          {confirmedBooking ? (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-6"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div className="flex-1">
                  <h2 className="text-base font-semibold text-emerald-900">
                    Booking Confirmed
                  </h2>
                  <p className="mt-1 text-sm text-emerald-800">
                    Your seats for <span className="font-medium">{event.name}</span>{' '}
                    have been reserved.
                  </p>

                  <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-emerald-200 bg-white p-4 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-slate-500">Booking ID</dt>
                      <dd className="font-mono font-semibold text-slate-900">
                        #{confirmedBooking.id}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Tickets</dt>
                      <dd className="font-semibold text-slate-900">
                        {confirmedBooking.tickets}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Total Price</dt>
                      <dd className="font-semibold text-slate-900">
                        ₹{Number(confirmedBooking.total_price).toFixed(2)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Status</dt>
                      <dd className="font-semibold text-emerald-700">
                        {confirmedBooking.status}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4">
                    <Link to="/my-bookings">
                      <Button variant="primary" size="sm">
                        View My Bookings
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <span className="text-sm text-slate-600">Ticket price</span>
            <span className="text-2xl font-bold text-slate-900">
              {formattedUnitPrice}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="ticket-quantity"
                className="block text-sm font-medium text-slate-700"
              >
                Number of tickets
              </label>

              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease ticket quantity"
                  disabled={hasStarted || isSoldOut || isBooking || tickets <= 1}
                  onClick={() => handleQuantityChange(tickets - 1)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>

                <input
                  id="ticket-quantity"
                  type="number"
                  min={1}
                  max={Math.max(1, event.available_seats)}
                  value={tickets}
                  disabled={hasStarted || isSoldOut || isBooking}
                  onChange={(e) => handleQuantityChange(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-center text-sm font-medium text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />

                <button
                  type="button"
                  aria-label="Increase ticket quantity"
                  disabled={
                    hasStarted ||
                    isSoldOut ||
                    isBooking ||
                    tickets >= event.available_seats
                  }
                  onClick={() => handleQuantityChange(tickets + 1)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Max {event.available_seats} seats available
              </p>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
              <span className="font-medium text-slate-600">Total price</span>
              <span className="text-lg font-bold text-slate-900">
                {formattedTotalPrice}
              </span>
            </div>

            {bookingError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                  aria-hidden="true"
                />
                <span>{bookingError}</span>
              </div>
            ) : null}

            {hasStarted ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                This event has already started. Ticket booking is closed.
              </p>
            ) : isSoldOut ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                Sold out — there are no seats remaining for this event.
              </p>
            ) : !isAuthenticated ? (
              <p className="text-xs text-slate-500">
                You will be prompted to sign in before confirming your booking.
              </p>
            ) : null}

            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={isBookingDisabled}
              onClick={() => void handleBookTickets()}
            >
              {isBooking ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Booking Tickets...</span>
                </>
              ) : (
                <>
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {hasStarted
                      ? 'Event Started'
                      : isSoldOut
                        ? 'Sold Out'
                        : 'Book Ticket'}
                  </span>
                </>
              )}
            </Button>
          </div>
        </aside>
      </div>
    </PageContainer>
  )
}
