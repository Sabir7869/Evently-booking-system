import { ArrowRight, Calendar, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { BackendEvent } from '../types/event'
import { formatEventDateTime } from '../utils/dateFormat'

interface EventCardProps {
  event: BackendEvent
}

export function EventCard({ event }: EventCardProps) {
  const numericPrice = Number(event.ticket_price)
  const formattedPrice =
    numericPrice === 0 ? 'Free' : `₹${numericPrice.toFixed(2)}`

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
            {event.category}
          </span>
          <span className="text-xs font-medium text-slate-500">
            {event.available_seats} seats left
          </span>
        </div>

        <h3 className="mt-3 text-lg font-semibold leading-snug text-slate-900">
          {event.name}
        </h3>

        <dl className="mt-4 space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <dd>{formatEventDateTime(event.event_datetime)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <dd className="truncate">{event.venue}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <span className="block text-xs text-slate-500">Ticket price</span>
          <span className="text-base font-semibold text-slate-900">
            {formattedPrice}
          </span>
        </div>

        <Link
          to={`/events/${event.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-indigo-600 hover:text-indigo-600"
        >
          <span>View</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}
