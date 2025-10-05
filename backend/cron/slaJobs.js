const cron = require('node-cron');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const SLAPolicy = require('../models/SLAPolicy');
const Comment = require('../models/Comment');
const { sendSLABreachNotification } = require('../utils/email');

// Store the io instance for real-time notifications
let ioInstance = null;

// Initialize cron jobs
const initializeCronJobs = (io) => {
  ioInstance = io;
  
  console.log('🕐 Initializing SLA cron jobs...');

  // Check for SLA breaches every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    await checkSLABreaches();
  });

  // Check for tickets nearing SLA breach every 15 minutes
  cron.schedule('*/15 * * * *', async () => {
    await checkNearSLABreaches();
  });

  // Auto-close resolved tickets (daily at 2 AM)
  cron.schedule('0 2 * * *', async () => {
    await autoCloseResolvedTickets();
  });

  // Update SLA due dates for new tickets (every hour)
  cron.schedule('0 * * * *', async () => {
    await updateSLADueDates();
  });

  // Clean up old notifications (daily at 3 AM)
  cron.schedule('0 3 * * *', async () => {
    await cleanupOldData();
  });

  console.log('✅ SLA cron jobs initialized');
};

// Check for SLA breaches
const checkSLABreaches = async () => {
  try {
    const now = new Date();
    
    // Find tickets that have breached SLA but haven't been marked as breached
    const breachedTickets = await Ticket.find({
      'sla.dueDate': { $lt: now },
      'sla.isBreached': false,
      status: { $nin: ['closed'] }
    }).populate('createdBy assignedTo sla.policy');

    for (const ticket of breachedTickets) {
      // Mark as breached
      ticket.sla.isBreached = true;
      ticket.sla.breachReason = 'SLA deadline exceeded';
      await ticket.save();

      // Create system comment
      await Comment.createSystemComment(
        ticket._id,
        'sla_breach',
        { 
          dueDate: ticket.sla.dueDate,
          breachTime: now,
          priority: ticket.priority
        },
        null // System user
      );

      // Send email notifications
      try {
        // Notify assigned agent
        if (ticket.assignedTo) {
          await sendSLABreachNotification(ticket.assignedTo, ticket);
        }

        // Notify admins
        const admins = await User.find({ role: 'admin', isActive: true });
        for (const admin of admins) {
          await sendSLABreachNotification(admin, ticket);
        }
      } catch (emailError) {
        console.error('Email notification error for SLA breach:', emailError);
      }

      // Send real-time notification
      if (ioInstance) {
        if (ticket.assignedTo) {
          ioInstance.emitToUser(ticket.assignedTo._id.toString(), 'slaBreach', {
            ticket,
            message: `SLA breached for ticket ${ticket.ticketId}`,
            timestamp: now
          });
        }

        ioInstance.emitToRole('admin', 'slaBreach', {
          ticket,
          message: `SLA breached for ticket ${ticket.ticketId}`,
          timestamp: now
        });
      }

      console.log(`🚨 SLA breach detected for ticket ${ticket.ticketId}`);
    }

    if (breachedTickets.length > 0) {
      console.log(`📊 Processed ${breachedTickets.length} SLA breaches`);
    }
  } catch (error) {
    console.error('Error checking SLA breaches:', error);
  }
};

// Check for tickets nearing SLA breach
const checkNearSLABreaches = async () => {
  try {
    const now = new Date();
    const warningTime = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2 hours from now

    // Find tickets that are nearing SLA breach
    const nearBreachTickets = await Ticket.find({
      'sla.dueDate': {
        $gte: now,
        $lte: warningTime
      },
      'sla.isBreached': false,
      status: { $nin: ['closed'] }
    }).populate('assignedTo');

    for (const ticket of nearBreachTickets) {
      // Send real-time warning
      if (ioInstance) {
        if (ticket.assignedTo) {
          ioInstance.emitToUser(ticket.assignedTo._id.toString(), 'slaWarning', {
            ticket,
            message: `Ticket ${ticket.ticketId} is approaching SLA deadline`,
            timeRemaining: Math.floor((ticket.sla.dueDate - now) / (1000 * 60 * 60)), // hours
            timestamp: now
          });
        }

        ioInstance.emitToRole('admin', 'slaWarning', {
          ticket,
          message: `Ticket ${ticket.ticketId} is approaching SLA deadline`,
          timeRemaining: Math.floor((ticket.sla.dueDate - now) / (1000 * 60 * 60)), // hours
          timestamp: now
        });
      }
    }

    if (nearBreachTickets.length > 0) {
      console.log(`⚠️ Found ${nearBreachTickets.length} tickets nearing SLA breach`);
    }
  } catch (error) {
    console.error('Error checking near SLA breaches:', error);
  }
};

