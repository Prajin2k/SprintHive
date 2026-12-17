import { useEffect, useState, useCallback } from 'react';
import useAuth from '../../hooks/useAuth';
import { useProject } from '../../hooks/useProject';
import { useTask } from '../../hooks/useTask';
import { useOrg, canManageSprintsForProject } from '../../hooks/useOrg';
import { sprintService } from '../../services/sprintService';
import SprintCard from './SprintCard';
import SprintCreateModal from './SprintCreateModal';
import toast from 'react-hot-toast';

const SprintList = ({ projectId }) => {
  const [sprints, setSprints] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState(null);
  const [completingSprint, setCompletingSprint] = useState(null);
  const [managingSprint, setManagingSprint] = useState(null);
  const [fetchError, setFetchError] = useState(null);
  const { user } = useAuth();
  const { activeProject } = useProject();
  const { tasks, loadTasks } = useTask();
  const { userOrgRole, getFriendlyPermissionMessage } = useOrg();
  const canManage = canManageSprintsForProject(userOrgRole, user?._id, activeProject) && !activeProject?.isArchived;

  const loadSprints = useCallback(async () => {
    setFetchError(null);
    try {
      const res = await sprintService.fetchSprints(projectId);
      setSprints(res.data?.data || []);
    } catch (err) {
      setFetchError(getFriendlyPermissionMessage(err, 'Failed to load sprints.'));
      setSprints([]);
    }
  }, [projectId, getFriendlyPermissionMessage]);

  useEffect(() => {
    loadSprints();
  }, [loadSprints]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this sprint? Tasks will be moved to backlog.')) return;
    try {
      await sprintService.deleteSprint(projectId, id);
      setSprints(sprints.filter(s => s._id !== id));
      loadTasks(projectId);
      toast.success('Sprint deleted');
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to delete sprint.'));
    }
  };

  const handleStatusChange = async (sprint, newStatus) => {
    if (newStatus === 'completed') {
      const unfinishedCount = (sprint.totalTasks ?? 0) - (sprint.completedTasks ?? 0);
      if (unfinishedCount > 0) {
        setCompletingSprint(sprint);
        return;
      }
    }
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

  const handleCompleteConfirm = async ({ unfinishedAction, targetSprintId }) => {
    if (!completingSprint) return;
    try {
      await sprintService.updateSprint(projectId, completingSprint._id, {
        status: 'completed',
        unfinishedAction,
        ...(unfinishedAction === 'move' && targetSprintId ? { targetSprintId } : {}),
      });
      setCompletingSprint(null);
      await Promise.all([loadSprints(), loadTasks(projectId)]);
      toast.success('Sprint completed');
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to complete sprint.'));
    }
  };

  const handleEditSave = async (data) => {
    if (!editingSprint) return;
    if (data.startDate && data.endDate && new Date(data.endDate) <= new Date(data.startDate)) {
      toast.error('End date must be after start date');
      return;
    }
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

  const handleAddTaskToSprint = async (sprintId, taskId) => {
    try {
      await sprintService.addTask(projectId, sprintId, taskId);
      await Promise.all([loadSprints(), loadTasks(projectId)]);
      toast.success('Task added to sprint');
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to add task to sprint.'));
    }
  };

  const handleRemoveTaskFromSprint = async (sprintId, taskId) => {
    try {
      await sprintService.removeTask(projectId, sprintId, taskId);
      await Promise.all([loadSprints(), loadTasks(projectId)]);
      toast.success('Task moved to backlog');
    } catch (err) {
      toast.error(getFriendlyPermissionMessage(err, 'Failed to remove task from sprint.'));
    }
  };

  const plannedSprints = sprints.filter(
    (s) => s.status === 'planned' && (!completingSprint || s._id !== completingSprint._id)
  );

  return (
    <div className="p-6 overflow-y-auto h-full">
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
              onManageTasks={() => setManagingSprint(sprint)}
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

      {editingSprint && (
        <SprintEditModal
          sprint={editingSprint}
          onClose={() => setEditingSprint(null)}
          onSave={handleEditSave}
        />
      )}

      {completingSprint && (
        <CompleteSprintModal
          sprint={completingSprint}
          plannedSprints={plannedSprints}
          onClose={() => setCompletingSprint(null)}
          onConfirm={handleCompleteConfirm}
        />
      )}

      {managingSprint && (
        <ManageSprintTasksModal
          sprint={managingSprint}
          tasks={tasks}
          onClose={() => setManagingSprint(null)}
          onAddTask={(taskId) => handleAddTaskToSprint(managingSprint._id, taskId)}
          onRemoveTask={(taskId) => handleRemoveTaskFromSprint(managingSprint._id, taskId)}
        />
      )}
    </div>
  );
};

const CompleteSprintModal = ({ sprint, plannedSprints, onClose, onConfirm }) => {
  const [action, setAction] = useState('backlog');
  const [targetSprintId, setTargetSprintId] = useState(plannedSprints[0]?._id || '');
  const [submitting, setSubmitting] = useState(false);
  const unfinishedCount = (sprint.totalTasks ?? 0) - (sprint.completedTasks ?? 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onConfirm({ unfinishedAction: action, targetSprintId });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-surface-900 border border-surface-700 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-surface-700 flex justify-between items-center">
          <h2 className="text-lg font-bold text-surface-50">Complete &ldquo;{sprint.name}&rdquo;</h2>
          <button onClick={onClose} className="text-surface-400 hover:text-white">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-sm text-surface-300">
            This sprint has <strong>{unfinishedCount}</strong> unfinished task(s). Choose what to do with them:
          </p>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm text-surface-200 cursor-pointer">
              <input
                type="radio"
                name="unfinishedAction"
                value="backlog"
                checked={action === 'backlog'}
                onChange={() => setAction('backlog')}
              />
              Return unfinished tasks to Backlog
            </label>
            <label className={`flex items-center gap-2 text-sm cursor-pointer ${plannedSprints.length === 0 ? 'text-surface-500' : 'text-surface-200'}`}>
              <input
                type="radio"
                name="unfinishedAction"
                value="move"
                disabled={plannedSprints.length === 0}
                checked={action === 'move'}
                onChange={() => setAction('move')}
              />
              Move unfinished tasks to a planned sprint
            </label>
          </div>
          {action === 'move' && plannedSprints.length > 0 && (
            <select
              className="input w-full"
              value={targetSprintId}
              onChange={(e) => setTargetSprintId(e.target.value)}
              required
            >
              {plannedSprints.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
          )}
          <div className="flex justify-end gap-3 pt-4 border-t border-surface-700">
            <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Completing...' : 'Complete Sprint'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ManageSprintTasksModal = ({ sprint, tasks, onClose, onAddTask, onRemoveTask }) => {
  const sprintTasks = tasks.filter((t) => String(t.sprint?._id || t.sprint) === String(sprint._id));
  const backlogTasks = tasks.filter((t) => !t.sprint);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-surface-900 border border-surface-700 rounded-xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        <div className="p-4 border-b border-surface-700 flex justify-between items-center">
          <h2 className="text-lg font-bold text-surface-50">Manage Tasks — {sprint.name}</h2>
          <button onClick={onClose} className="text-surface-400 hover:text-white">&times;</button>
        </div>
        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-surface-400 mb-3">
              In This Sprint ({sprintTasks.length})
            </h3>
            {sprintTasks.length === 0 ? (
              <p className="text-xs text-surface-500">No tasks in this sprint yet.</p>
            ) : (
              <div className="space-y-2">
                {sprintTasks.map((t) => (
                  <div key={t._id} className="flex items-center justify-between p-2.5 rounded-lg bg-surface-800 border border-surface-700 text-sm gap-2">
                    <span className="text-surface-100 truncate">{t.title}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveTask(t._id)}
                      className="text-xs text-red-400 hover:text-red-300 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-surface-400 mb-3">
              Backlog Tasks ({backlogTasks.length})
            </h3>
            {backlogTasks.length === 0 ? (
              <p className="text-xs text-surface-500">No backlog tasks available.</p>
            ) : (
              <div className="space-y-2">
                {backlogTasks.map((t) => (
                  <div key={t._id} className="flex items-center justify-between p-2.5 rounded-lg bg-surface-800 border border-surface-700 text-sm gap-2">
                    <span className="text-surface-100 truncate">{t.title}</span>
                    <button
                      type="button"
                      onClick={() => onAddTask(t._id)}
                      className="text-xs text-brand-400 hover:text-brand-300 shrink-0 font-semibold"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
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
