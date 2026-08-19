import { useSelector } from 'react-redux';
import {
  selectMyOrgs,
  selectActiveOrg,
  selectUserOrgRole,
  selectOrgLoading,
  selectOrgMembersLoading,
  selectPendingInvites,
  selectHasOrgs,
  selectHasFetchedOnce,
} from '../store/slices/orgSlice';

/**
 * Hook: useOrg
 * The foundation for every org-scoped page going forward.
 * Returns the active org, the current user's role in it, and all orgs.
 *
 * Usage:
 *   const { activeOrg, userOrgRole, isOwner, isManagerOrAbove } = useOrg();
 *
 * Role helpers avoid string comparisons scattered across components.
 */
export const ROLE_LABELS = {
  owner: 'Owner',
  manager: 'Manager',
  teamlead: 'Team Lead',
  developer: 'Developer',
  tester: 'Tester',
};

export const ROLE_BADGE_STYLES = {
  owner: 'border-purple-500/30 bg-purple-500/15 text-purple-200',
  manager: 'border-blue-500/30 bg-blue-500/15 text-blue-200',
  teamlead: 'border-indigo-500/30 bg-indigo-500/15 text-indigo-200',
  developer: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200',
  tester: 'border-amber-500/30 bg-amber-500/15 text-amber-200',
};

export const ROLE_HIERARCHY = ['tester', 'developer', 'teamlead', 'manager', 'owner'];

export const ROLE_PERMISSION_DEFINITIONS = {
  owner: {
    label: 'Owner',
    allowed: [
      'Create Projects',
      'Edit Projects',
      'Delete Projects',
      'Invite Members',
      'Manage Members',
      'Create Sprints',
      'Manage Sprints',
      'Create Tasks',
      'Assign Tasks',
      'Manage Tasks',
      'Report Bugs',
      'Verify Bugs',
      'Manage Organization',
    ],
    restricted: [],
  },
  manager: {
    label: 'Manager',
    allowed: [
      'Create Projects',
      'Edit Projects',
      'Invite Members',
      'Manage Members',
      'Create Sprints',
      'Manage Sprints',
      'Create Tasks',
      'Assign Tasks',
      'Manage Tasks',
      'Report Bugs',
      'Verify Bugs',
    ],
    restricted: ['Delete Projects', 'Delete Organization'],
  },
  teamlead: {
    label: 'Team Lead',
    allowed: [
      'Create Projects',
      'Edit Projects',
      'Create Sprints',
      'Manage Sprints',
      'Create Tasks',
      'Assign Tasks',
      'Manage Tasks',
      'Report Bugs',
    ],
    restricted: ['Invite Members', 'Manage Members', 'Delete Projects', 'Delete Organization'],
  },
  developer: {
    label: 'Developer',
    allowed: [
      'Update Assigned Tasks',
      'Report Bugs',
      'View Projects',
      'View Tasks',
    ],
    restricted: [
      'Create Projects',
      'Delete Projects',
      'Invite Members',
      'Manage Members',
      'Create Sprints',
      'Delete Organization',
      'Assign Tasks',
    ],
  },
  tester: {
    label: 'Tester',
    allowed: [
      'Verify Bugs',
      'Report Bugs',
      'View Projects',
      'View Tasks',
    ],
    restricted: [
      'Create Projects',
      'Delete Projects',
      'Invite Members',
      'Manage Members',
      'Create Sprints',
      'Delete Organization',
      'Create Tasks',
      'Assign Tasks',
    ],
  },
};

export const getRolePermissionSummary = (role) => {
  const normalized = String(role || '').toLowerCase();
  const base = ROLE_PERMISSION_DEFINITIONS[normalized] || {
    label: ROLE_LABELS[normalized] || 'Unknown',
    allowed: [],
    restricted: ['No permissions available for this role'],
  };
  return {
    label: base.label,
    allowed: base.allowed || [],
    restricted: base.restricted || [],
  };
};

export const isProjectMember = (userId, project) => {
  if (!userId || !project?.members?.length) return false;
  return project.members.some((m) => (m._id || m).toString() === userId.toString());
};

/** owner/manager bypass membership; teamlead must be a project member. */
export const hasProjectLeadAccess = (userOrgRole, userId, project) => {
  if (!['owner', 'manager', 'teamlead'].includes(userOrgRole)) return false;
  if (['owner', 'manager'].includes(userOrgRole)) return true;
  return isProjectMember(userId, project);
};

