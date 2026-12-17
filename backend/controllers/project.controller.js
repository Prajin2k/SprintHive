const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Project } = require('../models/Project.model');
const { Task } = require('../models/Task.model');
const { Bug } = require('../models/Bug.model');
const { Activity } = require('../models/Activity.model');
const { Organization } = require('../models/Organization.model');
const { OrganizationMember } = require('../models/OrganizationMember.model');
const { createAndEmitNotification } = require('../services/notification.service');

const validateProjectDates = (startDate, deadline) => {
  if (startDate && deadline && new Date(deadline) < new Date(startDate)) {
    throw new AppError('Project deadline cannot be earlier than start date', 400);
  }
};

const createProject = asyncHandler(async (req, res) => {
  const { name, description, organizationId, deadline, startDate, priority, coverColor, tags } = req.body;
  if (!organizationId) throw new AppError('organizationId is required', 400);
  validateProjectDates(startDate, deadline);

  // Membership already verified by requireOrgRole; keep creator as manager + member
  const project = await Project.create({
    name,
    description,
    organization: organizationId,
    deadline: deadline || undefined,
    startDate: startDate || undefined,
    priority,
    coverColor,
    tags,
    manager: req.user.id,
    members: [req.user.id],
  });

  await Activity.create({
    organization: organizationId,
    project: project._id,
    user: req.user.id,
    action: 'project.created',
    entity: { type: 'Project', id: project._id, title: name },
    description: `Project ${name} created`,
  });

  res.status(201).json({ success: true, data: project });
});

const getProjects = asyncHandler(async (req, res) => {
  const { orgId, archived } = req.query;
  if (!orgId) throw new AppError('orgId query is required', 400);

  // req.userOrgRole set by requireOrgRole — align with requireProjectRole({ mustBeProjectMember: true })
  const filter = {
    organization: orgId,
    isArchived: archived === 'true',
  };
  if (!['owner', 'manager'].includes(req.userOrgRole)) {
    filter.members = req.user.id;
  }

  const projects = await Project.find(filter)
    .populate('manager', 'name avatar initials')
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, data: projects });
});

const getProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.projectId)
    .populate('members', 'name email avatar initials')
    .populate('manager', 'name email avatar initials');

  if (!project) throw new AppError('Project not found', 404);

  const projectData = project.toJSON();
  projectData.userOrgRole = req.userOrgRole;

  res.status(200).json({ success: true, data: projectData });
});

const updateProject = asyncHandler(async (req, res) => {
  const allowed = [
    'name', 'description', 'deadline', 'startDate', 'priority',
    'coverColor', 'tags', 'status',
  ];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      updates[key] = req.body[key] === '' && ['deadline', 'startDate'].includes(key) ? null : req.body[key];
    }
  }

  const existing = await Project.findById(req.params.projectId);
  if (!existing) throw new AppError('Project not found', 404);

  const nextStart = updates.startDate !== undefined ? updates.startDate : existing.startDate;
  const nextDeadline = updates.deadline !== undefined ? updates.deadline : existing.deadline;
  validateProjectDates(nextStart, nextDeadline);

  if (updates.status === 'archived') {
    updates.isArchived = true;
    updates.archivedAt = new Date();
  }

  const project = await Project.findByIdAndUpdate(req.params.projectId, updates, {
    new: true,
    runValidators: true,
  })
    .populate('members', 'name email avatar initials')
    .populate('manager', 'name email avatar initials');

  await Activity.create({
    organization: existing.organization,
    project: project._id,
    user: req.user.id,
    action: updates.isArchived ? 'project.archived' : 'project.updated',
    entity: { type: 'Project', id: project._id, title: project.name },
    description: updates.isArchived
      ? `Project "${project.name}" archived`
      : `Project "${project.name}" updated`,
  }).catch(() => {});

  const projectData = project.toJSON();
  projectData.userOrgRole = req.userOrgRole;
  res.status(200).json({ success: true, data: projectData });
});

const archiveProject = asyncHandler(async (req, res) => {
  const project = await Project.findByIdAndUpdate(
    req.params.projectId,
    { isArchived: true, archivedAt: new Date(), status: 'archived' },
    { new: true }
  )
    .populate('members', 'name email avatar initials')
    .populate('manager', 'name email avatar initials');

  if (!project) throw new AppError('Project not found', 404);

  await Activity.create({
    organization: project.organization,
    project: project._id,
    user: req.user.id,
    action: 'project.archived',
    entity: { type: 'Project', id: project._id, title: project.name },
    description: `Project "${project.name}" archived`,
  }).catch(() => {});

  const projectData = project.toJSON();
  projectData.userOrgRole = req.userOrgRole;
  res.status(200).json({ success: true, data: projectData });
});

