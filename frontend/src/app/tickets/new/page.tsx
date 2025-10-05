'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers/AuthProvider'
import { api } from '@/lib/api'
import { TicketForm } from '@/types'

export default function NewTicketPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [form, setForm] = useState<TicketForm>({
    title: '',
    description: '',
    priority: 'medium',
    category: 'general',
    tags: []
  })
  const [submitting, setSubmitting] = useState(false)

  const update = (key: keyof TicketForm, value: any) => setForm(prev => ({ ...prev, [key]: value }))

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.description.trim()) return
    setSubmitting(true)
    try {
      const res = await api.tickets.create(form)
      if (res.success && res.data) {
        const id = (res.data.ticket?._id) || (res.data._id) || (res.data.ticketId) || ''
        if (id) router.push(`/tickets/${id}`)
        else router.push('/tickets')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return (
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">Sign in required</h1>
        <p className="text-gray-600">You must be signed in to create a ticket.</p>
        <a href="/auth/login" className="inline-block mt-4 bg-blue-600 text-white px-4 py-2 rounded-md">Go to Sign In</a>
      </div>
    )
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold text-gray-900 mb-4">New Ticket</h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="form-label">Title</label>
          <input
            value={form.title}
            onChange={e => update('title', e.target.value)}
            className="form-input"
            placeholder="Brief summary"
          />
        </div>
        <div>
          <label className="form-label">Description</label>
          <textarea
            value={form.description}
            onChange={e => update('description', e.target.value)}
            className="form-input min-h-[140px]"
            placeholder="Describe the issue"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label">Priority</label>
            <select
              value={form.priority}
              onChange={e => update('priority', e.target.value)}
              className="form-input"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="form-label">Category</label>
            <select
              value={form.category}
              onChange={e => update('category', e.target.value)}
              className="form-input"
            >
              <option value="technical">Technical</option>
              <option value="billing">Billing</option>
              <option value="general">General</option>
              <option value="feature_request">Feature Request</option>
              <option value="bug_report">Bug Report</option>
            </select>
          </div>
        </div>
        <div>
          <button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 text-white px-4 py-2 rounded-md disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Ticket'}
          </button>
        </div>
      </form>
    </div>
  )
}


