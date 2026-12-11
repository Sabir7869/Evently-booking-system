import axios, { AxiosError } from 'axios'

const TOKEN_STORAGE_KEY = 'evently_access_token'

/**
 * JWT persistence helpers.
 *
 * Security trade-off: storing the JWT in localStorage enables session restoration
 * across browser reloads while the backend uses stateless bearer tokens without
 * HttpOnly refresh cookies, at the cost of exposure if an XSS vulnerability exists.
 * Passwords are never persisted in browser storage.
 */
export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // Ignore storage quota / privacy mode errors cleanly.
  }
}

export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignore storage errors cleanly.
  }
}

interface ValidationErrorItem {
  msg?: string
}

interface ApiErrorBody {
  detail?: string | ValidationErrorItem[]
}

export function isRequestCanceledError(error: unknown): boolean {
  return (
    axios.isCancel(error) ||
    (error instanceof AxiosError && error.code === 'ERR_CANCELED')
  )
}

export function extractApiErrorMessage(
  error: unknown,
  fallback = 'An unexpected error occurred. Please try again.',
): string {
  if (!(error instanceof AxiosError)) {
    return fallback
  }

  if (!error.response) {
    return 'Unable to connect to the server. Please check your connection and try again.'
  }

  if (error.response.status >= 500) {
    return 'A server error occurred. Please try again shortly.'
  }

  const data = error.response.data as ApiErrorBody | undefined
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail
  }

  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    const firstMsg = data.detail[0]?.msg
    if (typeof firstMsg === 'string' && firstMsg.trim()) {
      return firstMsg.replace(/^Value error,\s*/i, '')
    }
  }

  return fallback
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || '/api'

let unauthorizedHandler: (() => void) | null = null

export function registerUnauthorizedHandler(
  handler: (() => void) | null,
): void {
  unauthorizedHandler = handler
}

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
})

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      error instanceof AxiosError &&
      error.response?.status === 401 &&
      !error.config?.url?.includes('/auth/login')
    ) {
      clearStoredToken()
      unauthorizedHandler?.()
    }
    return Promise.reject(error)
  },
)
