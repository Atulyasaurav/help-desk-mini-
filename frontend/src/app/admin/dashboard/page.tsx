'use client'

import { useRequireRole } from '@/components/providers/AuthProvider'

export default function AdminDashboardPage() {
  const { user, loading } = useRequireRole(['admin'])

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold text-gray-900">Admin Dashboard</h1>
      <p className="text-gray-600 mt-2">Welcome, {user.name}.</p>
    </div>
  )
}


