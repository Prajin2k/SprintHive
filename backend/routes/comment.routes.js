const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router({ mergeParams: true });
const { protect } = require('../middlewares/auth.middleware');
const { requireTaskRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { addComment, getComments, deleteComment } = require('../controllers/comment.controller');

const ALL_ROLES = ['owner', 'manager', 'teamlead', 'developer', 'tester'];
const taskIdValidation = [param('taskId').isMongoId().withMessage('Invalid task ID'), validate];
const addCommentValidation = [
  param('taskId').isMongoId().withMessage('Invalid task ID'),
  body('content').trim().notEmpty().withMessage('Comment content is required').isLength({ max: 5000 }),
  body('contentType').optional().isIn(['text', 'markdown']),
  body('mentions').optional().isArray(),
  body('mentions.*').optional().isMongoId().withMessage('Invalid mention user ID'),
  body('attachments').optional().isArray(),
  body('attachments.*').optional().isMongoId().withMessage('Invalid attachment ID'),
  validate,
];
const deleteCommentValidation = [
  param('taskId').isMongoId().withMessage('Invalid task ID'),
  param('commentId').isMongoId().withMessage('Invalid comment ID'),
  validate,
];

router.use(protect);

router.post('/', addCommentValidation, requireTaskRole(ALL_ROLES), addComment);
router.get('/', taskIdValidation, requireTaskRole(ALL_ROLES), getComments);
router.delete('/:commentId', deleteCommentValidation, requireTaskRole(ALL_ROLES), deleteComment);

module.exports = router;
