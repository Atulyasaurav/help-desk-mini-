const mongoose = require('mongoose');

const slaPolicySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Policy name is required'],
    trim: true,
    maxlength: [100, 'Policy name cannot exceed 100 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  // SLA timeframes by priority
  timeframes: {
    low: {
      firstResponse: {
        type: Number, // hours
        default: 24
      },
      resolution: {
        type: Number, // hours
        default: 72
      }
    },
    medium: {
      firstResponse: {
        type: Number, // hours
        default: 8
      },
      resolution: {
        type: Number, // hours
        default: 24
      }
    },
    high: {
      firstResponse: {
        type: Number, // hours
        default: 2
      },
      resolution: {
        type: Number, // hours
        default: 8
      }
    },
    urgent: {
      firstResponse: {
        type: Number, // hours
        default: 1
      },
      resolution: {
        type: Number, // hours
        default: 4
      }
    }
  },
  // Business hours configuration
  businessHours: {
    timezone: {
      type: String,
      default: 'UTC'
    },
    days: [{
      type: Number, // 0 = Sunday, 1 = Monday, etc.
      min: 0,
      max: 6
    }],
    startTime: {
      type: String, // Format: "HH:MM"
      default: "09:00"
    },
    endTime: {
      type: String, // Format: "HH:MM"
      default: "18:00"
    },
    holidays: [{
      date: Date,
      name: String
    }]
  },
  // Escalation rules
  escalation: {
    enabled: {
      type: Boolean,
      default: true
    },
    levels: [{
      name: String,
      timeBeforeEscalation: Number, // hours
      notifyUsers: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }],
      actions: [{
        type: String,
        enum: ['notify', 'reassign', 'change_priority', 'create_task']
      }]
    }]
  },
  // Auto-close settings
  autoClose: {
    enabled: {
      type: Boolean,
      default: false
    },
    daysAfterResolution: {
      type: Number,
      default: 7
    },
    notifyCustomer: {
      type: Boolean,
      default: true
    }
  },
  // Created by admin
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Indexes
slaPolicySchema.index({ isActive: 1 });
slaPolicySchema.index({ createdBy: 1 });

// Method to calculate due date based on business hours
slaPolicySchema.methods.calculateDueDate = function(startDate, hours) {
  const start = new Date(startDate);
  let remainingHours = hours;
  let current = new Date(start);
  
  while (remainingHours > 0) {
    const dayOfWeek = current.getDay();
    const isBusinessDay = this.businessHours.days.includes(dayOfWeek);
    
    if (isBusinessDay) {
      const [startHour, startMinute] = this.businessHours.startTime.split(':').map(Number);
      const [endHour, endMinute] = this.businessHours.endTime.split(':').map(Number);
      
      const businessStart = new Date(current);
      businessStart.setHours(startHour, startMinute, 0, 0);
      
      const businessEnd = new Date(current);
      businessEnd.setHours(endHour, endMinute, 0, 0);
      
      // If current time is before business start, move to business start
      if (current < businessStart) {
        current = businessStart;
      }
      
      // If current time is after business end, move to next business day
      if (current >= businessEnd) {
        current.setDate(current.getDate() + 1);
        current.setHours(startHour, startMinute, 0, 0);
        continue;
      }
      
      // Calculate hours available in current day
      const hoursAvailable = (businessEnd - current) / (1000 * 60 * 60);
      
      if (remainingHours <= hoursAvailable) {
        // Add remaining hours to current time
        current.setTime(current.getTime() + (remainingHours * 60 * 60 * 1000));
        remainingHours = 0;
      } else {
        // Use all available hours and move to next day
        remainingHours -= hoursAvailable;
        current.setDate(current.getDate() + 1);
        current.setHours(startHour, startMinute, 0, 0);
      }
    } else {
      // Not a business day, move to next day
      current.setDate(current.getDate() + 1);
      current.setHours(0, 0, 0, 0);
    }
  }
  
  return current;
};

// Method to check if a date/time is within business hours
slaPolicySchema.methods.isBusinessHours = function(date) {
  const dayOfWeek = date.getDay();
  const isBusinessDay = this.businessHours.days.includes(dayOfWeek);
  
  if (!isBusinessDay) return false;
  
  const [startHour, startMinute] = this.businessHours.startTime.split(':').map(Number);
  const [endHour, endMinute] = this.businessHours.endTime.split(':').map(Number);
  
  const currentHour = date.getHours();
  const currentMinute = date.getMinutes();
  const currentTime = currentHour * 60 + currentMinute;
  const startTime = startHour * 60 + startMinute;
  const endTime = endHour * 60 + endMinute;
  
  return currentTime >= startTime && currentTime <= endTime;
};

// Method to get hours until next business day
slaPolicySchema.methods.getHoursUntilNextBusinessDay = function(date) {
  let next = new Date(date);
  next.setDate(next.getDate() + 1);
  next.setHours(0, 0, 0, 0);
  
  while (!this.businessHours.days.includes(next.getDay())) {
    next.setDate(next.getDate() + 1);
  }
  
  const [startHour, startMinute] = this.businessHours.startTime.split(':').map(Number);
  next.setHours(startHour, startMinute, 0, 0);
  
  return (next - date) / (1000 * 60 * 60);
};

module.exports = mongoose.model('SLAPolicy', slaPolicySchema);
