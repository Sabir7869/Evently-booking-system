# Evently — Event Ticket Booking System

Evently is a full-stack Event Ticket Booking System built with **FastAPI**, **SQLAlchemy 2.x**, **PostgreSQL (Neon)**, **React**, **TypeScript**, and **Tailwind CSS**. It supports public event discovery, atomic ticket reservations, organizer onboarding with admin approval, and three-tier role-based access control (`USER`, `ORGANIZER`, `ADMIN`).

The project is deployed across three cloud platforms: the **frontend on Vercel**, the **backend on Render**, and the **PostgreSQL database on Neon**.

Live Application: [Evently — Event Ticket Booking](https://evently-booking-system.vercel.app/)  
Live Backend API: `https://evently-booking-system.onrender.com`  
API Health Check: `https://evently-booking-system.onrender.com/health`  
Interactive API Docs: `https://evently-booking-system.onrender.com/docs` (local: `http://127.0.0.1:8000/docs`)

---

## Table of Contents

1. [Project Overview](#1-project-overview)
   * [Quick Demo Access](#quick-demo-access)
2. [Key Features](#2-key-features)
3. [Booking System & Backend Engineering](#3-booking-system--backend-engineering)
4. [Technology Stack](#4-technology-stack)
5. [System Architecture](#5-system-architecture)
6. [Project Structure](#6-project-structure)
7. [API Documentation](#7-api-documentation)
8. [Database Design](#8-database-design)
9. [Local Setup Instructions](#9-local-setup-instructions)
10. [Environment Variables](#10-environment-variables)
11. [Deployment](#11-deployment)
12. [Security](#12-security)
13. [Testing](#13-testing)
14. [Future Improvements](#14-future-improvements)
15. [AI Usage Disclosure](#15-ai-usage-disclosure)

---

## 1. Project Overview

Evently solves the core operational problems of a multi-role ticketing platform: preventing ticket overselling during seat reservations, separating public browsing from organizer inventory management, and governing organizer onboarding through explicit administrator approval.

* **Users (`USER`)** browse and filter upcoming events, book tickets with real-time seat availability checks, view their reservation history, cancel eligible bookings before an event begins, and apply to become an event organizer.
* **Event Organizers (`ORGANIZER`)** gain access to event creation and management after an administrator approves their application. Organizers can manage only the events they created (`created_by == user.id`), expand seat inventory, and view attendee lists for their own events.
* **Administrators (`ADMIN`)** oversee the entire platform: managing all events regardless of creator, reviewing pending organizer applications (approve or reject), viewing active organizers, revoking organizer privileges when needed, and inspecting attendees across all events.

---

## Quick Demo Access

These demonstration accounts are provided for demonstration and testing purposes on the live deployment ([Evently — Event Ticket Booking](https://evently-booking-system.vercel.app/)):

| Role | Email | Password |
| --- | --- | --- |
| **USER** | `user@gmail.com` | `<shared-privately>` |
| **ORGANIZER** | `og@gmail.com` | `<shared-privately>` |

> **Security Note:** Because this GitHub repository is public, working passwords are not published here. Credentials are shared privately with the evaluator. **ADMIN** credentials are also withheld from public documentation.

### Admin Permissions

The single platform **ADMIN** holds full management privileges across Evently:
* View active **ORGANIZER** accounts and their approved organization details (`/admin/organizers`).
* Review pending organizer applications (`/admin/applications`) and approve or reject them (promoting approved **USER** applicants to **ORGANIZER**).
* Revoke **ORGANIZER** privileges back to **USER** when required while preserving existing events and bookings.
* Create, update, add seats to, delete eligible events, and view attendees for **any** event on the platform, regardless of ownership (`/admin`).
* Manage overall platform event and organizer operations.

### Organizer Workflow

1. A registered **USER** submits an organizer application via `/become-organizer`.
2. **ADMIN** reviews the `PENDING` application in `/admin/applications`.
3. **ADMIN** either approves or rejects the request.
4. Once approved, the user immediately receives **ORGANIZER** privileges (rejected applicants remain **USER** and may reapply).
5. **ORGANIZER** can create events and manage, edit, add seats, delete eligible events, and view attendees for their own events (`/manage/events`).
6. **ADMIN** retains full oversight over all events and **ORGANIZER** permissions, including privilege revocation.

---

## 2. Key Features

### User (`USER`)
* Public registration (`POST /api/auth/register`, always creates `USER`) and JWT login (`POST /api/auth/login`).
* Browse upcoming events with pagination (`skip`, `limit`) and combined filters: name search, category, venue, exact date, date range (`start_date`, `end_date`), and price range (`min_price`, `max_price`).
* View detailed event pages with live seat counts and dynamic total price calculation (displayed in `₹`).
* Book 1 or more available tickets atomically (`POST /api/events/{event_id}/book`).
* View personal booking history (`GET /api/bookings/my`) and cancel confirmed future bookings (`POST /api/bookings/{booking_id}/cancel`) with two-step confirmation.
* Submit an organizer application (`POST /api/organizer-applications`) and track submission history and review status (`PENDING`, `APPROVED`, `REJECTED`) at `/become-organizer`.
* Light/dark theme toggle persisted in `localStorage`.

### Event Organizer (`ORGANIZER`)
* Promoted from `USER` to `ORGANIZER` only through admin approval of a pending application.
* Create new events (`POST /api/events`) with server-assigned `created_by` ownership.
* View and manage own events at `/manage/events` (`GET /api/events/managed`).
* Edit event metadata (`PUT /api/events/{event_id}` — `available_seats` cannot be overwritten via `PUT`).
* Increment seat inventory (`PATCH /api/events/{event_id}/seats` with `seats_to_add >= 1`).
* Delete own events that have no bookings (`DELETE /api/events/{event_id}`).
* View attendee booking summaries for own events (`GET /api/events/{event_id}/attendees`).
* Strictly isolated from other organizers' events and all `/api/admin/*` endpoints (`403 Forbidden`).

### Administrator (`ADMIN`)
* Access the Admin Dashboard (`/admin`), Organizer Applications queue (`/admin/applications`), and Organizer Management console (`/admin/organizers`).
* Review organizer applications with status filtering (`ALL`, `PENDING`, `APPROVED`, `REJECTED`).
* Approve (`POST /api/admin/organizer-applications/{id}/approve`) or reject (`POST /api/admin/organizer-applications/{id}/reject`) pending applications.
* List active organizers (`GET /api/admin/organizers`) with approved application metadata and revoke organizer privileges back to `USER` (`POST /api/admin/organizers/{user_id}/revoke`) without deleting existing events or bookings.
* Create, edit, delete, add seats, and view attendees for **all** platform events regardless of `created_by`.

### Role-Based Access Control & Ownership Summary

| Capability | Visitor | `USER` | `ORGANIZER` | `ADMIN` |
| --- | :---: | :---: | :---: | :---: |
| Browse upcoming events & details | Yes | Yes | Yes | Yes |
| Book tickets & cancel own future bookings | No | Yes | Yes | Yes |
| Submit & view own organizer applications | No | Yes (`USER` only) | View own history only | View own history only |
| Create events | No | No (`403`) | Yes | Yes |
| Edit / add seats / delete / view attendees | No | No (`403`) | Own events only (`403` otherwise) | All events |
| Review organizer applications & revoke organizers | No | No (`403`) | No (`403`) | Yes |

---

## 3. Booking System & Backend Engineering

* **Database-Backed Booking State:** All events, seat counts, bookings, and applications persist in PostgreSQL via SQLAlchemy 2.x models with explicit `CHECK` and foreign-key constraints.
* **PostgreSQL Row-Level Locking (`SELECT ... FOR UPDATE`):**
  * `POST /api/events/{event_id}/book` locks the `Event` row with `.with_for_update()`, checks `available_seats >= tickets` and future `event_datetime`, computes `total_price` using `Decimal` arithmetic (`Decimal(event.ticket_price) * tickets`), decrements `available_seats`, and inserts the `Booking` inside a single database transaction.
  * `POST /api/bookings/{booking_id}/cancel` locks both `Booking` and `Event` rows, verifies ownership (`booking.user_id == current_user.id`) and `CONFIRMED` status before event start, marks the booking `CANCELLED`, and restores `booking.tickets` to `event.available_seats` in one commit.
  * `PUT /api/events/{event_id}` and `PATCH /api/events/{event_id}/seats` also acquire `.with_for_update()` locks on the `Event` row.
  * `POST /api/organizer-applications`, `approve`, `reject`, and `revoke` use `.with_for_update()` row locking; `submit_organizer_application` additionally uses `.execution_options(populate_existing=True)` so SQLAlchemy refreshes the locked `User` row from the database instead of trusting an earlier identity-map copy from `get_current_user`.
* **Duplicate Cancellation & Invalid Booking Guards:**
  * Rejects booking `<= 0` tickets (`422`), past events (`400`), and insufficient seats (`400`).
  * Rejects cancelling already-cancelled bookings (`409`), bookings owned by another user (`403`), or bookings after event start (`400`).
* **Event Deletion Protection:** Events with any booking—`CONFIRMED` or `CANCELLED`—cannot be deleted (`409 Conflict`), enforced both in application logic (checked *after* ownership authorization to prevent existence probing) and via `ON DELETE RESTRICT` foreign keys.
* **Database-Level Pagination & Deterministic Sorting:** `GET /api/events` and `GET /api/events/managed` apply SQL `OFFSET` / `LIMIT` (`skip >= 0`, `1 <= limit <= 100`) with deterministic tie-breaking `(event_datetime ASC, id ASC)`.
* **Testing Note on Concurrency:** Automated Pytest tests run against an isolated in-memory SQLite database where `SELECT ... FOR UPDATE` is a no-op; multi-connection PostgreSQL lock contention should be tested against live PostgreSQL.

---

## 4. Technology Stack

### Backend (`backend/`)
* **Python 3.12** & **FastAPI**
* **Uvicorn** (`uvicorn[standard]`)
* **SQLAlchemy 2.x** with **PostgreSQL** (`psycopg2-binary`)
* **Pydantic v2** & **`pydantic-settings`** (`email-validator` for `EmailStr`)
* **`PyJWT`** (stateless JWT bearer authentication)
* **`pwdlib[argon2]`** (Argon2 password hashing)
* **Pytest** & **HTTPX** (automated API and integration test suite)

### Frontend (`frontend/`)
* **React 19** & **TypeScript**
* **Vite 8**
* **Tailwind CSS v4** (`@tailwindcss/vite`)
* **React Router DOM 7**
* **Axios** (centralized `apiClient` with JWT interceptor, `AbortSignal` support, and 401 session cleanup)
* **Lucide React**
* **Oxlint**

### Infrastructure
* **Neon Serverless PostgreSQL** (pooled `-pooler` runtime connection + unpooled direct DDL/migration connection configured via `neon.ts`)
* **Render** (FastAPI backend hosting)
* **Vercel** (React + Vite SPA hosting with `frontend/vercel.json` rewrite rules)
* **Git & GitHub**

---

## 5. System Architecture

```mermaid
flowchart LR
    U["User / Organizer / Admin Browser"] --> FE["React + TypeScript SPA<br/>(Vite, Tailwind CSS, Axios)"]
    FE -->|"HTTPS REST + Bearer JWT"| API["FastAPI Application (Uvicorn)"]

    subgraph Backend Modules
        API --> AUTH["Auth & RBAC<br/>(core/security.py, routers/auth.py)"]
        AUTH --> EVT["Event Management<br/>(routers/events.py)"]
        AUTH --> BKG["Booking & Attendees<br/>(routers/bookings.py)"]
        AUTH --> ORG["Organizer Applications<br/>(routers/organizers.py)"]
        AUTH --> ADM["Admin Review & Revoke<br/>(routers/organizers.py)"]
    end

    EVT -->|"Pooled SQLAlchemy Session"| DB[("Neon PostgreSQL<br/>users, events, bookings,<br/>organizer_applications")]
    BKG -->|"SELECT ... FOR UPDATE"| DB
    ORG -->|"Row-Locked Transactions"| DB
    ADM -->|"Transactional Role Updates"| DB
    API -.->|"Startup DDL / Migrations<br/>(Unpooled Connection)" .-> DB
```

The React frontend communicates exclusively with the FastAPI REST API through a centralized Axios instance (`frontend/src/services/api.ts`) that attaches the bearer JWT and normalizes error responses. FastAPI delegates authentication and role checks (`get_current_user`, `require_admin`, `require_event_manager`, `ensure_event_owner_or_admin`) before querying or mutating Neon PostgreSQL via SQLAlchemy 2.x sessions.

---

## 6. Project Structure

```text
.
├── .gitignore
├── neon.ts                          # Neon CLI service & branch policy configuration
├── package.json                     # Root @neon/config & @neon/env dependencies + build/lint scripts
├── README.md
├── backend/
│   ├── .env.example                 # Safe backend environment template
│   ├── .gitignore
│   ├── requirements.txt             # Python dependencies
│   ├── app/
│   │   ├── main.py                  # FastAPI app, lifespan create_all, CORS middleware, router registration
│   │   ├── database.py              # Pooled & unpooled SQLAlchemy engines, SessionLocal, Base, get_db
│   │   ├── core/
│   │   │   └── security.py          # Argon2 hashing, JWT encode/decode, role & ownership guards
│   │   ├── models/
│   │   │   ├── user.py              # User ORM model + role CHECK constraint
│   │   │   ├── event.py             # Event ORM model + created_by FK
│   │   │   ├── booking.py           # Booking ORM model + status/ticket/price CHECK constraints
│   │   │   └── organizer_application.py # OrganizerApplication ORM model
│   │   ├── schemas/
│   │   │   ├── auth.py              # Registration, login, user profile, token schemas
│   │   │   ├── event.py             # Event create/update/response schemas (PUT forbids available_seats)
│   │   │   ├── booking.py           # Booking create/response, seat increment, attendee schemas
│   │   │   └── organizer.py         # Application create/response, admin review, organizer summary schemas
│   │   └── routers/
│   │       ├── auth.py              # /api/auth/*
│   │       ├── events.py            # /api/events/* & /api/events/managed
│   │       ├── bookings.py          # /api/events/{id}/book, /attendees, /api/bookings/*
│   │       └── organizers.py        # /api/organizer-applications/* & /api/admin/*
│   ├── scripts/
│   │   ├── check_db.py              # Standalone SELECT 1 database connectivity check
│   │   └── migrate_roles_and_ownership.py # Transactional RBAC/created_by schema migration helper
│   └── tests/
│       ├── conftest.py              # Isolated in-memory SQLite + ephemeral test JWT fixtures
│       ├── test_health.py
│       ├── test_auth.py
│       ├── test_events.py
│       ├── test_bookings.py
│       ├── test_roles_phase1.py
│       ├── test_organizer_applications.py
│       └── test_event_ownership.py
└── frontend/
    ├── .env.example                 # Safe frontend environment template
    ├── index.html                   # App shell + initial dark/light theme script
    ├── package.json
    ├── vercel.json                  # Vercel SPA catch-all rewrite to /index.html
    ├── vite.config.ts               # Vite + Tailwind CSS + /api dev proxy
    └── src/
        ├── App.tsx                  # Lazy-loaded routes & role-based route guards
        ├── index.css                # Tailwind v4 setup & dark-mode overrides
        ├── context/                 # AuthContext & authContextDef
        ├── hooks/                   # useAuth, useTheme
        ├── layouts/                 # MainLayout (Navbar, Suspense fallback, Footer)
        ├── services/                # api.ts, authService, eventService, bookingService, organizerService
        ├── types/                   # TypeScript interfaces for auth, event, booking, organizer
        ├── utils/                   # dateFormat.ts
        ├── components/              # Navbar, Footer, Button, EventCard, ManagedEventsSection,
        │                            # PageContainer, SectionHeading, ProtectedRoute, RoleRoute,
        │                            # AdminRoute, EventManagerRoute
        └── pages/                   # HomePage, EventsPage, EventDetailsPage, MyBookingsPage,
                                     # BecomeOrganizerPage, ManageEventsPage, AdminDashboardPage,
                                     # AdminApplicationsPage, AdminOrganizersPage,
                                     # AdminCreateEventPage, AdminEditEventPage,
                                     # AdminEventAttendeesPage, LoginPage, RegisterPage, NotFoundPage
```

---

## 7. API Documentation

Interactive OpenAPI documentation is automatically served by FastAPI when the backend is running:
* **Swagger UI:** `/docs`
* **ReDoc:** `/redoc`
* **OpenAPI JSON:** `/openapi.json`

### Health
| Method | Path | Purpose | Required Role |
| --- | --- | --- | --- |
| `GET` | `/health` | Service health check (`{"status": "ok"}`) | Public |

### Authentication (`/api/auth`)
| Method | Path | Purpose | Required Role |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Register a new `USER` account | Public |
| `POST` | `/api/auth/login` | Authenticate credentials and issue JWT | Public |
| `GET` | `/api/auth/me` | Return current authenticated user profile | Authenticated (`USER`, `ORGANIZER`, `ADMIN`) |

### Events (`/api/events`)
| Method | Path | Purpose | Required Role |
| --- | --- | --- | --- |
| `GET` | `/api/events` | List upcoming events with filters & pagination (`skip`, `limit`) | Public |
| `GET` | `/api/events/managed` | List all events (`ADMIN`) or own events (`ORGANIZER`) | `ORGANIZER` or `ADMIN` |
| `GET` | `/api/events/{event_id}` | Retrieve single event details | Public |
| `POST` | `/api/events` | Create an event (`created_by` set from JWT user) | `ORGANIZER` or `ADMIN` |
| `PUT` | `/api/events/{event_id}` | Update event details (forbids `available_seats`) | Owner (`ORGANIZER`) or `ADMIN` |
| `DELETE` | `/api/events/{event_id}` | Delete an event with no existing bookings | Owner (`ORGANIZER`) or `ADMIN` |
| `PATCH` | `/api/events/{event_id}/seats` | Increment `available_seats` by `seats_to_add` | Owner (`ORGANIZER`) or `ADMIN` |

### Bookings & Attendees
| Method | Path | Purpose | Required Role |
| --- | --- | --- | --- |
| `POST` | `/api/events/{event_id}/book` | Atomically reserve tickets & deduct seats | Authenticated (`USER`, `ORGANIZER`, `ADMIN`) |
| `GET` | `/api/bookings/my` | List authenticated user's bookings | Authenticated (`USER`, `ORGANIZER`, `ADMIN`) |
| `POST` | `/api/bookings/{booking_id}/cancel` | Cancel own confirmed future booking & restore seats | Booking Owner |
| `GET` | `/api/events/{event_id}/attendees` | List booking summaries for an event | Owner (`ORGANIZER`) or `ADMIN` |

### Organizer Applications (`/api/organizer-applications`)
| Method | Path | Purpose | Required Role |
| --- | --- | --- | --- |
| `POST` | `/api/organizer-applications` | Submit an organizer application (`PENDING`) | `USER` only |
| `GET` | `/api/organizer-applications/my` | View authenticated user's application history | Authenticated (`USER`, `ORGANIZER`, `ADMIN`) |

### Admin Management (`/api/admin`)
| Method | Path | Purpose | Required Role |
| --- | --- | --- | --- |
| `GET` | `/api/admin/organizer-applications` | List applications (`?status=PENDING\|APPROVED\|REJECTED`, paginated) | `ADMIN` |
| `POST` | `/api/admin/organizer-applications/{application_id}/approve` | Approve pending application and promote user to `ORGANIZER` | `ADMIN` |
| `POST` | `/api/admin/organizer-applications/{application_id}/reject` | Reject pending application (`USER` role unchanged) | `ADMIN` |
| `GET` | `/api/admin/organizers` | List active `ORGANIZER` accounts with approved org info | `ADMIN` |
| `POST` | `/api/admin/organizers/{user_id}/revoke` | Demote an `ORGANIZER` back to `USER` (preserves events/bookings) | `ADMIN` |

---

## 8. Database Design

Evently uses four SQLAlchemy ORM models in `backend/app/models/`:

* **`User` (`users`):** `id`, `name`, `email` (unique, indexed), `password_hash`, `role` (`CHECK (role IN ('USER', 'ORGANIZER', 'ADMIN'))`, default `'USER'`), `created_at`.
* **`Event` (`events`):** `id`, `event_code` (unique, indexed), `name`, `venue`, `category`, `event_datetime` (timezone-aware UTC, indexed), `ticket_price` (`Numeric(10, 2)`), `available_seats`, `created_by` (`FK -> users.id`, `ON DELETE RESTRICT`, non-null, indexed), `created_at`.
* **`Booking` (`bookings`):** `id`, `user_id` (`FK -> users.id`, `ON DELETE RESTRICT`, indexed), `event_id` (`FK -> events.id`, `ON DELETE RESTRICT`, indexed), `tickets` (`CHECK (tickets >= 1)`), `total_price` (`Numeric(10, 2)`, `CHECK (total_price >= 0)`), `booked_at`, `status` (`CHECK (status IN ('CONFIRMED', 'CANCELLED'))`).
* **`OrganizerApplication` (`organizer_applications`):** `id`, `user_id` (`FK -> users.id`, `ON DELETE CASCADE`, indexed), `organization_name`, `event_type`, `experience_description`, `status` (`CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))`, indexed), `submitted_at`, `reviewed_at`, `reviewed_by` (`FK -> users.id`, `ON DELETE SET NULL`).

```mermaid
erDiagram
    USERS ||--o{ EVENTS : "creates (created_by)"
    USERS ||--o{ BOOKINGS : "places (user_id)"
    EVENTS ||--o{ BOOKINGS : "receives (event_id)"
    USERS ||--o{ ORGANIZER_APPLICATIONS : "submits (user_id)"
    USERS ||--o{ ORGANIZER_APPLICATIONS : "reviews (reviewed_by)"

    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        datetime created_at
    }
    EVENTS {
        int id PK
        string event_code UK
        string name
        string venue
        string category
        datetime event_datetime
        decimal ticket_price
        int available_seats
        int created_by FK
        datetime created_at
    }
    BOOKINGS {
        int id PK
        int user_id FK
        int event_id FK
        int tickets
        decimal total_price
        datetime booked_at
        string status
    }
    ORGANIZER_APPLICATIONS {
        int id PK
        int user_id FK
        string organization_name
        string event_type
        text experience_description
        string status
        datetime submitted_at
        datetime reviewed_at
        int reviewed_by FK
    }
```

---

## 9. Local Setup Instructions

### Prerequisites
* Python 3.12+
* Node.js 20+ and npm
* PostgreSQL (local PostgreSQL instance or a Neon PostgreSQL database)

### 1. Clone the Repository
```bash
git clone https://github.com/Sabir7869/Evently-booking-system.git
cd Evently-booking-system
```

### 2. Backend Setup
```bash
cd backend
python -m venv venv

# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS / Linux:
# source venv/bin/activate

pip install -r requirements.txt
```

Create `backend/.env` from `backend/.env.example` (do not commit `.env`):
```bash
# Windows PowerShell:
Copy-Item .env.example .env
# macOS / Linux:
# cp .env.example .env
```
Fill in your local or Neon `DATABASE_URL` (and optional `DATABASE_URL_UNPOOLED`) and a random `JWT_SECRET_KEY` of at least 32 characters.

Verify database connectivity and start the API server:
```bash
python scripts/check_db.py
uvicorn app.main:app --reload
```
* FastAPI runs at `http://127.0.0.1:8000` (Swagger UI: `http://127.0.0.1:8000/docs`).
* Missing tables are created on startup via `Base.metadata.create_all(...)`. If upgrading an older pre-RBAC schema that already has `users` and `events`, run `python scripts/migrate_roles_and_ownership.py` with exactly one `ADMIN` account present.
* Public registration always creates `USER` accounts; create or promote your single initial `ADMIN` account directly in PostgreSQL when bootstrapping a fresh database.

### 3. Frontend Setup
In a new terminal:
```bash
cd frontend
npm install

# Windows PowerShell:
Copy-Item .env.example .env.local
# macOS / Linux:
# cp .env.example .env.local

npm run dev
```
* Vite runs at `http://localhost:5173` and proxies `/api` requests to `http://127.0.0.1:8000` (`frontend/vite.config.ts`).

---

## 10. Environment Variables

### Backend (`backend/.env` or root `.env.local`)
| Variable | Required | Description | Example Placeholder |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled PostgreSQL connection string used for runtime queries (`postgresql://` and `postgres://` are normalized to `postgresql+psycopg2://`) | `postgresql+psycopg2://<user>:<password>@<host>/<db>?sslmode=require` |
| `DATABASE_URL_UNPOOLED` | Recommended on Neon | Direct non-pooler PostgreSQL connection string used for startup DDL (`create_all`) and migration scripts | `postgresql+psycopg2://<user>:<password>@<unpooled-host>/<db>?sslmode=require` |
| `JWT_SECRET_KEY` | Yes | Signing key for JWT tokens (`SECRET_KEY` alias also supported; minimum 32 non-whitespace chars, no insecure default) | `<random-32+-character-secret>` |
| `JWT_ALGORITHM` | No | JWT signing algorithm (defaults to `HS256`; `ALGORITHM` alias supported) | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | JWT lifetime in minutes (defaults to `60`) | `60` |
| `CORS_ORIGINS` | Yes in prod | Comma-separated list of allowed frontend origins (defaults to `http://localhost:5173,http://127.0.0.1:5173`; wildcard `*` is rejected) | `https://evently-booking-system.vercel.app` |

### Frontend (`frontend/.env.local` / Vercel Environment Variables)
| Variable | Required | Description | Example Placeholder |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Yes in prod | Base URL for Axios (`apiClient`); defaults to `/api` in Vite dev proxy | `https://evently-booking-system.onrender.com/api` |

---

## 11. Deployment

This project is deployed with the **frontend on Vercel**, the **backend API on Render**, and the **PostgreSQL database on Neon**:

* **Live Application (Vercel):** [Evently — Event Ticket Booking](https://evently-booking-system.vercel.app/)
* **Live Backend API (Render):** `https://evently-booking-system.onrender.com`
* **Health Check Endpoint:** `https://evently-booking-system.onrender.com/health`

* **Database (Neon Serverless PostgreSQL):**
  * Uses `DATABASE_URL` (with `-pooler` hostname and `sslmode=require`) for API queries (`pool_pre_ping=True`, `pool_size=5`, `max_overflow=10`, `pool_recycle=300`) and `DATABASE_URL_UNPOOLED` (`NullPool`) for DDL/migrations.
  * Managed via `neon.ts` (`@neon/config`).
* **Backend (Render):**
  * **Root Directory:** `backend`
  * **Build Command:** `pip install -r requirements.txt`
  * **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
  * **Health Check Path:** `/health`
  * **Production URL:** `https://evently-booking-system.onrender.com`
  * **Health Check URL:** `https://evently-booking-system.onrender.com/health`
* **Frontend (Vercel):**
  * **Live URL:** [Evently — Event Ticket Booking](https://evently-booking-system.vercel.app/)
  * **Root Directory:** `frontend`
  * **Framework Preset:** `Vite` (`npm run build` → `dist`)
  * **Environment Variable:** `VITE_API_BASE_URL=https://evently-booking-system.onrender.com/api`
  * **SPA Routing:** `frontend/vercel.json` rewrites all non-file routes (`/(.*)`) to `/index.html` so direct visits and refreshes on React Router paths like `/events` do not return `404`.
  * **CORS Configuration:** Set `CORS_ORIGINS` on Render to `https://evently-booking-system.vercel.app`.

---

## 12. Security

* **Password Hashing:** Passwords are hashed with Argon2 via `pwdlib[argon2]` (`app/core/security.py`); `password_hash` is never returned in API responses.
* **JWT Authentication:** Signed `HS256` tokens (`PyJWT`) contain `sub` (user ID), `iat`, and `exp`. Signatures and expirations are validated on every protected request, and `get_current_user` loads the user record from PostgreSQL on each request so role changes/revocations take effect immediately. *(Frontend trade-off: the access token is persisted in `localStorage` without refresh-token rotation or server-side token blocklisting.)*
* **Role & Ownership Authorization:** Enforced server-side via `get_current_user`, `require_admin`, `require_event_manager`, and `ensure_event_owner_or_admin`. Client-supplied `role`, `user_id`, `reviewed_by`, or `created_by` fields are ignored.
* **Secret Management:** `JWT_SECRET_KEY` is required from environment variables with no fallback secret; `.env`, `.env.*` (except `.env.example`), `.neon`, `venv/`, and build caches are excluded by `.gitignore`.
* **CORS & Input Validation:** `CORSMiddleware` uses an explicit origin allowlist (`*` raises `ValueError`); Pydantic v2 schemas validate lengths, non-blank strings, positive seat/ticket counts, future event timestamps, `Decimal` prices, and forbid `available_seats` on `PUT /api/events/{event_id}`.
* **Database Integrity:** Enforced via `CHECK` constraints, unique indexes (`users.email`, `events.event_code`), `ON DELETE RESTRICT` foreign keys, and explicit transaction rollbacks on failure.

---

## 13. Testing

### Backend Test Suite (Pytest)
The backend suite (`75` collected test cases across 7 test modules) runs against an isolated in-memory SQLite database and an ephemeral test-only JWT secret (`backend/tests/conftest.py`), leaving PostgreSQL data untouched:

```bash
cd backend
python -m pytest -v
```

Coverage by module:
* `tests/test_health.py` — Health check and CORS allowlist / wildcard rejection.
* `tests/test_auth.py` — Registration, duplicate email `409`, Argon2 hashing, `USER`-only signup, login errors, `/api/auth/me`, and invalid `JWT_SECRET_KEY` handling.
* `tests/test_events.py` — Public upcoming filtering, search/category/venue/date/price filters, `skip`/`limit` pagination, event CRUD validation, `PUT` rejecting `available_seats`, and seat-addition error handling.
* `tests/test_bookings.py` — Ticket booking validation, `Decimal` price snapshot, cancellation seat restoration, ownership enforcement, double-cancel prevention, `PATCH /seats`, event deletion `409` protection, and attendee privacy.
* `tests/test_roles_phase1.py` — Role registration lock, DB role/application `CHECK` constraints, security helpers, and idempotent migration verification.
* `tests/test_organizer_applications.py` — Application submission, duplicate pending `409`, re-apply after rejection, `/my` isolation, admin status filters, approve/reject double-review guards, organizer listing/revocation, event/booking/history preservation, and stale identity-map role refresh.
* `tests/test_event_ownership.py` — `USER`/`ORGANIZER`/`ADMIN` event ownership across create, `/api/events/managed`, update, delete, seat management, and attendee access.

### Frontend Checks
There is currently no automated frontend unit or E2E test suite in `frontend/package.json`. Static verification is run via Oxlint, TypeScript, and Vite:

```bash
cd frontend
npm run lint
npm run build
```

---

## 14. Future Improvements

The following features are **not yet implemented** and represent potential next steps:
* Payment gateway integration (e.g., Stripe or Razorpay) before confirming paid bookings.
* Email notifications for registration, booking confirmation, cancellation, and organizer application decisions.
* QR-code ticket generation and check-in validation for event organizers.
* Refresh-token rotation / `HttpOnly` cookie session handling and server-side token revocation.
* Live PostgreSQL multi-connection concurrency test suite and centralized application logging/observability.

---

## 15. AI Usage Disclosure

AI coding assistance was used during development to scaffold boilerplate, implement backend and frontend modules incrementally, generate backend test suites, and perform code, security, and deployment audits under developer review and verification.
