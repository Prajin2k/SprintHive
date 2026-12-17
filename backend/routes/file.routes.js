const express = require('express');
const { param } = require('express-validator');
const router = express.Router({ mergeParams: true });
const { protect } = require('../middlewares/auth.middleware');
const { requireTaskRole } = require('../middlewares/rbac.middleware');
const upload = require('../middlewares/upload.middleware');
const validate = require('../middlewares/validate.middleware');
const { uploadFile, getFiles, downloadFile, deleteFile } = require('../controllers/file.controller');

const ALL_ROLES = ['owner', 'manager', 'teamlead', 'developer', 'tester'];
const taskIdValidation = [param('taskId').isMongoId().withMessage('Invalid task ID'), validate];
const fileIdValidation = [
  param('taskId').isMongoId().withMessage('Invalid task ID'),
  param('fileId').isMongoId().withMessage('Invalid file ID'),
  validate,
];

router.use(protect);

router.post('/', taskIdValidation, requireTaskRole(ALL_ROLES), upload.single('file'), uploadFile);
router.get('/', taskIdValidation, requireTaskRole(ALL_ROLES), getFiles);
router.get('/:fileId/download', fileIdValidation, requireTaskRole(ALL_ROLES), downloadFile);
router.delete('/:fileId', fileIdValidation, requireTaskRole(ALL_ROLES), deleteFile);

module.exports = router;
