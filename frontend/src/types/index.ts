// User types
export interface User {
  id: string
  name: string
  email: string
  role: 'customer' | 'agent' | 'admin'
  avatar?: string
  isActive: boolean
  lastLogin?: string
  department?: string
  skills?: string[]
  metrics?: {
    ticketsResolved: number
    averageResolutionTime: number
    customerSatisfaction: number
  }
  createdAt: string
  updatedAt: string
}

// Ticket types
export interface Ticket {
  _id: string
  ticketId: string
  title: string
  description: string
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  category: 'technical' | 'billing' | 'general' | 'feature_request' | 'bug_report'
  createdBy: User
  assignedTo?: User
  sla: {
    policy?: SLAPolicy
    dueDate?: string
    firstResponseDue?: string
    isBreached: boolean
    breachReason?: string
  }
  timestamps: {
    createdAt: string
    firstResponseAt?: string
    resolvedAt?: string
    closedAt?: string
  }
  tags: string[]
  attachments: Attachment[]
  satisfaction?: {
    rating?: number
    feedback?: string
    submittedAt?: string
  }
  internalNotes: InternalNote[]
  createdAt: string
  updatedAt: string
}

// Comment types
export interface Comment {
  _id: string
  ticket: string
  author: User
  content: string
  type: 'public' | 'internal' | 'system'
  isEdited: boolean
  editedAt?: string
  systemAction?: 'status_change' | 'assignment' | 'priority_change' | 'sla_breach' | 'auto_close'
  systemData?: any
  attachments: Attachment[]
  mentions: User[]
  reactions: Reaction[]
  createdAt: string
  updatedAt: string
}

// SLA Policy types
export interface SLAPolicy {
  _id: string
  name: string
  description?: string
  isActive: boolean
  timeframes: {
    low: {
      firstResponse: number
      resolution: number
    }
    medium: {
      firstResponse: number
      resolution: number
    }
    high: {
      firstResponse: number
      resolution: number
    }
    urgent: {
      firstResponse: number
      resolution: number
    }
  }
  businessHours: {
    timezone: string
    days: number[]
    startTime: string
    endTime: string
    holidays: Holiday[]
  }
  escalation: {
    enabled: boolean
    levels: EscalationLevel[]
  }
  autoClose: {
    enabled: boolean
    daysAfterResolution: number
    notifyCustomer: boolean
  }
  createdBy: User
  createdAt: string
  updatedAt: string
}

// Supporting types
export interface Attachment {
  filename: string
  originalName: string
  mimetype: string
  size: number
  url: string
  uploadedAt: string
}

export interface InternalNote {
  note: string
  addedBy: User
  addedAt: string
}

export interface Reaction {
  user: User
  emoji: string
  createdAt: string
}

export interface Holiday {
  date: string
  name: string
}

export interface EscalationLevel {
  name: string
  timeBeforeEscalation: number
  notifyUsers: User[]
  actions: ('notify' | 'reassign' | 'change_priority' | 'create_task')[]
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean
  message: string
  data?: T
  errors?: ApiError[]
}

export interface ApiError {
  field: string
  message: string
  value?: any
}

export interface PaginationInfo {
  current: number
  pages: number
  total: number
  limit: number
}

export type PaginatedListData<T> = {
  pagination: PaginationInfo
} & Omit<Record<string, T[]>, 'pagination'>

export interface PaginatedResponse<T> {
  success: boolean
  data: PaginatedListData<T>
}

// Dashboard types
export interface DashboardStats {
  totalTickets: number
  openTickets: number
  inProgressTickets: number
  resolvedTickets: number
  closedTickets: number
  slaBreachTickets: number
  nearBreachTickets?: number
}

export interface AdminDashboardData {
  overview: DashboardStats
  users: {
    totalUsers: number
    activeUsers: number
    customers: number
    agents: number
    admins: number
  }
  performance: {
    avgResolutionTime: number
    avgFirstResponseTime: number
  }
  recentActivity: {
    tickets: Ticket[]
    comments: Comment[]
  }
  agentPerformance: AgentPerformance[]
  ticketTrends: TicketTrend[]
}

