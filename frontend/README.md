# Evently Frontend

React + TypeScript + Vite single-page application for the Event Ticket Booking System.

## Tech Stack

- React 19, TypeScript, Vite 8
- Tailwind CSS v4 (`@tailwindcss/vite`)
- React Router DOM 7
- Axios
- Lucide React
- Oxlint

## Environment Setup

Copy the example environment file and adjust if needed:

```bash
cp .env.example .env.local
```

Default configuration:

```env
VITE_API_BASE_URL=/api
```

During local development, Vite proxies `/api/*` requests to `http://127.0.0.1:8000` (configured in `vite.config.ts`). For separate-origin deployments, set `VITE_API_BASE_URL` to your backend API base URL and configure `CORS_ORIGINS` on the backend.

## Scripts

```bash
npm install
npm run dev      # Start Vite development server (http://localhost:5173)
npm run lint     # Run Oxlint checks
npm run build    # Type-check with tsc -b and build production bundle to dist/
npm run preview  # Preview the production build locally
```
