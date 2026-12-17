const express = require('express');
const { query } = require('express-validator');
const router = express.Router();
const { protect } = require('../middlewares/auth.middleware');
const { requireOrgRole } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { globalSearch } = require('../controllers/search.controller');

const ALL_ROLES = ['owner', 'manager', 'teamlead', 'developer', 'tester'];
const searchValidation = [
  query('orgId').isMongoId().withMessage('Valid orgId is required'),
  query('q').trim().isLength({ min: 2, max: 100 }).withMessage('Query must be 2–100 characters'),
  validate,
];

router.use(protect);

router.get('/', searchValidation, requireOrgRole(ALL_ROLES), globalSearch);

module.exports = router;