export interface AgentDashboardData {
  overview: DashboardStats
  performance: {
    totalResolved: number
    avgResolutionTime: number
    avgFirstResponseTime: number
  }
  recentTickets: Ticket[]
  ticketsNeedingAttention: Ticket[]
}

export interface CustomerDashboardData {
  overview: DashboardStats
  recentTickets: Ticket[]
  recentComments: Comment[]
}

export interface AgentPerformance {
  name: string
  email: string
  totalAssigned: number
  totalResolved: number
  avgResolutionTime: number
}

export interface TicketTrend {
  date: string
  statuses: { status: string; count: number }[]
  total: number
}

// Form types
export interface LoginForm {
  email: string
  password: string
}

export interface RegisterForm {
  name: string
  email: string
  password: string
  confirmPassword: string
  role?: 'customer' | 'agent' | 'admin'
}

export interface TicketForm {
  title: string
  description: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  category: 'technical' | 'billing' | 'general' | 'feature_request' | 'bug_report'
  tags: string[]
}

export interface CommentForm {
  content: string
  type: 'public' | 'internal'
  mentions: string[]
}

export interface SLAPolicyForm {
  name: string
  description?: string
  timeframes: SLAPolicy['timeframes']
  businessHours: SLAPolicy['businessHours']
  escalation: SLAPolicy['escalation']
  autoClose: SLAPolicy['autoClose']
}

// Filter and sort types
export interface TicketFilters {
  status?: string
  priority?: string
  category?: string
  assignedTo?: string
  createdBy?: string
  search?: string
}

export interface TicketSort {
  sortBy: 'createdAt' | 'updatedAt' | 'priority' | 'status' | 'title'
  sortOrder: 'asc' | 'desc'
}

// Socket.IO event types
export interface SocketEvents {
  // Connection events
  connected: (data: { message: string; user: User; timestamp: string }) => void
  disconnected: (reason: string) => void
  
  // Ticket events
  ticketCreated: (data: { ticket: Ticket; message: string; timestamp: string }) => void
  ticketUpdated: (data: { ticket: Ticket; oldData?: any; message: string; timestamp: string }) => void
  ticketDeleted: (data: { ticketId: string; message: string; timestamp: string }) => void
  ticketAssigned: (data: { ticket: Ticket; message: string; timestamp: string }) => void
  ticketStatusChanged: (data: { ticket: Ticket; oldStatus: string; newStatus: string; message: string; timestamp: string }) => void
  
  // Comment events
  newComment: (data: { comment: Comment; ticketId: string; message: string; timestamp: string }) => void
  commentUpdated: (data: { comment: Comment; message: string; timestamp: string }) => void
  commentDeleted: (data: { commentId: string; ticketId: string; message: string; timestamp: string }) => void
  
  // SLA events
  slaBreach: (data: { ticket: Ticket; message: string; timestamp: string }) => void
  slaWarning: (data: { ticket: Ticket; message: string; timeRemaining: number; timestamp: string }) => void
  
  // User events
  userStatusUpdate: (data: { userId: string; userName: string; status: string }) => void
  userTyping: (data: { userId: string; userName: string; isTyping: boolean }) => void
  
  // Notification events
  notificationMarkedRead: (data: { notificationId: string }) => void
}

// Auth context types
export interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (userData: RegisterForm) => Promise<void>
  logout: () => void
  updateProfile: (userData: Partial<User>) => Promise<void>
  refreshUser: () => Promise<void>
}

// Theme types
export interface ThemeContextType {
  theme: 'light' | 'dark'
  toggleTheme: () => void
}

// Socket context types
export interface SocketContextType {
  socket: any | null
  connected: boolean
  joinTicket: (ticketId: string) => void
  leaveTicket: (ticketId: string) => void
  emitTyping: (ticketId: string, isTyping: boolean) => void
}
