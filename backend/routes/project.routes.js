const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();
const { protect } = require('../middlewares/auth.middleware');
const { requireProjectRole, requireOrgRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const {
  createProject, getProjects, getProject, updateProject,
  deleteProject, addMember, removeMember, getProjectReport
} = require('../controllers/project.controller');

const ALL_ROLES = ['owner', 'manager', 'teamlead', 'developer', 'tester'];
const OWNER_MANAGER = ['owner', 'manager'];
const PROJECT_ADMINS = ['owner', 'manager', 'teamlead'];

const validateProjectId = [param('projectId').isMongoId().withMessage('Invalid project ID'), validate];
const validateProjectCreate = [
  body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Project name must be 2–120 characters'),
  body('organizationId').isMongoId().withMessage('Valid organizationId is required'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  validate,
];
const validateProjectList = [query('orgId').isMongoId().withMessage('Valid orgId query is required'), validate];
const validateProjectUpdate = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('status').optional().isIn(['planning', 'active', 'on-hold', 'completed', 'archived']),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  validate,
];
const validateAddMember = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  body('userId').isMongoId().withMessage('Valid userId is required'),
  validate,
];
const validateRemoveMember = [
  param('projectId').isMongoId().withMessage('Invalid project ID'),
  param('userId').isMongoId().withMessage('Invalid user ID'),
  validate,
];

// All project routes require authentication
router.use(protect);

// List + create — org membership enforced via query.orgId / body.organizationId
router.get('/', validateProjectList, requireOrgRole(ALL_ROLES), getProjects);
router.post('/', validateProjectCreate, requireOrgRole(PROJECT_ADMINS), createProject);

// Single project routes — membership enforced by requireProjectRole
router.get('/:projectId', validateProjectId, requireProjectRole(ALL_ROLES, { mustBeProjectMember: true }), getProject);
router.patch('/:projectId', validateProjectUpdate, requireProjectRole(PROJECT_ADMINS, { mustBeProjectMember: true }), updateProject);
router.delete('/:projectId', validateProjectId, requireProjectRole(['owner'], { mustBeProjectMember: true }), deleteProject);

router.post('/:projectId/members', validateAddMember, requireProjectRole(OWNER_MANAGER, { mustBeProjectMember: true }), addMember);
router.delete('/:projectId/members/:userId', validateRemoveMember, requireProjectRole(OWNER_MANAGER, { mustBeProjectMember: true }), removeMember);

router.get('/:projectId/report', validateProjectId, requireProjectRole(['owner', 'manager', 'teamlead'], { mustBeProjectMember: true }), getProjectReport);

// Sprint subroutes — mounted with mergeParams so :projectId is accessible
router.use('/:projectId/sprints', require('./sprint.routes'));

module.exports = router;
