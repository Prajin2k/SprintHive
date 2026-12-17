const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Sprint, SPRINT_STATUSES } = require('../models/Sprint.model');
const { Task } = require('../models/Task.model');
const { Project } = require('../models/Project.model');
const { Activity } = require('../models/Activity.model');
const { createAndEmitNotification } = require('../services/notification.service');

const SPRINT_WRITABLE_FIELDS = ['name', 'goal', 'status', 'startDate', 'endDate', 'capacity'];

const pickSprintFields = (body) => {
  const data = {};
  for (const key of SPRINT_WRITABLE_FIELDS) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  return data;
};

const attachSprintCounts = async (sprint) => {
  const [totalTasks, completedTasks] = await Promise.all([
    Task.countDocuments({ sprint: sprint._id, isArchived: false }),
    Task.countDocuments({ sprint: sprint._id, status: 'completed', isArchived: false }),
  ]);
  return { ...sprint.toJSON(), totalTasks, completedTasks };
};

const createSprint = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const fields = pickSprintFields(req.body);

  if (fields.startDate && fields.endDate && new Date(fields.endDate) <= new Date(fields.startDate)) {
    throw new AppError('Sprint end date must be after start date', 400);
  }

  if (fields.status === 'active') {
    const activeSprint = await Sprint.findOne({ project: projectId, status: 'active' });
    if (activeSprint) throw new AppError('An active sprint already exists for this project', 400);
  }

  const sprint = await Sprint.create({
    ...fields,
    project: projectId,
    tasks: [],
    ...(fields.status === 'active' ? { startedBy: req.user.id } : {}),
  });

  await Activity.create({
    organization: req.organization?._id,
    project: projectId,
    user: req.user.id,
    action: 'sprint.created',
    entity: { type: 'Sprint', id: sprint._id, title: sprint.name },
    description: `Sprint "${sprint.name}" created`,
  }).catch(() => {});

  res.status(201).json({ success: true, data: { ...sprint.toJSON(), totalTasks: 0, completedTasks: 0 } });
});

const getSprints = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const sprints = await Sprint.find({ project: projectId }).sort({ startDate: 1 });

  const sprintCards = await Promise.all(sprints.map(attachSprintCounts));

  res.status(200).json({ success: true, data: sprintCards });
});

const getSprint = asyncHandler(async (req, res) => {
  const sprint = await Sprint.findOne({
    _id: req.params.sprintId,
    project: req.params.projectId,
  }).populate({
    path: 'tasks',
    match: { isArchived: false },
    populate: { path: 'assignedTo', select: 'name avatar initials' },
  });
  if (!sprint) throw new AppError('Sprint not found', 404);
  const counts = await attachSprintCounts(sprint);
  res.status(200).json({ success: true, data: counts });
});

const VALID_SPRINT_TRANSITIONS = {
  planned: ['active'],
  active: ['completed'],
  completed: [],
};

