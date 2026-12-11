import { type FormEvent, useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, LoaderCircle, Save } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { useAuth } from '../hooks/useAuth'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import { fetchEventById, updateEvent } from '../services/eventService'
import { toDateTimeLocalInput, toUtcIsoString } from '../utils/dateFormat'

export function AdminEditEventPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const manageBasePath = user?.role === 'ADMIN' ? '/admin' : '/manage/events'
  const manageLabel =
    user?.role === 'ADMIN' ? 'Admin Dashboard' : 'Manage Events'
  const parsedId = Number(id)
  const isValidId = Number.isInteger(parsedId) && parsedId > 0

  const [name, setName] = useState('')
  const [eventCode, setEventCode] = useState('')
  const [venue, setVenue] = useState('')
  const [category, setCategory] = useState('')
  const [eventDatetime, setEventDatetime] = useState('')
  const [ticketPrice, setTicketPrice] = useState('')
  const [currentSeats, setCurrentSeats] = useState<number | null>(null)

  const [isLoading, setIsLoading] = useState(isValidId)
  const [loadError, setLoadError] = useState<string | null>(
    isValidId ? null : 'Invalid event ID.',
  )
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!isValidId) {
      return
    }

    const controller = new AbortController()

    fetchEventById(parsedId, controller.signal)
      .then((event) => {
        if (!controller.signal.aborted) {
          setName(event.name)
          setEventCode(event.event_code)
          setVenue(event.venue)
          setCategory(event.category)
          setEventDatetime(toDateTimeLocalInput(event.event_datetime))
          setTicketPrice(Number(event.ticket_price).toFixed(2))
          setCurrentSeats(event.available_seats)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setLoadError(
            extractApiErrorMessage(error, 'Failed to load event details.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [isValidId, parsedId])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitError(null)

    const trimmedName = name.trim()
    const trimmedCode = eventCode.trim()
    const trimmedVenue = venue.trim()
    const trimmedCategory = category.trim()

    if (!trimmedName || !trimmedCode || !trimmedVenue || !trimmedCategory) {
      setSubmitError('Please fill in all required event fields.')
      return
    }

    if (!eventDatetime) {
      setSubmitError('Please choose an event date and time.')
      return
    }

    const utcIso = toUtcIsoString(eventDatetime)
    if (!utcIso || new Date(utcIso).getTime() <= Date.now()) {
      setSubmitError('Event date and time must be in the future.')
      return
    }

    const parsedPrice = Number(ticketPrice)
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setSubmitError('Ticket price must be 0 or greater.')
      return
    }

    setIsSubmitting(true)
    try {
      // Do not include available_seats: PUT /api/events/{id} intentionally forbids it.
      const updated = await updateEvent(parsedId, {
        event_code: trimmedCode,
        name: trimmedName,
        venue: trimmedVenue,
        category: trimmedCategory,
        event_datetime: utcIso,
        ticket_price: parsedPrice.toFixed(2),
      })

      navigate(manageBasePath, {
        replace: true,
        state: {
          successMessage: `Event "${updated.name}" (${updated.event_code}) updated successfully.`,
        },
      })
    } catch (error) {
      setSubmitError(
        extractApiErrorMessage(error, 'Failed to update event. Please try again.'),
      )
    } finally {
      setIsSubmitting(false)
    }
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
        <div className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-indigo-600"
            aria-hidden="true"
          />
          <span>Loading event details...</span>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-center"
        >
          <AlertCircle
            className="mx-auto h-6 w-6 text-red-600"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm text-red-700">{loadError}</p>
          <div className="mt-4">
            <Link to={manageBasePath}>
              <Button variant="outline" size="sm">
                Return to {manageLabel}
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <SectionHeading
            title="Edit Event"
            subtitle="Update event details. Seat inventory is managed separately and cannot be edited here."
          />

          {submitError ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-event-name"
                  className="block text-sm font-medium text-slate-700"
                >
                  Event name
                </label>
                <input
                  id="edit-event-name"
                  type="text"
                  maxLength={255}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isSubmitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-event-code"
                  className="block text-sm font-medium text-slate-700"
                >
                  Event code
                </label>
                <input
                  id="edit-event-code"
                  type="text"
                  maxLength={100}
                  value={eventCode}
                  onChange={(e) => setEventCode(e.target.value)}
                  disabled={isSubmitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-event-venue"
                  className="block text-sm font-medium text-slate-700"
                >
                  Venue
                </label>
                <input
                  id="edit-event-venue"
                  type="text"
                  maxLength={255}
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  disabled={isSubmitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-event-category"
                  className="block text-sm font-medium text-slate-700"
                >
                  Category
                </label>
                <input
                  id="edit-event-category"
                  type="text"
                  list="edit-event-category-suggestions"
                  maxLength={100}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={isSubmitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />
                <datalist id="edit-event-category-suggestions">
                  <option value="Music" />
                  <option value="Conference" />
                  <option value="Workshop" />
                  <option value="Theater" />
                  <option value="Community" />
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-event-datetime"
                  className="block text-sm font-medium text-slate-700"
                >
                  Date & time
                </label>
                <input
                  id="edit-event-datetime"
                  type="datetime-local"
                  value={eventDatetime}
                  onChange={(e) => setEventDatetime(e.target.value)}
                  disabled={isSubmitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-event-price"
                  className="block text-sm font-medium text-slate-700"
                >
                  Ticket price ($)
                </label>
                <input
                  id="edit-event-price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={ticketPrice}
                  onChange={(e) => setTicketPrice(e.target.value)}
                  disabled={isSubmitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            {currentSeats !== null ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                Current available seats:{' '}
                <span className="font-semibold text-slate-900">{currentSeats}</span>{' '}
                (seat counts are read-only during event edits).
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
              <Link to={manageBasePath}>
                <Button variant="outline" disabled={isSubmitting}>
                  Cancel
                </Button>
              </Link>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Save Changes</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      )}
    </PageContainer>
  )
}
