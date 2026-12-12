import { type FormEvent, useState } from 'react'
import { AlertCircle, ArrowLeft, LoaderCircle, PlusCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/Button'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { useAuth } from '../hooks/useAuth'
import { extractApiErrorMessage } from '../services/api'
import { createEvent } from '../services/eventService'
import { toUtcIsoString } from '../utils/dateFormat'

export function AdminCreateEventPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const manageBasePath = user?.role === 'ADMIN' ? '/admin' : '/manage/events'
  const manageLabel =
    user?.role === 'ADMIN' ? 'Admin Dashboard' : 'Manage Events'

  const [name, setName] = useState('')
  const [eventCode, setEventCode] = useState('')
  const [venue, setVenue] = useState('')
  const [category, setCategory] = useState('')
  const [eventDatetime, setEventDatetime] = useState('')
  const [ticketPrice, setTicketPrice] = useState('')
  const [availableSeats, setAvailableSeats] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)

    const trimmedName = name.trim()
    const trimmedCode = eventCode.trim()
    const trimmedVenue = venue.trim()
    const trimmedCategory = category.trim()

    if (!trimmedName || !trimmedCode || !trimmedVenue || !trimmedCategory) {
      setErrorMessage('Please fill in all required event fields.')
      return
    }

    if (!eventDatetime) {
      setErrorMessage('Please choose an event date and time.')
      return
    }

    const utcIso = toUtcIsoString(eventDatetime)
    if (!utcIso || new Date(utcIso).getTime() <= Date.now()) {
      setErrorMessage('Event date and time must be in the future.')
      return
    }

    const parsedPrice = Number(ticketPrice)
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMessage('Ticket price must be greater than 0.')
      return
    }

    const parsedSeats = Number(availableSeats)
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      setErrorMessage('Available seats must be a whole number of at least 1.')
      return
    }

    setIsSubmitting(true)
    try {
      const created = await createEvent({
        event_code: trimmedCode,
        name: trimmedName,
        venue: trimmedVenue,
        category: trimmedCategory,
        event_datetime: utcIso,
        ticket_price: parsedPrice.toFixed(2),
        available_seats: parsedSeats,
      })

      navigate(manageBasePath, {
        replace: true,
        state: {
          successMessage: `Event "${created.name}" (${created.event_code}) created successfully.`,
        },
      })
    } catch (error) {
      setErrorMessage(
        extractApiErrorMessage(error, 'Failed to create event. Please try again.'),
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

      <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <SectionHeading
          title="Create Event"
          subtitle="Publish a new upcoming event for ticket sales."
        />

        {errorMessage ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="create-event-name"
                className="block text-sm font-medium text-slate-700"
              >
                Event name
              </label>
              <input
                id="create-event-name"
                type="text"
                maxLength={255}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isSubmitting}
                placeholder="Autumn Symphony Evening"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="create-event-code"
                className="block text-sm font-medium text-slate-700"
              >
                Event code
              </label>
              <input
                id="create-event-code"
                type="text"
                maxLength={100}
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value)}
                disabled={isSubmitting}
                placeholder="EVT-SYMP-01"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="create-event-venue"
                className="block text-sm font-medium text-slate-700"
              >
                Venue
              </label>
              <input
                id="create-event-venue"
                type="text"
                maxLength={255}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                disabled={isSubmitting}
                placeholder="Grand Philharmonic Hall"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="create-event-category"
                className="block text-sm font-medium text-slate-700"
              >
                Category
              </label>
              <input
                id="create-event-category"
                type="text"
                list="event-category-suggestions"
                maxLength={100}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={isSubmitting}
                placeholder="Music"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
              <datalist id="event-category-suggestions">
                <option value="Music" />
                <option value="Conference" />
                <option value="Workshop" />
                <option value="Theater" />
                <option value="Community" />
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="create-event-datetime"
                className="block text-sm font-medium text-slate-700"
              >
                Date & time
              </label>
              <input
                id="create-event-datetime"
                type="datetime-local"
                value={eventDatetime}
                onChange={(e) => setEventDatetime(e.target.value)}
                disabled={isSubmitting}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="create-event-price"
                className="block text-sm font-medium text-slate-700"
              >
                Ticket price (₹)
              </label>
              <input
                id="create-event-price"
                type="number"
                step="0.01"
                min="0.01"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                disabled={isSubmitting}
                placeholder="49.50"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="create-event-seats"
                className="block text-sm font-medium text-slate-700"
              >
                Available seats
              </label>
              <input
                id="create-event-seats"
                type="number"
                step="1"
                min="1"
                value={availableSeats}
                onChange={(e) => setAvailableSeats(e.target.value)}
                disabled={isSubmitting}
                placeholder="100"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>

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
                  <span>Creating Event...</span>
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Create Event</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </PageContainer>
  )
}
