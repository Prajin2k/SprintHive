const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Bug, BUG_STATUSES } = require('../models/Bug.model');
const { Task } = require('../models/Task.model');
const { Activity } = require('../models/Activity.model');
const { Project } = require('../models/Project.model');
const { Notification } = require('../models/Notification.model');
const { OrganizationMember } = require('../models/OrganizationMember.model');
const { getNextSequence } = require('../utils/counters');
const { createAndEmitNotification } = require('../services/notification.service');

const BUG_WRITABLE_FIELDS = [
  'title', 'description', 'status', 'priority',
  'assignedTo', 'task', 'labels', 'stepsToReproduce',
  'expectedBehavior', 'actualBehavior', 'environment',
];

const BUG_DETAIL_FIELDS = [
  'title', 'description', 'priority', 'task', 'labels',
  'stepsToReproduce', 'expectedBehavior', 'actualBehavior', 'environment',
];

const VALID_TRANSITIONS = {
  open: ['in-progress', 'closed'],
  'in-progress': ['fixed', 'open'],
  fixed: ['verified', 'in-progress', 'closed'],
  verified: ['closed', 'in-progress'],
  closed: ['open'],
};

const pickFields = (body, allowed) => {
  const data = {};
  for (const key of allowed) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  return data;
};

const validateBugRelationships = async (projectId, fields) => {
  if (fields.assignedTo !== undefined && fields.assignedTo !== null && fields.assignedTo !== '') {
    const project = await Project.findById(projectId).select('members organization isArchived');
    if (!project || project.isArchived) {
      throw new AppError('Project not found or archived', 404);
    }
    const isProjectMember = project.members.some(
      (m) => m.toString() === fields.assignedTo.toString()
    );
    if (!isProjectMember) {
      throw new AppError('Assignee must be an active member of this project', 400);
    }
    const memberDoc = await OrganizationMember.findOne({
      organization: project.organization,
      user: fields.assignedTo,
    }).select('status');
    if (memberDoc && memberDoc.status !== 'active') {
      throw new AppError('Assignee is not an active member of this organization', 400);
    }
  }

  if (fields.task !== undefined && fields.task !== null && fields.task !== '') {
    const linkedTask = await Task.findOne({
      _id: fields.task,
      project: projectId,
      isArchived: false,
    }).select('_id');
    if (!linkedTask) {
      throw new AppError('Linked task must belong to this project and not be archived', 400);
    }
  }
};

const reportBug = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const io = req.app.get('io');

  const project = await Project.findById(projectId).select('organization name isArchived');
  if (!project || project.isArchived) throw new AppError('Project not found', 404);

  const bugNumber = await getNextSequence(`bug:${projectId}`);
  const fields = pickFields(req.body, BUG_WRITABLE_FIELDS);

  // Only owner or manager can set initial assignee on creation
  if (fields.assignedTo && !['owner', 'manager'].includes(req.userOrgRole)) {
    throw new AppError('Only managers or owners can assign bugs.', 403);
  }
  // Prevent non-owners from creating a bug directly in verified/closed state
  if (fields.status && fields.status !== 'open') {
    throw new AppError('New bugs must start in open status.', 400);
  }

  if (fields.assignedTo === '') fields.assignedTo = null;
  if (fields.task === '') fields.task = null;

  await validateBugRelationships(projectId, fields);

  const bug = await Bug.create({
    ...fields,
    project: projectId,
    reportedBy: req.user.id,
    bugNumber,
  });

  Activity.create({
    organization: project.organization,
    project: projectId,
    user: req.user.id,
    action: 'bug.reported',
    entity: { type: 'Bug', id: bug._id, title: bug.title },
    description: `Bug reported: ${bug.title}`,
  }).catch(() => {});

  // Notify assignee if bug was assigned during creation (and not self-assigned)
  if (bug.assignedTo && String(bug.assignedTo) !== String(req.user.id)) {
    await createAndEmitNotification(io, {
      recipient: bug.assignedTo,
      actor: req.user.id,
      type: 'bug_assigned',
      message: `You were assigned bug "${bug.title}" in project ${project.name || 'a project'}`,
      link: `/app/projects/${projectId}`,
      meta: { project: projectId, bug: bug._id, organization: project.organization },
    });
  }

  const populatedBug = await Bug.findById(bug._id)
    .populate('reportedBy', 'name avatar initials')
    .populate('assignedTo', 'name avatar initials');

  res.status(201).json({ success: true, data: populatedBug });
});

const getBugs = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const { status, priority, assignedTo } = req.query;

  const filter = { project: projectId };
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (assignedTo) filter.assignedTo = assignedTo;

  const bugs = await Bug.find(filter)
    .populate('reportedBy', 'name avatar initials')
    .populate('assignedTo', 'name avatar initials')
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, data: bugs });
});

const getBug = asyncHandler(async (req, res) => {
  const bug = await Bug.findOne({ _id: req.params.bugId, project: req.params.projectId })
    .populate('reportedBy', 'name avatar initials')
    .populate('assignedTo', 'name avatar initials')
    .populate('verifiedBy', 'name avatar initials');

  if (!bug) throw new AppError('Bug not found', 404);
  res.status(200).json({ success: true, data: bug });
});