const restoreProject = asyncHandler(async (req, res) => {
  const existing = await Project.findById(req.params.projectId);
  if (!existing) throw new AppError('Project not found', 404);

  const nextStatus = existing.status === 'archived' ? 'active' : existing.status;
  const project = await Project.findByIdAndUpdate(
    req.params.projectId,
    { isArchived: false, archivedAt: null, status: nextStatus },
    { new: true }
  )
    .populate('members', 'name email avatar initials')
    .populate('manager', 'name email avatar initials');

  await Activity.create({
    organization: project.organization,
    project: project._id,
    user: req.user.id,
    action: 'project.updated',
    entity: { type: 'Project', id: project._id, title: project.name },
    description: `Project "${project.name}" restored from archive`,
  }).catch(() => {});

  const projectData = project.toJSON();
  projectData.userOrgRole = req.userOrgRole;
  res.status(200).json({ success: true, data: projectData });
});

const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findByIdAndUpdate(
    req.params.projectId,
    { isArchived: true, archivedAt: new Date(), status: 'archived' },
    { new: true }
  );
  if (!project) throw new AppError('Project not found', 404);

  await Activity.create({
    organization: project.organization,
    project: project._id,
    user: req.user.id,
    action: 'project.archived',
    entity: { type: 'Project', id: project._id, title: project.name },
    description: `Project "${project.name}" archived`,
  }).catch(() => {});

  res.status(200).json({ success: true, data: {} });
});

const addMember = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  if (!userId) throw new AppError('userId is required', 400);

  // Only active org members can be added to a project
  const memberDoc = await OrganizationMember.findOne({
    organization: req.project.organization,
    user: userId,
  }).select('status');

  if (memberDoc) {
    if (memberDoc.status !== 'active') {
      throw new AppError('User must be an active member of the organization first.', 400);
    }
  } else {
    const org = await Organization.findById(req.project.organization).select('members');
    const isOrgMember = org?.members.some((m) => m.user.toString() === userId.toString());
    if (!isOrgMember) {
      throw new AppError('User must be a member of the organization first.', 400);
    }
  }

  const alreadyMember = req.project.members.some((m) => m.toString() === userId.toString());
  if (alreadyMember) {
    throw new AppError('User is already a member of this project.', 409);
  }

  const project = await Project.findByIdAndUpdate(
    req.params.projectId,
    { $addToSet: { members: userId } },
    { new: true }
  )
    .populate('members', 'name email avatar initials')
    .populate('manager', 'name email avatar initials');

  const io = req.app.get('io');
  if (String(userId) !== String(req.user.id)) {
    await createAndEmitNotification(io, {
      recipient: userId,
      actor: req.user.id,
      type: 'member_joined',
      message: `You were added to project "${project.name}"`,
      link: `/app/projects/${project._id}`,
      meta: { project: project._id, organization: project.organization },
    });
  }

  await Activity.create({
    organization: project.organization,
    project: project._id,
    user: req.user.id,
    action: 'member.joined',
    entity: { type: 'Member', id: userId },
    description: `Added member to project "${project.name}"`,
  }).catch(() => {});

  const projectData = project.toJSON();
  projectData.userOrgRole = req.userOrgRole;
  res.status(200).json({ success: true, data: projectData });
});

