'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { SLAPolicy } from '@/types'
import { useRequireAuth } from '@/components/providers/AuthProvider'

export default function SLAPoliciesPage() {
  const { user, loading } = useRequireAuth()
  const [policies, setPolicies] = useState<SLAPolicy[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      setIsLoading(true)
      try {
        const res = await api.sla.getPolicies({ page: 1, limit: 50 })
        if (res.success && res.data) {
          const keys = Object.keys(res.data).filter(k => k !== 'pagination')
          const firstKey = keys[0]
          const list = firstKey ? (res.data as any)[firstKey] as SLAPolicy[] : []
          setPolicies(list)
        }
      } finally {
        setIsLoading(false)
      }
    }
    if (!loading && user) load()
  }, [user, loading])

  if (loading || !user) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-4">SLA Policies</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="text-gray-500">Loading...</div>
        ) : policies.length === 0 ? (
          <div className="text-gray-500">No policies found.</div>
        ) : (
          policies.map(p => (
            <div key={p._id} className="bg-white border rounded-lg p-4">
              <div className="font-medium text-gray-900">{p.name}</div>
              <div className="text-sm text-gray-600 mt-1">{p.description || 'No description'}</div>
              <div className="mt-2 text-xs text-gray-500">Active: {p.isActive ? 'Yes' : 'No'}</div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}


