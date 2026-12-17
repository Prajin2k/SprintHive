import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useForm } from 'react-hook-form';
import { useTask } from '../../hooks/useTask';
import { useOrg, ROLE_LABELS } from '../../hooks/useOrg';
import useAuth from '../../hooks/useAuth';
import { sprintService } from '../../services/sprintService';
import { fetchLabels, selectLabels } from '../../store/slices/labelSlice';
import CommentThread from './CommentThread';
import FileUploadZone from './FileUploadZone';
import toast from 'react-hot-toast';

const TaskDetailModal = ({ isOpen, onClose, task, projectId, projectMembers = [] }) => {
  const dispatch = useDispatch();
  const { editTask, removeTask } = useTask();
  const { activeOrg, userOrgRole, canAssignTask, canDeleteTask } = useOrg();
  const { user } = useAuth();
  const orgLabels = useSelector(selectLabels);

  const [isEditing, setIsEditing] = useState(false);
  const [sprints, setSprints] = useState([]);
  const [selectedLabelIds, setSelectedLabelIds] = useState([]);
  const { register, handleSubmit, reset } = useForm();

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    sprintService.fetchSprints(projectId).then((res) => {
      if (!cancelled) setSprints(res.data?.data || []);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [projectId]);

  useEffect(() => {
    if (activeOrg?._id && orgLabels.length === 0) {
      dispatch(fetchLabels(activeOrg._id));
    }
  }, [activeOrg?._id, orgLabels.length, dispatch]);

  useEffect(() => {
    if (task) {
      const deadlineValue = task.deadline
        ? new Date(task.deadline).toISOString().split('T')[0]
        : '';
      reset({
        title: task.title,
        description: task.description || '',
        status: task.status,
        priority: task.priority,
        assignedTo: task.assignedTo?._id || task.assignedTo || '',
        deadline: deadlineValue,
        sprint: task.sprint?._id || task.sprint || '',
      });
      setSelectedLabelIds((task.labels || []).map((l) => String(l?._id || l)));
      setIsEditing(false);
    }
  }, [task, reset]);

  if (!isOpen || !task) return null;

  const assigneeId = task.assignedTo?._id || task.assignedTo;
  const isDeveloper = userOrgRole === 'developer';
  const isTester = userOrgRole === 'tester';
  const canEdit =
    !isTester &&
    !(isDeveloper && assigneeId && String(assigneeId) !== String(user?._id || user?.id));
  const canChangeAssignee = canAssignTask && canEdit;

  // Resolve sprint name from the fetched sprints list (for non-populated sprint IDs)
  const sprintId = task.sprint?._id || task.sprint;
  const sprintName = task.sprint?.name || (sprintId ? (sprints.find(s => s._id === sprintId)?.name || 'Sprint') : null);

  const onSubmit = async (data) => {
    try {
      const updateData = {
        title: data.title?.trim(),
        description: data.description?.trim() || '',
        status: data.status,
        priority: data.priority,
        assignedTo: data.assignedTo || null,
        deadline: data.deadline || null,
        sprint: data.sprint || null,
        labels: selectedLabelIds,
      };
      await editTask(projectId, task._id, updateData).unwrap();
      setIsEditing(false);
      toast.success('Task updated');
    } catch (error) {
      const msg = error?.message || error?.response?.data?.message || 'Failed to update task';
      toast.error(msg);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this task? This action cannot be undone.')) return;
    try {
      await removeTask(projectId, task._id).unwrap();
      toast.success('Task deleted');
      onClose();
    } catch {
      toast.error('Failed to delete task');
    }
  };

  return (
    <div className={`fixed inset-y-0 right-0 z-50 w-full max-w-4xl bg-surface-900 shadow-2xl border-l border-surface-700 transform transition-transform duration-300 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-surface-700">
          <div className="flex items-center gap-3">
            <span className="badge badge-orange font-mono">SH-{task.taskNumber || task._id.substring(0, 4)}</span>
            <span className="text-surface-400 text-sm">
              {task.status === 'completed' && <span className="text-green-400 mr-1">&#10003;</span>}
              {task.priority && <span className={`badge badge-sm mr-1 ${
                task.priority === 'critical' ? 'badge-red' :
                task.priority === 'high' ? 'badge-orange' :
                task.priority === 'medium' ? 'badge-amber' : 'badge-slate'
              }`}>{task.priority}</span>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {canEdit && !isEditing && (
              <button
                onClick={() => setIsEditing(true)}
                className="btn-secondary btn-sm text-xs"
              >
                Edit
              </button>
            )}
            {canDeleteTask && !isEditing && (
              <button
                onClick={handleDelete}
                className="text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2 py-1 rounded transition-colors"
              >
                Delete
              </button>
            )}
            {isEditing && (
              <>
                <button
                  onClick={() => { reset({
                    title: task.title,
                    description: task.description || '',
                    status: task.status,
                    priority: task.priority,
                    assignedTo: task.assignedTo?._id || task.assignedTo || '',
                    deadline: task.deadline ? new Date(task.deadline).toISOString().split('T')[0] : '',
                    sprint: task.sprint?._id || task.sprint || '',
                  }); setIsEditing(false); }}
                  className="text-xs text-surface-400 hover:text-white px-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="task-detail-form"
                  className="btn-primary btn-sm text-xs"
                >
                  Save
                </button>
              </>
            )}
            <button onClick={onClose} className="text-surface-400 hover:text-white text-2xl ml-2">&times;</button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto flex">
          {/* Left Column */}
          <div className="w-2/3 p-6 border-r border-surface-700 flex flex-col gap-6">
            <form id="task-detail-form" onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <input
                {...register('title')}
                className="text-2xl font-bold bg-transparent border-none focus:ring-0 focus:outline-none text-white w-full px-0"
                disabled={!isEditing}
              />

              <div className="space-y-2">
                <label className="text-sm font-medium text-surface-400">Description</label>
                <textarea
                  {...register('description')}
                  className="input min-h-[150px] resize-y bg-surface-800"
                  disabled={!isEditing}
                  placeholder="Add a description..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-surface-400">Status</label>
                  <select {...register('status')} className="input mt-1" disabled={!isEditing}>
                    <option value="backlog">Backlog</option>
                    <option value="todo">To Do</option>
                    <option value="in-progress">In Progress</option>
                    <option value="code-review">Code Review</option>
                    <option value="testing">Testing</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium text-surface-400">Priority</label>
                  <select {...register('priority')} className="input mt-1" disabled={!isEditing}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              {/* Only show assignee/deadline/sprint fields when editing or when they have values */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-surface-400">Assignee</label>
                  {isEditing && canChangeAssignee ? (
                    <select {...register('assignedTo')} className="input mt-1">
                      <option value="">Unassigned</option>
                      {projectMembers.map((m) => {
                        const mId = m._id || m.user?._id || m;
                        const mName = m.name || m.user?.name || 'Unknown';
                        const mRole = m.role || '';
                        return (
                          <option key={mId} value={mId}>
                            {mName}{mRole ? ` (${ROLE_LABELS[mRole] || mRole})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <div className="mt-1 flex items-center gap-2">
                      {task.assignedTo ? (
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-surface-600 border border-surface-700 overflow-hidden">
                            {task.assignedTo.avatar ? (
                              <img src={task.assignedTo.avatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <span className="w-full h-full flex items-center justify-center text-[10px] font-bold">
                                {task.assignedTo.initials || 'U'}
                              </span>
                            )}
                          </div>
                          <span className="text-surface-200 text-sm">{task.assignedTo.name || 'Assigned'}</span>
                        </div>
                      ) : (
                        <span className="text-surface-500 text-sm">Unassigned</span>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="text-sm font-medium text-surface-400">Deadline</label>
                  {isEditing ? (
                    <input type="date" {...register('deadline')} className="input mt-1" />
                  ) : (
                    <p className="text-surface-200 text-sm mt-1">
                      {task.deadline
                        ? new Date(task.deadline).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
                        : 'No deadline'}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-surface-400">Sprint</label>
                {isEditing ? (
                  <select {...register('sprint')} className="input mt-1">
                    <option value="">No Sprint (Backlog)</option>
                    {sprints.map((s) => (
                      <option key={s._id} value={s._id}>{s.name} ({s.status})</option>
                    ))}
                  </select>
                ) : (
                  <p className="text-surface-200 text-sm mt-1">
                    {sprintName || 'No Sprint'}
                  </p>
                )}
              </div>

              <div>
                <label className="text-sm font-medium text-surface-400">Labels</label>
                {isEditing ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {orgLabels.length === 0 ? (
                      <span className="text-xs text-surface-500">No organization labels created yet.</span>
                    ) : (
                      orgLabels.map((lbl) => {
                        const active = selectedLabelIds.includes(String(lbl._id));
                        return (
                          <button
                            key={lbl._id}
                            type="button"
                            onClick={() =>
                              setSelectedLabelIds((prev) =>
                                active
                                  ? prev.filter((id) => id !== String(lbl._id))
                                  : [...prev, String(lbl._id)]
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                              active
                                ? 'text-white border-white'
                                : 'text-surface-300 border-surface-600 opacity-60 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: active ? lbl.color : 'transparent' }}
                          >
                            {lbl.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(!task.labels || task.labels.length === 0) ? (
                      <span className="text-surface-500 text-sm">None</span>
                    ) : (
                      task.labels.map((lbl, idx) => (
                        <span
                          key={lbl?._id || idx}
                          className="px-2 py-0.5 rounded-full text-xs font-semibold text-white"
                          style={{ backgroundColor: lbl?.color || '#475569' }}
                        >
                          {lbl?.name || lbl}
                        </span>
                      ))
                    )}
                  </div>
                )}
              </div>
            </form>
          </div>

          {/* Right Column */}
          <div className="w-1/3 p-6 flex flex-col gap-6 bg-surface-800/30">
            {/* Task Info */}
            <div className="space-y-3">
              <h3 className="font-semibold text-surface-100 border-b border-surface-700 pb-2">Details</h3>
              <div className="text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-surface-400">Created by</span>
                  <span className="text-surface-200">{task.createdBy?.name || 'Unknown'}</span>
                </div>
                {task.deadline && (
                  <div className="flex justify-between">
                    <span className="text-surface-400">Due date</span>
                    <span className={`text-sm font-medium ${
                      task.deadline && new Date(task.deadline) < new Date() && task.status !== 'completed'
                        ? 'text-red-400' : 'text-surface-200'
                    }`}>
                      {new Date(task.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                )}
                {task.completedAt && (
                  <div className="flex justify-between">
                    <span className="text-surface-400">Completed</span>
                    <span className="text-green-400 text-sm">
                      {new Date(task.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-surface-100 mb-4 border-b border-surface-700 pb-2">Activity</h3>
              <CommentThread taskId={task._id} projectId={projectId} />
            </div>
            <div>
              <h3 className="font-semibold text-surface-100 mb-4 border-b border-surface-700 pb-2">Attachments</h3>
              <FileUploadZone taskId={task._id} projectId={projectId} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TaskDetailModal;
