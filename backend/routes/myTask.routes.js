const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth.middleware');
const { requireOrgRole } = require('../middlewares/rbac.middleware');
const { getMyTasks } = require('../controllers/task.controller');

router.use(protect);

// All org roles can access their own tasks — the controller always
// filters by req.user.id so no user can see another user's tasks.
const ALL_ROLES = ['owner', 'manager', 'teamlead', 'developer', 'tester'];

router.get('/', requireOrgRole(ALL_ROLES), getMyTasks);

module.exports = router;