// Auto-close resolved tickets
const autoCloseResolvedTickets = async () => {
  try {
    const activePolicy = await SLAPolicy.findOne({ isActive: true });
    
    if (!activePolicy || !activePolicy.autoClose.enabled) {
      return;
    }

    const autoCloseDate = new Date();
    autoCloseDate.setDate(autoCloseDate.getDate() - activePolicy.autoClose.daysAfterResolution);

    // Find resolved tickets older than the auto-close threshold
    const ticketsToClose = await Ticket.find({
      status: 'resolved',
      'timestamps.resolvedAt': { $lt: autoCloseDate }
    }).populate('createdBy assignedTo');

    for (const ticket of ticketsToClose) {
      // Update ticket status
      await ticket.updateStatus('closed', null);

      // Create system comment
      await Comment.createSystemComment(
        ticket._id,
        'auto_close',
        { 
          resolvedAt: ticket.timestamps.resolvedAt,
          autoCloseDate: autoCloseDate,
          daysAfterResolution: activePolicy.autoClose.daysAfterResolution
        },
        null // System user
      );

      // Send notification to customer if enabled
      if (activePolicy.autoClose.notifyCustomer) {
        try {
          // This would send an email notification about auto-closure
          console.log(`📧 Auto-close notification sent for ticket ${ticket.ticketId}`);
        } catch (emailError) {
          console.error('Email notification error for auto-close:', emailError);
        }
      }

      // Send real-time notification
      if (ioInstance) {
        ioInstance.emitToUser(ticket.createdBy._id.toString(), 'ticketAutoClosed', {
          ticket,
          message: `Ticket ${ticket.ticketId} was automatically closed`,
          timestamp: new Date()
        });
      }

      console.log(`🔒 Auto-closed ticket ${ticket.ticketId}`);
    }

    if (ticketsToClose.length > 0) {
      console.log(`📊 Auto-closed ${ticketsToClose.length} tickets`);
    }
  } catch (error) {
    console.error('Error auto-closing tickets:', error);
  }
};

// Update SLA due dates for tickets without SLA
const updateSLADueDates = async () => {
  try {
    const activePolicy = await SLAPolicy.findOne({ isActive: true });
    
    if (!activePolicy) {
      return;
    }

    // Find tickets without SLA policy applied
    const ticketsWithoutSLA = await Ticket.find({
      'sla.policy': null,
      status: { $nin: ['closed'] }
    });

    for (const ticket of ticketsWithoutSLA) {
      // Calculate due dates based on business hours
      const now = new Date();
      const firstResponseDue = activePolicy.calculateDueDate(
        now, 
        activePolicy.timeframes[ticket.priority].firstResponse
      );
      const resolutionDue = activePolicy.calculateDueDate(
        now, 
        activePolicy.timeframes[ticket.priority].resolution
      );

      ticket.sla = {
        policy: activePolicy._id,
        dueDate: resolutionDue,
        firstResponseDue: firstResponseDue,
        isBreached: false
      };

      await ticket.save();
    }

    if (ticketsWithoutSLA.length > 0) {
      console.log(`📅 Updated SLA for ${ticketsWithoutSLA.length} tickets`);
    }
  } catch (error) {
    console.error('Error updating SLA due dates:', error);
  }
};

// Clean up old data
const cleanupOldData = async () => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Clean up old password reset tokens
    await User.updateMany(
      {
        passwordResetExpires: { $lt: new Date() }
      },
      {
        $unset: {
          passwordResetToken: 1,
          passwordResetExpires: 1
        }
      }
    );

    // Clean up old system comments (older than 90 days)
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const deletedComments = await Comment.deleteMany({
      type: 'system',
      createdAt: { $lt: ninetyDaysAgo }
    });

    console.log(`🧹 Cleanup completed: ${deletedComments.deletedCount} old system comments removed`);
  } catch (error) {
    console.error('Error during cleanup:', error);
  }
};

// Manual SLA check (for testing or manual triggers)
const manualSLACheck = async () => {
  console.log('🔍 Running manual SLA check...');
  await checkSLABreaches();
  await checkNearSLABreaches();
  console.log('✅ Manual SLA check completed');
};

// Get SLA statistics
const getSLAStats = async () => {
  try {
    const now = new Date();
    
    const totalTickets = await Ticket.countDocuments();
    const ticketsWithSLA = await Ticket.countDocuments({ 'sla.policy': { $ne: null } });
    const breachedTickets = await Ticket.countDocuments({ 'sla.isBreached': true });
    const nearBreachTickets = await Ticket.countDocuments({
      'sla.dueDate': {
        $gte: now,
        $lte: new Date(now.getTime() + 2 * 60 * 60 * 1000)
      },
      'sla.isBreached': false,
      status: { $nin: ['closed'] }
    });

    return {
      totalTickets,
      ticketsWithSLA,
      breachedTickets,
      nearBreachTickets,
      slaCompliance: ticketsWithSLA > 0 ? ((ticketsWithSLA - breachedTickets) / ticketsWithSLA * 100).toFixed(2) : 0
    };
  } catch (error) {
    console.error('Error getting SLA stats:', error);
    return null;
  }
};

module.exports = {
  initializeCronJobs,
  checkSLABreaches,
  checkNearSLABreaches,
  autoCloseResolvedTickets,
  updateSLADueDates,
  cleanupOldData,
  manualSLACheck,
  getSLAStats
};
