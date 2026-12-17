const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { File: FileModel } = require('../models/File.model');
const { Task } = require('../models/Task.model');
const {
  uploadFile: uploadToStorage,
  deleteFile: deleteFromStorage,
  getSignedDownloadUrl,
} = require('../services/upload.service');

const UPLOAD_DIR = path.resolve(__dirname, '..', 'uploads');

const sanitizeDownloadFilename = (name) => {
  const base = path.basename(String(name || 'attachment'));
  return base.replace(/[\r\n"\\/]/g, '_').slice(0, 200) || 'attachment';
};

const uploadFile = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const file = req.file;
  if (!file) throw new AppError('No file uploaded', 400);

  const task = await Task.findOne({ _id: taskId, isArchived: false });
  if (!task) {
    fs.unlink(file.path, () => {});
    throw new AppError('Task not found', 404);
  }

  const type = FileModel.getTypeFromMime(file.mimetype);
  const fileId = new mongoose.Types.ObjectId();
  const protectedDownloadUrl = `/api/tasks/${taskId}/files/${fileId}/download`;

  let uploaded;
  try {
    uploaded = await uploadToStorage(file.path, 'sprint-hive/attachments', {
      accessType: 'authenticated',
      resourceType: type === 'image' ? 'image' : 'raw',
    });
  } catch (err) {
    fs.unlink(file.path, () => {});
    throw new AppError('File upload failed. Please try again.', 500);
  }

  try {
    const fileDoc = await FileModel.create({
      _id: fileId,
      uploader: req.user.id,
      task: taskId,
      organization: req.organization?._id || null,
      originalName: sanitizeDownloadFilename(file.originalname),
      filename: file.filename || file.originalname,
      url: protectedDownloadUrl,
      cloudinaryPublicId: uploaded.publicId,
      mimetype: file.mimetype,
      type,
      size: file.size,
      provider: uploaded.provider,
    });

    await Task.findByIdAndUpdate(taskId, { $addToSet: { attachments: fileDoc._id } });

    res.status(201).json({ success: true, data: fileDoc });
  } catch (err) {
    if (uploaded.provider === 'local' && file.path) {
      fs.unlink(file.path, () => {});
    } else if (uploaded.provider === 'cloudinary' && uploaded.publicId) {
      deleteFromStorage(uploaded.publicId, {
        type: 'authenticated',
        resource_type: type === 'image' ? 'image' : 'raw',
      }).catch(() => {});
    }
    throw err;
  }
});

const getFiles = asyncHandler(async (req, res) => {
  const files = await FileModel.find({ task: req.params.taskId, isDeleted: false })
    .populate('uploader', 'name avatar initials')
    .sort({ createdAt: -1 });

  const safeFiles = files.map((f) => {
    const obj = f.toJSON();
    obj.url = `/api/tasks/${req.params.taskId}/files/${f._id}/download`;
    return obj;
  });

  res.status(200).json({ success: true, data: safeFiles });
});

const downloadFile = asyncHandler(async (req, res) => {
  const file = await FileModel.findOne({
    _id: req.params.fileId,
    task: req.params.taskId,
    isDeleted: false,
  });
  if (!file) throw new AppError('File not found', 404);

  const safeName = sanitizeDownloadFilename(file.originalName);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);

  if (file.provider === 'cloudinary' && file.cloudinaryPublicId) {
    const resourceType = file.type === 'image' ? 'image' : 'raw';
    const signedUrl = getSignedDownloadUrl(file.cloudinaryPublicId, {
      resourceType,
      deliveryType: 'authenticated',
      expiresInSeconds: 300,
    });
    if (!signedUrl) {
      throw new AppError('Storage provider is not configured', 500);
    }
    return res.redirect(302, signedUrl);
  }

  // Local storage: enforce strict path traversal guard
  const safeStoredName = path.basename(file.filename);
  const resolvedPath = path.resolve(UPLOAD_DIR, safeStoredName);
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
    throw new AppError('Invalid file path', 400);
  }

  if (!fs.existsSync(resolvedPath)) {
    throw new AppError('File not found on storage', 404);
  }

  res.setHeader('Content-Type', file.mimetype || 'application/octet-stream');
  return res.sendFile(resolvedPath);
});

const deleteFile = asyncHandler(async (req, res) => {
  const file = await FileModel.findOne({
    _id: req.params.fileId,
    task: req.params.taskId,
    isDeleted: false,
  });
  if (!file) throw new AppError('File not found', 404);

  // Permission: uploader OR owner/manager
  const isUploader = String(file.uploader) === String(req.user.id);
  const isManagerOrOwner = ['owner', 'manager'].includes(req.userOrgRole);

  if (!isUploader && !isManagerOrOwner) {
    throw new AppError('Not authorized to delete this file', 403);
  }

  // Delete from Cloudinary if applicable
  if (file.provider === 'cloudinary' && file.cloudinaryPublicId) {
    await deleteFromStorage(file.cloudinaryPublicId, {
      type: 'authenticated',
      resource_type: file.type === 'image' ? 'image' : 'raw',
    }).catch(() => {});
  }

  // Soft delete
  file.isDeleted = true;
  file.deletedAt = new Date();
  await file.save();

  // Remove from task attachments
  await Task.findByIdAndUpdate(file.task, { $pull: { attachments: file._id } });

  res.status(200).json({ success: true, data: {} });
});

module.exports = { uploadFile, getFiles, downloadFile, deleteFile };
