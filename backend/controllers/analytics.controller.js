const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { Task } = require('../models/Task.model');
const { Bug } = require('../models/Bug.model');
const { Project } = require('../models/Project.model');
const { Sprint } = require('../models/Sprint.model');
const User = require('../models/User.model');

const getOrgAnalytics = asyncHandler(async (req, res) => {
  const { orgId } = req.query;
  if (!orgId) throw new AppError('orgId is required', 400);

  const isManagerOrOwner = ['owner', 'manager'].includes(req.userOrgRole);
  
  let projectFilter = { organization: orgId };
  if (!isManagerOrOwner) {
    projectFilter.members = req.user.id;
  }
  const projects = await Project.find(projectFilter);
  const projectIds = projects.map(p => p._id);

  // ── Project-level summary counts ──────────────────────────
  const totalProjects = projects.length;
  const activeProjects = projects.filter(p => !p.isArchived && p.status !== 'completed').length;
  const completedProjects = projects.filter(p => p.status === 'completed' || p.isArchived).length;

  // ── Tasks by status ───────────────────────────────────────
  const tasks = await Task.find({ project: { $in: projectIds }, isArchived: false });
  const tasksByStatus = { backlog: 0, todo: 0, 'in-progress': 0, 'code-review': 0, testing: 0, completed: 0 };
  tasks.forEach(t => { if (tasksByStatus[t.status] !== undefined) tasksByStatus[t.status]++; });
  const totalTasks = tasks.length;
  const completedTasks = tasksByStatus.completed;
  const overdueTasks = tasks.filter(t => t.deadline && t.deadline < new Date() && t.status !== 'completed').length;

  // ── Bugs by status ────────────────────────────────────────
  const bugs = await Bug.find({ project: { $in: projectIds } });
  const bugsByStatus = { open: 0, 'in-progress': 0, fixed: 0, verified: 0, closed: 0 };
  bugs.forEach(b => { if (bugsByStatus[b.status] !== undefined) bugsByStatus[b.status]++; });
  const totalBugs = bugs.length;
  const resolvedBugs = bugsByStatus.closed + bugsByStatus.verified;

  // ── Sprint statistics ─────────────────────────────────────
  const sprints = await Sprint.find({ project: { $in: projectIds } });
  const activeSprints = sprints.filter(s => s.status === 'active').length;
  const totalSprints = sprints.length;

  // ── Project progress ──────────────────────────────────────
  const projectProgress = await Promise.all(projects.map(async p => {
    const total = await Task.countDocuments({ project: p._id, isArchived: false });
    const comp = await Task.countDocuments({ project: p._id, status: 'completed', isArchived: false });
    return { projectId: p._id, name: p.name, progress: p.progress, totalTasks: total, completedTasks: comp };
  }));

  // ── Team performance (with user names) ────────────────────
  const completedTasksData = await Task.aggregate([
    { $match: { project: { $in: projectIds }, status: 'completed', isArchived: false, assignedTo: { $exists: true, $ne: null } } },
    { $group: {
      _id: '$assignedTo',
      completedTasks: { $sum: 1 },
      totalDuration: { $sum: { $subtract: [{ $ifNull: ['$completedAt', '$createdAt'] }, '$createdAt'] } }
    }}
  ]);

  const openBugsData = await Bug.aggregate([
    { $match: { project: { $in: projectIds }, status: { $ne: 'closed' }, assignedTo: { $exists: true, $ne: null } } },
    { $group: { _id: '$assignedTo', openBugs: { $sum: 1 } } }
  ]);

  // Merge completed-task and open-bug stats into a single map
  const teamMap = {};
  completedTasksData.forEach(d => {
    const avgDays = d.completedTasks > 0
      ? d.totalDuration / (1000 * 60 * 60 * 24 * d.completedTasks)
      : 0;
    teamMap[String(d._id)] = { completedTasks: d.completedTasks, avgCompletionDays: avgDays, openBugs: 0 };
  });
  openBugsData.forEach(d => {
    const key = String(d._id);
    if (!teamMap[key]) teamMap[key] = { completedTasks: 0, avgCompletionDays: 0, openBugs: 0 };
    teamMap[key].openBugs = d.openBugs;
  });

  // Resolve user names for each team member
  const userIds = Object.keys(teamMap);
  const users = userIds.length > 0
    ? await User.find({ _id: { $in: userIds } }).select('name avatar initials')
    : [];
  const userNameMap = {};
  users.forEach(u => { userNameMap[String(u._id)] = { name: u.name, avatar: u.avatar, initials: u.initials }; });

  const teamPerformance = userIds.map(userId => {
    const stats = teamMap[userId];
    const userInfo = userNameMap[userId] || {};
    const denominator = (stats.completedTasks + stats.openBugs) || 1;
    const productivity = (stats.completedTasks / denominator) * 100;
    return {
      userId,
      name: userInfo.name || 'Unknown',
      avatar: userInfo.avatar || '',
      initials: userInfo.initials || '',
      ...stats,
      productivity: Math.min(Math.round(productivity), 100),
    };
  });

  res.status(200).json({
    success: true,
    data: {
      // Summary counts
      totalProjects,
      activeProjects,
      completedProjects,
      totalTasks,
      completedTasks,
      overdueTasks,
      totalBugs,
      resolvedBugs,
      activeSprints,
      totalSprints,
      // Detailed breakdowns
      tasksByStatus,
      bugsByStatus,
      projectProgress,
      teamPerformance,
    },
  });
});

module.exports = { getOrgAnalytics };
