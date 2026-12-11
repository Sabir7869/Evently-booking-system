import { type FormEvent, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  LoaderCircle,
  Search,
  Ticket,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { EventCard } from '../components/EventCard'
import { PageContainer } from '../components/PageContainer'
import { SectionHeading } from '../components/SectionHeading'
import { extractApiErrorMessage, isRequestCanceledError } from '../services/api'
import { fetchEvents } from '../services/eventService'
import type { BackendEvent } from '../types/event'

export function HomePage() {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [featuredEvents, setFeaturedEvents] = useState<BackendEvent[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchEvents({ skip: 0, limit: 3 }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setFeaturedEvents(data)
          setIsLoading(false)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && !isRequestCanceledError(error)) {
          setErrorMessage(
            extractApiErrorMessage(error, 'Failed to load upcoming events.'),
          )
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [])

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = searchQuery.trim()
    navigate(trimmed ? `/events?search=${encodeURIComponent(trimmed)}` : '/events')
  }

  return (
    <>
      <section className="border-b border-slate-200 bg-white">
        <PageContainer className="py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simple, fast event discovery</span>
            </span>

            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
              Discover live events and reserve your seats in seconds
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Browse upcoming concerts, conferences, workshops, and community
              gatherings across venues near you with transparent pricing.
            </p>

            <form
              onSubmit={handleSearchSubmit}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <label htmlFor="hero-event-search" className="sr-only">
                Search events
              </label>
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="hero-event-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events by name..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
              >
                <span>Explore Events</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </PageContainer>
      </section>

      <PageContainer className="space-y-8 py-10 sm:py-12">
        <SectionHeading
          title="Upcoming Events"
          subtitle="Next scheduled events from the live catalog."
          action={
            <Link
              to="/events"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>View all events</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white py-12 text-sm text-slate-600">
            <LoaderCircle
              className="h-6 w-6 animate-spin text-indigo-600"
              aria-hidden="true"
            />
            <span>Loading upcoming events...</span>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : featuredEvents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <h3 className="text-base font-semibold text-slate-900">
              No upcoming events available
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Check back soon or browse the events catalog later.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </PageContainer>
    </>
  )
}
