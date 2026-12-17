const mongoose = require('mongoose');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Task } = require('../models/Task.model');
const { Sprint } = require('../models/Sprint.model');
const { Project } = require('../models/Project.model');
const { Label } = require('../models/Label.model');
const { Activity } = require('../models/Activity.model');
const { Notification } = require('../models/Notification.model');
const { recalculateProgress } = require('../services/progress.service');
const { createAndEmitNotification } = require('../services/notification.service');
const { getNextSequence } = require('../utils/counters');

const TASK_WRITABLE_FIELDS = [
  'title', 'description', 'status', 'priority', 'assignedTo', 'sprint',
  'labels', 'deadline', 'estimatedTime', 'actualTime', 'position', 'parentTask', 'reporter',
];

const pickTaskFields = (body) => {
  const data = {};
  for (const key of TASK_WRITABLE_FIELDS) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  return data;
};

/** Keep Sprint.tasks cache in sync with Task.sprint (authoritative). */
const syncSprintTaskMembership = async (taskId, previousSprintId, nextSprintId) => {
  const prev = previousSprintId ? String(previousSprintId) : null;
  const next = nextSprintId ? String(nextSprintId) : null;
  if (prev === next) return;

  if (prev) {
    await Sprint.findByIdAndUpdate(prev, { $pull: { tasks: taskId } });
  }
  if (next) {
    await Sprint.findByIdAndUpdate(next, { $addToSet: { tasks: taskId } });
  }
};

const createTask = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const io = req.app.get('io');

  const taskNumber = await getNextSequence(`task:${projectId}`);
  const fields = pickTaskFields(req.body);

  // ── Validate assignee is a project member ─────────────────────
  if (fields.assignedTo) {
    const project = await Project.findById(projectId).select('members');
    if (!project) throw new AppError('Project not found', 404);
    const isMember = project.members.some(
      (m) => m.toString() === fields.assignedTo.toString()
    );
    if (!isMember) {
      throw new AppError('Assignee must be a member of this project', 400);
    }
  }

  // ── Validate sprint belongs to this project ───────────────────
  if (fields.sprint) {
    const sprint = await Sprint.findOne({ _id: fields.sprint, project: projectId });
    if (!sprint) {
      throw new AppError('Invalid sprint for this project', 400);
    }
  }

  // ── Validate labels belong to this organization ───────────────
  if (Array.isArray(fields.labels) && fields.labels.length > 0) {
    const uniqueIds = [...new Set(fields.labels.map(String))];
    const validCount = await Label.countDocuments({
      _id: { $in: uniqueIds },
      organization: req.organization?._id,
      isArchived: false,
    });
    if (validCount !== uniqueIds.length) {
      throw new AppError('One or more labels do not belong to this organization', 400);
    }
    fields.labels = uniqueIds;
  }

  const task = await Task.create({
    ...fields,
    project: projectId,
    taskNumber,
    createdBy: req.user.id,
  });

  if (task.sprint) {
    await syncSprintTaskMembership(task._id, null, task.sprint);
  }

  Activity.create({
    organization: req.organization?._id,
    project: projectId,
    user: req.user.id,
    action: 'task.created',
    entity: { type: 'Task', id: task._id, title: task.title },
    description: `Task created: ${task.title}`,
  }).catch(() => {});

  if (task.assignedTo && String(task.assignedTo) !== String(req.user.id)) {
    await createAndEmitNotification(io, {
      recipient: task.assignedTo,
      actor: req.user.id,
      type: 'task_assigned',
      message: `You were assigned to "${task.title}" in project ${req.project?.name || 'a project'}`,
      link: `/app/projects/${projectId}`,
      meta: { project: projectId, task: task._id, organization: req.organization?._id },
    });
  }

  if (task.status !== 'backlog') await recalculateProgress(projectId);

  const populatedTask = await Task.findById(task._id)
    .populate('assignedTo', 'name email avatar initials')
    .populate('labels')
    .populate('createdBy', 'name');

  res.status(201).json({ success: true, data: populatedTask });
});

const getTasks = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const { status, sprint, assignee, priority, label } = req.query;

  const filter = { project: projectId, isArchived: false };
  if (status) filter.status = status;
  if (sprint) filter.sprint = sprint === 'null' ? null : sprint;
  if (assignee) filter.assignedTo = assignee;
  if (priority) filter.priority = priority;
  if (label && mongoose.Types.ObjectId.isValid(label)) filter.labels = label;

  const tasks = await Task.find(filter)
    .populate('assignedTo', 'name email avatar initials')
    .populate('labels')
    .populate('createdBy', 'name')
    .sort({ status: 1, position: 1 });

  res.status(200).json({ success: true, data: tasks });
});

const getTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.taskId, project: req.params.projectId })
    .populate('assignedTo')
    .populate('createdBy')
    .populate('labels')
    .populate('sprint');

  if (!task) throw new AppError('Task not found', 404);
  const populatedTask = await Task.findById(task._id)
    .populate('assignedTo', 'name email avatar initials')
    .populate('labels')
    .populate('createdBy', 'name');

  res.status(200).json({ success: true, data: populatedTask });
});

const updateTask = asyncHandler(async (req, res) => {
  const { projectId, taskId } = req.params;
  const io = req.app.get('io');

  const task = await Task.findOne({ _id: taskId, project: projectId });
  if (!task) throw new AppError('Task not found', 404);

  const isDeveloper = req.userOrgRole === 'developer';
  if (isDeveloper && task.assignedTo && String(task.assignedTo) !== String(req.user.id)) {
    throw new AppError('Developers can only update their own assigned tasks', 403);
  }

  // ── Validate assignee is a project member ─────────────────────
  if (req.body.assignedTo !== undefined && req.body.assignedTo !== null && req.body.assignedTo !== '') {
    const project = await Project.findById(projectId).select('members');
    if (project) {
      const isMember = project.members.some(
        (m) => m.toString() === req.body.assignedTo.toString()
      );
      if (!isMember) {
        throw new AppError('Assignee must be a member of this project', 400);
      }
    }
  }

  // ── Validate sprint belongs to this project ───────────────────
  if (req.body.sprint !== undefined && req.body.sprint !== null && req.body.sprint !== '') {
    const sprint = await Sprint.findOne({ _id: req.body.sprint, project: projectId });
    if (!sprint) {
      throw new AppError('Invalid sprint for this project', 400);
    }
  }

  // ── Validate labels belong to this organization ───────────────
  if (Array.isArray(req.body.labels) && req.body.labels.length > 0) {
    const uniqueIds = [...new Set(req.body.labels.map(String))];
    const validCount = await Label.countDocuments({
      _id: { $in: uniqueIds },
      organization: req.organization?._id,
      isArchived: false,
    });
    if (validCount !== uniqueIds.length) {
      throw new AppError('One or more labels do not belong to this organization', 400);
    }
  }

  const originalStatus = task.status;
  const originalAssignee = task.assignedTo;
  const previousSprint = task.sprint;

  if (isDeveloper) {
    if (req.body.status) task.status = req.body.status;
    if (req.body.actualTime !== undefined) task.actualTime = req.body.actualTime;
    if (req.body.position !== undefined) task.position = req.body.position;
  } else {
    const fields = pickTaskFields(req.body);
    // Convert empty-string sprint to null (backlog)
    if (fields.sprint === '') fields.sprint = null;
    // Convert empty-string deadline to null
    if (fields.deadline === '') fields.deadline = null;
    Object.assign(task, fields);
  }

  if (task.status === 'completed' && originalStatus !== 'completed') {
    task.completedAt = new Date();
  } else if (task.status !== 'completed') {
    task.completedAt = null;
  }

  await task.save();

  await syncSprintTaskMembership(task._id, previousSprint, task.sprint);

  if (task.status !== originalStatus) {
    Activity.create({
      organization: req.organization?._id,
      project: projectId,
      user: req.user.id,
      action: 'task.status_changed',
      entity: { type: 'Task', id: task._id, title: task.title },
      description: `Task "${task.title}" moved to ${task.status}`,
    }).catch(() => {});
    if (io) io.to(`task:${task._id}`).emit('task:updated', task);
  }

  if (task.assignedTo && String(task.assignedTo) !== String(originalAssignee)) {
    // Avoid duplicate notifications for same task+recipient
    const existingNotif = await Notification.findOne({
      recipient: task.assignedTo,
      type: 'task_assigned',
      'meta.task': task._id,
      isRead: false,
    });
    if (!existingNotif) {
      await createAndEmitNotification(io, {
        recipient: task.assignedTo,
        actor: req.user.id,
        type: 'task_assigned',
        message: `You were assigned to "${task.title}" in project ${req.project?.name || 'a project'}`,
        link: `/app/projects/${projectId}`,
        meta: { project: projectId, task: task._id, organization: req.organization?._id },
      });
    }
  }

  if (
    originalStatus === 'completed' ||
    task.status === 'completed' ||
    originalStatus === 'backlog' ||
    task.status === 'backlog'
  ) {
    await recalculateProgress(projectId);
  }

  const populatedTask = await Task.findById(task._id)
    .populate('assignedTo', 'name email avatar initials')
    .populate('labels')
    .populate('createdBy', 'name');

  res.status(200).json({ success: true, data: populatedTask });
});

const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findOneAndUpdate(
    { _id: req.params.taskId, project: req.params.projectId },
    { isArchived: true },
    { new: true }
  );
  if (!task) throw new AppError('Task not found', 404);

  if (task.sprint) {
    await Sprint.findByIdAndUpdate(task.sprint, { $pull: { tasks: task._id } });
  }

  await recalculateProgress(req.params.projectId);
  res.status(200).json({ success: true, data: {} });
});

