const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Store active connections
const activeConnections = new Map();

// Initialize Socket.IO handlers
const initializeSocketIO = (io) => {
  // Authentication middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      
      if (!user || !user.isActive) {
        return next(new Error('Authentication error: Invalid or inactive user'));
      }

      socket.userId = user._id.toString();
      socket.user = user;
      next();
    } catch (error) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User ${socket.user.name} connected with socket ID: ${socket.id}`);
    
    // Store connection
    activeConnections.set(socket.userId, {
      socketId: socket.id,
      user: socket.user,
      connectedAt: new Date()
    });

    // Join user to their personal room
    socket.join(`user_${socket.userId}`);

    // Join user to role-based rooms
    socket.join(`role_${socket.user.role}`);

    // Join specific ticket rooms if needed
    socket.on('joinTicket', (ticketId) => {
      socket.join(`ticket_${ticketId}`);
      console.log(`User ${socket.user.name} joined ticket room: ${ticketId}`);
    });

    socket.on('leaveTicket', (ticketId) => {
      socket.leave(`ticket_${ticketId}`);
      console.log(`User ${socket.user.name} left ticket room: ${ticketId}`);
    });

    // Handle typing indicators
    socket.on('typing', (data) => {
      const { ticketId, isTyping } = data;
      socket.to(`ticket_${ticketId}`).emit('userTyping', {
        userId: socket.userId,
        userName: socket.user.name,
        isTyping
      });
    });

    // Handle online status
    socket.on('updateStatus', (status) => {
      if (activeConnections.has(socket.userId)) {
        activeConnections.get(socket.userId).status = status;
      }
      
      // Broadcast status to relevant users
      socket.to(`role_${socket.user.role}`).emit('userStatusUpdate', {
        userId: socket.userId,
        userName: socket.user.name,
        status
      });
    });

    // Handle ticket updates
    socket.on('ticketUpdate', (data) => {
      const { ticketId, updates } = data;
      
      // Broadcast to all users in the ticket room
      io.to(`ticket_${ticketId}`).emit('ticketUpdated', {
        ticketId,
        updates,
        updatedBy: {
          id: socket.userId,
          name: socket.user.name
        },
        timestamp: new Date()
      });
    });

    // Handle comment updates
    socket.on('commentUpdate', (data) => {
      const { ticketId, commentId, updates } = data;
      
      // Broadcast to all users in the ticket room
      io.to(`ticket_${ticketId}`).emit('commentUpdated', {
        ticketId,
        commentId,
        updates,
        updatedBy: {
          id: socket.userId,
          name: socket.user.name
        },
        timestamp: new Date()
      });
    });

    // Handle notifications
    socket.on('markNotificationRead', (notificationId) => {
      // This would typically update the database
      // For now, just acknowledge
      socket.emit('notificationMarkedRead', { notificationId });
    });

    // Handle disconnect
    socket.on('disconnect', (reason) => {
      console.log(`User ${socket.user.name} disconnected: ${reason}`);
      
      // Remove from active connections
      activeConnections.delete(socket.userId);
      
      // Broadcast offline status
      socket.to(`role_${socket.user.role}`).emit('userStatusUpdate', {
        userId: socket.userId,
        userName: socket.user.name,
        status: 'offline'
      });
    });

    // Send initial connection confirmation
    socket.emit('connected', {
      message: 'Connected to HelpDesk Mini',
      user: {
        id: socket.user._id,
        name: socket.user.name,
        role: socket.user.role
      },
      timestamp: new Date()
    });
  });

  // Helper function to emit to specific user
  const emitToUser = (userId, event, data) => {
    const connection = activeConnections.get(userId);
    if (connection) {
      io.to(connection.socketId).emit(event, data);
    }
  };

  // Helper function to emit to role
  const emitToRole = (role, event, data) => {
    io.to(`role_${role}`).emit(event, data);
  };

  // Helper function to emit to ticket room
  const emitToTicket = (ticketId, event, data) => {
    io.to(`ticket_${ticketId}`).emit(event, data);
  };

  // Helper function to get online users
  const getOnlineUsers = () => {
    return Array.from(activeConnections.values()).map(conn => ({
      id: conn.user._id,
      name: conn.user.name,
      role: conn.user.role,
      connectedAt: conn.connectedAt,
      status: conn.status || 'online'
    }));
  };

  // Make helper functions available globally
  io.emitToUser = emitToUser;
  io.emitToRole = emitToRole;
  io.emitToTicket = emitToTicket;
  io.getOnlineUsers = getOnlineUsers;

  return io;
};

// Event handlers for database changes
const handleTicketCreated = (io, ticket) => {
  // Notify all agents and admins
  io.emitToRole('agent', 'ticketCreated', {
    ticket,
    message: 'New ticket created',
    timestamp: new Date()
  });
  
  io.emitToRole('admin', 'ticketCreated', {
    ticket,
    message: 'New ticket created',
    timestamp: new Date()
  });
};

const handleTicketUpdated = (io, ticket, oldData) => {
  // Notify all users involved in the ticket
  io.emitToTicket(ticket._id, 'ticketUpdated', {
    ticket,
    oldData,
    message: 'Ticket updated',
    timestamp: new Date()
  });

  // If status changed, notify relevant users
  if (oldData.status !== ticket.status) {
    // Notify ticket creator
    io.emitToUser(ticket.createdBy.toString(), 'ticketStatusChanged', {
      ticket,
      oldStatus: oldData.status,
      newStatus: ticket.status,
      message: `Ticket ${ticket.ticketId} status changed to ${ticket.status}`,
      timestamp: new Date()
    });

    // Notify assigned agent if different from updater
    if (ticket.assignedTo) {
      io.emitToUser(ticket.assignedTo.toString(), 'ticketStatusChanged', {
        ticket,
        oldStatus: oldData.status,
        newStatus: ticket.status,
        message: `Ticket ${ticket.ticketId} status changed to ${ticket.status}`,
        timestamp: new Date()
      });
    }
  }
};

const handleCommentCreated = (io, comment) => {
  // Notify all users in the ticket room
  io.emitToTicket(comment.ticket.toString(), 'newComment', {
    comment,
    message: 'New comment added',
    timestamp: new Date()
  });

  // Send specific notifications based on comment type and author
  if (comment.type === 'public') {
    // Notify ticket creator if comment is from agent/admin
    if (comment.author.role !== 'customer') {
      // This would be handled by the ticket lookup
    }
    
    // Notify assigned agent if comment is from customer
    if (comment.author.role === 'customer') {
      // This would be handled by the ticket lookup
    }
  }
};

const handleSLABreach = (io, ticket) => {
  // Notify assigned agent
  if (ticket.assignedTo) {
    io.emitToUser(ticket.assignedTo.toString(), 'slaBreach', {
      ticket,
      message: `SLA breached for ticket ${ticket.ticketId}`,
      timestamp: new Date()
    });
  }

  // Notify all admins
  io.emitToRole('admin', 'slaBreach', {
    ticket,
    message: `SLA breached for ticket ${ticket.ticketId}`,
    timestamp: new Date()
  });
};

const handleUserStatusChange = (io, user, oldStatus, newStatus) => {
  // Notify users in the same role
  io.emitToRole(user.role, 'userStatusChanged', {
    user: {
      id: user._id,
      name: user.name,
      role: user.role
    },
    oldStatus,
    newStatus,
    message: `${user.name} status changed to ${newStatus}`,
    timestamp: new Date()
  });
};

module.exports = {
  initializeSocketIO,
  handleTicketCreated,
  handleTicketUpdated,
  handleCommentCreated,
  handleSLABreach,
  handleUserStatusChange
};
