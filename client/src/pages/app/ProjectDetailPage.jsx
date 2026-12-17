import { Suspense, lazy, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  FileDown,
  Calendar as CalendarIcon,
  Pencil,
  Archive,
  RotateCcw,
  UserPlus,
  Trash2,
} from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { useProject } from '../../hooks/useProject';
import { useTask } from '../../hooks/useTask';
import { useOrg, canManageSprintsForProject } from '../../hooks/useOrg';
import {
  updateProject,
  archiveProject,
  restoreProject,
  addProjectMember,
  removeProjectMember,
} from '../../store/slices/projectSlice';
import { fetchOrgDetails } from '../../store/slices/orgSlice';
import RoleBadge from '../../components/common/RoleBadge';
import BrandLoader from '../../components/common/BrandLoader';
import api from '../../services/api';

const KanbanBoard = lazy(() => import('../../components/kanban/KanbanBoard'));
const SprintList = lazy(() => import('../../components/sprints/SprintList'));
const BugTracker = lazy(() => import('../../components/bugs/BugTracker'));
const LabelManager = lazy(() => import('../../components/labels/LabelManager'));

const ProjectDetailPage = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useAuth();
  const { activeProject, loadProject, isLoading } = useProject();
  const { loadTasks } = useTask();
  const { activeOrg, userOrgRole } = useOrg();

  const canManageProject = canManageSprintsForProject(userOrgRole, user?._id, activeProject);
  const canManageMembers = ['owner', 'manager'].includes(userOrgRole);

  const [activeTab, setActiveTab] = useState('board');
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    status: 'planning',
    priority: 'medium',
    startDate: '',
    deadline: '',
    tags: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [memberSearch, setMemberSearch] = useState('');
  const [selectedNewMemberId, setSelectedNewMemberId] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Explicit reassignment prompt state when removing a member with active work
  const [reassignPrompt, setReassignPrompt] = useState(null); // { userId, userName, message, reassignTo }

  useEffect(() => {
    if (projectId) {
      loadProject(projectId);
      loadTasks(projectId);
    }
  }, [projectId, loadProject, loadTasks]);

  useEffect(() => {
    if (canManageMembers && activeOrg?._id && !activeOrg.members?.[0]?.user?.name) {
      dispatch(fetchOrgDetails(activeOrg._id));
    }
  }, [canManageMembers, activeOrg, dispatch]);

  useEffect(() => {
    if (activeProject) {
      setEditForm({
        name: activeProject.name || '',
        description: activeProject.description || '',
        status: activeProject.status || 'planning',
        priority: activeProject.priority || 'medium',
        startDate: activeProject.startDate ? activeProject.startDate.slice(0, 10) : '',
        deadline: activeProject.deadline ? activeProject.deadline.slice(0, 10) : '',
        tags: Array.isArray(activeProject.tags) ? activeProject.tags.join(', ') : '',
      });
    }
  }, [activeProject]);

  if (isLoading || !activeProject) {
    return (
      <div className="p-6 md:p-8">
        <div className="skeleton h-20 w-full mb-6" />
        <div className="skeleton h-[600px] w-full" />
      </div>
    );
  }

  const { name, status, progress, deadline, startDate, description, tags, isArchived, members = [], manager } = activeProject;

  const handleDownloadReport = async () => {
    try {
      const res = await api.get(`/projects/${projectId}/report?format=pdf`, {
        responseType: 'blob',
        headers: { Accept: 'application/pdf' },
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      const safeName = String(name || 'Project').replace(/[^a-zA-Z0-9._-]+/g, '_');
      link.setAttribute('download', `Project_${safeName}_Report.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Report download error:', err);
      toast.error('Failed to download report');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim() || editForm.name.trim().length < 2) {
      return toast.error('Project name must be at least 2 characters');
    }
    if (editForm.startDate && editForm.deadline && new Date(editForm.deadline) < new Date(editForm.startDate)) {
      return toast.error('Deadline cannot be earlier than start date');
    }

    setSavingEdit(true);
    const payload = {
      name: editForm.name.trim(),
      description: editForm.description,
      status: editForm.status,
      priority: editForm.priority,
      startDate: editForm.startDate || null,
      deadline: editForm.deadline || null,
      tags: editForm.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
    };
    const res = await dispatch(updateProject({ projectId, data: payload }));
    setSavingEdit(false);

    if (updateProject.fulfilled.match(res)) {
      toast.success('Project updated');
      setIsEditing(false);
    } else {
      toast.error(res.payload?.message || 'Failed to update project');
    }
  };

  const handleArchive = async () => {
    if (!window.confirm(`Archive project "${name}"? It will become read-only until restored.`)) return;
    const res = await dispatch(archiveProject(projectId));
    if (archiveProject.fulfilled.match(res)) {
      toast.success('Project archived');
      navigate('/app/projects');
    } else {
      toast.error(res.payload?.message || 'Failed to archive project');
    }
  };

  const handleRestore = async () => {
    const res = await dispatch(restoreProject(projectId));
    if (restoreProject.fulfilled.match(res)) {
      toast.success('Project restored');
    } else {
      toast.error(res.payload?.message || 'Failed to restore project');
    }
  };

  // Eligible org members not already on the project
  const projectMemberIds = new Set(members.map((m) => String(m._id || m)));
  const orgMembers = activeOrg?.members || [];
  const orgRoleMap = new Map(
    orgMembers.map((m) => [String(m.user?._id || m.user), m.role])
  );

  const eligibleMembers = orgMembers.filter((m) => {
    const uid = String(m.user?._id || m.user);
    if (projectMemberIds.has(uid)) return false;
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.user?.name?.toLowerCase().includes(q) ||
      m.user?.email?.toLowerCase().includes(q)
    );
  });

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedNewMemberId) return;
    setAddingMember(true);
    const res = await dispatch(addProjectMember({ projectId, userId: selectedNewMemberId }));
    setAddingMember(false);
    if (addProjectMember.fulfilled.match(res)) {
      toast.success('Member added to project');
      setSelectedNewMemberId('');
      setMemberSearch('');
    } else {
      toast.error(res.payload?.message || 'Failed to add member');
    }
  };

  const handleRemoveMember = async (memberId, memberName, options = {}) => {
    const res = await dispatch(removeProjectMember({ projectId, userId: memberId, options }));
    if (removeProjectMember.fulfilled.match(res)) {
      toast.success(`${memberName || 'Member'} removed from project`);
      setReassignPrompt(null);
    } else if (res.payload?.errorCode === 'ACTIVE_ASSIGNMENTS') {
      setReassignPrompt({
        userId: memberId,
        userName: memberName,
        message: res.payload.message,
        reassignTo: '',
      });
    } else {
      toast.error(res.payload?.message || 'Failed to remove member');
    }
  };

  return (
    <div className="flex flex-col h-full bg-surface-900">
      {isArchived && (
        <div className="px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between text-xs text-amber-200">
          <span>This project is archived and currently read-only.</span>
          {canManageProject && (
            <button onClick={handleRestore} className="btn-secondary btn-sm flex items-center gap-1.5">
              <RotateCcw size={13} /> Restore Project
            </button>
          )}
        </div>
      )}

      <div className="px-6 py-4 border-b border-surface-600 bg-surface-800/80 backdrop-blur-md shrink-0">
        <div className="flex justify-between items-start mb-4 flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3 tracking-tight">
              {name}
              <span className="badge badge-primary text-xs capitalize">{status}</span>
            </h1>
            {deadline && (
              <p className="text-sm text-surface-400 mt-1 flex items-center gap-1.5">
                <CalendarIcon size={14} className="text-surface-400" />
                Deadline: {format(new Date(deadline), 'MMM d, yyyy')}
              </p>
            )}
          </div>
          <div className="flex items-center gap-4">
            <div className="w-36">
              <div className="flex justify-between text-xs text-surface-300 mb-1 font-medium">
                <span>Progress</span>
                <span className="text-white font-bold">{progress || 0}%</span>
              </div>
              <div className="w-full bg-surface-700 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-brand-500 h-full rounded-full transition-all duration-300"
                  style={{ width: `${progress || 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-6 border-b border-surface-600 overflow-x-auto">
          {['overview', 'board', 'sprints', 'bugs', 'labels'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-2.5 px-1 text-sm font-semibold capitalize transition-colors relative ${
                activeTab === tab ? 'text-brand-400' : 'text-surface-400 hover:text-surface-200'
              }`}
            >
              {tab}
              {activeTab === tab && (
                <div className="absolute bottom-[-1px] left-0 right-0 h-0.5 bg-brand-500 rounded-full" />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-hidden relative">
        {activeTab === 'overview' && (
          <div className="p-6 md:p-8 overflow-y-auto h-full max-w-4xl space-y-6">
            <div className="flex justify-between items-center flex-wrap gap-3">
              <h2 className="text-xl font-bold text-white">Project Overview</h2>
              <div className="flex items-center gap-2 flex-wrap">
                {canManageProject && !isArchived && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(!isEditing)}
                    className="btn-secondary btn-sm flex items-center gap-1.5"
                  >
                    <Pencil size={14} /> {isEditing ? 'Cancel Edit' : 'Edit Details'}
                  </button>
                )}
                {canManageProject && !isArchived && (
                  <button
                    type="button"
                    onClick={handleArchive}
                    className="btn-ghost btn-sm text-amber-300 hover:text-amber-200 flex items-center gap-1.5"
                  >
                    <Archive size={14} /> Archive
                  </button>
                )}
                {canManageProject && (
                  <button onClick={handleDownloadReport} className="btn-secondary btn-sm flex items-center gap-2">
                    <FileDown size={15} /> Download PDF Report
                  </button>
                )}
              </div>
            </div>

            {isEditing && !isArchived ? (
              <form onSubmit={handleSaveEdit} className="card space-y-4">
                <h3 className="text-base font-bold text-white">Edit Project Details</h3>
                <div>
                  <label className="label">Project Name</label>
                  <input
                    type="text"
                    className="input"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="label">Description</label>
                  <textarea
                    className="input min-h-[100px]"
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Status</label>
                    <select
                      className="input"
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    >
                      <option value="planning">Planning</option>
                      <option value="active">Active</option>
                      <option value="on-hold">On Hold</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Priority</label>
                    <select
                      className="input"
                      value={editForm.priority}
                      onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Start Date</label>
                    <input
                      type="date"
                      className="input"
                      value={editForm.startDate}
                      onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Deadline</label>
                    <input
                      type="date"
                      className="input"
                      value={editForm.deadline}
                      onChange={(e) => setEditForm({ ...editForm, deadline: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label">Tags (comma-separated)</label>
                  <input
                    type="text"
                    className="input"
                    value={editForm.tags}
                    onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                    placeholder="react, api, q4"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setIsEditing(false)} className="btn-ghost btn-sm">
                    Cancel
                  </button>
                  <button type="submit" disabled={savingEdit} className="btn-primary btn-sm">
                    {savingEdit ? 'Saving...' : 'Save Project'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="card">
                  <h3 className="text-xs font-semibold text-surface-400 uppercase tracking-wider mb-2">Description</h3>
                  <p className="text-surface-200 leading-relaxed whitespace-pre-wrap">{description || 'No description provided.'}</p>
                  {startDate && (
                    <p className="text-xs text-surface-400 mt-4">
                      Start Date: {format(new Date(startDate), 'MMM d, yyyy')}
                    </p>
                  )}
                </div>

                {tags?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-surface-400 uppercase tracking-wider mb-2">Tags</h3>
                    <div className="flex flex-wrap gap-2">
                      {tags.map(tag => (
                        <span key={tag} className="badge badge-primary">{tag}</span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── Project Members Section ───────────────────────────── */}
            <div className="card">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <h3 className="text-base font-bold text-white">
                  Project Members ({members.length})
                </h3>
              </div>

              {canManageMembers && !isArchived && (
                <form onSubmit={handleAddMember} className="mb-5 p-3 rounded-xl bg-surface-800/70 border border-surface-600/60 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="search"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Filter org members..."
                      className="input py-1.5 px-3 text-sm"
                    />
                    <select
                      value={selectedNewMemberId}
                      onChange={(e) => setSelectedNewMemberId(e.target.value)}
                      className="input py-1.5 px-3 text-sm sm:col-span-2"
                    >
                      <option value="">
                        {eligibleMembers.length === 0
                          ? 'No eligible org members to add'
                          : 'Select organization member to add...'}
                      </option>
                      {eligibleMembers.map((m) => {
                        const uid = m.user?._id || m.user;
                        return (
                          <option key={uid} value={uid}>
                            {m.user?.name || m.user?.email} ({m.role})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!selectedNewMemberId || addingMember}
                      className="btn-primary btn-sm flex items-center gap-1.5"
                    >
                      <UserPlus size={14} />
                      {addingMember ? 'Adding...' : 'Add Member'}
                    </button>
                  </div>
                </form>
              )}

              {reassignPrompt && (
                <div className="mb-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                  <p className="text-xs text-amber-200">{reassignPrompt.message}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="input py-1.5 px-3 text-xs max-w-xs"
                      value={reassignPrompt.reassignTo}
                      onChange={(e) => setReassignPrompt({ ...reassignPrompt, reassignTo: e.target.value })}
                    >
                      <option value="">Select member to reassign work to...</option>
                      {members
                        .filter((m) => String(m._id || m) !== String(reassignPrompt.userId))
                        .map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!reassignPrompt.reassignTo}
                      onClick={() =>
                        handleRemoveMember(reassignPrompt.userId, reassignPrompt.userName, {
                          reassignTo: reassignPrompt.reassignTo,
                        })
                      }
                      className="btn-primary btn-sm"
                    >
                      Reassign &amp; Remove
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleRemoveMember(reassignPrompt.userId, reassignPrompt.userName, { unassign: true })
                      }
                      className="btn-danger btn-sm"
                    >
                      Unassign &amp; Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setReassignPrompt(null)}
                      className="btn-ghost btn-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {members.length === 0 ? (
                <p className="text-sm text-surface-400">No members assigned to this project.</p>
              ) : (
                <div className="divide-y divide-surface-600/50">
                  {members.map((member) => {
                    const mId = member._id || member;
                    const isProjectManager = manager && String(manager._id || manager) === String(mId);
                    const orgRole = orgRoleMap.get(String(mId));
                    return (
                      <div key={mId} className="flex items-center justify-between py-3 gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-brand-500/20 border border-brand-500/30 flex items-center justify-center text-xs font-bold text-brand-300 overflow-hidden shrink-0">
                            {member.avatar ? (
                              <img src={member.avatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                              member.initials || member.name?.[0] || '?'
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {member.name || 'Unknown'}
                              {isProjectManager && (
                                <span className="ml-2 text-[10px] text-brand-300 bg-brand-500/15 px-1.5 py-0.5 rounded">
                                  Manager
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-surface-400 truncate">{member.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {orgRole && <RoleBadge role={orgRole} />}
                          {canManageMembers && !isArchived && !isProjectManager && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(mId, member.name)}
                              className="text-surface-400 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                              title="Remove from project"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <Suspense
          fallback={
            <div className="py-12 flex justify-center">
              <BrandLoader label="Loading workspace view…" size="sm" />
            </div>
          }
        >
          {activeTab === 'board' && (
            <KanbanBoard projectId={projectId} />
          )}

          {activeTab === 'sprints' && (
            <SprintList projectId={projectId} />
          )}

          {activeTab === 'bugs' && (
            <BugTracker projectId={projectId} />
          )}

          {activeTab === 'labels' && (
            <div className="p-6 md:p-8 overflow-y-auto h-full max-w-4xl">
              <LabelManager />
            </div>
          )}
        </Suspense>
      </div>
    </div>
  );
};

export default ProjectDetailPage;
