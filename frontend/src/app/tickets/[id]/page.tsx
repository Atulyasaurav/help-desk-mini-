'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Comment, Ticket } from '@/types'
import { useRequireAuth } from '@/components/providers/AuthProvider'
import { useSocket } from '@/components/providers/SocketProvider'

export default function TicketDetailsPage() {
  const { user, loading } = useRequireAuth()
  const params = useParams<{ id: string }>()
  const ticketId = params?.id as string
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [newComment, setNewComment] = useState('')
  const { joinTicket, leaveTicket } = useSocket()

  useEffect(() => {
    if (!ticketId || loading || !user) return
    const load = async () => {
      setIsLoading(true)
      try {
        const tRes = await api.tickets.getById(ticketId)
        if (tRes.success && tRes.data) setTicket(tRes.data)

        const cRes = await api.comments.getByTicket(ticketId, { page: 1, limit: 50 })
        if (cRes.success && cRes.data) {
          const keys = Object.keys(cRes.data).filter(k => k !== 'pagination')
          const firstKey = keys[0]
          const list = firstKey ? (cRes.data as any)[firstKey] as Comment[] : []
          setComments(list)
        }
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [ticketId, user, loading])

  useEffect(() => {
    if (ticketId) {
      joinTicket(ticketId)
      return () => leaveTicket(ticketId)
    }
  }, [ticketId, joinTicket, leaveTicket])

  if (loading || !user) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  if (isLoading || !ticket) {
    return <div className="text-gray-600">Loading ticket...</div>
  }

  const handleAddComment = async () => {
    if (!newComment.trim()) return
    const res = await api.comments.create({ content: newComment, type: 'public', mentions: [], ticketId }) as any
    if (res.success && res.data) {
      setComments(prev => [res.data.comment, ...prev])
      setNewComment('')
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <div className="md:col-span-2 space-y-4">
        <div className="bg-white border rounded-lg p-4">
          <h1 className="text-xl font-semibold text-gray-900">{ticket.title}</h1>
          <p className="text-gray-700 mt-2 whitespace-pre-wrap">{ticket.description}</p>
        </div>

        <div className="bg-white border rounded-lg">
          <div className="border-b px-4 py-3 font-medium">Comments</div>
          <div className="p-4 space-y-4">
            <div className="flex gap-2">
              <input
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                className="flex-1 form-input"
                placeholder="Write a comment..."
              />
              <button onClick={handleAddComment} className="bg-blue-600 text-white px-3 rounded-md text-sm">Post</button>
            </div>
            {comments.length === 0 ? (
              <div className="text-sm text-gray-500">No comments yet.</div>
            ) : (
              comments.map(c => (
                <div key={c._id} className="border rounded p-3">
                  <div className="text-sm text-gray-700"><span className="font-medium">{c.author.name}</span> says:</div>
                  <div className="mt-1 text-gray-900 whitespace-pre-wrap">{c.content}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <aside className="space-y-4">
        <div className="bg-white border rounded-lg p-4">
          <div className="text-sm text-gray-500">Status</div>
          <div className="text-gray-900 capitalize">{ticket.status.replace('_', ' ')}</div>
        </div>
        <div className="bg-white border rounded-lg p-4">
          <div className="text-sm text-gray-500">Priority</div>
          <div className="text-gray-900 capitalize">{ticket.priority}</div>
        </div>
      </aside>
    </div>
  )
}


