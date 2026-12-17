const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Label } = require('../models/Label.model');
const { Task } = require('../models/Task.model');
const { Bug } = require('../models/Bug.model');

const getLabels = asyncHandler(async (req, res) => {
  const { orgId } = req.params;
  const labels = await Label.find({ organization: orgId, isArchived: false }).sort({ name: 1 });
  res.status(200).json({ success: true, data: labels });
});

const createLabel = asyncHandler(async (req, res) => {
  const { orgId } = req.params;
  const { name, color, description } = req.body;
  const trimmedName = name.trim();

  const existing = await Label.findOne({
    organization: orgId,
    name: { $regex: new RegExp(`^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
  });
  if (existing) {
    throw new AppError(`A label named "${trimmedName}" already exists in this organization.`, 409);
  }

  const label = await Label.create({
    name: trimmedName,
    color: color || '#3b82f6',
    description: description?.trim() || '',
    organization: orgId,
    createdBy: req.user.id,
  });

  res.status(201).json({ success: true, data: label });
});

const updateLabel = asyncHandler(async (req, res) => {
  const { orgId, labelId } = req.params;
  const label = await Label.findOne({ _id: labelId, organization: orgId, isArchived: false });
  if (!label) throw new AppError('Label not found', 404);

  if (req.body.name !== undefined) {
    const trimmedName = req.body.name.trim();
    const dup = await Label.findOne({
      _id: { $ne: labelId },
      organization: orgId,
      name: { $regex: new RegExp(`^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
    if (dup) {
      throw new AppError(`A label named "${trimmedName}" already exists in this organization.`, 409);
    }
    label.name = trimmedName;
  }
  if (req.body.color !== undefined) label.color = req.body.color;
  if (req.body.description !== undefined) label.description = req.body.description.trim();

  await label.save();
  res.status(200).json({ success: true, data: label });
});

const deleteLabel = asyncHandler(async (req, res) => {
  const { orgId, labelId } = req.params;
  const label = await Label.findOneAndDelete({ _id: labelId, organization: orgId });
  if (!label) throw new AppError('Label not found', 404);

  // Clean up obsolete label references on tasks and bugs without deleting tasks
  await Promise.all([
    Task.updateMany({ labels: label._id }, { $pull: { labels: label._id } }),
    Bug.updateMany({ labels: label._id }, { $pull: { labels: label._id } }),
  ]);

  res.status(200).json({ success: true, data: {} });
});

module.exports = { getLabels, createLabel, updateLabel, deleteLabel };
