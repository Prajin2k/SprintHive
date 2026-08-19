import React, { useEffect, useState } from 'react';
import useAuth from '../../hooks/useAuth';
import { useProject } from '../../hooks/useProject';
import { useOrg, canManageSprintsForProject } from '../../hooks/useOrg';
import { sprintService } from '../../services/sprintService';
import SprintCard from './SprintCard';
import SprintCreateModal from './SprintCreateModal';
import toast from 'react-hot-toast';

const SprintList = ({ projectId }) => {
  const [sprints, setSprints] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const { user } = useAuth();
  const { activeProject } = useProject();
  const { userOrgRole, getFriendlyPermissionMessage } = useOrg();
  const canManage = canManageSprintsForProject(userOrgRole, user?._id, activeProject);

  useEffect(() => {
    const fetchSprints = async () => {
      setFetchError(null);
      try {
        const res = await sprintService.fetchSprints(projectId);
        setSprints(res.data?.data || []);
      } catch (err) {
        setFetchError(getFriendlyPermissionMessage(err, 'Failed to load sprints.'));
        setSprints([]);
      }
    };
    fetchSprints();
  }, [projectId, getFriendlyPermissionMessage]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this sprint? Tasks will be moved to backlog.')) return;
    try {
      await sprintService.deleteSprint(projectId, id);
      setSprints(sprints.filter(s => s._id !== id));
      toast.success('Sprint deleted');
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to delete sprint.'));
    }
  };

  const handleStatusChange = async (sprint, newStatus) => {
    try {
      const res = await sprintService.updateSprint(projectId, sprint._id, { status: newStatus });
      const updated = res.data?.data;
      if (updated) {
        setSprints(sprints.map(s => s._id === updated._id ? updated : s));
      }
      toast.success(`Sprint ${newStatus}`);
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to update sprint.'));
    }
  };

  const handleEditSave = async (data) => {
    if (!editingSprint) return;
    try {
      const res = await sprintService.updateSprint(projectId, editingSprint._id, data);
      const updated = res.data?.data;
      if (updated) {
        setSprints(sprints.map(s => s._id === updated._id ? updated : s));
      }
      setEditingSprint(null);
      toast.success('Sprint updated');
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to update sprint.'));
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-surface-100">Sprints</h2>
        {canManage && (
          <button onClick={() => setIsModalOpen(true)} className="btn-primary btn-sm">
            Create Sprint
          </button>
        )}
      </div>

      {fetchError ? (
        <div className="text-center py-12 border border-dashed border-surface-700 rounded-xl">
          <p className="text-surface-400">{fetchError}</p>
        </div>
      ) : sprints.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-surface-700 rounded-xl">
          <p className="text-surface-400">
            {canManage
              ? 'No sprints yet. Create your first sprint to organize tasks.'
              : 'No sprints yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sprints.map(sprint => (
            <SprintCard
              key={sprint._id}
              sprint={sprint}
              canManage={canManage}
              onDelete={() => handleDelete(sprint._id)}
              onEdit={() => setEditingSprint(sprint)}
              onStatusChange={canManage ? (status) => handleStatusChange(sprint, status) : undefined}
            />
          ))}
        </div>
      )}

      <SprintCreateModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        projectId={projectId}
        onCreated={(newSprint) => setSprints([...sprints, newSprint])}
      />

      {/* Inline Sprint Edit Modal */}
      {editingSprint && (
        <SprintEditModal
          sprint={editingSprint}
          onClose={() => setEditingSprint(null)}
          onSave={handleEditSave}
        />
      )}
    </div>
  );
};

// ── Sprint Edit Modal (inline component) ────────────────────────
const SprintEditModal = ({ sprint, onClose, onSave }) => {
  const [name, setName] = useState(sprint.name);
  const [goal, setGoal] = useState(sprint.goal || '');
  const [startDate, setStartDate] = useState(
    sprint.startDate ? new Date(sprint.startDate).toISOString().split('T')[0] : ''
  );
  const [endDate, setEndDate] = useState(
    sprint.endDate ? new Date(sprint.endDate).toISOString().split('T')[0] : ''
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSaving(true);
    try {
      await onSave({ name: name.trim(), goal, startDate, endDate });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-surface-900 border border-surface-700 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-surface-700 flex justify-between items-center">
          <h2 className="text-xl font-bold text-surface-50">Edit Sprint</h2>
          <button onClick={onClose} className="text-surface-400 hover:text-white">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="label">Sprint Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input w-full" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Start Date *</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input w-full" />
            </div>
            <div>
              <label className="label">End Date *</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input w-full" />
            </div>
          </div>
          <div>
            <label className="label">Sprint Goal</label>
            <textarea value={goal} onChange={(e) => setGoal(e.target.value)} className="input min-h-[80px] w-full" />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-surface-700">
            <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={isSaving} className="btn-primary">
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SprintList;