const updateBug = asyncHandler(async (req, res) => {
  const { projectId, bugId } = req.params;
  const io = req.app.get('io');
  const bug = await Bug.findOne({ _id: bugId, project: projectId });
  if (!bug) throw new AppError('Bug not found', 404);

  const project = await Project.findById(projectId).select('organization name');
  const role = req.userOrgRole;
  const isOwner = role === 'owner';
  const isManager = role === 'manager';
  const isTeamLead = role === 'teamlead';
  const isDeveloper = role === 'developer';
  const isTester = role === 'tester';
  const isReporter = String(bug.reportedBy) === String(req.user.id);
  const isAssignee = bug.assignedTo && String(bug.assignedTo) === String(req.user.id);

  const requestedKeys = Object.keys(req.body);
  if (requestedKeys.length === 0) {
    throw new AppError('No update fields provided.', 400);
  }

  // Reject unknown / protected fields (e.g. reportedBy, project, organization, bugNumber)
  const disallowedKeys = requestedKeys.filter((k) => !BUG_WRITABLE_FIELDS.includes(k));
  if (disallowedKeys.length > 0) {
    throw new AppError(`Cannot modify protected or unknown fields: ${disallowedKeys.join(', ')}`, 403);
  }

  // Validate status value & transition if status is changing
  if (req.body.status !== undefined) {
    if (!BUG_STATUSES.includes(req.body.status)) {
      throw new AppError(`Invalid bug status: ${req.body.status}`, 400);
    }
    if (req.body.status !== bug.status) {
      const allowedNext = VALID_TRANSITIONS[bug.status] || [];
      if (!allowedNext.includes(req.body.status)) {
        throw new AppError(`Invalid status transition from ${bug.status} to ${req.body.status}`, 400);
      }
    }
  }

  // Role-based field & action authorization matrix
  if (req.body.assignedTo !== undefined && !['owner', 'manager'].includes(role)) {
    throw new AppError('Only managers or owners can assign bugs.', 403);
  }
  if (req.body.status === 'verified' && !['tester', 'owner'].includes(role)) {
    throw new AppError('Only testers or owners can verify bugs.', 403);
  }
  if (req.body.status === 'closed' && !isOwner) {
    throw new AppError('Only the owner can close bugs.', 403);
  }

  if (isManager) {
    const managerAllowed = isReporter ? BUG_WRITABLE_FIELDS : ['assignedTo', 'status'];
    if (requestedKeys.some((k) => !managerAllowed.includes(k))) {
      throw new AppError('Managers may only assign bugs, update status, or edit bugs they reported.', 403);
    }
  } else if (isTeamLead) {
    const leadAllowed = isReporter ? [...BUG_DETAIL_FIELDS, 'status'] : ['status'];
    if (requestedKeys.some((k) => !leadAllowed.includes(k))) {
      throw new AppError('Team leads may only update status or edit bugs they reported.', 403);
    }
  } else if (isDeveloper) {
    const devAllowed = [];
    if (isAssignee) devAllowed.push('status');
    if (isReporter) devAllowed.push(...BUG_DETAIL_FIELDS);
    if (devAllowed.length === 0) {
      throw new AppError('Developers can only update bugs assigned to them or reported by them.', 403);
    }
    if (requestedKeys.some((k) => !devAllowed.includes(k))) {
      throw new AppError('Developers are not authorized to modify these bug fields.', 403);
    }
  } else if (isTester) {
    const testerAllowed = [];
    if (req.body.status === 'verified' || (req.body.status === 'in-progress' && bug.status === 'fixed')) {
      testerAllowed.push('status');
    }
    if (isReporter) testerAllowed.push(...BUG_DETAIL_FIELDS);
    if (testerAllowed.length === 0 || requestedKeys.some((k) => !testerAllowed.includes(k))) {
      throw new AppError('Testers can only verify fixes or edit bugs they reported.', 403);
    }
  }

  const fields = pickFields(req.body, BUG_WRITABLE_FIELDS);
  if (fields.assignedTo === '') fields.assignedTo = null;
  if (fields.task === '') fields.task = null;

  await validateBugRelationships(projectId, fields);

  const originalStatus = bug.status;
  const originalAssignee = bug.assignedTo;
  Object.assign(bug, fields);

  if (bug.status !== originalStatus) {
    const now = new Date();
    if (bug.status === 'fixed') bug.fixedAt = now;
    if (bug.status === 'verified') {
      bug.verifiedAt = now;
      bug.verifiedBy = req.user.id;
    }
    if (bug.status === 'closed') bug.closedAt = now;

    Activity.create({
      organization: project?.organization,
      project: projectId,
      user: req.user.id,
      action: 'bug.status_changed',
      entity: { type: 'Bug', id: bug._id, title: bug.title },
      description: `Bug "${bug.title}" moved to ${bug.status}`,
    }).catch(() => {});
  }

  await bug.save();

  // Bug assignment notification — only when assignee changes and not self-assigned
  if (bug.assignedTo && String(bug.assignedTo) !== String(originalAssignee) && String(bug.assignedTo) !== String(req.user.id)) {
    const existingNotif = await Notification.findOne({
      recipient: bug.assignedTo,
      type: 'bug_assigned',
      'meta.bug': bug._id,
      isRead: false,
    });
    if (!existingNotif) {
      await createAndEmitNotification(io, {
        recipient: bug.assignedTo,
        actor: req.user.id,
        type: 'bug_assigned',
        message: `You were assigned bug "${bug.title}" in project ${project?.name || 'a project'}`,
        link: `/app/projects/${projectId}`,
        meta: { project: projectId, bug: bug._id, organization: project?.organization },
      });
    }
  }

  const populatedBug = await Bug.findById(bug._id)
    .populate('reportedBy', 'name avatar initials')
    .populate('assignedTo', 'name avatar initials')
    .populate('verifiedBy', 'name avatar initials');

  res.status(200).json({ success: true, data: populatedBug });
});

const deleteBug = asyncHandler(async (req, res) => {
  const bug = await Bug.findOneAndDelete({
    _id: req.params.bugId,
    project: req.params.projectId,
  });
  if (!bug) throw new AppError('Bug not found', 404);
  res.status(200).json({ success: true, data: {} });
});

module.exports = { reportBug, getBugs, getBug, updateBug, deleteBug };
