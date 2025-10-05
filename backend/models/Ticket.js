const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
  ticketId: {
    type: String,
    unique: true,
    required: true
  },
  title: {
    type: String,
    required: [true, 'Ticket title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Ticket description is required'],
    trim: true,
    maxlength: [5000, 'Description cannot exceed 5000 characters']
  },
  status: {
    type: String,
    enum: ['open', 'in_progress', 'resolved', 'closed'],
    default: 'open'
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  category: {
    type: String,
    enum: ['technical', 'billing', 'general', 'feature_request', 'bug_report'],
    default: 'general'
  },
  // User references
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  // SLA tracking
  sla: {
    policy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SLAPolicy',
      default: null
    },
    dueDate: {
      type: Date,
      default: null
    },
    firstResponseDue: {
      type: Date,
      default: null
    },
    isBreached: {
      type: Boolean,
      default: false
    },
    breachReason: {
      type: String,
      default: null
    }
  },
  // Timestamps for tracking
  timestamps: {
    createdAt: {
      type: Date,
      default: Date.now
    },
    firstResponseAt: {
      type: Date,
      default: null
    },
    resolvedAt: {
      type: Date,
      default: null
    },
    closedAt: {
      type: Date,
      default: null
    }
  },
  // Additional metadata
  tags: [{
    type: String,
    trim: true
  }],
  attachments: [{
    filename: String,
    originalName: String,
    mimetype: String,
    size: Number,
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Customer satisfaction
  satisfaction: {
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null
    },
    feedback: {
      type: String,
      default: null
    },
    submittedAt: {
      type: Date,
      default: null
    }
  },
  // Internal notes (visible only to agents/admins)
  internalNotes: [{
    note: String,
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    addedAt: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true
});

// Indexes for better query performance
ticketSchema.index({ ticketId: 1 });
ticketSchema.index({ status: 1 });
ticketSchema.index({ priority: 1 });
ticketSchema.index({ createdBy: 1 });
ticketSchema.index({ assignedTo: 1 });
ticketSchema.index({ 'sla.dueDate': 1 });
ticketSchema.index({ createdAt: -1 });

// Virtual for ticket age
ticketSchema.virtual('age').get(function() {
  return Math.floor((Date.now() - this.createdAt) / (1000 * 60 * 60 * 24)); // days
});

// Virtual for time to SLA breach
ticketSchema.virtual('timeToSLA').get(function() {
  if (!this.sla.dueDate) return null;
  const now = new Date();
  const timeLeft = this.sla.dueDate - now;
  return timeLeft > 0 ? Math.floor(timeLeft / (1000 * 60 * 60)) : 0; // hours
});

// Pre-save middleware to generate ticket ID
ticketSchema.pre('save', async function(next) {
  if (this.isNew && !this.ticketId) {
    const year = new Date().getFullYear();
    const count = await this.constructor.countDocuments({
      createdAt: {
        $gte: new Date(year, 0, 1),
        $lt: new Date(year + 1, 0, 1)
      }
    });
    this.ticketId = `HD-${year}-${String(count + 1).padStart(3, '0')}`;
  }
  next();
});

// Method to update status with timestamp
ticketSchema.methods.updateStatus = function(newStatus, userId) {
  const now = new Date();
  
  switch (newStatus) {
    case 'in_progress':
      if (this.status === 'open') {
        this.timestamps.firstResponseAt = now;
      }
      break;
    case 'resolved':
      this.timestamps.resolvedAt = now;
      break;
    case 'closed':
      this.timestamps.closedAt = now;
      break;
  }
  
  this.status = newStatus;
  return this.save();
};

// Method to calculate resolution time
ticketSchema.methods.getResolutionTime = function() {
  if (!this.timestamps.resolvedAt) return null;
  return Math.floor((this.timestamps.resolvedAt - this.createdAt) / (1000 * 60 * 60)); // hours
};

// Method to check if SLA is breached
ticketSchema.methods.checkSLABreach = function() {
  if (!this.sla.dueDate) return false;
  const now = new Date();
  return now > this.sla.dueDate && this.status !== 'closed';
};

module.exports = mongoose.model('Ticket', ticketSchema);
