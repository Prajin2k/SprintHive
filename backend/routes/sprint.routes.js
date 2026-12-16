const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router({ mergeParams: true });
const { protect } = require('../middlewares/auth.middleware');
const { requireProjectRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { createSprint, getSprints, getSprint, updateSprint, deleteSprint, addTaskToSprint, removeTaskFromSprint } = require('../controllers/sprint.controller');

const validateProjectId = [param('projectId').isMongoId().withMessage('Invalid project ID'), validate];
const validateSprintId = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  param('sprintId').isMongoId().withMessage('Invalid sprint ID'),
  validate,
];
const validateSprintTask = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  param('sprintId').isMongoId().withMessage('Invalid sprint ID'),
  param('taskId').isMongoId().withMessage('Invalid task ID'),
  validate,
];

router.use(protect);

router.post('/', validateProjectId, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), createSprint);
router.get('/', validateProjectId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), getSprints);
router.get('/:sprintId', validateSprintId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), getSprint);
router.patch('/:sprintId', validateSprintId, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), updateSprint);
router.delete('/:sprintId', validateSprintId, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), deleteSprint);
router.post('/:sprintId/tasks', [
  ...validateSprintId.slice(0, -1),
  body('taskId').isMongoId().withMessage('Valid taskId is required'),
  validate,
], requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), addTaskToSprint);
router.delete('/:sprintId/tasks/:taskId', validateSprintTask, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), removeTaskFromSprint);
module.exports = router;
