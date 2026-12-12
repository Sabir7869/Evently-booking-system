import { type FormEvent, useEffect, useState } from 'react'
import {
  AlertCircle,
  Armchair,
  Calendar,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from './Button'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import {
  addEventSeats,
  deleteEvent,
  fetchManagedEvents,
} from '../services/eventService'
import type { BackendEvent } from '../types/event'
import { formatEventDateTime } from '../utils/dateFormat'

interface ManagedEventsSectionProps {
  basePath: '/admin' | '/manage/events'
  initialSuccessMessage?: string | null
  emptyTitle: string
  emptyDescription: string
}

export function ManagedEventsSection({
  basePath,
  initialSuccessMessage = null,
  emptyTitle,
  emptyDescription,
}: ManagedEventsSectionProps) {
  const eventsBasePath =
    basePath === '/admin' ? '/admin/events' : '/manage/events'
  const [events, setEvents] = useState<BackendEvent[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)

  const [bannerMessage, setBannerMessage] = useState<string | null>(
    initialSuccessMessage,
  )
  const [actionError, setActionError] = useState<string | null>(null)

  const [seatTargetEventId, setSeatTargetEventId] = useState<number | null>(null)
  const [seatsToAdd, setSeatsToAdd] = useState('10')
  const [isAddingSeats, setIsAddingSeats] = useState(false)

  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<number | null>(
    null,
  )
  const [deletingEventId, setDeletingEventId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    fetchManagedEvents({ skip: 0, limit: 100 }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setEvents(data)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(error, 'Failed to load managed events.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [reloadCount])

  const handleRetry = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadCount((prev) => prev + 1)
  }

  const handleOpenSeats = (eventId: number) => {
    setActionError(null)
    setConfirmDeleteEventId(null)
    setSeatTargetEventId((prev) => (prev === eventId ? null : eventId))
    setSeatsToAdd('10')
  }

  const handleSubmitSeats = async (
    event: FormEvent<HTMLFormElement>,
    targetEvent: BackendEvent,
  ) => {
    event.preventDefault()
    setActionError(null)
    setBannerMessage(null)

    const parsedSeats = Number(seatsToAdd)
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      setActionError('Seats to add must be a whole number of at least 1.')
      return
    }

    setIsAddingSeats(true)
    try {
      const updated = await addEventSeats(targetEvent.id, {
        seats_to_add: parsedSeats,
      })
      setEvents((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      )
      setSeatTargetEventId(null)
      setBannerMessage(
        `Added ${parsedSeats} ${parsedSeats === 1 ? 'seat' : 'seats'} to "${updated.name}". Available seats: ${updated.available_seats}.`,
      )
    } catch (error) {
      setActionError(
        extractApiErrorMessage(error, 'Failed to add seats to this event.'),
      )
    } finally {
      setIsAddingSeats(false)
    }
  }

  const handleConfirmDelete = async (targetEvent: BackendEvent) => {
    setActionError(null)
    setBannerMessage(null)
    setDeletingEventId(targetEvent.id)

    try {
      await deleteEvent(targetEvent.id)
      setEvents((prev) => prev.filter((item) => item.id !== targetEvent.id))
      setConfirmDeleteEventId(null)
      setBannerMessage(`Event "${targetEvent.name}" was deleted.`)
    } catch (error) {
      setActionError(
        extractApiErrorMessage(error, 'Failed to delete this event.'),
      )
      setConfirmDeleteEventId(null)
    } finally {
      setDeletingEventId(null)
    }
  }

  return (
    <div className="space-y-4">
      {bannerMessage ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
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
          <span>Loading events...</span>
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
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <h3 className="text-base font-semibold text-slate-900">{emptyTitle}</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {emptyDescription}
          </p>
          <div className="mt-5">
            <Link to={`${eventsBasePath}/create`}>
              <Button variant="primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Event</span>
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white lg:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Venue</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Seats</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.map((event) => {
                    const isSeatPanelOpen = seatTargetEventId === event.id
                    const isConfirmingDelete = confirmDeleteEventId === event.id
                    const isDeleting = deletingEventId === event.id

                    return (
                      <tr key={event.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          {event.name}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                          {event.event_code}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                            {event.category}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {event.venue}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {formatEventDateTime(event.event_datetime)}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-900">
                          ₹{Number(event.ticket_price).toFixed(2)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {event.available_seats}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex flex-col items-end gap-2">
                            <div className="inline-flex flex-wrap items-center justify-end gap-2">
                              <Link to={`${eventsBasePath}/${event.id}/attendees`}>
                                <Button variant="outline" size="sm">
                                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>View Attendees</span>
                                </Button>
                              </Link>
                              <Link to={`${eventsBasePath}/${event.id}/edit`}>
                                <Button variant="outline" size="sm">
                                  <Pencil
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Edit</span>
                                </Button>
                              </Link>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenSeats(event.id)}
                                disabled={isDeleting}
                              >
                                <Armchair
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Add Seats</span>
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setActionError(null)
                                  setSeatTargetEventId(null)
                                  setConfirmDeleteEventId((prev) =>
                                    prev === event.id ? null : event.id,
                                  )
                                }}
                                disabled={isDeleting}
                                className="border-red-200 text-red-700 hover:bg-red-50"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Delete</span>
                              </Button>
                            </div>

                            {isSeatPanelOpen ? (
                              <form
                                onSubmit={(e) => handleSubmitSeats(e, event)}
                                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2"
                              >
                                <label
                                  htmlFor={`seats-input-${event.id}`}
                                  className="text-xs font-medium text-slate-700"
                                >
                                  Seats to add:
                                </label>
                                <input
                                  id={`seats-input-${event.id}`}
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={seatsToAdd}
                                  onChange={(e) => setSeatsToAdd(e.target.value)}
                                  disabled={isAddingSeats}
                                  className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                                />
                                <Button
                                  type="submit"
                                  variant="primary"
                                  size="sm"
                                  disabled={isAddingSeats}
                                >
                                  {isAddingSeats ? 'Saving...' : 'Add'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isAddingSeats}
                                  onClick={() => setSeatTargetEventId(null)}
                                >
                                  Cancel
                                </Button>
                              </form>
                            ) : null}

                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                                <span>Delete this event?</span>
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={isDeleting}
                                  onClick={() => handleConfirmDelete(event)}
                                  className="bg-red-600 hover:bg-red-700"
                                >
                                  {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteEventId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile & tablet cards */}
          <div className="space-y-4 lg:hidden">
            {events.map((event) => {
              const isSeatPanelOpen = seatTargetEventId === event.id
              const isConfirmingDelete = confirmDeleteEventId === event.id
              const isDeleting = deletingEventId === event.id

              return (
                <article
                  key={event.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        {event.category}
                      </span>
                      <h3 className="mt-2 text-base font-semibold text-slate-900">
                        {event.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {event.event_code}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar
                        className="h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      <dd>{formatEventDateTime(event.event_datetime)}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin
                        className="h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      <dd>{event.venue}</dd>
                    </div>
                  </dl>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                    <span className="font-semibold text-slate-900">
                      ₹{Number(event.ticket_price).toFixed(2)}
                    </span>
                    <span className="text-slate-600">
                      {event.available_seats} seats available
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Link to={`${eventsBasePath}/${event.id}/attendees`}>
                      <Button variant="outline" size="sm">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Attendees</span>
                      </Button>
                    </Link>
                    <Link to={`${eventsBasePath}/${event.id}/edit`}>
                      <Button variant="outline" size="sm">
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenSeats(event.id)}
                      disabled={isDeleting}
                    >
                      <Armchair className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Seats</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setActionError(null)
                        setSeatTargetEventId(null)
                        setConfirmDeleteEventId((prev) =>
                          prev === event.id ? null : event.id,
                        )
                      }}
                      disabled={isDeleting}
                      className="border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </Button>
                  </div>

                  {isSeatPanelOpen ? (
                    <form
                      onSubmit={(e) => handleSubmitSeats(e, event)}
                      className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                    >
                      <label
                        htmlFor={`mobile-seats-input-${event.id}`}
                        className="text-xs font-medium text-slate-700"
                      >
                        Seats to add:
                      </label>
                      <input
                        id={`mobile-seats-input-${event.id}`}
                        type="number"
                        min={1}
                        step={1}
                        value={seatsToAdd}
                        onChange={(e) => setSeatsToAdd(e.target.value)}
                        disabled={isAddingSeats}
                        className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={isAddingSeats}
                      >
                        {isAddingSeats ? 'Saving...' : 'Add'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isAddingSeats}
                        onClick={() => setSeatTargetEventId(null)}
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : null}

                  {isConfirmingDelete ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <span>Delete "{event.name}"?</span>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isDeleting}
                        onClick={() => handleConfirmDelete(event)}
                        className="bg-red-600 hover:bg-red-700"
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteEventId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
