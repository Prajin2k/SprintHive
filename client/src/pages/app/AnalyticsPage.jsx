import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  PieChart,
  Pie,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend,
} from 'recharts';
import { fetchAnalytics, selectAnalytics } from '../../store/slices/analyticsSlice';
import { useOrg } from '../../hooks/useOrg';
import emptyStateImg from '../../assets/empty_state.png';

const STATUS_LABELS = {
  backlog: 'Backlog',
  todo: 'To Do',
  'in-progress': 'In Progress',
  'code-review': 'Code Review',
  testing: 'Testing',
  completed: 'Completed',
  open: 'Open',
  fixed: 'Fixed',
  verified: 'Verified',
  closed: 'Closed',
};

const mapStatusCounts = (obj = {}) =>
  Object.entries(obj).map(([key, value]) => ({
    name: STATUS_LABELS[key] || key,
    value,
    count: value,
  }));

const AnalyticsPage = () => {
  const dispatch = useDispatch();
  const { activeOrg } = useOrg();
  const analytics = useSelector(selectAnalytics);
  const [activeTab, setActiveTab] = useState('tasks');

  useEffect(() => {
    if (!activeOrg) return;
    dispatch(fetchAnalytics(activeOrg._id));
  }, [activeOrg, dispatch]);

  // ── Derive chart data from Redux state ──────────────────────────
  const tasksByStatus = analytics.tasksByStatus || {};
  const bugsByStatus = analytics.bugsByStatus || {};
  const projectProgress = analytics.projectProgress || [];
  const teamPerformance = analytics.teamPerformance || [];

  const taskDistribution = mapStatusCounts(tasksByStatus).filter((d) => d.value > 0);
  const tasksPerProject = projectProgress.map((p) => ({
    name: p.name,
    completed: p.completedTasks || 0,
    pending: Math.max((p.totalTasks || 0) - (p.completedTasks || 0), 0),
  }));
  const bugsByStatusChart = mapStatusCounts(bugsByStatus);
  const totalOpenBugs = (bugsByStatus.open || 0) + (bugsByStatus['in-progress'] || 0);

  const team = teamPerformance.map((m) => ({
    userId: m.userId,
    name: m.name || 'Unknown',
    avatar: m.avatar || '',
    initials: m.initials || '?',
    completedTasks: m.completedTasks || 0,
    avgCompletionDays: m.avgCompletionDays || 0,
    openBugs: m.openBugs || 0,
    productivity: m.productivity || 0,
  }));

  const loading = analytics.isLoading;
  const error = analytics.error;
  const hasData = analytics.totalTasks > 0 || analytics.totalProjects > 0;

  const hasTaskData = taskDistribution.length > 0 || tasksPerProject.length > 0;
  const hasBugData = bugsByStatusChart.some((b) => b.count > 0);
  const hasTeamData = team.length > 0;

  const COLORS = ['#5B5FFF', '#22D3EE', '#7C3AED', '#22C55E', '#F59E0B', '#EF4444'];

  // ── Loading ─────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="p-8 max-w-7xl mx-auto flex flex-col items-center justify-center min-h-[400px]">
        <div className="spinner mb-3" />
        <p className="text-surface-400 text-sm">Loading analytics...</p>
      </div>
    );
  }

  // ── Error ───────────────────────────────────────────────────────
  if (error) {
    const errorMessage = typeof error === 'string' ? error : error?.message || 'Failed to load analytics';
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-4">Analytics Overview</h1>
        <div className="p-6 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300">
          {errorMessage}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <h1 className="text-3xl font-bold text-white mb-8 tracking-tight">Analytics Overview</h1>

      {/* ── Summary Cards ──────────────────────────────────────── */}
      {!hasData ? (
        <div className="card py-12 px-6 text-center text-surface-400 flex flex-col items-center justify-center mb-8">
          <div className="w-48 h-36 mb-4 flex items-center justify-center">
            <img src={emptyStateImg} alt="No data" className="w-full h-full object-contain mx-auto" />
          </div>
          <p className="text-white font-medium text-base mb-1">No analytics data yet</p>
          <p className="text-surface-400 text-sm">Create projects and tasks to see analytics visualised here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          <div className="card py-3 px-4">
            <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Projects</p>
            <p className="text-2xl font-bold text-white mt-1">{analytics.totalProjects}</p>
            <p className="text-xs text-green-400">{analytics.activeProjects} active</p>
          </div>
          <div className="card py-3 px-4">
            <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Tasks</p>
            <p className="text-2xl font-bold text-white mt-1">{analytics.totalTasks}</p>
            <p className="text-xs text-green-400">{analytics.completedTasks} completed</p>
          </div>
          <div className="card py-3 px-4">
            <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Overdue</p>
            <p className="text-2xl font-bold text-red-400 mt-1">{analytics.overdueTasks}</p>
            <p className="text-xs text-surface-400">tasks past deadline</p>
          </div>
          <div className="card py-3 px-4">
            <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Bugs</p>
            <p className="text-2xl font-bold text-white mt-1">{analytics.totalBugs}</p>
            <p className="text-xs text-green-400">{analytics.resolvedBugs} resolved</p>
          </div>
          <div className="card py-3 px-4">
            <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Sprints</p>
            <p className="text-2xl font-bold text-white mt-1">{analytics.totalSprints}</p>
            <p className="text-xs text-brand-400">{analytics.activeSprints} active</p>
          </div>
        </div>
      )}

      {/* ── Tabs ─────────────────────────────────────────────────── */}
      <div className="flex gap-6 border-b border-surface-600 mb-8">
        {['tasks', 'bugs', 'team'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-3 px-2 text-sm font-semibold capitalize transition-colors relative ${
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

      {/* ── Tasks Tab ────────────────────────────────────────────── */}
      {activeTab === 'tasks' &&
        (!hasTaskData ? (
          <div className="card py-12 px-6 text-center text-surface-400 flex flex-col items-center justify-center">
            <div className="w-48 h-36 mb-4 flex items-center justify-center">
              <img src={emptyStateImg} alt="No data" className="w-full h-full object-contain mx-auto" />
            </div>
            <p className="text-white font-medium text-base mb-1">No task data available</p>
            <p className="text-surface-400 text-sm">Create projects and tasks to see analytics visualised here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="card">
              <h3 className="font-bold text-white mb-6">Task Distribution</h3>
              {taskDistribution.length === 0 ? (
                <p className="text-surface-400 text-sm py-12 text-center">No tasks yet.</p>
              ) : (
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={taskDistribution}
                        innerRadius={80}
                        outerRadius={110}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {taskDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#1E293B', borderColor: '#334155', borderRadius: '12px', color: '#fff' }} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="card">
              <h3 className="font-bold text-white mb-6">Tasks per Project</h3>
              {tasksPerProject.length === 0 ? (
                <p className="text-surface-400 text-sm py-12 text-center">No projects yet.</p>
              ) : (
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={tasksPerProject}>
                      <XAxis dataKey="name" stroke="#94A3B8" />
                      <YAxis stroke="#94A3B8" />
                      <Tooltip contentStyle={{ backgroundColor: '#1E293B', borderColor: '#334155', borderRadius: '12px', color: '#fff' }} />
                      <Legend />
                      <Bar dataKey="completed" stackId="a" fill="#22C55E" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="pending" stackId="a" fill="#5B5FFF" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        ))}

      {/* ── Bugs Tab ─────────────────────────────────────────────── */}
      {activeTab === 'bugs' &&
        (!hasBugData ? (
          <div className="card py-12 px-6 text-center text-surface-400 flex flex-col items-center justify-center">
            <div className="w-48 h-36 mb-4 flex items-center justify-center">
              <img src={emptyStateImg} alt="No bugs" className="w-full h-full object-contain mx-auto" />
            </div>
            <p className="text-white font-medium text-base mb-1">No bugs reported yet</p>
            <p className="text-surface-400 text-sm">Bug triage metrics will appear here once reported.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="card">
              <h3 className="font-bold text-white mb-2">Bug Status</h3>
              <p className="text-sm text-surface-400 mb-6">
                Total Open Bugs:{' '}
                <span className="font-bold text-red-400">{totalOpenBugs}</span>
              </p>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bugsByStatusChart}>
                    <XAxis dataKey="name" stroke="#94A3B8" />
                    <YAxis stroke="#94A3B8" />
                    <Tooltip contentStyle={{ backgroundColor: '#1E293B', borderColor: '#334155', borderRadius: '12px', color: '#fff' }} />
                    <Bar dataKey="count" fill="#EF4444" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ))}

      {/* ── Team Tab ─────────────────────────────────────────────── */}
      {activeTab === 'team' &&
        (!hasTeamData ? (
          <div className="card py-12 px-6 text-center text-surface-400 flex flex-col items-center justify-center">
            <div className="w-48 h-36 mb-4 flex items-center justify-center">
              <img src={emptyStateImg} alt="No team data" className="w-full h-full object-contain mx-auto" />
            </div>
            <p className="text-white font-medium text-base mb-1">No team performance data yet</p>
            <p className="text-surface-400 text-sm">Assign and complete tasks to see team performance metrics.</p>
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-surface-600 text-surface-400 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-4 font-semibold">Team Member</th>
                  <th className="p-4 font-semibold text-right">Completed Tasks</th>
                  <th className="p-4 font-semibold text-right">Avg Completion (Days)</th>
                  <th className="p-4 font-semibold text-right">Open Bugs</th>
                  <th className="p-4 font-semibold text-right">Productivity Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-600/50">
                {team.map((member) => (
                  <tr key={member.userId} className="text-white hover:bg-surface-800/50 transition-colors">
                    <td className="p-4 font-medium">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-brand-500/20 border border-brand-500/30 flex items-center justify-center text-xs font-bold text-brand-300 shrink-0">
                          {member.initials || '?'}
                        </div>
                        {member.name}
                      </div>
                    </td>
                    <td className="p-4 text-right">{member.completedTasks}</td>
                    <td className="p-4 text-right">
                      {(member.avgCompletionDays || 0).toFixed(1)}
                    </td>
                    <td className="p-4 text-right text-red-400 font-semibold">{member.openBugs}</td>
                    <td className="p-4 text-right">
                      <span className="badge badge-green">
                        {Math.round(member.productivity)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </div>
  );
};

export default AnalyticsPage;
