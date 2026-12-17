const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router({ mergeParams: true });
const { protect } = require('../middlewares/auth.middleware');
const { requireProjectRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { reportBug, getBugs, getBug, updateBug, deleteBug } = require('../controllers/bug.controller');

const validateProjectId = [param('projectId').isMongoId().withMessage('Invalid project ID'), validate];
const validateBugId = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  param('bugId').isMongoId().withMessage('Invalid bug ID'),
  validate,
];
const validateReportBug = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  body('title').trim().isLength({ min: 5, max: 200 }).withMessage('Bug title must be 5–200 characters'),
  body('description').trim().isLength({ min: 10, max: 10000 }).withMessage('Bug description must be 10–10000 characters'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  body('assignedTo').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid assignee ID'),
  body('task').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid task ID'),
  validate,
];
const validateUpdateBug = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  param('bugId').isMongoId().withMessage('Invalid bug ID'),
  body('assignedTo').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid assignee ID'),
  body('task').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid task ID'),
  validate,
];

router.use(protect);

router.post('/', validateReportBug, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), reportBug);
router.get('/', validateProjectId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), getBugs);
router.get('/:bugId', validateBugId, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), getBug);
router.patch('/:bugId', validateUpdateBug, requireProjectRole(['owner', 'manager', 'teamlead', 'developer', 'tester'], { mustBeProjectMember: true }), updateBug);
router.delete('/:bugId', validateBugId, requireProjectRole(['owner'], { mustBeProjectMember: true }), deleteBug);

module.exports = router;
