'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { Ticket, PaginatedResponse } from '@/types'
import { useRequireAuth } from '@/components/providers/AuthProvider'

export default function TicketsPage() {
  const { user, loading } = useRequireAuth()
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      setIsLoading(true)
      try {
        const res = await api.tickets.getAll({ page: 1, limit: 20 })
        if (res.success && res.data) {
          const keys = Object.keys(res.data).filter(k => k !== 'pagination')
          const firstKey = keys[0]
          const list = firstKey ? (res.data as any)[firstKey] as Ticket[] : []
          setTickets(list)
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
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold text-gray-900">Tickets</h1>
        <Link href="/tickets/new" className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm">New Ticket</Link>
      </div>
      <div className="bg-white rounded-lg border">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Priority</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">Loading...</td>
              </tr>
            ) : tickets.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">No tickets found.</td>
              </tr>
            ) : (
              tickets.map(t => (
                <tr key={t._id}>
                  <td className="px-4 py-3 text-sm text-gray-700">{t.ticketId}</td>
                  <td className="px-4 py-3 text-sm text-gray-900">{t.title}</td>
                  <td className="px-4 py-3 text-sm capitalize">{t.status.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-sm capitalize">{t.priority}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/tickets/${t._id}`} className="text-blue-600 text-sm">View</Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}


