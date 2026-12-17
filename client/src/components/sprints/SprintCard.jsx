import { format } from 'date-fns';

const SprintCard = ({ sprint, onEdit, onDelete, onStatusChange, onManageTasks, canManage }) => {
  const { name, status, startDate, endDate } = sprint;
  const totalTasks = sprint.totalTasks ?? 0;
  const completedTasks = sprint.completedTasks ?? 0;
  
  const statusColors = {
    planned: 'badge-slate',
    active: 'badge-green',
    completed: 'badge-gray',
  };

  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="card card-hover">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="font-bold text-surface-50 text-lg">{name}</h3>
          <p className="text-sm text-surface-400 mt-1">
            {format(new Date(startDate), 'MMM d')} - {format(new Date(endDate), 'MMM d')}
          </p>
        </div>
        <span className={`badge ${statusColors[status] || 'badge-gray'}`}>{status}</span>
      </div>

      {sprint.goal && (
        <p className="text-xs text-surface-400 mb-3 line-clamp-2">{sprint.goal}</p>
      )}

      <div className="mb-4">
        <div className="flex justify-between text-xs text-surface-300 mb-1">
          <span>Progress</span>
          <span>{progress}%</span>
        </div>
        <div className="w-full bg-surface-700 rounded-full h-2">
          <div className="bg-brand-500 h-2 rounded-full" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-surface-400 mt-2">
          {completedTasks} tasks · {totalTasks - completedTasks} remaining
        </p>
      </div>

      {/* Status action buttons */}
      {canManage && onStatusChange && status !== 'completed' && (
        <div className="flex gap-2 mb-3">
          {status === 'planned' && (
            <button
              onClick={() => onStatusChange('active')}
              className="flex-1 text-xs py-1.5 px-2 rounded font-medium bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors border border-green-500/20"
            >
              Start Sprint
            </button>
          )}
          {status === 'active' && (
            <button
              onClick={() => onStatusChange('completed')}
              className="flex-1 text-xs py-1.5 px-2 rounded font-medium bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors border border-blue-500/20"
            >
              Complete Sprint
            </button>
          )}
        </div>
      )}

      {canManage && (
        <div className="flex gap-2 mt-4 pt-4 border-t border-surface-700">
          {status !== 'completed' && onManageTasks && (
            <button onClick={onManageTasks} className="btn-ghost btn-sm flex-1">Tasks</button>
          )}
          <button onClick={onEdit} className="btn-ghost btn-sm flex-1">Edit</button>
          {status !== 'active' && (
            <button onClick={onDelete} className="text-red-400 hover:bg-red-500/10 px-3 py-1 rounded text-sm transition-colors flex-1 font-medium">Delete</button>
          )}
        </div>
      )}
    </div>
  );
};

export default SprintCard;
