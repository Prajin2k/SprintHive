const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router({ mergeParams: true });

const { protect } = require('../middlewares/auth.middleware');
const { requireOrgRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { getLabels, createLabel, updateLabel, deleteLabel } = require('../controllers/label.controller');

const ALL_ROLES = ['owner', 'manager', 'teamlead', 'developer', 'tester'];
const LABEL_CREATORS = ['owner', 'manager', 'teamlead'];
const OWNER_MANAGER = ['owner', 'manager'];

const orgIdValidation = [param('orgId').isMongoId().withMessage('Invalid organization ID'), validate];
const labelCreateValidation = [
  param('orgId').isMongoId().withMessage('Invalid organization ID'),
  body('name').trim().isLength({ min: 1, max: 50 }).withMessage('Label name must be 1–50 characters'),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid 6-digit hex color'),
  body('description').optional().trim().isLength({ max: 200 }).withMessage('Description cannot exceed 200 characters'),
  validate,
];
const labelUpdateValidation = [
  param('orgId').isMongoId().withMessage('Invalid organization ID'),
  param('labelId').isMongoId().withMessage('Invalid label ID'),
  body('name').optional().trim().isLength({ min: 1, max: 50 }).withMessage('Label name must be 1–50 characters'),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Color must be a valid 6-digit hex color'),
  body('description').optional().trim().isLength({ max: 200 }).withMessage('Description cannot exceed 200 characters'),
  validate,
];
const labelIdValidation = [
  param('orgId').isMongoId().withMessage('Invalid organization ID'),
  param('labelId').isMongoId().withMessage('Invalid label ID'),
  validate,
];

router.use(protect);

router.get('/', orgIdValidation, requireOrgRole(ALL_ROLES), getLabels);
router.post('/', labelCreateValidation, requireOrgRole(LABEL_CREATORS), createLabel);
router.patch('/:labelId', labelUpdateValidation, requireOrgRole(LABEL_CREATORS), updateLabel);
router.delete('/:labelId', labelIdValidation, requireOrgRole(OWNER_MANAGER), deleteLabel);

module.exports = router;
