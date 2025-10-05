import axios, { AxiosInstance, AxiosResponse } from 'axios'
import { ApiResponse, PaginatedResponse } from '@/types'
import Cookies from 'js-cookie'

class ApiClient {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api',
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      (config) => {
        const token = Cookies.get('token')
        if (token) {
          config.headers.Authorization = `Bearer ${token}`
        }
        return config
      },
      (error) => {
        return Promise.reject(error)
      }
    )

    // Response interceptor to handle errors
    this.client.interceptors.response.use(
      (response: AxiosResponse) => {
        return response
      },
      (error) => {
        if (error.response?.status === 401) {
          // Token expired or invalid
          Cookies.remove('token')
          window.location.href = '/auth/login'
        }
        return Promise.reject(error)
      }
    )
  }

  // Generic request methods
  async get<T = any>(url: string, params?: any): Promise<ApiResponse<T>> {
    const response = await this.client.get(url, { params })
    return response.data
  }

  async post<T = any>(url: string, data?: any): Promise<ApiResponse<T>> {
    const response = await this.client.post(url, data)
    return response.data
  }

  async put<T = any>(url: string, data?: any): Promise<ApiResponse<T>> {
    const response = await this.client.put(url, data)
    return response.data
  }

  async delete<T = any>(url: string): Promise<ApiResponse<T>> {
    const response = await this.client.delete(url)
    return response.data
  }

  // Auth endpoints
  auth = {
    login: (email: string, password: string) =>
      this.post<{ user: any; token: string }>('/auth/login', { email, password }),
    
    register: (userData: any) =>
      this.post<{ user: any; token: string }>('/auth/register', userData),
    
    getCurrentUser: () =>
      this.get<any>('/auth/me'),
    
    forgotPassword: (email: string) =>
      this.post('/auth/forgot-password', { email }),
    
    resetPassword: (token: string, password: string) =>
      this.put(`/auth/reset-password/${token}`, { password }),
    
    updatePassword: (currentPassword: string, newPassword: string) =>
      this.put('/auth/update-password', { currentPassword, newPassword }),
    
    logout: () =>
      this.post('/auth/logout'),
  }

  // User endpoints
  users = {
    getAll: (params?: any) =>
      this.get<PaginatedResponse<any>>('/users', params),
    
    getById: (id: string) =>
      this.get<any>(`/users/${id}`),
    
    update: (id: string, data: any) =>
      this.put<any>(`/users/${id}`, data),
    
    updateRole: (id: string, role: string) =>
      this.put<any>(`/users/${id}/role`, { role }),
    
    toggleActive: (id: string) =>
      this.put<any>(`/users/${id}/toggle-active`),
    
    delete: (id: string) =>
      this.delete(`/users/${id}`),
    
    getStats: () =>
      this.get<any>('/users/stats/overview'),
    
    getAgentPerformance: () =>
      this.get<any>('/users/agents/performance'),
  }

  // Ticket endpoints
  tickets = {
    getAll: (params?: any) =>
      this.get<PaginatedResponse<any>>('/tickets', params),
    
    getById: (id: string) =>
      this.get<any>(`/tickets/${id}`),
    
    create: (data: any) =>
      this.post<any>('/tickets', data),
    
    update: (id: string, data: any) =>
      this.put<any>(`/tickets/${id}`, data),
    
    assign: (id: string, assignedTo: string) =>
      this.put<any>(`/tickets/${id}/assign`, { assignedTo }),
    
    delete: (id: string) =>
      this.delete(`/tickets/${id}`),
    
    getStats: () =>
      this.get<any>('/tickets/stats/overview'),
  }

  // Comment endpoints
  comments = {
    getByTicket: (ticketId: string, params?: any) =>
      this.get<PaginatedResponse<any>>(`/comments/ticket/${ticketId}`, params),
    
    create: (data: any) =>
      this.post<any>('/comments', data),
    
    update: (id: string, data: any) =>
      this.put<any>(`/comments/${id}`, data),
    
    delete: (id: string) =>
      this.delete(`/comments/${id}`),
    
    getStats: () =>
      this.get<any>('/comments/stats'),
  }

  // SLA endpoints
  sla = {
    getPolicies: (params?: any) =>
      this.get<PaginatedResponse<any>>('/sla/policies', params),
    
    getPolicy: (id: string) =>
      this.get<any>(`/sla/policies/${id}`),
    
    createPolicy: (data: any) =>
      this.post<any>('/sla/policies', data),
    
    updatePolicy: (id: string, data: any) =>
      this.put<any>(`/sla/policies/${id}`, data),
    
    deletePolicy: (id: string) =>
      this.delete(`/sla/policies/${id}`),
    
    getActivePolicy: () =>
      this.get<any>('/sla/active-policy'),
    
    applyToTicket: (ticketId: string, policyId?: string) =>
      this.put<any>(`/sla/apply/${ticketId}`, { policyId }),
    
    getBreaches: (params?: any) =>
      this.get<PaginatedResponse<any>>('/sla/breaches', params),
    
    getStats: () =>
      this.get<any>('/sla/stats'),
  }

  // Dashboard endpoints
  dashboard = {
    getAdmin: () =>
      this.get<any>('/dashboard/admin'),
    
    getAgent: () =>
      this.get<any>('/dashboard/agent'),
    
    getCustomer: () =>
      this.get<any>('/dashboard/customer'),
  }

  // Health check
  health = () =>
    this.get('/health')
}

// Create and export a singleton instance
export const api = new ApiClient()

// Export the class for testing
export { ApiClient }
