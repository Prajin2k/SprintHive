import React, { useState } from 'react';
import { DndContext, closestCorners, DragOverlay, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import useAuth from '../../hooks/useAuth';
import { useProject } from '../../hooks/useProject';
import { useTask } from '../../hooks/useTask';
import { useOrg, canUpdateTaskForProject } from '../../hooks/useOrg';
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
  const { tasksByStatus, updateTaskStatus } = useTask();
  const { user } = useAuth();
  const { activeProject } = useProject();
  const { userOrgRole } = useOrg();
  const [activeTask, setActiveTask] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const canDragTask = (task) =>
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
    setSelectedTask(task);
  };

  return (
    <div className="h-full w-full overflow-x-auto p-6 bg-surface-900/50">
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
              tasks={tasksByStatus[col.id] || []}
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

      <TaskDetailModal
        isOpen={!!selectedTask}
        onClose={() => setSelectedTask(null)}
        task={selectedTask}
        projectId={projectId}
        projectMembers={projectMembers}
      />
    </div>
  );
};

export default KanbanBoard;
