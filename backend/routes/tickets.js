const express = require('express');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const Comment = require('../models/Comment');
const { protect, authorize, canAccessTicket } = require('../middleware/auth');
const { 
  validateTicketCreation, 
  validateTicketUpdate, 
  validateObjectId, 
  validatePagination,
  validateTicketFilters 
} = require('../middleware/validation');
const { sendTicketCreatedEmail, sendTicketStatusUpdateEmail } = require('../utils/email');

const router = express.Router();

// @desc    Get all tickets
// @route   GET /api/tickets
// @access  Private
router.get('/', protect, validatePagination, validateTicketFilters, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Build filter based on user role
    let filter = {};
    
    if (req.user.role === 'customer') {
      // Customers can only see their own tickets
      filter.createdBy = req.user._id;
    } else if (req.user.role === 'agent') {
      // Agents can see assigned tickets or unassigned tickets
      filter.$or = [
        { assignedTo: req.user._id },
        { assignedTo: null }
      ];
    }
    // Admins can see all tickets (no additional filter)

    // Apply additional filters
    if (req.query.status) filter.status = req.query.status;
    if (req.query.priority) filter.priority = req.query.priority;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.assignedTo) filter.assignedTo = req.query.assignedTo;
    if (req.query.createdBy) filter.createdBy = req.query.createdBy;

    // Build sort
    const sortBy = req.query.sortBy || 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;
    const sort = { [sortBy]: sortOrder };

    const tickets = await Ticket.find(filter)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit);

    const total = await Ticket.countDocuments(filter);

    res.json({
      success: true,
      data: {
        tickets,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get tickets error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting tickets'
    });
  }
});

// @desc    Get single ticket
// @route   GET /api/tickets/:id
// @access  Private
router.get('/:id', protect, validateObjectId, canAccessTicket, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name email')
      .populate('sla.policy');

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    res.json({
      success: true,
      data: { ticket }
    });
  } catch (error) {
    console.error('Get ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting ticket'
    });
  }
});

// @desc    Create new ticket
// @route   POST /api/tickets
// @access  Private
router.post('/', protect, validateTicketCreation, async (req, res) => {
  try {
    const { title, description, priority, category, tags } = req.body;

    const ticket = await Ticket.create({
      title,
      description,
      priority: priority || 'medium',
      category: category || 'general',
      tags: tags || [],
      createdBy: req.user._id
    });

    // Populate the created ticket
    await ticket.populate('createdBy', 'name email');

    // Send email notification to customer
    try {
      await sendTicketCreatedEmail(req.user, ticket);
    } catch (emailError) {
      console.error('Email notification error:', emailError);
      // Don't fail the request if email fails
    }

    // Emit real-time event
    if (req.io) {
      req.io.emit('ticketCreated', {
        ticket,
        message: 'New ticket created'
      });
    }

    res.status(201).json({
      success: true,
      message: 'Ticket created successfully',
      data: { ticket }
    });
  } catch (error) {
    console.error('Create ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating ticket'
    });
  }
});

// @desc    Update ticket
// @route   PUT /api/tickets/:id
// @access  Private
router.put('/:id', protect, validateObjectId, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    // Check permissions
    const isOwner = ticket.createdBy.toString() === req.user._id.toString();
    const isAssignedAgent = ticket.assignedTo && ticket.assignedTo.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAssignedAgent && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only edit tickets you created or are assigned to.'
      });
    }

    const oldStatus = ticket.status;
    const { title, description, status, priority, category, tags } = req.body;

    // Update fields
    if (title) ticket.title = title;
    if (description) ticket.description = description;
    if (status && ['agent', 'admin'].includes(req.user.role)) {
      await ticket.updateStatus(status, req.user._id);
    }
    if (priority && ['agent', 'admin'].includes(req.user.role)) {
      ticket.priority = priority;
    }
    if (category) ticket.category = category;
    if (tags) ticket.tags = tags;

    await ticket.save();
    await ticket.populate('createdBy', 'name email');
    await ticket.populate('assignedTo', 'name email');

    // Send email notification if status changed
    if (status && status !== oldStatus) {
      try {
        await sendTicketStatusUpdateEmail(ticket.createdBy, ticket, oldStatus, status);
      } catch (emailError) {
        console.error('Email notification error:', emailError);
      }
    }

    // Create system comment for status change
    if (status && status !== oldStatus) {
      await Comment.createSystemComment(
        ticket._id,
        'status_change',
        { newStatus: status, oldStatus },
        req.user._id
      );
    }

    // Emit real-time event
    if (req.io) {
      req.io.emit('ticketUpdated', {
        ticket,
        message: 'Ticket updated'
      });
    }

    res.json({
      success: true,
      message: 'Ticket updated successfully',
      data: { ticket }
    });
  } catch (error) {
    console.error('Update ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating ticket'
    });
  }
});

