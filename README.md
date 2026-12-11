# Evently — Event Ticket Booking System

Full-stack Event Ticket Booking System built with FastAPI, SQLAlchemy 2.x, PostgreSQL, React, TypeScript, and Tailwind CSS.

## Project Overview

- **Public Visitors:** Browse upcoming events, search/filter by title, category, venue, date, and price range, and inspect event details.
- **Authenticated Users (`USER`):** Register, sign in with JWT bearer authentication, book tickets atomically, view personal bookings, and cancel confirmed bookings prior to event start.
- **Administrators (`ADMIN`):** Access the Admin Dashboard to create events, edit event metadata, and increment available seat inventory.

## Technology Stack

### Backend (`backend/`)
- Python 3.12, FastAPI, Uvicorn
- PostgreSQL + SQLAlchemy 2.x (`psycopg2-binary`)
- Pydantic v2 & `pydantic-settings`
- `pwdlib[argon2]` (Argon2 password hashing) & `PyJWT` (stateless JWT bearer tokens)
- Pytest & HTTPX (isolated in-memory SQLite test suite)

### Frontend (`frontend/`)
- React 19, TypeScript, Vite 8
- Tailwind CSS v4
- React Router DOM 7
- Axios (centralized client with bearer token & cancellation support)
- Lucide React
- Oxlint

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── core/        # Argon2 hashing, JWT helpers, auth/admin dependencies
│   │   ├── models/      # SQLAlchemy ORM models (User, Event, Booking)
│   │   ├── routers/     # FastAPI routers (/api/auth, /api/events, /api/bookings)
│   │   ├── schemas/     # Pydantic request/response schemas
│   │   ├── database.py  # SQLAlchemy engine, SessionLocal, Base, get_db
│   │   └── main.py      # FastAPI app, lifespan table init, CORS middleware
│   ├── scripts/
│   │   └── check_db.py  # Standalone PostgreSQL SELECT 1 connectivity check
│   ├── tests/           # Pytest suite (auth, events, bookings, health/CORS)
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/  # Reusable UI & route guards (ProtectedRoute, AdminRoute)
    │   ├── context/     # AuthContext session management
    │   ├── hooks/       # useAuth hook
    │   ├── layouts/     # MainLayout with Navbar, Suspense, and Footer
    │   ├── pages/       # Public, authenticated, and admin pages
    │   ├── services/    # Centralized Axios client, authService, eventService, bookingService
    │   ├── types/       # TypeScript API contracts
    │   └── utils/       # Date/time formatting helpers
    ├── package.json
    └── vite.config.ts
```

## Database Setup

1. Ensure PostgreSQL is running locally and create a database named `event_booking` (for example via pgAdmin or `createdb event_booking`).
2. Tables (`users`, `events`, `bookings`) are created automatically on FastAPI application startup via `Base.metadata.create_all(bind=engine)`.
3. Admin accounts are not created via public registration (`POST /api/auth/register` always assigns `role="USER"`). Promote a registered test/admin account directly in PostgreSQL when needed.

## Environment Configuration

### Backend (`backend/.env`)

Create `backend/.env` (excluded from Git) with your local values:

```env
DATABASE_URL=postgresql+psycopg2://<db_user>:<db_password>@localhost:5432/event_booking
JWT_SECRET_KEY=<generate-a-random-secret-of-at-least-32-characters>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

- `JWT_SECRET_KEY` (or `SECRET_KEY`) is required in normal execution and must be at least 32 non-whitespace characters.
- `CORS_ORIGINS` accepts a comma-separated list of explicit origins (wildcard `*` is rejected).

### Frontend (`frontend/.env.local`)

Copy `frontend/.env.example` to `frontend/.env.local`:

```env
VITE_API_BASE_URL=/api
```

In local development, Vite proxies `/api` requests to `http://127.0.0.1:8000`.

## Startup Instructions

### 1. Start the Backend

```bash
cd backend
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
python scripts/check_db.py
uvicorn app.main:app --reload
```

The backend runs at `http://127.0.0.1:8000`.

### 2. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`.

## API Documentation

When the backend is running, interactive API documentation is available at:

- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

## Running Tests & Checks

### Backend Tests (Pytest)

Tests run against an isolated in-memory SQLite database and an ephemeral test-only JWT secret without modifying your PostgreSQL data:

```bash
cd backend
python -m pytest -v
```

### Frontend Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
```

## Notes & Known Limitations

- **Concurrency verification scope:** Booking, cancellation, and seat-update endpoints use SQLAlchemy `SELECT ... FOR UPDATE` row-level locking for PostgreSQL, while the automated `pytest` suite runs against in-memory SQLite (where `FOR UPDATE` is a no-op). Multi-connection PostgreSQL contention should be tested directly against PostgreSQL.
- **Stateless JWT persistence:** The frontend stores the bearer JWT in `localStorage` without refresh-token rotation or server-side token revocation.

## AI Usage Disclosure

AI coding assistance was used during development to scaffold boilerplate, implement backend and frontend modules incrementally, generate test suites, and perform code, security, and performance audits under developer review and verification.
