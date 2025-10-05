const express = require('express');
const Comment = require('../models/Comment');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const { protect, canAccessTicket } = require('../middleware/auth');
const { 
  validateCommentCreation, 
  validateObjectId, 
  validatePagination 
} = require('../middleware/validation');
const { sendNewCommentNotification } = require('../utils/email');

const router = express.Router();

// @desc    Get comments for a ticket
// @route   GET /api/comments/ticket/:ticketId
// @access  Private
router.get('/ticket/:ticketId', protect, validateObjectId, canAccessTicket, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    // Check if ticket exists
    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: 'Ticket not found'
      });
    }

    // Build filter based on user role
    let filter = { ticket: req.params.ticketId };
    
    if (req.user.role === 'customer') {
      // Customers can only see public comments
      filter.type = 'public';
    }
    // Agents and admins can see all comments

    const comments = await Comment.find(filter)
      .populate('author', 'name email role')
      .populate('mentions', 'name email')
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit);

    const total = await Comment.countDocuments(filter);

    res.json({
      success: true,
      data: {
        comments,
        pagination: {
          current: page,
          pages: Math.ceil(total / limit),
          total,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Get comments error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting comments'
    });
  }
});

// @desc    Create new comment
// @route   POST /api/comments
// @access  Private
router.post('/', protect, validateCommentCreation, async (req, res) => {
  try {
    const { ticketId, content, type, mentions } = req.body;

    // Check if ticket exists and user has access
    const ticket = await Ticket.findById(ticketId);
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
        message: 'Access denied. You can only comment on tickets you created or are assigned to.'
      });
    }

    // Validate comment type
    if (type === 'internal' && req.user.role === 'customer') {
      return res.status(403).json({
        success: false,
        message: 'Customers cannot create internal comments'
      });
    }

    const comment = await Comment.create({
      ticket: ticketId,
      author: req.user._id,
      content,
      type: type || 'public',
      mentions: mentions || []
    });

    await comment.populate('author', 'name email role');
    await comment.populate('mentions', 'name email');

    // Update ticket's first response time if this is the first agent response
    if (req.user.role !== 'customer' && !ticket.timestamps.firstResponseAt) {
      ticket.timestamps.firstResponseAt = new Date();
      await ticket.save();
    }

    // Send email notifications
    try {
      // Notify ticket creator if comment is from agent/admin
      if (req.user.role !== 'customer' && ticket.createdBy.toString() !== req.user._id.toString()) {
        const ticketCreator = await User.findById(ticket.createdBy);
        await sendNewCommentNotification(ticketCreator, ticket, comment);
      }

      // Notify assigned agent if comment is from customer
      if (req.user.role === 'customer' && ticket.assignedTo) {
        const assignedAgent = await User.findById(ticket.assignedTo);
        await sendNewCommentNotification(assignedAgent, ticket, comment);
      }

      // Notify mentioned users
      if (mentions && mentions.length > 0) {
        for (const mentionId of mentions) {
          const mentionedUser = await User.findById(mentionId);
          if (mentionedUser && mentionedUser._id.toString() !== req.user._id.toString()) {
            await sendNewCommentNotification(mentionedUser, ticket, comment);
          }
        }
      }
    } catch (emailError) {
      console.error('Email notification error:', emailError);
      // Don't fail the request if email fails
    }

    // Emit real-time event
    if (req.io) {
      req.io.emit('newComment', {
        comment,
        ticketId,
        message: 'New comment added'
      });
    }

    res.status(201).json({
      success: true,
      message: 'Comment created successfully',
      data: { comment }
    });
  } catch (error) {
    console.error('Create comment error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating comment'
    });
  }
});

// @desc    Update comment
// @route   PUT /api/comments/:id
// @access  Private
router.put('/:id', protect, validateObjectId, async (req, res) => {
  try {
    const { content } = req.body;

    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found'
      });
    }

    // Check if user can edit this comment
    if (!comment.canEdit(req.user._id, req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot edit this comment'
      });
    }

    comment.content = content;
    comment.isEdited = true;
    comment.editedAt = new Date();

    await comment.save();
    await comment.populate('author', 'name email role');
    await comment.populate('mentions', 'name email');

    // Emit real-time event
    if (req.io) {
      req.io.emit('commentUpdated', {
        comment,
        message: 'Comment updated'
      });
    }

    res.json({
      success: true,
      message: 'Comment updated successfully',
      data: { comment }
    });
  } catch (error) {
    console.error('Update comment error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating comment'
    });
  }
});

// @desc    Delete comment
// @route   DELETE /api/comments/:id
// @access  Private
router.delete('/:id', protect, validateObjectId, async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found'
      });
    }

    // Check if user can delete this comment
    if (!comment.canDelete(req.user._id, req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot delete this comment'
      });
    }

    await Comment.findByIdAndDelete(req.params.id);

    // Emit real-time event
    if (req.io) {
      req.io.emit('commentDeleted', {
        commentId: comment._id,
        ticketId: comment.ticket,
        message: 'Comment deleted'
      });
    }

    res.json({
      success: true,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting comment'
    });
  }
});

// @desc    Get comment statistics
// @route   GET /api/comments/stats
// @access  Private
router.get('/stats', protect, async (req, res) => {
  try {
    let filter = {};
    
    if (req.user.role === 'customer') {
      // Get tickets created by customer
      const customerTickets = await Ticket.find({ createdBy: req.user._id }).select('_id');
      filter.ticket = { $in: customerTickets.map(t => t._id) };
      filter.type = 'public';
    } else if (req.user.role === 'agent') {
      // Get tickets assigned to agent or unassigned
      const agentTickets = await Ticket.find({
        $or: [
          { assignedTo: req.user._id },
          { assignedTo: null }
        ]
      }).select('_id');
      filter.ticket = { $in: agentTickets.map(t => t._id) };
    }

    const totalComments = await Comment.countDocuments(filter);
    const publicComments = await Comment.countDocuments({ ...filter, type: 'public' });
    const internalComments = await Comment.countDocuments({ ...filter, type: 'internal' });

    res.json({
      success: true,
      data: {
        totalComments,
        publicComments,
        internalComments
      }
    });
  } catch (error) {
    console.error('Get comment stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error getting comment statistics'
    });
  }
});

module.exports = router;
