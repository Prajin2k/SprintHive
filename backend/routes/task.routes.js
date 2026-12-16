const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router({ mergeParams: true });
const { protect } = require('../middlewares/auth.middleware');
const { requireProjectRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { createTask, getTasks, getTask, updateTask, deleteTask, bulkUpdateStatus } = require('../controllers/task.controller');

const validateProjectId = [param('projectId').isMongoId().withMessage('Invalid project ID'), validate];
const validateTaskId = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  param('taskId').isMongoId().withMessage('Invalid task ID'),
  validate,
];
const validateCreateTask = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  body('title').trim().isLength({ min: 3, max: 200 }).withMessage('Task title must be 3–200 characters'),
  body('status').optional().isIn(['backlog', 'todo', 'in-progress', 'code-review', 'testing', 'completed']),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  body('assignedTo').optional({ nullable: true }).isMongoId().withMessage('Invalid assignee ID'),
  body('sprint').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid sprint ID'),
  validate,
];

router.use(protect);

router.post('/', validateCreateTask, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), createTask);
router.get('/', validateProjectId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), getTasks);

router.patch('/bulk-status', validateProjectId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer'], { mustBeProjectMember: true }), bulkUpdateStatus);

router.get('/:taskId', validateTaskId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), getTask);
router.patch('/:taskId', validateTaskId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer'], { mustBeProjectMember: true }), updateTask);
router.delete('/:taskId', validateTaskId, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), deleteTask);

module.exports = router;
