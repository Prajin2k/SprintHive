import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { DndContext, closestCorners, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import useAuth from '../../hooks/useAuth';
import { useProject } from '../../hooks/useProject';
import { useTask } from '../../hooks/useTask';
import { useOrg, canUpdateTaskForProject } from '../../hooks/useOrg';
import { fetchLabels, selectLabels } from '../../store/slices/labelSlice';
import KanbanColumn from './KanbanColumn';
import KanbanCard from './KanbanCard';
import TaskDetailModal from '../tasks/TaskDetailModal';

const COLUMNS = [
  { id: 'backlog', title: 'Backlog', color: 'slate' },
  { id: 'todo', title: 'To Do', color: 'blue' },
  { id: 'in-progress', title: 'In Progress', color: 'orange' },
  { id: 'code-review', title: 'Code Review', color: 'purple' },
  { id: 'testing', title: 'Testing', color: 'amber' },
  { id: 'completed', title: 'Completed', color: 'green' }
];

const KanbanBoard = ({ projectId }) => {
  const dispatch = useDispatch();
  const { tasks, tasksByStatus, updateTaskStatus } = useTask();
  const { user } = useAuth();
  const { activeProject } = useProject();
  const { activeOrg, userOrgRole } = useOrg();
  const orgLabels = useSelector(selectLabels);

  const [activeTask, setActiveTask] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLabelId, setSelectedLabelId] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  useEffect(() => {
    if (activeOrg?._id && orgLabels.length === 0) {
      dispatch(fetchLabels(activeOrg._id));
    }
  }, [activeOrg?._id, orgLabels.length, dispatch]);

  const canDragTask = (task) =>
    !activeProject?.isArchived &&
    canUpdateTaskForProject(userOrgRole, user?._id, activeProject, task);

  const projectMembers = activeProject?.members || [];

  const handleDragStart = (event) => {
    const { active } = event;
    const task = Object.values(tasksByStatus).flat().find(t => t._id === active.id);
    if (!task || !canDragTask(task)) return;
    setActiveTask(task);
  };

  const handleDragEnd = (event) => {
    const { over } = event;
    if (!over || !activeTask || !canDragTask(activeTask)) {
      setActiveTask(null);
      return;
    }

    const overId = over.id;

    let destinationColId = COLUMNS.find(c => c.id === overId)?.id;
    if (!destinationColId) {
      const targetTask = Object.values(tasksByStatus).flat().find(t => t._id === overId);
      if (targetTask) {
        destinationColId = targetTask.status;
      }
    }

    if (destinationColId && activeTask.status !== destinationColId) {
      updateTaskStatus(projectId, activeTask._id, destinationColId);
    }

    setActiveTask(null);
  };

  const handleTaskClick = (task) => {
    setSelectedTaskId(task._id);
  };

  const filterTasks = (list) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((t) => {
      const matchesSearch = !q || t.title?.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q);
      const matchesLabel =
        !selectedLabelId ||
        (Array.isArray(t.labels) && t.labels.some((l) => String(l?._id || l) === String(selectedLabelId)));
      return matchesSearch && matchesLabel;
    });
  };

  const selectedTask = selectedTaskId ? tasks.find((t) => t._id === selectedTaskId) || null : null;

  return (
    <div className="h-full w-full flex flex-col bg-surface-900/50">
      <div className="px-6 pt-4 pb-2 flex flex-wrap items-center gap-3 shrink-0">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search tasks..."
          className="input py-1.5 px-3 text-sm w-48"
        />
        <select
          value={selectedLabelId}
          onChange={(e) => setSelectedLabelId(e.target.value)}
          aria-label="Filter by label"
          className="input py-1.5 px-3 text-sm w-44"
        >
          <option value="">All Labels</option>
          {orgLabels.map((l) => (
            <option key={l._id} value={l._id}>{l.name}</option>
          ))}
        </select>
        {(searchQuery || selectedLabelId) && (
          <button
            type="button"
            onClick={() => { setSearchQuery(''); setSelectedLabelId(''); }}
            className="text-xs text-surface-400 hover:text-white"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="flex-1 overflow-x-auto px-6 pb-6 pt-2">
        <DndContext 
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex h-full gap-4 min-w-max">
            {COLUMNS.map(col => (
              <KanbanColumn 
                key={col.id} 
                id={col.id} 
                title={col.title} 
                color={col.color}
                tasks={filterTasks(tasksByStatus[col.id] || [])}
                canDragTask={canDragTask}
                projectId={projectId}
                projectMembers={projectMembers}
                onTaskClick={handleTaskClick}
              />
            ))}
          </div>
          
          <DragOverlay>
            {activeTask ? <KanbanCard task={activeTask} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      </div>

      <TaskDetailModal
        isOpen={!!selectedTask}
        onClose={() => setSelectedTaskId(null)}
        task={selectedTask}
        projectId={projectId}
        projectMembers={projectMembers}
      />
    </div>
  );
};

export default KanbanBoard;
