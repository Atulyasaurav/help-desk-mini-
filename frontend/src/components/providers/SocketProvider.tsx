'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { socketManager } from '@/lib/socket'
import { SocketContextType } from '@/types'
import { useAuth } from './AuthProvider'

const SocketContext = createContext<SocketContextType | undefined>(undefined)

export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<any>(null)
  const [connected, setConnected] = useState(false)
  const { user } = useAuth()

  useEffect(() => {
    if (user) {
      // Connect to socket when user is authenticated
      socketManager.connect()
        .then((socketInstance) => {
          setSocket(socketInstance)
          setConnected(true)
        })
        .catch((error) => {
          console.error('Socket connection failed:', error)
          setConnected(false)
        })

      // Listen for connection status changes
      const handleConnect = () => {
        setConnected(true)
      }

      const handleDisconnect = () => {
        setConnected(false)
      }

      // Add event listeners
      window.addEventListener('socket:connect', handleConnect)
      window.addEventListener('socket:disconnect', handleDisconnect)

      return () => {
        // Cleanup
        socketManager.disconnect()
        window.removeEventListener('socket:connect', handleConnect)
        window.removeEventListener('socket:disconnect', handleDisconnect)
      }
    } else {
      // Disconnect when user logs out
      socketManager.disconnect()
      setSocket(null)
      setConnected(false)
    }
  }, [user])

  const joinTicket = (ticketId: string) => {
    socketManager.joinTicket(ticketId)
  }

  const leaveTicket = (ticketId: string) => {
    socketManager.leaveTicket(ticketId)
  }

  const emitTyping = (ticketId: string, isTyping: boolean) => {
    socketManager.emitTyping(ticketId, isTyping)
  }

  const value: SocketContextType = {
    socket,
    connected,
    joinTicket,
    leaveTicket,
    emitTyping
  }

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  )
}

export function useSocket() {
  const context = useContext(SocketContext)
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider')
  }
  return context
}