// @desc    Assign ticket to agent
// @route   PUT /api/tickets/:id/assign
// @access  Private/Agent/Admin
router.put('/:id/assign', protect, authorize('agent', 'admin'), validateObjectId, async (req, res) => {
  try {
    const { assignedTo } = req.body;

    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    // Verify assigned user exists and is an agent
    if (assignedTo) {
      const assignedUser = await User.findById(assignedTo);
      if (!assignedUser || !['agent', 'admin'].includes(assignedUser.role)) {
        return res.status(400).json({
          success: false,
          message: 'Assigned user must be an agent or admin'
        });
      }
    }

    const oldAssignedTo = ticket.assignedTo;
    ticket.assignedTo = assignedTo || null;

    await ticket.save();
    await ticket.populate('createdBy', 'name email');
    await ticket.populate('assignedTo', 'name email');

    // Create system comment for assignment
    const assignedUserName = assignedTo ? (await User.findById(assignedTo)).name : 'Unassigned';
    await Comment.createSystemComment(
      ticket._id,
      'assignment',
      { assignedTo, assignedToName: assignedUserName },
      req.user._id
    );

    // Emit real-time event
    if (req.io) {
      req.io.emit('ticketAssigned', {
        ticket,
        message: 'Ticket assignment updated'
      });
    }

    res.json({
      success: true,
      message: 'Ticket assignment updated successfully',
      data: { ticket }
    });
  } catch (error) {
    console.error('Assign ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error assigning ticket'
    });
  }
});

// @desc    Get ticket statistics
// @route   GET /api/tickets/stats/overview
// @access  Private
router.get('/stats/overview', protect, async (req, res) => {
  try {
    let filter = {};
    
    if (req.user.role === 'customer') {
      filter.createdBy = req.user._id;
    } else if (req.user.role === 'agent') {
      filter.$or = [
        { assignedTo: req.user._id },
        { assignedTo: null }
      ];
    }

    const totalTickets = await Ticket.countDocuments(filter);
    const openTickets = await Ticket.countDocuments({ ...filter, status: 'open' });
    const inProgressTickets = await Ticket.countDocuments({ ...filter, status: 'in_progress' });
    const resolvedTickets = await Ticket.countDocuments({ ...filter, status: 'resolved' });
    const closedTickets = await Ticket.countDocuments({ ...filter, status: 'closed' });

    // SLA breach count
    const slaBreachTickets = await Ticket.countDocuments({
      ...filter,
      'sla.isBreached': true,
      status: { $nin: ['closed'] }
    });

    res.json({
      success: true,
      data: {
        totalTickets,
        openTickets,
        inProgressTickets,
        resolvedTickets,
        closedTickets,
        slaBreachTickets
      }
    });
  } catch (error) {
    console.error('Get ticket stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting ticket statistics'
    });
  }
});

// @desc    Delete ticket
// @route   DELETE /api/tickets/:id
// @access  Private/Admin
router.delete('/:id', protect, authorize('admin'), validateObjectId, async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    // Delete associated comments
    await Comment.deleteMany({ ticket: ticket._id });

    await Ticket.findByIdAndDelete(req.params.id);

    // Emit real-time event
    if (req.io) {
      req.io.emit('ticketDeleted', {
        ticketId: ticket._id,
        message: 'Ticket deleted'
      });
    }

    res.json({
      success: true,
      message: 'Ticket deleted successfully'
    });
  } catch (error) {
    console.error('Delete ticket error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting ticket'
    });
  }
});

module.exports = router;