const removeMember = asyncHandler(async (req, res) => {
  const { projectId, userId } = req.params;
  const reassignTo = req.body?.reassignTo || req.query?.reassignTo;
  const unassign = req.body?.unassign === true || req.query?.unassign === 'true';

  const existing = await Project.findById(projectId).select('members manager organization name');
  if (!existing) throw new AppError('Project not found', 404);

  if (existing.manager && existing.manager.toString() === userId.toString()) {
    throw new AppError('The project manager cannot be removed from the project.', 400);
  }

  if (!existing.members.some((m) => m.toString() === userId.toString())) {
    throw new AppError('User is not a member of this project.', 404);
  }

  const [openTasks, openBugs] = await Promise.all([
    Task.countDocuments({
      project: projectId,
      assignedTo: userId,
      isArchived: false,
      status: { $ne: 'completed' },
    }),
    Bug.countDocuments({
      project: projectId,
      assignedTo: userId,
      status: { $nin: ['verified', 'closed'] },
    }),
  ]);

  if (openTasks > 0 || openBugs > 0) {
    if (reassignTo) {
      if (String(reassignTo) === String(userId)) {
        throw new AppError('Cannot reassign work to the member being removed.', 400);
      }
      const isTargetMember = existing.members.some((m) => m.toString() === String(reassignTo));
      if (!isTargetMember) {
        throw new AppError('Reassignment target must be an active member of this project.', 400);
      }
      await Promise.all([
        Task.updateMany(
          { project: projectId, assignedTo: userId, isArchived: false, status: { $ne: 'completed' } },
          { assignedTo: reassignTo }
        ),
        Bug.updateMany(
          { project: projectId, assignedTo: userId, status: { $nin: ['verified', 'closed'] } },
          { assignedTo: reassignTo }
        ),
      ]);
    } else if (unassign) {
      await Promise.all([
        Task.updateMany(
          { project: projectId, assignedTo: userId, isArchived: false, status: { $ne: 'completed' } },
          { assignedTo: null }
        ),
        Bug.updateMany(
          { project: projectId, assignedTo: userId, status: { $nin: ['verified', 'closed'] } },
          { assignedTo: null }
        ),
      ]);
    } else {
      throw new AppError(
        `Member has ${openTasks} open task(s) and ${openBugs} open bug(s). Reassign or unassign them before removing.`,
        409,
        'ACTIVE_ASSIGNMENTS'
      );
    }
  }

  const project = await Project.findByIdAndUpdate(
    projectId,
    { $pull: { members: userId } },
    { new: true }
  )
    .populate('members', 'name email avatar initials')
    .populate('manager', 'name email avatar initials');

  // Evict removed member's sockets from project & task rooms
  const io = req.app.get('io');
  if (io) {
    try {
      const projectTasks = await Task.find({ project: projectId }).select('_id');
      const rooms = [`project:${projectId}`, ...projectTasks.map((t) => `task:${t._id}`)];
      io.in(`user:${userId}`).socketsLeave(rooms);
    } catch (_) {}
  }

  if (String(userId) !== String(req.user.id)) {
    await createAndEmitNotification(io, {
      recipient: userId,
      actor: req.user.id,
      type: 'member_removed',
      message: `You were removed from project "${existing.name}"`,
      link: '/app/projects',
      meta: { project: projectId, organization: existing.organization },
    });
  }

  await Activity.create({
    organization: existing.organization,
    project: projectId,
    user: req.user.id,
    action: 'member.removed',
    entity: { type: 'Member', id: userId },
    description: `Removed member from project "${existing.name}"`,
  }).catch(() => {});

  const projectData = project.toJSON();
  projectData.userOrgRole = req.userOrgRole;
  res.status(200).json({ success: true, data: projectData });
});

const PDFDocument = require('pdfkit');

const sanitizeReportFilename = (name) => {
  const cleaned = String(name || 'Project')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return `Project_${cleaned || 'Project'}_Report.pdf`;
};

const getProjectReport = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.projectId).populate('manager', 'name email');
  if (!project) throw new AppError('Project not found', 404);

  const totalTasks = await Task.countDocuments({ project: project._id, isArchived: false });
  const completedTasks = await Task.countDocuments({
    project: project._id,
    status: 'completed',
    isArchived: false,
  });

  if (req.query.format === 'pdf' || req.headers.accept?.includes('application/pdf')) {
    const safeFilename = sanitizeReportFilename(project.name);
    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    doc.pipe(res);

    doc.fontSize(22).fillColor('#1e293b').text(`Sprint Hive — Project Report`, { align: 'center' });
    doc.moveDown();
    doc.fontSize(16).fillColor('#0f172a').text(`Project: ${project.name}`);
    doc.fontSize(12).fillColor('#475569').text(`Status: ${project.status} | Priority: ${project.priority}`);
    if (project.manager?.name) {
      doc.text(`Manager: ${project.manager.name} (${project.manager.email})`);
    }
    doc.moveDown();
    doc.text(`Description: ${project.description || 'N/A'}`);
    doc.moveDown();

    doc.fontSize(14).fillColor('#0f172a').text('Summary Statistics');
    doc.fontSize(12).fillColor('#334155');
    doc.text(`- Total Tasks: ${totalTasks}`);
    doc.text(`- Completed Tasks: ${completedTasks}`);
    doc.text(`- Overall Progress: ${project.progress || 0}%`);
    doc.moveDown();
    doc.fontSize(10).fillColor('#94a3b8').text(`Generated on ${new Date().toLocaleString()}`, { align: 'right' });

    doc.end();
    return;
  }

  res.status(200).json({
    success: true,
    data: { totalTasks, completedTasks, progress: project.progress },
  });
});

module.exports = {
  createProject,
  getProjects,
  getProject,
  updateProject,
  archiveProject,
  restoreProject,
  deleteProject,
  addMember,
  removeMember,
  getProjectReport,
};
