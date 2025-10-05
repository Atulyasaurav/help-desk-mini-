import { io, Socket } from 'socket.io-client'
import Cookies from 'js-cookie'
import { SocketEvents } from '@/types'

class SocketManager {
  private socket: Socket | null = null
  private connected = false
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectDelay = 1000

  connect(): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const token = Cookies.get('token')
      
      if (!token) {
        reject(new Error('No authentication token found'))
        return
      }

      const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000'
      
      this.socket = io(socketUrl, {
        auth: {
          token
        },
        transports: ['websocket', 'polling'],
        timeout: 10000,
        forceNew: true
      })

      // Connection event handlers
      this.socket.on('connect', () => {
        console.log('Socket connected:', this.socket?.id)
        this.connected = true
        this.reconnectAttempts = 0
        resolve(this.socket!)
      })

      this.socket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason)
        this.connected = false
        
        if (reason === 'io server disconnect') {
          // Server disconnected, try to reconnect
          this.handleReconnect()
        }
      })

      this.socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error)
        this.connected = false
        
        if (error.message === 'Authentication error: Invalid token') {
          // Token is invalid, redirect to login
          Cookies.remove('token')
          window.location.href = '/auth/login'
        } else {
          this.handleReconnect()
        }
        
        reject(error)
      })

      // Set up event listeners
      this.setupEventListeners()
    })
  }

  private handleReconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++
      const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1)
      
      console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`)
      
      setTimeout(() => {
        if (this.socket && !this.connected) {
          this.socket.connect()
        }
      }, delay)
    } else {
      console.error('Max reconnection attempts reached')
    }
  }

  private setupEventListeners() {
    if (!this.socket) return

    // Connection confirmation
    this.socket.on('connected', (data) => {
      console.log('Connected to HelpDesk Mini:', data)
    })

    // Ticket events
    this.socket.on('ticketCreated', (data) => {
      console.log('New ticket created:', data)
      this.emitCustomEvent('ticketCreated', data)
    })

    this.socket.on('ticketUpdated', (data) => {
      console.log('Ticket updated:', data)
      this.emitCustomEvent('ticketUpdated', data)
    })

    this.socket.on('ticketDeleted', (data) => {
      console.log('Ticket deleted:', data)
      this.emitCustomEvent('ticketDeleted', data)
    })

    this.socket.on('ticketAssigned', (data) => {
      console.log('Ticket assigned:', data)
      this.emitCustomEvent('ticketAssigned', data)
    })

    this.socket.on('ticketStatusChanged', (data) => {
      console.log('Ticket status changed:', data)
      this.emitCustomEvent('ticketStatusChanged', data)
    })

    // Comment events
    this.socket.on('newComment', (data) => {
      console.log('New comment:', data)
      this.emitCustomEvent('newComment', data)
    })

    this.socket.on('commentUpdated', (data) => {
      console.log('Comment updated:', data)
      this.emitCustomEvent('commentUpdated', data)
    })

    this.socket.on('commentDeleted', (data) => {
      console.log('Comment deleted:', data)
      this.emitCustomEvent('commentDeleted', data)
    })

    // SLA events
    this.socket.on('slaBreach', (data) => {
      console.log('SLA breach:', data)
      this.emitCustomEvent('slaBreach', data)
    })

    this.socket.on('slaWarning', (data) => {
      console.log('SLA warning:', data)
      this.emitCustomEvent('slaWarning', data)
    })

    // User events
    this.socket.on('userStatusUpdate', (data) => {
      console.log('User status update:', data)
      this.emitCustomEvent('userStatusUpdate', data)
    })

    this.socket.on('userTyping', (data) => {
      console.log('User typing:', data)
      this.emitCustomEvent('userTyping', data)
    })

    // Notification events
    this.socket.on('notificationMarkedRead', (data) => {
      console.log('Notification marked read:', data)
      this.emitCustomEvent('notificationMarkedRead', data)
    })
  }

  private emitCustomEvent(eventName: string, data: any) {
    // Emit custom DOM events that components can listen to
    const customEvent = new CustomEvent(`socket:${eventName}`, {
      detail: data
    })
    window.dispatchEvent(customEvent)
  }

  // Public methods for interacting with socket
  joinTicket(ticketId: string) {
    if (this.socket && this.connected) {
      this.socket.emit('joinTicket', ticketId)
    }
  }

  leaveTicket(ticketId: string) {
    if (this.socket && this.connected) {
      this.socket.emit('leaveTicket', ticketId)
    }
  }

  emitTyping(ticketId: string, isTyping: boolean) {
    if (this.socket && this.connected) {
      this.socket.emit('typing', { ticketId, isTyping })
    }
  }

  updateStatus(status: string) {
    if (this.socket && this.connected) {
      this.socket.emit('updateStatus', status)
    }
  }

  emitTicketUpdate(ticketId: string, updates: any) {
    if (this.socket && this.connected) {
      this.socket.emit('ticketUpdate', { ticketId, updates })
    }
  }

  emitCommentUpdate(ticketId: string, commentId: string, updates: any) {
    if (this.socket && this.connected) {
      this.socket.emit('commentUpdate', { ticketId, commentId, updates })
    }
  }

  markNotificationRead(notificationId: string) {
    if (this.socket && this.connected) {
      this.socket.emit('markNotificationRead', notificationId)
    }
  }

  // Event listener management
  addEventListener(eventName: string, callback: (data: any) => void) {
    const handler = (event: CustomEvent) => {
      callback(event.detail)
    }
    
    window.addEventListener(`socket:${eventName}`, handler as EventListener)
    
    // Return cleanup function
    return () => {
      window.removeEventListener(`socket:${eventName}`, handler as EventListener)
    }
  }

  // Connection status
  isConnected(): boolean {
    return this.connected && this.socket?.connected === true
  }

  getSocketId(): string | undefined {
    return this.socket?.id
  }

  // Disconnect
  disconnect() {
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
      this.connected = false
    }
  }

  // Reconnect
  reconnect(): Promise<Socket> {
    this.disconnect()
    return this.connect()
  }
}

// Create and export a singleton instance
export const socketManager = new SocketManager()

// Export the class for testing
export { SocketManager }
