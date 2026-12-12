import { useState } from 'react'
import {
  BriefcaseBusiness,
  CalendarCog,
  CalendarSearch,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Sun,
  Ticket,
  TicketCheck,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useTheme, type Theme } from '../hooks/useTheme'

function ThemeToggleButton({
  theme,
  onToggle,
}: {
  theme: Theme
  onToggle: () => void
}) {
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
    >
      {theme === 'dark' ? (
        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  )
}

function navLinkClassName(isActive: boolean): string {
  return `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`
}

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { user, isAuthenticated, isInitializing, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()

  const isAdmin = isAuthenticated && user?.role === 'ADMIN'
  const isOrganizer = isAuthenticated && user?.role === 'ORGANIZER'
  const isStandardUser = isAuthenticated && user?.role === 'USER'
  const canManageEvents = isAdmin || isOrganizer
  const createEventPath = isAdmin
    ? '/admin/events/create'
    : '/manage/events/create'

  const closeMenu = () => setMobileMenuOpen(false)

  const handleLogout = () => {
    logout()
    closeMenu()
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          onClick={closeMenu}
          className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Ticket className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Evently</span>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          <NavLink
            to="/"
            end
            className={({ isActive }) => navLinkClassName(isActive)}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </NavLink>

          <NavLink
            to="/events"
            className={({ isActive }) => navLinkClassName(isActive)}
          >
            <CalendarSearch className="h-4 w-4" aria-hidden="true" />
            <span>Explore Events</span>
          </NavLink>

          {isAuthenticated ? (
            <NavLink
              to="/my-bookings"
              className={({ isActive }) => navLinkClassName(isActive)}
            >
              <TicketCheck className="h-4 w-4" aria-hidden="true" />
              <span>My Bookings</span>
            </NavLink>
          ) : null}

          {isStandardUser ? (
            <NavLink
              to="/become-organizer"
              className={({ isActive }) => navLinkClassName(isActive)}
            >
              <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
              <span>Become an Organizer</span>
            </NavLink>
          ) : null}

          {isOrganizer ? (
            <NavLink
              to="/manage/events"
              end
              className={({ isActive }) => navLinkClassName(isActive)}
            >
              <CalendarCog className="h-4 w-4" aria-hidden="true" />
              <span>Manage Events</span>
            </NavLink>
          ) : null}

          {isAdmin ? (
            <NavLink
              to="/admin"
              end
              className={({ isActive }) => navLinkClassName(isActive)}
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>Admin Dashboard</span>
            </NavLink>
          ) : null}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isInitializing ? (
            <span className="h-9 w-28 animate-pulse rounded-lg bg-slate-100" />
          ) : isAuthenticated && user ? (
            <>
              {canManageEvents ? (
                <NavLink
                  to={createEventPath}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-700 text-white'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`
                  }
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Create Event</span>
                </NavLink>
              ) : null}

              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700">
                <UserIcon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>{user.name}</span>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Logout</span>
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) => navLinkClassName(isActive)}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Login</span>
              </NavLink>
              <NavLink
                to="/register"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-700 text-white'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }`
                }
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Register</span>
              </NavLink>
            </>
          )}

          <ThemeToggleButton theme={theme} onToggle={toggleTheme} />
        </div>

        {/* Mobile top-right controls */}
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggleButton theme={theme} onToggle={toggleTheme} />

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen ? (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            <NavLink
              to="/"
              end
              onClick={closeMenu}
              className={({ isActive }) => navLinkClassName(isActive)}
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Home</span>
            </NavLink>

            <NavLink
              to="/events"
              onClick={closeMenu}
              className={({ isActive }) => navLinkClassName(isActive)}
            >
              <CalendarSearch className="h-4 w-4" aria-hidden="true" />
              <span>Explore Events</span>
            </NavLink>

            {isAuthenticated ? (
              <NavLink
                to="/my-bookings"
                onClick={closeMenu}
                className={({ isActive }) => navLinkClassName(isActive)}
              >
                <TicketCheck className="h-4 w-4" aria-hidden="true" />
                <span>My Bookings</span>
              </NavLink>
            ) : null}

            {isStandardUser ? (
              <NavLink
                to="/become-organizer"
                onClick={closeMenu}
                className={({ isActive }) => navLinkClassName(isActive)}
              >
                <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
                <span>Become an Organizer</span>
              </NavLink>
            ) : null}

            {isOrganizer ? (
              <NavLink
                to="/manage/events"
                end
                onClick={closeMenu}
                className={({ isActive }) => navLinkClassName(isActive)}
              >
                <CalendarCog className="h-4 w-4" aria-hidden="true" />
                <span>Manage Events</span>
              </NavLink>
            ) : null}

            {isAdmin ? (
              <NavLink
                to="/admin"
                end
                onClick={closeMenu}
                className={({ isActive }) => navLinkClassName(isActive)}
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                <span>Admin Dashboard</span>
              </NavLink>
            ) : null}

            {canManageEvents ? (
              <NavLink
                to={createEventPath}
                onClick={closeMenu}
                className={({ isActive }) => navLinkClassName(isActive)}
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Create Event</span>
              </NavLink>
            ) : null}

            <div className="my-2 border-t border-slate-100" />

            {isInitializing ? (
              <span className="h-9 w-full animate-pulse rounded-lg bg-slate-100" />
            ) : isAuthenticated && user ? (
              <>
                <div className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700">
                  <UserIcon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>{user.name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/login"
                  onClick={closeMenu}
                  className={({ isActive }) => navLinkClassName(isActive)}
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Login</span>
                </NavLink>
                <NavLink
                  to="/register"
                  onClick={closeMenu}
                  className={({ isActive }) => navLinkClassName(isActive)}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Register</span>
                </NavLink>
              </>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  )
}
