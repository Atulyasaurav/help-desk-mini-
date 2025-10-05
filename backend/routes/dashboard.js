const express = require('express');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const Comment = require('../models/Comment');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// @desc    Get admin dashboard data
// @route   GET /api/dashboard/admin
// @access  Private/Admin
router.get('/admin', protect, authorize('admin'), async (req, res) => {
  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Basic ticket statistics
    const totalTickets = await Ticket.countDocuments();
    const openTickets = await Ticket.countDocuments({ status: 'open' });
    const inProgressTickets = await Ticket.countDocuments({ status: 'in_progress' });
    const resolvedTickets = await Ticket.countDocuments({ status: 'resolved' });
    const closedTickets = await Ticket.countDocuments({ status: 'closed' });

    // SLA statistics
    const slaBreachTickets = await Ticket.countDocuments({
      'sla.isBreached': true,
      status: { $nin: ['closed'] }
    });

    const nearBreachTickets = await Ticket.countDocuments({
      'sla.dueDate': {
        $gte: now,
        $lte: new Date(now.getTime() + 2 * 60 * 60 * 1000) // 2 hours from now
      },
      'sla.isBreached': false,
      status: { $nin: ['closed'] }
    });

    // User statistics
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ isActive: true });
    const customers = await User.countDocuments({ role: 'customer' });
    const agents = await User.countDocuments({ role: 'agent' });
    const admins = await User.countDocuments({ role: 'admin' });

    // Recent activity
    const recentTickets = await Ticket.find()
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 })
      .limit(5);

    const recentComments = await Comment.find()
      .populate('author', 'name email')
      .populate('ticket', 'ticketId title')
      .sort({ createdAt: -1 })
      .limit(5);

    // Performance metrics
    const avgResolutionTime = await Ticket.aggregate([
      {
        $match: {
          status: 'closed',
          'timestamps.resolvedAt': { $ne: null }
        }
      },
      {
        $group: {
          _id: null,
          avgTime: {
            $avg: {
              $divide: [
                { $subtract: ['$timestamps.resolvedAt', '$createdAt'] },
                1000 * 60 * 60 // Convert to hours
              ]
            }
          }
        }
      }
    ]);

    const avgFirstResponseTime = await Ticket.aggregate([
      {
        $match: {
          'timestamps.firstResponseAt': { $ne: null }
        }
      },
      {
        $group: {
          _id: null,
          avgTime: {
            $avg: {
              $divide: [
                { $subtract: ['$timestamps.firstResponseAt', '$createdAt'] },
                1000 * 60 * 60 // Convert to hours
              ]
            }
          }
        }
      }
    ]);

    // Agent performance
    const agentPerformance = await User.aggregate([
      {
        $match: { role: 'agent', isActive: true }
      },
      {
        $lookup: {
          from: 'tickets',
          localField: '_id',
          foreignField: 'assignedTo',
          as: 'assignedTickets'
        }
      },
      {
        $lookup: {
          from: 'tickets',
          let: { agentId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$assignedTo', '$$agentId'] },
                status: 'closed',
                'timestamps.resolvedAt': { $ne: null }
              }
            }
          ],
          as: 'resolvedTickets'
        }
      },
      {
        $project: {
          name: 1,
          email: 1,
          totalAssigned: { $size: '$assignedTickets' },
          totalResolved: { $size: '$resolvedTickets' },
          avgResolutionTime: {
            $avg: {
              $map: {
                input: '$resolvedTickets',
                as: 'ticket',
                in: {
                  $divide: [
                    { $subtract: ['$$ticket.timestamps.resolvedAt', '$$ticket.createdAt'] },
                    1000 * 60 * 60
                  ]
                }
              }
            }
          }
        }
      },
      {
        $sort: { totalResolved: -1 }
      },
      {
        $limit: 10
      }
    ]);

    // Ticket trends (last 30 days)
    const ticketTrends = await Ticket.aggregate([
      {
        $match: {
          createdAt: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            status: '$status'
          },
          count: { $sum: 1 }
        }
      },
      {
        $group: {
          _id: '$_id.date',
          statuses: {
            $push: {
              status: '$_id.status',
              count: '$count'
            }
          },
          total: { $sum: '$count' }
        }
      },
      {
        $sort: { '_id': 1 }
      }
    ]);

    res.json({
      success: true,
      data: {
        overview: {
          totalTickets,
          openTickets,
          inProgressTickets,
          resolvedTickets,
          closedTickets,
          slaBreachTickets,
          nearBreachTickets
        },
        users: {
          totalUsers,
          activeUsers,
          customers,
          agents,
          admins
        },
        performance: {
          avgResolutionTime: avgResolutionTime[0]?.avgTime || 0,
          avgFirstResponseTime: avgFirstResponseTime[0]?.avgTime || 0
        },
        recentActivity: {
          tickets: recentTickets,
          comments: recentComments
        },
        agentPerformance,
        ticketTrends
      }
    });
  } catch (error) {
    console.error('Get admin dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting admin dashboard data'
    });
  }
});

