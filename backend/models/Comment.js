const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  ticket: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ticket',
    required: true
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: String,
    required: [true, 'Comment content is required'],
    trim: true,
    maxlength: [2000, 'Comment cannot exceed 2000 characters']
  },
  type: {
    type: String,
    enum: ['public', 'internal', 'system'],
    default: 'public'
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date,
    default: null
  },
  // For system-generated comments
  systemAction: {
    type: String,
    enum: ['status_change', 'assignment', 'priority_change', 'sla_breach', 'auto_close'],
    default: null
  },
  systemData: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  // Attachments
  attachments: [{
    filename: String,
    originalName: String,
    mimetype: String,
    size: Number,
    url: String
  }],
  // Mentions
  mentions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  // Reactions (for future enhancement)
  reactions: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    emoji: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true
});

// Indexes
commentSchema.index({ ticket: 1, createdAt: -1 });
commentSchema.index({ author: 1 });
commentSchema.index({ type: 1 });

// Virtual for formatted content (for mentions)
commentSchema.virtual('formattedContent').get(function() {
  if (!this.mentions || this.mentions.length === 0) {
    return this.content;
  }
  
  // This would be enhanced with actual mention formatting
  return this.content;
});

// Method to check if user can edit this comment
commentSchema.methods.canEdit = function(userId, userRole) {
  // Users can edit their own comments within 24 hours
  const canEditOwn = this.author.toString() === userId.toString() && 
                     (Date.now() - this.createdAt) < (24 * 60 * 60 * 1000);
  
  // Admins can edit any comment
  const isAdmin = userRole === 'admin';
  
  // System comments cannot be edited
  const isSystem = this.type === 'system';
  
  return (canEditOwn || isAdmin) && !isSystem;
};

// Method to check if user can delete this comment
commentSchema.methods.canDelete = function(userId, userRole) {
  // Users can delete their own comments
  const canDeleteOwn = this.author.toString() === userId.toString();
  
  // Admins can delete any comment
  const isAdmin = userRole === 'admin';
  
  // System comments cannot be deleted
  const isSystem = this.type === 'system';
  
  return (canDeleteOwn || isAdmin) && !isSystem;
};

// Static method to create system comment
commentSchema.statics.createSystemComment = function(ticketId, action, data, userId) {
  const systemMessages = {
    status_change: `Status changed to ${data.newStatus}`,
    assignment: data.assignedTo ? `Assigned to ${data.assignedToName}` : 'Unassigned',
    priority_change: `Priority changed to ${data.newPriority}`,
    sla_breach: 'SLA deadline has been breached',
    auto_close: 'Ticket automatically closed due to inactivity'
  };
  
  return this.create({
    ticket: ticketId,
    author: userId,
    content: systemMessages[action] || 'System action performed',
    type: 'system',
    systemAction: action,
    systemData: data
  });
};

module.exports = mongoose.model('Comment', commentSchema);
