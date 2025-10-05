const { body, param, query, validationResult } = require('express-validator');

// Handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg,
        value: error.value
      }))
    });
  }
  next();
};

// User validation rules
const validateUserRegistration = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),
  handleValidationErrors
];

const validateUserLogin = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors
];

const validatePasswordReset = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  handleValidationErrors
];

const validatePasswordUpdate = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain at least one lowercase letter, one uppercase letter, and one number'),
  handleValidationErrors
];

// Ticket validation rules
const validateTicketCreation = [
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 5000 })
    .withMessage('Description must be between 10 and 5000 characters'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Priority must be one of: low, medium, high, urgent'),
  body('category')
    .optional()
    .isIn(['technical', 'billing', 'general', 'feature_request', 'bug_report'])
    .withMessage('Invalid category'),
  handleValidationErrors
];

const validateTicketUpdate = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 10, max: 5000 })
    .withMessage('Description must be between 10 and 5000 characters'),
  body('status')
    .optional()
    .isIn(['open', 'in_progress', 'resolved', 'closed'])
    .withMessage('Status must be one of: open, in_progress, resolved, closed'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Priority must be one of: low, medium, high, urgent'),
  body('category')
    .optional()
    .isIn(['technical', 'billing', 'general', 'feature_request', 'bug_report'])
    .withMessage('Invalid category'),
  handleValidationErrors
];

// Comment validation rules
const validateCommentCreation = [
  body('content')
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Comment must be between 1 and 2000 characters'),
  body('type')
    .optional()
    .isIn(['public', 'internal'])
    .withMessage('Comment type must be public or internal'),
  handleValidationErrors
];

// SLA Policy validation rules
const validateSLAPolicyCreation = [
  body('name')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Policy name must be between 3 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('timeframes.low.firstResponse')
    .isInt({ min: 1, max: 168 })
    .withMessage('Low priority first response time must be between 1 and 168 hours'),
  body('timeframes.low.resolution')
    .isInt({ min: 1, max: 720 })
    .withMessage('Low priority resolution time must be between 1 and 720 hours'),
  body('timeframes.medium.firstResponse')
    .isInt({ min: 1, max: 168 })
    .withMessage('Medium priority first response time must be between 1 and 168 hours'),
  body('timeframes.medium.resolution')
    .isInt({ min: 1, max: 720 })
    .withMessage('Medium priority resolution time must be between 1 and 720 hours'),
  body('timeframes.high.firstResponse')
    .isInt({ min: 1, max: 168 })
    .withMessage('High priority first response time must be between 1 and 168 hours'),
  body('timeframes.high.resolution')
    .isInt({ min: 1, max: 720 })
    .withMessage('High priority resolution time must be between 1 and 720 hours'),
  body('timeframes.urgent.firstResponse')
    .isInt({ min: 1, max: 168 })
    .withMessage('Urgent priority first response time must be between 1 and 168 hours'),
  body('timeframes.urgent.resolution')
    .isInt({ min: 1, max: 720 })
    .withMessage('Urgent priority resolution time must be between 1 and 720 hours'),
  handleValidationErrors
];

// Parameter validation
const validateObjectId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid ID format'),
  handleValidationErrors
];

// Query validation
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  handleValidationErrors
];

const validateTicketFilters = [
  query('status')
    .optional()
    .isIn(['open', 'in_progress', 'resolved', 'closed'])
    .withMessage('Invalid status filter'),
  query('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Invalid priority filter'),
  query('category')
    .optional()
    .isIn(['technical', 'billing', 'general', 'feature_request', 'bug_report'])
    .withMessage('Invalid category filter'),
  query('assignedTo')
    .optional()
    .isMongoId()
    .withMessage('Invalid assignedTo filter'),
  query('createdBy')
    .optional()
    .isMongoId()
    .withMessage('Invalid createdBy filter'),
  query('sortBy')
    .optional()
    .isIn(['createdAt', 'updatedAt', 'priority', 'status', 'title'])
    .withMessage('Invalid sort field'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
  handleValidationErrors
];

module.exports = {
  handleValidationErrors,
  validateUserRegistration,
  validateUserLogin,
  validatePasswordReset,
  validatePasswordUpdate,
  validateTicketCreation,
  validateTicketUpdate,
  validateCommentCreation,
  validateSLAPolicyCreation,
  validateObjectId,
  validatePagination,
  validateTicketFilters
};