// @desc    Get agent dashboard data
// @route   GET /api/dashboard/agent
// @access  Private/Agent
router.get('/agent', protect, authorize('agent', 'admin'), async (req, res) => {
  try {
    const agentId = req.user._id;
    const now = new Date();

    // Agent's assigned tickets
    const assignedTickets = await Ticket.countDocuments({ assignedTo: agentId });
    const openAssignedTickets = await Ticket.countDocuments({ 
      assignedTo: agentId, 
      status: 'open' 
    });
    const inProgressTickets = await Ticket.countDocuments({ 
      assignedTo: agentId, 
      status: 'in_progress' 
    });
    const resolvedTickets = await Ticket.countDocuments({ 
      assignedTo: agentId, 
      status: 'resolved' 
    });

    // SLA-related tickets
    const slaBreachTickets = await Ticket.countDocuments({
      assignedTo: agentId,
      'sla.isBreached': true,
      status: { $nin: ['closed'] }
    });

    const nearBreachTickets = await Ticket.countDocuments({
      assignedTo: agentId,
      'sla.dueDate': {
        $gte: now,
        $lte: new Date(now.getTime() + 2 * 60 * 60 * 1000) // 2 hours from now
      },
      'sla.isBreached': false,
      status: { $nin: ['closed'] }
    });

    // Agent's recent tickets
    const recentTickets = await Ticket.find({ assignedTo: agentId })
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(5);

    // Agent's performance metrics
    const performanceMetrics = await Ticket.aggregate([
      {
        $match: {
          assignedTo: agentId,
          status: 'closed',
          'timestamps.resolvedAt': { $ne: null }
        }
      },
      {
        $group: {
          _id: null,
          totalResolved: { $sum: 1 },
          avgResolutionTime: {
            $avg: {
              $divide: [
                { $subtract: ['$timestamps.resolvedAt', '$createdAt'] },
                1000 * 60 * 60 // Convert to hours
              ]
            }
          },
          avgFirstResponseTime: {
            $avg: {
              $divide: [
                { $subtract: ['$timestamps.firstResponseAt', '$createdAt'] },
                1000 * 60 * 60 // Convert to hours
              ]
            }
          }
        }
      }
    ]);

    // Tickets needing attention
    const ticketsNeedingAttention = await Ticket.find({
      $or: [
        { assignedTo: agentId, status: 'open' },
        { assignedTo: agentId, 'sla.isBreached': true },
        { assignedTo: agentId, 'sla.dueDate': { $lte: new Date(now.getTime() + 4 * 60 * 60 * 1000) } }
      ]
    })
      .populate('createdBy', 'name email')
      .sort({ 'sla.dueDate': 1 })
      .limit(10);

    res.json({
      success: true,
      data: {
        overview: {
          assignedTickets,
          openAssignedTickets,
          inProgressTickets,
          resolvedTickets,
          slaBreachTickets,
          nearBreachTickets
        },
        performance: performanceMetrics[0] || {
          totalResolved: 0,
          avgResolutionTime: 0,
          avgFirstResponseTime: 0
        },
        recentTickets,
        ticketsNeedingAttention
      }
    });
  } catch (error) {
    console.error('Get agent dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting agent dashboard data'
    });
  }
});

// @desc    Get customer dashboard data
// @route   GET /api/dashboard/customer
// @access  Private
router.get('/customer', protect, async (req, res) => {
  try {
    const customerId = req.user._id;

    // Customer's tickets
    const totalTickets = await Ticket.countDocuments({ createdBy: customerId });
    const openTickets = await Ticket.countDocuments({ 
      createdBy: customerId, 
      status: 'open' 
    });
    const inProgressTickets = await Ticket.countDocuments({ 
      createdBy: customerId, 
      status: 'in_progress' 
    });
    const resolvedTickets = await Ticket.countDocuments({ 
      createdBy: customerId, 
      status: 'resolved' 
    });
    const closedTickets = await Ticket.countDocuments({ 
      createdBy: customerId, 
      status: 'closed' 
    });

    // Recent tickets
    const recentTickets = await Ticket.find({ createdBy: customerId })
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 })
      .limit(5);

    // Recent comments on customer's tickets
    const recentComments = await Comment.find({
      ticket: { $in: await Ticket.find({ createdBy: customerId }).select('_id') },
      type: 'public'
    })
      .populate('author', 'name email role')
      .populate('ticket', 'ticketId title')
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      success: true,
      data: {
        overview: {
          totalTickets,
          openTickets,
          inProgressTickets,
          resolvedTickets,
          closedTickets
        },
        recentTickets,
        recentComments
      }
    });
  } catch (error) {
    console.error('Get customer dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting customer dashboard data'
    });
  }
});

module.exports = router;