const updateSprint = asyncHandler(async (req, res) => {
  const { projectId, sprintId } = req.params;
  const { unfinishedAction = 'backlog', targetSprintId } = req.body;
  const fields = pickSprintFields(req.body);
  const io = req.app.get('io');

  const sprint = await Sprint.findOne({ _id: sprintId, project: projectId });
  if (!sprint) throw new AppError('Sprint not found', 404);

  if (fields.status !== undefined) {
    if (!SPRINT_STATUSES.includes(fields.status)) {
      throw new AppError(`Invalid sprint status: ${fields.status}`, 400);
    }
    if (fields.status !== sprint.status) {
      const allowedNext = VALID_SPRINT_TRANSITIONS[sprint.status] || [];
      if (!allowedNext.includes(fields.status)) {
        throw new AppError(`Invalid sprint transition from ${sprint.status} to ${fields.status}`, 400);
      }
    }
  }

  if (fields.status === 'active' && sprint.status !== 'active') {
    const activeSprint = await Sprint.findOne({
      project: projectId,
      status: 'active',
      _id: { $ne: sprintId },
    });
    if (activeSprint) throw new AppError('Another active sprint already exists for this project', 400);
  }

  const nextStart = fields.startDate ? new Date(fields.startDate) : sprint.startDate;
  const nextEnd = fields.endDate ? new Date(fields.endDate) : sprint.endDate;
  if (nextEnd <= nextStart) {
    throw new AppError('Sprint end date must be after start date', 400);
  }

  const previousStatus = sprint.status;
  Object.assign(sprint, fields);

  if (sprint.status === 'active' && previousStatus !== 'active') {
    sprint.startedBy = req.user.id;
  }

  let movedUnfinishedCount = 0;
  if (sprint.status === 'completed' && previousStatus !== 'completed') {
    sprint.completedAt = new Date();
    sprint.completedBy = req.user.id;

    // Handle unfinished tasks explicitly: either return to backlog or move to a planned sprint
    const unfinishedTasks = await Task.find({
      sprint: sprintId,
      project: projectId,
      isArchived: false,
      status: { $ne: 'completed' },
    }).select('_id');
    const unfinishedIds = unfinishedTasks.map((t) => t._id);
    movedUnfinishedCount = unfinishedIds.length;

    if (unfinishedIds.length > 0) {
      if (unfinishedAction === 'move' && targetSprintId) {
        if (String(targetSprintId) === String(sprintId)) {
          throw new AppError('Target sprint must be different from the completed sprint', 400);
        }
        const targetSprint = await Sprint.findOne({
          _id: targetSprintId,
          project: projectId,
          status: 'planned',
        });
        if (!targetSprint) {
          throw new AppError('Target sprint not found or is not in planned status', 400);
        }
        await Task.updateMany({ _id: { $in: unfinishedIds } }, { sprint: targetSprintId });
        await Sprint.findByIdAndUpdate(targetSprintId, { $addToSet: { tasks: { $each: unfinishedIds } } });
        await Sprint.findByIdAndUpdate(sprintId, { $pull: { tasks: { $in: unfinishedIds } } });
        sprint.tasks = sprint.tasks.filter((id) => !unfinishedIds.some((u) => String(u) === String(id)));
      } else {
        await Task.updateMany({ _id: { $in: unfinishedIds } }, { sprint: null });
        sprint.tasks = sprint.tasks.filter((id) => !unfinishedIds.some((u) => String(u) === String(id)));
      }
    }
  }

  await sprint.save();

  if (sprint.status !== previousStatus) {
    const action = sprint.status === 'active' ? 'sprint.started' : 'sprint.completed';
    Activity.create({
      organization: req.organization?._id,
      project: projectId,
      user: req.user.id,
      action,
      entity: { type: 'Sprint', id: sprint._id, title: sprint.name },
      description: `Sprint "${sprint.name}" ${sprint.status}`,
    }).catch(() => {});

    // Notify project members of sprint start/completion
    try {
      const proj = await Project.findById(projectId).select('members name');
      const notifType = sprint.status === 'active' ? 'sprint_started' : 'sprint_completed';
      for (const memberId of proj?.members || []) {
        if (String(memberId) === String(req.user.id)) continue;
        await createAndEmitNotification(io, {
          recipient: memberId,
          actor: req.user.id,
          type: notifType,
          message: `Sprint "${sprint.name}" was ${sprint.status} in ${proj.name}`,
          link: `/app/projects/${projectId}`,
          meta: { project: projectId, sprint: sprint._id, organization: req.organization?._id },
        });
      }
    } catch (_) {}
  }

  const withCounts = await attachSprintCounts(sprint);
  res.status(200).json({ success: true, data: { ...withCounts, movedUnfinishedCount } });
});

const deleteSprint = asyncHandler(async (req, res) => {
  const existing = await Sprint.findOne({
    _id: req.params.sprintId,
    project: req.params.projectId,
  });
  if (!existing) throw new AppError('Sprint not found', 404);

  if (existing.status === 'active') {
    throw new AppError('Cannot delete an active sprint. Complete it first.', 400);
  }

  await Sprint.deleteOne({ _id: existing._id });
  await Task.updateMany({ sprint: existing._id }, { sprint: null });

  Activity.create({
    organization: req.organization?._id,
    project: req.params.projectId,
    user: req.user.id,
    action: 'sprint.deleted',
    entity: { type: 'Sprint', id: existing._id, title: existing.name },
    description: `Sprint "${existing.name}" deleted`,
  }).catch(() => {});

  res.status(200).json({ success: true, data: {} });
});

const addTaskToSprint = asyncHandler(async (req, res) => {
  const { sprintId, projectId } = req.params;
  const { taskId } = req.body;

  const sprint = await Sprint.findOne({ _id: sprintId, project: projectId });
  if (!sprint) throw new AppError('Sprint not found', 404);

  const task = await Task.findOne({ _id: taskId, project: projectId, isArchived: false });
  if (!task) throw new AppError('Task not found', 404);

  const previousSprint = task.sprint;
  task.sprint = sprintId;
  await task.save();

  // Sync Sprint.tasks cache both ways
  if (previousSprint && String(previousSprint) !== String(sprintId)) {
    await Sprint.findByIdAndUpdate(previousSprint, { $pull: { tasks: taskId } });
  }
  await Sprint.findByIdAndUpdate(sprintId, { $addToSet: { tasks: taskId } });

  res.status(200).json({ success: true, data: task });
});

const removeTaskFromSprint = asyncHandler(async (req, res) => {
  const { sprintId, projectId, taskId } = req.params;

  const task = await Task.findOneAndUpdate(
    { _id: taskId, project: projectId, sprint: sprintId },
    { sprint: null },
    { new: true }
  );
  if (!task) throw new AppError('Task not found in this sprint', 404);

  await Sprint.findByIdAndUpdate(sprintId, { $pull: { tasks: taskId } });

  res.status(200).json({ success: true, data: task });
});

module.exports = {
  createSprint,
  getSprints,
  getSprint,
  updateSprint,
  deleteSprint,
  addTaskToSprint,
  removeTaskFromSprint,
};
