const { Project } = require('../models/Project.model');
const { Task } = require('../models/Task.model');
const { Organization } = require('../models/Organization.model');
const { OrganizationMember } = require('../models/OrganizationMember.model');
const { verifyAccessToken } = require('../utils/tokenUtils');

/**
 * Resolve the user's active role in an organization using the authoritative
 * OrganizationMember collection first, falling back to Organization.members[].
 */
const getOrgMemberRole = async (orgId, userId) => {
  if (!orgId || !userId) return null;
  const org = await Organization.findById(orgId).select('members isActive');
  if (!org || !org.isActive) return null;

  const memberDoc = await OrganizationMember.findOne({
    organization: orgId,
    user: userId,
  }).select('role status');
  if (memberDoc) {
    return memberDoc.status === 'active' ? memberDoc.role : null;
  }

  const embedded = org.members.find((m) => m.user.toString() === userId.toString());
  return embedded ? embedded.role : null;
};

const canAccessProjectRoom = async (project, userId) => {
  if (!project || project.isArchived) return false;
  const role = await getOrgMemberRole(project.organization, userId);
  if (!role) return false;
  if (['owner', 'manager'].includes(role)) return true;
  return project.members.some((m) => m.toString() === userId.toString());
};

const registerSocketHandlers = (io) => {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication error'));
    try {
      const decoded = verifyAccessToken(token);
      if (!decoded?.id) return next(new Error('Authentication error'));
      socket.userId = decoded.id;
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.id} for user ${socket.userId}`);

    socket.join(`user:${socket.userId}`);

    // Org room — only if caller is an active member
    if (socket.handshake.auth?.orgId) {
      getOrgMemberRole(socket.handshake.auth.orgId, socket.userId)
        .then((role) => {
          if (role) socket.join(`org:${socket.handshake.auth.orgId}`);
        })
        .catch(() => {});
    }

    socket.on('join_workspace', async (workspaceId) => {
      try {
        if (await getOrgMemberRole(workspaceId, socket.userId)) {
          socket.join(`workspace:${workspaceId}`);
        }
      } catch (_) {}
    });

    socket.on('leave_workspace', (workspaceId) => {
      socket.leave(`workspace:${workspaceId}`);
    });

    socket.on('join_project', async (projectId) => {
      try {
        const project = await Project.findById(projectId).select('organization members isArchived');
        if (await canAccessProjectRoom(project, socket.userId)) {
          socket.join(`project:${projectId}`);
        }
      } catch (_) {}
    });

    socket.on('leave_project', (projectId) => {
      socket.leave(`project:${projectId}`);
    });

    socket.on('join:task', async (taskId) => {
      try {
        const task = await Task.findById(taskId).select('project isArchived');
        if (!task || task.isArchived) return;
        const project = await Project.findById(task.project).select('organization members isArchived');
        if (await canAccessProjectRoom(project, socket.userId)) {
          socket.join(`task:${taskId}`);
        }
      } catch (_) {}
    });

    socket.on('leave:task', (taskId) => {
      socket.leave(`task:${taskId}`);
    });

    socket.on('disconnect', (reason) => {
      console.log(`🔌 Socket disconnected: ${socket.id} (${reason})`);
    });
  });
};

module.exports = registerSocketHandlers;
