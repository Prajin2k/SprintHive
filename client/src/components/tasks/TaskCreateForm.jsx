import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useTask } from '../../hooks/useTask';
import toast from 'react-hot-toast';
import { sprintService } from '../../services/sprintService';
import { ROLE_LABELS } from '../../hooks/useOrg';

const schema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  deadline: z.string().optional(),
  assignedTo: z.string().optional(),
  sprint: z.string().optional(),
  estimatedTime: z.string().optional(),
});

const TaskCreateForm = ({ projectId, columnStatus, onCancel, projectMembers = [] }) => {
  const { addTask } = useTask();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sprints, setSprints] = useState([]);
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { priority: 'medium', assignedTo: '', sprint: '', deadline: '', description: '' },
  });

  useEffect(() => {
    let cancelled = false;
    sprintService.fetchSprints(projectId).then((res) => {
      if (!cancelled) setSprints(res.data?.data || []);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [projectId]);

  // Filter to only active/planned sprints for the dropdown
  const availableSprints = sprints.filter((s) => s.status !== 'completed');

  const onSubmit = async (data) => {
    try {
      setIsSubmitting(true);
      const payload = {
        title: data.title.trim(),
        description: data.description?.trim() || '',
        priority: data.priority,
        status: columnStatus || 'backlog',
      };
      if (data.deadline) payload.deadline = data.deadline;
      if (data.assignedTo) payload.assignedTo = data.assignedTo;
      if (data.sprint) payload.sprint = data.sprint;
      if (data.estimatedTime) payload.estimatedTime = Number(data.estimatedTime);

      await addTask(projectId, payload).unwrap();
      toast.success('Task added');
      onCancel();
    } catch (err) {
      const msg = err?.message || err?.response?.data?.message || 'Failed to add task';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-800 p-3 rounded-lg border border-surface-600 mt-2">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <input
          {...register('title')}
          placeholder="Task title..."
          className={`input input-sm w-full ${errors.title ? 'input-error' : ''}`}
          autoFocus
        />
        {errors.title && <p className="error-msg text-xs">{errors.title.message}</p>}

        <textarea
          {...register('description')}
          placeholder="Description (optional)"
          className="input input-sm w-full min-h-[60px] resize-y"
        />

        <div className="grid grid-cols-2 gap-2">
          <select {...register('priority')} className="input input-sm">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <input type="date" {...register('deadline')} className="input input-sm" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select {...register('assignedTo')} className="input input-sm">
            <option value="">Unassigned</option>
            {projectMembers.map((m) => {
              const userId = m._id || m.user?._id || m;
              const userName = m.name || m.user?.name || 'Unknown';
              const userRole = m.role || m.user?.role || '';
              return (
                <option key={userId} value={userId}>
                  {userName}{userRole ? ` (${ROLE_LABELS[userRole] || userRole})` : ''}
                </option>
              );
            })}
          </select>
          <select {...register('sprint')} className="input input-sm">
            <option value="">No Sprint (Backlog)</option>
            {availableSprints.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} className="text-xs text-surface-400 hover:text-white">Cancel</button>
          <button type="submit" disabled={isSubmitting} className="btn-primary btn-sm text-xs py-1 px-3">
            {isSubmitting ? 'Adding...' : 'Add Task'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default TaskCreateForm;
