import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { getStoredToken, registerUnauthorizedHandler } from '../services/api'
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authService'
import type { LoginPayload, RegisterPayload, User } from '../types/auth'
import { AuthContext, type AuthContextValue } from './authContextDef'

// Deduplicate initial /auth/me restoration across React StrictMode double-mounts.
let pendingSessionRestore: Promise<User | null> | null = null

function restoreSessionOnce(): Promise<User | null> {
  if (!pendingSessionRestore) {
    pendingSessionRestore = fetchCurrentUser()
      .catch(() => {
        logoutUser()
        return null
      })
      .finally(() => {
        pendingSessionRestore = null
      })
  }
  return pendingSessionRestore
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isInitializing, setIsInitializing] = useState<boolean>(() =>
    Boolean(getStoredToken()),
  )

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null)
    })
    return () => {
      registerUnauthorizedHandler(null)
    }
  }, [])

  useEffect(() => {
    if (!getStoredToken()) {
      return
    }

    let isMounted = true
    restoreSessionOnce().then((restoredUser) => {
      if (isMounted) {
        setUser(restoredUser)
        setIsInitializing(false)
      }
    })

    return () => {
      isMounted = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload): Promise<User> => {
    await loginUser(payload)
    try {
      const currentUser = await fetchCurrentUser()
      setUser(currentUser)
      return currentUser
    } catch (error) {
      logoutUser()
      setUser(null)
      throw error
    }
  }, [])

  const register = useCallback(async (payload: RegisterPayload): Promise<User> => {
    return registerUser(payload)
  }, [])

  const refreshUser = useCallback(async (): Promise<User | null> => {
    if (!getStoredToken()) {
      setUser(null)
      return null
    }
    try {
      const currentUser = await fetchCurrentUser()
      setUser(currentUser)
      return currentUser
    } catch {
      logoutUser()
      setUser(null)
      return null
    }
  }, [])

  const logout = useCallback(() => {
    logoutUser()
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isInitializing,
      login,
      register,
      refreshUser,
      logout,
    }),
    [user, isInitializing, login, register, refreshUser, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
