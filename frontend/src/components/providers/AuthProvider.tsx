'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { User, AuthContextType, LoginForm, RegisterForm } from '@/types'
import { api } from '@/lib/api'
import Cookies from 'js-cookie'
import toast from 'react-hot-toast'

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Initialize auth state
  useEffect(() => {
    const initAuth = async () => {
      const token = Cookies.get('token')
      if (token) {
        try {
          const response = await api.auth.getCurrentUser()
          if (response.success && response.data) {
            setUser(response.data.user)
          } else {
            // Invalid token, remove it
            Cookies.remove('token')
          }
        } catch (error) {
          console.error('Auth initialization error:', error)
          Cookies.remove('token')
        }
      }
      setLoading(false)
    }

    initAuth()
  }, [])

  const login = async (email: string, password: string) => {
    try {
      setLoading(true)
      const response = await api.auth.login(email, password)
      
      if (response.success && response.data) {
        const { user: userData, token } = response.data
        
        // Store token in cookie
        Cookies.set('token', token, { 
          expires: 7, // 7 days
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        })
        
        setUser(userData)
        toast.success('Login successful!')
      } else {
        throw new Error(response.message || 'Login failed')
      }
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || 'Login failed'
      toast.error(message)
      throw error
    } finally {
      setLoading(false)
    }
  }

  const register = async (userData: RegisterForm) => {
    try {
      setLoading(true)
      const response = await api.auth.register(userData)
      
      if (response.success && response.data) {
        const { user: newUser, token } = response.data
        
        // Store token in cookie
        Cookies.set('token', token, { 
          expires: 7, // 7 days
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        })
        
        setUser(newUser)
        toast.success('Registration successful!')
      } else {
        throw new Error(response.message || 'Registration failed')
      }
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || 'Registration failed'
      toast.error(message)
      throw error
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    try {
      await api.auth.logout()
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      // Clear auth state regardless of API call success
      Cookies.remove('token')
      setUser(null)
      toast.success('Logged out successfully')
    }
  }

  const updateProfile = async (userData: Partial<User>) => {
    try {
      if (!user) throw new Error('No user logged in')
      
      const response = await api.users.update(user.id, userData)
      
      if (response.success && response.data) {
        setUser(response.data.user)
        toast.success('Profile updated successfully!')
      } else {
        throw new Error(response.message || 'Profile update failed')
      }
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || 'Profile update failed'
      toast.error(message)
      throw error
    }
  }

  const refreshUser = async () => {
    try {
      const response = await api.auth.getCurrentUser()
      if (response.success && response.data) {
        setUser(response.data.user)
      }
    } catch (error) {
      console.error('User refresh error:', error)
      // If refresh fails, user might be logged out
      Cookies.remove('token')
      setUser(null)
    }
  }

  const value: AuthContextType = {
    user,
    loading,
    login,
    register,
    logout,
    updateProfile,
    refreshUser
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

// Custom hook for protected routes
export function useRequireAuth() {
  const { user, loading } = useAuth()
  
  useEffect(() => {
    if (!loading && !user) {
      window.location.href = '/auth/login'
    }
  }, [user, loading])
  
  return { user, loading }
}

// Custom hook for role-based access
export function useRequireRole(allowedRoles: string[]) {
  const { user, loading } = useAuth()
  
  useEffect(() => {
    if (!loading && user && !allowedRoles.includes(user.role)) {
      // Redirect to appropriate dashboard based on user role
      switch (user.role) {
        case 'admin':
          window.location.href = '/admin/dashboard'
          break
        case 'agent':
          window.location.href = '/agent/dashboard'
          break
        case 'customer':
          window.location.href = '/customer/dashboard'
          break
        default:
          window.location.href = '/auth/login'
      }
    }
  }, [user, loading, allowedRoles])
  
  return { user, loading, hasAccess: user ? allowedRoles.includes(user.role) : false }
}