const bulkUpdateStatus = asyncHandler(async (req, res) => {
  const { taskIds, status } = req.body;
  const { projectId } = req.params;

  if (!taskIds || !Array.isArray(taskIds) || !status) {
    throw new AppError('Invalid payload', 400);
  }

  const filter = { _id: { $in: taskIds }, project: projectId, isArchived: false };

  // Developers/testers may only bulk-update their own assigned tasks
  if (['developer', 'tester'].includes(req.userOrgRole)) {
    filter.assignedTo = req.user.id;
  }

  await Task.updateMany(filter, { status });
  await recalculateProgress(projectId);

  res.status(200).json({ success: true, data: {} });
});

/**
 * GET /api/my-tasks?orgId=<orgId>
 * Returns tasks assigned to the authenticated user across all projects
 * in the specified organization. Supports filtering and pagination.
 *
 * RBAC: All org roles allowed — every member can view their own tasks.
 * Security: Always uses req.user.id — never accepts a client-provided userId.
 */
const getMyTasks = asyncHandler(async (req, res) => {
  const { orgId } = req.query;
  if (!orgId) throw new AppError('orgId is required', 400);

  // Org membership already verified by requireOrgRole middleware.
  // Find active projects in this org that the user belongs to.
  const projects = await Project.find({
    organization: orgId,
    members: req.user.id,
    isArchived: false,
  }).select('_id name');

  if (projects.length === 0) {
    return res.status(200).json({
      success: true,
      data: [],
      summary: { total: 0, dueToday: 0, overdue: 0, completed: 0 },
      pagination: { page: 1, pages: 1, total: 0, limit: 50 },
    });
  }

  const projectIds = projects.map((p) => p._id);

  // Base filter — always scoped to user's assigned projects + assigned to this user
  const baseUserFilter = {
    project: { $in: projectIds },
    assignedTo: new mongoose.Types.ObjectId(req.user.id),
    isArchived: false,
  };
  const filter = { ...baseUserFilter };

  // ── Optional filters ────────────────────────────────────────────
  const { status, priority, sprint, overdue, page: rawPage, limit: rawLimit, dayStart, dayEnd } = req.query;
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (sprint) filter.sprint = sprint === 'null' ? null : sprint;
  if (overdue === 'true') {
    filter.deadline = { $lt: new Date() };
    filter.status = { $ne: 'completed' };
  }

  // Resolve timezone-aware day bounds (fallback to UTC day)
  const now = new Date();
  let startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
  let endOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  if (dayStart && dayEnd) {
    const parsedStart = new Date(dayStart);
    const parsedEnd = new Date(dayEnd);
    const maxSkewMs = 48 * 60 * 60 * 1000;
    if (
      !Number.isNaN(parsedStart.getTime()) &&
      !Number.isNaN(parsedEnd.getTime()) &&
      parsedEnd >= parsedStart &&
      parsedEnd - parsedStart <= 25 * 60 * 60 * 1000 &&
      Math.abs(now - parsedStart) <= maxSkewMs
    ) {
      startOfDay = parsedStart;
      endOfDay = parsedEnd;
    }
  }

  // ── Pagination ──────────────────────────────────────────────────
  const limit = Math.min(parseInt(rawLimit, 10) || 50, 100);
  const page = Math.max(parseInt(rawPage, 10) || 1, 1);
  const skip = (page - 1) * limit;

  const [tasks, total, summaryAgg] = await Promise.all([
    Task.find(filter)
      .populate('project', 'name')
      .populate('sprint', 'name status')
      .populate('assignedTo', 'name avatar initials')
      .populate('createdBy', 'name')
      .sort({ deadline: 1, priority: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Task.countDocuments(filter),
    Task.aggregate([
      { $match: baseUserFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          overdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$status', 'completed'] },
                    { $ne: ['$deadline', null] },
                    { $lt: ['$deadline', now] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          dueToday: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$deadline', null] },
                    { $gte: ['$deadline', startOfDay] },
                    { $lte: ['$deadline', endOfDay] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0]
    ? {
        total: summaryAgg[0].total,
        dueToday: summaryAgg[0].dueToday,
        overdue: summaryAgg[0].overdue,
        completed: summaryAgg[0].completed,
      }
    : { total: 0, dueToday: 0, overdue: 0, completed: 0 };

  res.status(200).json({
    success: true,
    data: tasks,
    summary,
    pagination: { page, pages: Math.ceil(total / limit) || 1, total, limit },
  });
});

module.exports = { createTask, getTasks, getTask, updateTask, deleteTask, bulkUpdateStatus, getMyTasks };
