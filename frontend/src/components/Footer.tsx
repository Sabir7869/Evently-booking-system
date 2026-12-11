import { Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'

const CURRENT_YEAR = new Date().getFullYear()

const FOOTER_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/events', label: 'Explore Events' },
  { to: '/my-bookings', label: 'My Bookings' },
  { to: '/login', label: 'Login' },
  { to: '/register', label: 'Register' },
] as const

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Ticket className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Evently</span>
            </Link>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Discover live concerts, conferences, workshops, and community
              gatherings with simple seat reservation.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2">
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-sm text-slate-600 transition-colors hover:text-indigo-600"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-8 border-t border-slate-100 pt-6 text-xs text-slate-500">
          © {CURRENT_YEAR} Evently. All rights reserved.
        </div>
      </div>
    </footer>
  )
}
