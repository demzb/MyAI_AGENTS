import { useEffect, ReactNode, createElement, Fragment } from 'react'
import axios from 'axios'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/types'

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
})

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  setLoading: (loading: boolean) => void
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  fetchUserProfile: () => Promise<void>
  setAuth: (user: User, token: string) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: true,

      setLoading: (loading: boolean) => set({ isLoading: loading }),

      setAuth: (user: User, token: string) =>
        set({ user, token, isAuthenticated: true, isLoading: false }),

      login: async (email: string, password: string) => {
        const params = new URLSearchParams()
        params.append('username', email)
        params.append('password', password)

        const response = await api.post('/auth/login', params, {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        })

        const { access_token, user } = response.data
        const normalizedUser: User = {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          role_id: user.role_id || null,
          role_name: user.role_name || user.role || null,
          department: user.department || null,
          position: user.position || null,
          is_active: user.is_active ?? true,
          last_login: user.last_login || null,
          created_at: user.created_at || new Date().toISOString(),
          updated_at: user.updated_at || new Date().toISOString(),
          role_permissions: user.role_permissions,
        }

        set({
          token: access_token,
          user: normalizedUser,
          isAuthenticated: true,
          isLoading: false,
        })
      },

      logout: async () => {
        try {
          await api.post('/auth/logout')
        } catch {
          // Ignore logout errors
        }
        set({ user: null, token: null, isAuthenticated: false, isLoading: false })
      },

      fetchUserProfile: async () => {
        const token = get().token
        if (!token) {
          set({ isLoading: false, isAuthenticated: false, user: null })
          return
        }
        try {
          const response = await api.get('/auth/me')
          const data = response.data
          const normalizedUser: User = {
            id: data.id,
            email: data.email,
            full_name: data.full_name,
            role_id: data.role_id || null,
            role_name: data.role_name || data.role || null,
            department: data.department || null,
            position: data.position || null,
            is_active: data.is_active ?? true,
            last_login: data.last_login || null,
            created_at: data.created_at || new Date().toISOString(),
            updated_at: data.updated_at || new Date().toISOString(),
            role_permissions: data.role_permissions,
          }
          set({ user: normalizedUser, isAuthenticated: true, isLoading: false })
        } catch {
          set({ user: null, token: null, isAuthenticated: false, isLoading: false })
        }
      },
    }),
    {
      name: 'audit-intelligence-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest?._retry && !originalRequest?.url?.includes('/auth/login')) {
      originalRequest._retry = true
      try {
        const res = await axios.post('/api/v1/auth/refresh', {}, { withCredentials: true })
        const newToken = res.data.access_token
        if (newToken) {
          useAuthStore.setState({ token: newToken })
          originalRequest.headers.Authorization = `Bearer ${newToken}`
          return api(originalRequest)
        }
      } catch {
        useAuthStore.setState({ user: null, token: null, isAuthenticated: false, isLoading: false })
      }
    }
    return Promise.reject(error)
  }
)

export function AuthProvider({ children }: { children: ReactNode }) {
  const fetchUserProfile = useAuthStore((s) => s.fetchUserProfile)
  const token = useAuthStore((s) => s.token)
  const setLoading = useAuthStore((s) => s.setLoading)

  useEffect(() => {
    if (token) {
      fetchUserProfile()
    } else {
      setLoading(false)
    }
  }, [token, fetchUserProfile, setLoading])

  return createElement(Fragment, null, children)
}

export function useAuth() {
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isLoading = useAuthStore((s) => s.isLoading)
  const login = useAuthStore((s) => s.login)
  const logout = useAuthStore((s) => s.logout)

  return { user, isAuthenticated, isLoading, login, logout }
}
