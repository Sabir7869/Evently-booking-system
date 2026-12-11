import { type FormEvent, useEffect, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, Search } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../components/Button'
import { EventCard } from '../components/EventCard'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import { fetchEvents } from '../services/eventService'
import type { BackendEvent, FetchEventsParams } from '../types/event'

const PAGE_SIZE = 9

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialSearch = searchParams.get('search') ?? ''
  const initialCategory = searchParams.get('category') ?? ''

  const [searchInput, setSearchInput] = useState(initialSearch)
  const [categoryInput, setCategoryInput] = useState(initialCategory)
  const [appliedSearch, setAppliedSearch] = useState(initialSearch)
  const [appliedCategory, setAppliedCategory] = useState(initialCategory)
  const [page, setPage] = useState(0)
  const [reloadCount, setReloadCount] = useState(0)

  const [events, setEvents] = useState<BackendEvent[]>([])
  const [hasNextPage, setHasNextPage] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const params: FetchEventsParams = {
      skip: page * PAGE_SIZE,
      limit: PAGE_SIZE + 1,
    }
    if (appliedSearch.trim()) {
      params.search = appliedSearch.trim()
    }
    if (appliedCategory.trim()) {
      params.category = appliedCategory.trim()
    }

    fetchEvents(params, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setHasNextPage(data.length > PAGE_SIZE)
          setEvents(data.slice(0, PAGE_SIZE))
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(error, 'Failed to load events.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [appliedSearch, appliedCategory, page, reloadCount])

  const handleRetry = () => {
    setIsLoading(true)
    setErrorMessage(null)
    setReloadCount((prev) => prev + 1)
  }

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextParams: Record<string, string> = {}
    if (searchInput.trim()) {
      nextParams.search = searchInput.trim()
    }
    if (categoryInput.trim()) {
      nextParams.category = categoryInput.trim()
    }
    setSearchParams(nextParams)
    setPage(0)
    setIsLoading(true)
    setErrorMessage(null)
    setAppliedSearch(searchInput)
    setAppliedCategory(categoryInput)
  }

  const handleClearFilters = () => {
    setSearchInput('')
    setCategoryInput('')
    setSearchParams({})
    setPage(0)
    setIsLoading(true)
    setErrorMessage(null)
    setAppliedSearch('')
    setAppliedCategory('')
  }

  return (
    <PageContainer className="space-y-8">
      <SectionHeading
        title="Explore Events"
        subtitle="Browse upcoming events and filter by title or category."
      />

      <form
        onSubmit={handleFilterSubmit}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="relative sm:col-span-2">
          <label htmlFor="events-search" className="sr-only">
            Search events
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="events-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search events by title..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="events-category" className="sr-only">
            Category
          </label>
          <input
            id="events-category"
            type="text"
            value={categoryInput}
            onChange={(e) => setCategoryInput(e.target.value)}
            placeholder="Category (e.g. Music)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" className="flex-1">
            Filter
          </Button>
          {appliedSearch || appliedCategory ? (
            <Button type="button" variant="outline" onClick={handleClearFilters}>
              Clear
            </Button>
          ) : null}
        </div>
      </form>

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
          <h3 className="text-base font-semibold text-slate-900">
            No upcoming events found
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {appliedSearch || appliedCategory
              ? 'Try clearing or adjusting your search filters.'
              : 'No upcoming events are currently scheduled.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>

          {page > 0 || hasNextPage ? (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => {
                  setIsLoading(true)
                  setPage((prev) => Math.max(0, prev - 1))
                }}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </Button>
              <span className="text-xs font-medium text-slate-500">
                Page {page + 1}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasNextPage}
                onClick={() => {
                  setIsLoading(true)
                  setPage((prev) => prev + 1)
                }}
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </>
      )}
    </PageContainer>
  )
}
