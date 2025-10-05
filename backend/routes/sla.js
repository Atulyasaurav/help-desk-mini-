const express = require('express');
const SLAPolicy = require('../models/SLAPolicy');
const Ticket = require('../models/Ticket');
const { protect, authorize } = require('../middleware/auth');
const { 
  validateSLAPolicyCreation, 
  validateObjectId, 
  validatePagination 
} = require('../middleware/validation');

const router = express.Router();

// @desc    Get all SLA policies
// @route   GET /api/sla/policies
// @access  Private/Admin
router.get('/policies', protect, authorize('admin'), validatePagination, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.isActive !== undefined) {
      filter.isActive = req.query.isActive === 'true';
    }

    const policies = await SLAPolicy.find(filter)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await SLAPolicy.countDocuments(filter);

    res.json({
      success: true,
      data: {
        policies,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get SLA policies error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting SLA policies'
    });
  }
});

// @desc    Get single SLA policy
// @route   GET /api/sla/policies/:id
// @access  Private/Admin
router.get('/policies/:id', protect, authorize('admin'), validateObjectId, async (req, res) => {
  try {
    const policy = await SLAPolicy.findById(req.params.id)
      .populate('createdBy', 'name email');

    if (!policy) {
      return res.status(404).json({
        success: false,
        message: 'SLA policy not found'
      });
    }

    res.json({
      success: true,
      data: { policy }
    });
  } catch (error) {
    console.error('Get SLA policy error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting SLA policy'
    });
  }
});

// @desc    Create new SLA policy
// @route   POST /api/sla/policies
// @access  Private/Admin
router.post('/policies', protect, authorize('admin'), validateSLAPolicyCreation, async (req, res) => {
  try {
    const policyData = {
      ...req.body,
      createdBy: req.user._id
    };

    const policy = await SLAPolicy.create(policyData);
    await policy.populate('createdBy', 'name email');

    res.status(201).json({
      success: true,
      message: 'SLA policy created successfully',
      data: { policy }
    });
  } catch (error) {
    console.error('Create SLA policy error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating SLA policy'
    });
  }
});

// @desc    Update SLA policy
// @route   PUT /api/sla/policies/:id
// @access  Private/Admin
router.put('/policies/:id', protect, authorize('admin'), validateObjectId, async (req, res) => {
  try {
    const policy = await SLAPolicy.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('createdBy', 'name email');

    if (!policy) {
      return res.status(404).json({
        success: false,
        message: 'SLA policy not found'
      });
    }

    res.json({
      success: true,
      message: 'SLA policy updated successfully',
      data: { policy }
    });
  } catch (error) {
    console.error('Update SLA policy error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating SLA policy'
    });
  }
});

// @desc    Delete SLA policy
// @route   DELETE /api/sla/policies/:id
// @access  Private/Admin
router.delete('/policies/:id', protect, authorize('admin'), validateObjectId, async (req, res) => {
  try {
    const policy = await SLAPolicy.findById(req.params.id);

    if (!policy) {
      return res.status(404).json({
        success: false,
        message: 'SLA policy not found'
      });
    }

    // Check if policy is being used by any tickets
    const ticketsUsingPolicy = await Ticket.countDocuments({ 'sla.policy': policy._id });
    if (ticketsUsingPolicy > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete policy. It is being used by ${ticketsUsingPolicy} ticket(s).`
      });
    }

    await SLAPolicy.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'SLA policy deleted successfully'
    });
  } catch (error) {
    console.error('Delete SLA policy error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting SLA policy'
    });
  }
});

// @desc    Get active SLA policy
// @route   GET /api/sla/active-policy
// @access  Private
router.get('/active-policy', protect, async (req, res) => {
  try {
    const policy = await SLAPolicy.findOne({ isActive: true });

    if (!policy) {
      return res.status(404).json({
        success: false,
        message: 'No active SLA policy found'
      });
    }

    res.json({
      success: true,
      data: { policy }
    });
  } catch (error) {
    console.error('Get active SLA policy error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting active SLA policy'
    });
  }
});

// @desc    Apply SLA policy to ticket
// @route   PUT /api/sla/apply/:ticketId
// @access  Private/Agent/Admin
router.put('/apply/:ticketId', protect, authorize('agent', 'admin'), validateObjectId, async (req, res) => {
  try {
    const { policyId } = req.body;

    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    let policy = null;
    if (policyId) {
      policy = await SLAPolicy.findById(policyId);
      if (!policy) {
        return res.status(404).json({
          success: false,
          message: 'SLA policy not found'
        });
      }
    } else {
      // Use active policy
      policy = await SLAPolicy.findOne({ isActive: true });
    }

    if (policy) {
      // Calculate due dates based on business hours
      const now = new Date();
      const firstResponseDue = policy.calculateDueDate(now, policy.timeframes[ticket.priority].firstResponse);
      const resolutionDue = policy.calculateDueDate(now, policy.timeframes[ticket.priority].resolution);

      ticket.sla = {
        policy: policy._id,
        dueDate: resolutionDue,
        firstResponseDue: firstResponseDue,
        isBreached: false
      };
    } else {
      // Remove SLA if no policy
      ticket.sla = {
        policy: null,
        dueDate: null,
        firstResponseDue: null,
        isBreached: false
      };
    }

    await ticket.save();
    await ticket.populate('sla.policy');

    res.json({
      success: true,
      message: 'SLA policy applied successfully',
      data: { ticket }
    });
  } catch (error) {
    console.error('Apply SLA policy error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error applying SLA policy'
    });
  }
});

// @desc    Get SLA breach report
// @route   GET /api/sla/breaches
// @access  Private/Admin
router.get('/breaches', protect, authorize('admin'), validatePagination, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = {
      'sla.isBreached': true,
      status: { $nin: ['closed'] }
    };

    const breachedTickets = await Ticket.find(filter)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name email')
      .populate('sla.policy')
      .sort({ 'sla.dueDate': 1 })
      .skip(skip)
      .limit(limit);

    const total = await Ticket.countDocuments(filter);

    res.json({
      success: true,
      data: {
        breachedTickets,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get SLA breaches error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting SLA breaches'
    });
  }
});

// @desc    Get SLA statistics
// @route   GET /api/sla/stats
// @access  Private/Admin
router.get('/stats', protect, authorize('admin'), async (req, res) => {
  try {
    const totalTickets = await Ticket.countDocuments();
    const ticketsWithSLA = await Ticket.countDocuments({ 'sla.policy': { $ne: null } });
    const breachedTickets = await Ticket.countDocuments({ 'sla.isBreached': true });
    const nearBreachTickets = await Ticket.countDocuments({
      'sla.dueDate': {
        $gte: new Date(),
        $lte: new Date(Date.now() + 2 * 60 * 60 * 1000) // 2 hours from now
      },
      'sla.isBreached': false,
      status: { $nin: ['closed'] }
    });

    // Average resolution time by priority
    const resolutionStats = await Ticket.aggregate([
      {
        $match: {
          status: 'closed',
          'timestamps.resolvedAt': { $ne: null }
        }
      },
      {
        $group: {
          _id: '$priority',
          avgResolutionTime: {
            $avg: {
              $divide: [
                { $subtract: ['$timestamps.resolvedAt', '$createdAt'] },
                1000 * 60 * 60 // Convert to hours
              ]
            }
          },
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        totalTickets,
        ticketsWithSLA,
        breachedTickets,
        nearBreachTickets,
        resolutionStats
      }
    });
  } catch (error) {
    console.error('Get SLA stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting SLA statistics'
    });
  }
});

module.exports = router;
