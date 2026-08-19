import React, { useEffect, useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { format, isPast, isToday } from 'date-fns';
import {
  Calendar,
  Flag,
  Filter,
  ChevronDown,
  AlertCircle,
  FolderKanban,
  Layers,
  X,
} from 'lucide-react';

import { useOrg } from '../../hooks/useOrg';
import {
  fetchMyTasks,
  selectMyTasks,
  selectMyTaskPagination,
  selectMyTaskLoading,
  selectMyTaskError,
  clearMyTasks,
} from '../../store/slices/myTaskSlice';
import emptyStateImg from '../../assets/empty_state.png';

const TASK_STATUSES = ['', 'backlog', 'todo', 'in-progress', 'code-review', 'testing', 'completed'];
const TASK_PRIORITIES = ['', 'low', 'medium', 'high', 'critical'];

const STATUS_COLORS = {
  backlog: 'bg-surface-600/40 text-surface-300 border-surface-500/30',
  todo: 'bg-blue-500/10 text-blue-300 border-blue-500/20',
  'in-progress': 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  'code-review': 'bg-purple-500/10 text-purple-300 border-purple-500/20',
  testing: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20',
  completed: 'bg-green-500/10 text-green-300 border-green-500/20',
};

const PRIORITY_COLORS = {
  low: 'text-surface-400',
  medium: 'text-blue-400',
  high: 'text-amber-400',
  critical: 'text-red-400',
};

const STATUS_LABELS = {
  '': 'All Statuses',
  backlog: 'Backlog',
  todo: 'To Do',
  'in-progress': 'In Progress',
  'code-review': 'Code Review',
  testing: 'Testing',
  completed: 'Completed',
};

const PRIORITY_LABELS = {
  '': 'All Priorities',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

const MyTasksPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { activeOrg } = useOrg();

  const tasks = useSelector(selectMyTasks);
  const pagination = useSelector(selectMyTaskPagination);
  const isLoading = useSelector(selectMyTaskLoading);
  const error = useSelector(selectMyTaskError);

  const [filters, setFilters] = useState({ status: '', priority: '', overdue: '' });
  const [showFilters, setShowFilters] = useState(false);

  // ── Fetch tasks when org or filters change ──────────────────────
  const loadTasks = useCallback(
    (page = 1) => {
      if (!activeOrg?._id) return;
      const params = { page, limit: 30 };
      if (filters.status) params.status = filters.status;
      if (filters.priority) params.priority = filters.priority;
      if (filters.overdue === 'true') params.overdue = 'true';
      dispatch(fetchMyTasks({ orgId: activeOrg._id, filters: params }));
    },
    [activeOrg?._id, filters, dispatch]
  );

  useEffect(() => {
    loadTasks(1);
  }, [loadTasks]);

  // Clear stale tasks when org changes
  useEffect(() => {
    return () => { dispatch(clearMyTasks()); };
  }, [dispatch]);

  // ── Handlers ────────────────────────────────────────────────────
  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setFilters({ status: '', priority: '', overdue: '' });
  };

  const hasActiveFilters = filters.status || filters.priority || filters.overdue;

  const handleLoadMore = () => {
    if (pagination.page < pagination.pages) {
      loadTasks(pagination.page + 1);
    }
  };

  const handleTaskClick = (task) => {
    navigate(`/app/projects/${task.project?._id || task.project}`);
  };

  // ── Loading ─────────────────────────────────────────────────────
  if (isLoading && tasks.length === 0) {
    return (
      <div className="p-8 max-w-5xl mx-auto flex flex-col items-center justify-center min-h-[400px]">
        <div className="spinner mb-3" />
        <p className="text-surface-400 text-sm">Loading your tasks...</p>
      </div>
    );
  }

  // ── Error ───────────────────────────────────────────────────────
  if (error) {
    const errorMessage = typeof error === 'string' ? error : error?.message || 'Failed to load tasks';
    return (
      <div className="p-6 md:p-8 max-w-5xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-6 tracking-tight">My Tasks</h1>
        <div className="p-6 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">My Tasks</h1>
          <p className="text-surface-400 text-sm mt-1">
            {pagination.total} task{pagination.total !== 1 ? 's' : ''} assigned to you
            {activeOrg?.name ? ` in ${activeOrg.name}` : ''}
          </p>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors border ${
            showFilters || hasActiveFilters
              ? 'bg-brand-500/15 text-brand-300 border-brand-500/30'
              : 'text-surface-300 border-surface-600 hover:bg-surface-800'
          }`}
        >
          <Filter size={15} />
          Filters
          {hasActiveFilters && (
            <span className="w-5 h-5 rounded-full bg-brand-500 text-white text-xs flex items-center justify-center">
              {[filters.status, filters.priority, filters.overdue].filter(Boolean).length}
            </span>
          )}
        </button>
      </div>

      {/* ── Filter bar ─────────────────────────────────────────── */}
      {showFilters && (
        <div className="card mb-6">
          <div className="flex flex-wrap items-center gap-4">
            {/* Status filter */}
            <div className="flex-1 min-w-[150px]">
              <label className="text-xs font-semibold text-surface-400 uppercase tracking-wider mb-1 block">Status</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className="w-full bg-surface-800 border border-surface-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s] || s}</option>
                ))}
              </select>
            </div>

            {/* Priority filter */}
            <div className="flex-1 min-w-[150px]">
              <label className="text-xs font-semibold text-surface-400 uppercase tracking-wider mb-1 block">Priority</label>
              <select
                value={filters.priority}
                onChange={(e) => handleFilterChange('priority', e.target.value)}
                className="w-full bg-surface-800 border border-surface-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{PRIORITY_LABELS[p] || p}</option>
                ))}
              </select>
            </div>

            {/* Overdue filter */}
            <div className="flex-1 min-w-[150px]">
              <label className="text-xs font-semibold text-surface-400 uppercase tracking-wider mb-1 block">Deadline</label>
              <select
                value={filters.overdue}
                onChange={(e) => handleFilterChange('overdue', e.target.value)}
                className="w-full bg-surface-800 border border-surface-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-brand-500"
              >
                <option value="">All</option>
                <option value="true">Overdue only</option>
              </select>
            </div>

            {/* Clear filters */}
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1 px-3 py-2 text-sm text-surface-400 hover:text-white transition-colors mt-5"
              >
                <X size={14} />
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Task list ──────────────────────────────────────────── */}
      {tasks.length === 0 ? (
        <div className="card py-16 text-center flex flex-col items-center justify-center">
          <div className="w-48 h-36 mb-4 flex items-center justify-center">
            <img src={emptyStateImg} alt="No tasks" className="w-full h-full object-contain mx-auto" />
          </div>
          <p className="text-white font-medium text-base mb-1">
            {hasActiveFilters ? 'No tasks match your filters' : 'No tasks assigned to you'}
          </p>
          <p className="text-surface-400 text-sm">
            {hasActiveFilters
              ? 'Try adjusting or clearing your filters.'
              : 'Tasks assigned to you across all projects will appear here.'}
          </p>
          {hasActiveFilters && (
            <button onClick={clearFilters} className="btn-primary btn-sm mt-4">
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const isOverdue =
              task.deadline &&
              !isToday(new Date(task.deadline)) &&
              isPast(new Date(task.deadline)) &&
              task.status !== 'completed';

            return (
              <div
                key={task._id}
                onClick={() => handleTaskClick(task)}
                className="card flex items-start gap-4 hover:border-surface-500 hover:bg-surface-800/50 transition-colors cursor-pointer group"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') handleTaskClick(task); }}
              >
                {/* Priority indicator */}
                <div className={`mt-0.5 shrink-0 ${PRIORITY_COLORS[task.priority] || 'text-surface-400'}`}>
                  <Flag size={15} fill="currentColor" />
                </div>

                {/* Task content */}
                <div className="flex-1 min-w-0">
                  <p className="text-white font-medium text-sm group-hover:text-brand-300 transition-colors truncate">
                    {task.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    {/* Project */}
                    <span className="inline-flex items-center gap-1 text-xs text-surface-400">
                      <FolderKanban size={12} />
                      {task.project?.name || 'Unknown project'}
                    </span>

                    {/* Sprint */}
                    {task.sprint?.name && (
                      <span className="inline-flex items-center gap-1 text-xs text-surface-400">
                        <Layers size={12} />
                        {task.sprint.name}
                      </span>
                    )}

                    {/* Task number */}
                    {task.taskNumber != null && (
                      <span className="text-xs text-surface-500 font-mono">
                        SH-{task.taskNumber}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right side: status + deadline */}
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {/* Status badge */}
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${STATUS_COLORS[task.status] || STATUS_COLORS.backlog}`}>
                    {STATUS_LABELS[task.status] || task.status}
                  </span>

                  {/* Deadline */}
                  {task.deadline && (
                    <span className={`inline-flex items-center gap-1 text-xs font-medium ${
                      isOverdue ? 'text-red-400' : 'text-surface-400'
                    }`}>
                      <Calendar size={11} />
                      {format(new Date(task.deadline), 'MMM d')}
                      {isOverdue && ' (overdue)'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* ── Load more ──────────────────────────────────────── */}
          {pagination.page < pagination.pages && (
            <div className="flex justify-center pt-4">
              <button
                onClick={handleLoadMore}
                disabled={isLoading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border border-surface-600 text-surface-300 hover:text-white hover:bg-surface-800 transition-colors disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <div className="spinner-sm" />
                    Loading...
                  </>
                ) : (
                  <>
                    Load More
                    <ChevronDown size={14} />
                  </>
                )}
              </button>
            </div>
          )}

          {/* ── Loading overlay for pagination ─────────────────── */}
          {isLoading && tasks.length > 0 && (
            <div className="flex justify-center py-3">
              <div className="spinner-sm" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MyTasksPage;
