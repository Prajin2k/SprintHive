import React, { useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { format } from 'date-fns';
import { useAuth } from '../../hooks/useAuth';
import { useOrg } from '../../hooks/useOrg';
import { fetchAnalytics, selectAnalytics } from '../../store/slices/analyticsSlice';
import api from '../../services/api';
import emptyStateImg from '../../assets/empty_state.png';

const DashboardPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useAuth();
  const {
    activeOrg, isLoading: orgLoading, hasFetchedOnce, hasOrgs,
    canCreateProject, canInviteMembers, canCreateTask, canManageSprints, canReportBug, userOrgRole,
  } = useOrg();
  const analytics = useSelector(selectAnalytics);
  const analyticsLoading = analytics.isLoading;

  const [activities, setActivities] = useState([]);
  const [myTasks, setMyTasks] = useState([]);
  const [myTaskSummary, setMyTaskSummary] = useState({ total: 0, dueToday: 0, overdue: 0, completed: 0 });
  const [pageLoading, setPageLoading] = useState(true);
  const [error, setError] = useState(null);

  // Track the org we last fetched for to detect org switches
  const lastFetchedOrgIdRef = useRef(null);

  // ── Main data fetch (analytics + activities) ────────────────────
  useEffect(() => {
    // Wait until the org list has been fetched at least once and isn't mid-request
    if (!hasFetchedOnce || orgLoading) return;

    if (!activeOrg) {
      if (!hasOrgs) {
        navigate('/app/onboarding');
      }
      return;
    }

    // Clear stale local state immediately on org switch to prevent flashing old data
    if (lastFetchedOrgIdRef.current && lastFetchedOrgIdRef.current !== activeOrg._id) {
      setActivities([]);
      setMyTasks([]);
      setError(null);
    }
    lastFetchedOrgIdRef.current = activeOrg._id;

    const orgId = activeOrg._id;
    let cancelled = false;

    const fetchData = async () => {
      setPageLoading(true);
      setError(null);
      try {
        // Dispatch analytics via Redux (single source of truth)
        const analyticsResult = await dispatch(fetchAnalytics(orgId));

        // Fetch activities directly (not in Redux)
        const activityRes = await api.get(`/activities?orgId=${orgId}`);

        if (cancelled) return;

        if (analyticsResult.error) {
          throw new Error(analyticsResult.payload?.message || 'Failed to load analytics');
        }

        setActivities(activityRes.data?.data || []);
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setError(err.message || err.response?.data?.message || 'Failed to load dashboard');
        setActivities([]);
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    };

    fetchData();
    return () => { cancelled = true; };
  }, [activeOrg, orgLoading, hasFetchedOnce, hasOrgs, dispatch, navigate]);

  // ── Load "My Tasks" via the aggregated endpoint ─────────────────
  useEffect(() => {
    if (!activeOrg || !user) return;

    let cancelled = false;
    const loadMyTasks = async () => {
      try {
        const now = new Date();
        const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
        const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
        const res = await api.get('/my-tasks', {
          params: { orgId: activeOrg._id, limit: 10, dayStart, dayEnd },
        });
        if (cancelled) return;
        const tasks = res.data?.data || [];
        if (res.data?.summary) {
          setMyTaskSummary(res.data.summary);
        }
        // Show non-completed or deadline-bearing tasks, sorted by deadline
        const filtered = tasks.filter((t) => t.deadline || t.status !== 'completed');
        filtered.sort((a, b) => {
          if (!a.deadline) return 1;
          if (!b.deadline) return -1;
          return new Date(a.deadline) - new Date(b.deadline);
        });
        setMyTasks(filtered.slice(0, 8));
      } catch (_) {
        // swallow — task list is supplementary
      }
    };
    loadMyTasks();
    return () => { cancelled = true; };
  }, [activeOrg, user]);

  // ── Derived stats from Redux analytics ──────────────────────────
  const projectProgress = (analytics.projectProgress || []).map((p) => ({
    name: p.name,
    progress: p.progress ?? 0,
  }));

  const myTasksToday = myTaskSummary.dueToday;

  const overdueCount = analytics.overdueTasks ?? myTaskSummary.overdue;

  const completedCount = analytics.completedTasks ?? 0;
  const teamMemberCount = activeOrg?.members?.length || 0;

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  // ── Loading state ───────────────────────────────────────────────
  if (pageLoading || analyticsLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto flex flex-col items-center justify-center min-h-[400px]">
        <div className="spinner mb-3" />
        <p className="text-surface-400 text-sm">Loading dashboard...</p>
      </div>
    );
  }

  // ── Quick actions filtered by role ──────────────────────────────
  const quickActions = [];
  if (canCreateProject) quickActions.push({ label: '+ New Project', to: '/app/projects' });
  if (canInviteMembers) quickActions.push({ label: '+ Invite Member', to: '/app/settings/organization' });
  if (canCreateTask)    quickActions.push({ label: '+ Create Task',   to: '/app/projects' });
  if (canManageSprints) quickActions.push({ label: '+ Create Sprint', to: '/app/projects' });
  if (canReportBug)     quickActions.push({ label: '+ Report Bug',    to: '/app/projects' });

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white tracking-tight">
          {greeting()}, {user?.name?.split(' ')[0]}!
        </h1>
        <p className="text-surface-400 mt-1 text-sm">
          Here&apos;s what&apos;s happening in <span className="text-white font-medium">{activeOrg?.name}</span> today.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* ── Stat cards ─────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <div className="card border-l-4 border-l-brand-500 bg-surface-800/80">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">My Tasks Due Today</p>
          <p className="text-3xl font-bold text-white mt-2">{myTasksToday}</p>
        </div>
        <div className="card border-l-4 border-l-green-500 bg-surface-800/80">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Completed Tasks</p>
          <p className="text-3xl font-bold text-white mt-2">{completedCount}</p>
        </div>
        <div className="card border-l-4 border-l-red-500 bg-surface-800/80">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Overdue Tasks</p>
          <p className="text-3xl font-bold text-white mt-2">{overdueCount}</p>
        </div>
        <div className="card border-l-4 border-l-accent-500 bg-surface-800/80">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Team Members</p>
          <p className="text-3xl font-bold text-white mt-2">{teamMemberCount}</p>
        </div>
      </div>

      {/* ── Summary row (projects, bugs, sprints) ──────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <div className="card py-3 px-4">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Projects</p>
          <p className="text-xl font-bold text-white mt-1">{analytics.totalProjects ?? 0}</p>
          <p className="text-xs text-surface-400">{analytics.activeProjects ?? 0} active</p>
        </div>
        <div className="card py-3 px-4">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Tasks</p>
          <p className="text-xl font-bold text-white mt-1">{analytics.totalTasks ?? 0}</p>
          <p className="text-xs text-surface-400">{analytics.completedTasks ?? 0} done</p>
        </div>
        <div className="card py-3 px-4">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Bugs</p>
          <p className="text-xl font-bold text-white mt-1">{analytics.totalBugs ?? 0}</p>
          <p className="text-xs text-surface-400">{analytics.resolvedBugs ?? 0} resolved</p>
        </div>
        <div className="card py-3 px-4">
          <p className="text-surface-400 text-xs font-semibold uppercase tracking-wider">Sprints</p>
          <p className="text-xl font-bold text-white mt-1">{analytics.totalSprints ?? 0}</p>
          <p className="text-xs text-surface-400">{analytics.activeSprints ?? 0} active</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* ── Project Progress Chart ───────────────────────────── */}
          <div className="card">
            <h2 className="text-lg font-bold text-white mb-6">Project Progress</h2>
            {projectProgress.length === 0 ? (
              <div className="py-10 text-center flex flex-col items-center justify-center">
                <div className="w-44 h-36 mb-3 flex items-center justify-center">
                  <img src={emptyStateImg} alt="No projects" className="w-full h-full object-contain mx-auto" />
                </div>
                <p className="text-surface-300 text-sm font-medium mb-3">
                  {canCreateProject
                    ? 'No projects yet — create your first one.'
                    : 'No projects yet. Ask your team lead or manager to create one.'}
                </p>
                <Link to="/app/projects" className="btn-primary btn-sm">
                  Go to Projects →
                </Link>
              </div>
            ) : (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={projectProgress}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <XAxis type="number" domain={[0, 100]} hide />
                    <YAxis
                      dataKey="name"
                      type="category"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94A3B8' }}
                      width={120}
                    />
                    <Tooltip
                      cursor={{ fill: '#334155', opacity: 0.2 }}
                      contentStyle={{
                        backgroundColor: '#1E293B',
                        border: '1px solid #334155',
                        borderRadius: '12px',
                        color: '#fff',
                      }}
                    />
                    <Bar dataKey="progress" radius={[0, 6, 6, 0]} barSize={20}>
                      {projectProgress.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#5B5FFF' : '#22D3EE'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* ── My Urgent Tasks ──────────────────────────────────── */}
          <div className="card">
            <h2 className="text-lg font-bold text-white mb-4">My Urgent Tasks</h2>
            <div className="space-y-3">
              {myTasks.length === 0 ? (
                <div className="py-8 text-center flex flex-col items-center justify-center">
                  <img src={emptyStateImg} alt="No tasks" className="w-32 h-24 object-contain mx-auto mb-2" />
                  <p className="text-surface-400 text-sm">No urgent tasks assigned to you right now.</p>
                </div>
              ) : (
                myTasks.map((task) => (
                  <div
                    key={task._id}
                    onClick={() => navigate(`/app/projects/${task.project?._id}`)}
                    className="flex justify-between items-center p-3.5 bg-surface-800 rounded-xl border border-surface-600 hover:border-surface-500 hover:bg-surface-700/50 transition-colors cursor-pointer"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/app/projects/${task.project?._id}`); }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-white font-medium text-sm truncate">{task.title}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-xs text-surface-400 truncate">{task.project?.name}</p>
                        {task.status && (
                          <span className="text-xs px-1.5 py-0.5 rounded bg-surface-700 text-surface-300 font-medium">
                            {task.status}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border shrink-0 ml-3 ${
                      task.deadline && new Date(task.deadline) < new Date() && task.status !== 'completed'
                        ? 'text-red-400 bg-red-500/10 border-red-500/20'
                        : 'text-surface-300 bg-surface-700/50 border-surface-600'
                    }`}>
                      {task.deadline ? format(new Date(task.deadline), 'MMM d') : 'No deadline'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ── Right sidebar ──────────────────────────────────────── */}
        <div className="space-y-8">
          {/* Recent Activity */}
          <div className="card">
            <h2 className="text-lg font-bold text-white mb-4">Recent Activity</h2>
            <div className="space-y-4">
              {activities.length === 0 ? (
                <p className="text-surface-400 text-sm py-4 text-center">No activity yet for this workspace.</p>
              ) : (
                activities.slice(0, 10).map((act) => (
                  <div key={act._id} className="flex gap-3 text-sm">
                    <div className="w-8 h-8 rounded-lg bg-brand-500/15 border border-brand-500/25 shrink-0 flex items-center justify-center text-brand-400">
                      ⚡
                    </div>
                    <div className="min-w-0">
                      <p className="text-surface-200 text-sm">{act.description}</p>
                      <p className="text-xs text-surface-400 mt-1">
                        {act.timestamp ? format(new Date(act.timestamp), 'MMM d, h:mm a') : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Quick Actions — only actions the current role can perform */}
          <div className="card border border-brand-500/30 bg-brand-500/5">
            <h2 className="text-lg font-bold text-brand-400 mb-4">Quick Actions</h2>
            {quickActions.length === 0 ? (
              <p className="text-surface-400 text-sm py-2">No actions available for your role.</p>
            ) : (
              <div className="space-y-2">
                {quickActions.map((action) => (
                  <Link
                    key={action.label}
                    to={action.to}
                    className="block w-full text-left px-3 py-2 rounded-lg hover:bg-surface-700 text-surface-200 hover:text-white transition-colors text-sm font-medium"
                  >
                    {action.label}
                  </Link>
                ))}
              </div>
            )}
            {/* Workspace Settings — always available */}
            <div className="mt-3 pt-3 border-t border-surface-600/50">
              <Link
                to="/app/settings/organization"
                className="block w-full text-left px-3 py-2 rounded-lg hover:bg-surface-700 text-surface-400 hover:text-white transition-colors text-sm font-medium"
              >
                Workspace Settings
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