/** Mirrors backend sprint + report RBAC. */
export const canManageSprintsForProject = hasProjectLeadAccess;

/** Mirrors backend bug report RBAC. */
export const canReportBugForProject = (userOrgRole, userId, project) => {
  if (!['owner', 'manager', 'teamlead', 'developer', 'tester'].includes(userOrgRole)) return false;
  if (['owner', 'manager'].includes(userOrgRole)) return true;
  return isProjectMember(userId, project);
};

/** Mirrors backend task update RBAC (status drag on kanban). */
export const canUpdateTaskForProject = (userOrgRole, userId, project, task) => {
  if (userOrgRole === 'tester') return false;
  if (!['owner', 'manager', 'teamlead', 'developer'].includes(userOrgRole)) return false;
  if (['owner', 'manager'].includes(userOrgRole)) return true;
  if (userOrgRole === 'teamlead') return isProjectMember(userId, project);
  if (!isProjectMember(userId, project)) return false;
  const assigneeId = task?.assignedTo?._id || task?.assignedTo;
  if (!assigneeId) return true;
  return assigneeId.toString() === userId.toString();
};

export const getFriendlyPermissionMessage = (error, fallback = 'You do not have permission to do this.') => {
  const message = error?.response?.data?.message || error?.message || error || fallback;
  if (typeof message !== 'string') return fallback;

  const normalized = message.toLowerCase();
  if (normalized.includes('required role') || normalized.includes('access denied')) {
   return 'You do not have permission to perform this action for your current role.';
  }
  if (normalized.includes('not a member of this project')) {
   return 'You must be a member of this project to do that.';
  }
  if (normalized.includes('owner')) {
   return 'Only the organization Owner can perform this action.';
  }
  if (normalized.includes('manager')) {
   return 'Only Owners and Managers can perform this action.';
  }
  if (normalized.includes('teamlead')) {
   return 'This action requires Team Lead or higher permissions.';
  }
  if (normalized.includes('developer')) {
   return 'This action is restricted to the role or permission level required by the project.';
  }

  return message;
};

const useOrg = () => {
  const myOrgs = useSelector(selectMyOrgs);
  const activeOrg = useSelector(selectActiveOrg);
  const userOrgRole = useSelector(selectUserOrgRole);
  const isLoading = useSelector(selectOrgLoading);
  const isMembersLoading = useSelector(selectOrgMembersLoading);
  const pendingInvites = useSelector(selectPendingInvites);
  const hasOrgs = useSelector(selectHasOrgs);
  const hasFetchedOnce = useSelector(selectHasFetchedOnce);

  // ── Role helpers (used by every UI permission check) ──────────
  const isOwner = userOrgRole === 'owner';
  const isManagerOrAbove = ['owner', 'manager'].includes(userOrgRole);
  const isTeamLeadOrAbove = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const isDeveloperOrAbove = ['owner', 'manager', 'teamlead', 'developer'].includes(userOrgRole);
  const canManageOrg = isOwner;
  const canManageMembers = isManagerOrAbove;
  const canInviteMembers = isManagerOrAbove;
  const canCreateProject = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canEditProject = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canDeleteProject = isOwner;
  const canManageSprints = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canCreateTask = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canEditTask = ['owner', 'manager', 'teamlead', 'developer'].includes(userOrgRole);
  const canDeleteTask = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canAssignTask = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canReportBug = ['owner', 'manager', 'teamlead', 'developer', 'tester'].includes(userOrgRole);
  const canVerifyBug = ['owner', 'tester'].includes(userOrgRole);

  return {
    myOrgs,
    activeOrg,
    userOrgRole,
    isLoading,
    isMembersLoading,
    pendingInvites,
    hasOrgs,
    hasFetchedOnce,
    // Role helpers
    isOwner,
    isManagerOrAbove,
    isTeamLeadOrAbove,
    isDeveloperOrAbove,
    canManageOrg,
    canManageMembers,
    canInviteMembers,
    canCreateProject,
    canEditProject,
    canDeleteProject,
    canManageSprints,
    canCreateTask,
    canEditTask,
    canDeleteTask,
    canAssignTask,
    canReportBug,
    canVerifyBug,
    getFriendlyPermissionMessage,
    getRolePermissionSummary,
  };
};

export default useOrg;
export { useOrg };  // named export alias for components using destructured import
