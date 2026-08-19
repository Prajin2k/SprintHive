import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api';
import { logoutUser, clearAuth, changePassword } from './authSlice';
import { switchActiveOrg, deleteOrganization } from './orgSlice';

/**
 * analyticsSlice — Organization analytics state
 *
 * Access: all org members (filtered server-side by role)
 *   - Owner/Manager: see all projects
 *   - Team Lead/Developer/Tester: see only their assigned projects
 *
 * State is cleared on logout, org switch, and org deletion.
 */

// ── Thunks ───────────────────────────────────────────────────────

export const fetchAnalytics = createAsyncThunk(
  'analytics/fetchAnalytics',
  async (orgId, { rejectWithValue }) => {
    try {
      const res = await api.get(`/analytics?orgId=${orgId}`);
      return res.data?.data || {};
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to load analytics' });
    }
  }
);

// ── Slice ────────────────────────────────────────────────────────
const analyticsInitialState = {
  // Summary counts
  totalProjects: 0,
  activeProjects: 0,
  completedProjects: 0,
  totalTasks: 0,
  completedTasks: 0,
  overdueTasks: 0,
  totalBugs: 0,
  resolvedBugs: 0,
  activeSprints: 0,
  totalSprints: 0,
  // Breakdowns
  tasksByStatus: {},
  bugsByStatus: {},
  projectProgress: [],
  teamPerformance: [],
  // Meta
  isLoading: false,
  error: null,
  lastFetchedOrgId: null,
};

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState: analyticsInitialState,
  reducers: {
    clearAnalytics(state) {
      Object.assign(state, { ...analyticsInitialState });
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAnalytics.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAnalytics.fulfilled, (state, action) => {
        const d = action.payload;
        state.isLoading = false;
        state.lastFetchedOrgId = d.orgId || null;
        // Summary counts
        state.totalProjects = d.totalProjects ?? 0;
        state.activeProjects = d.activeProjects ?? 0;
        state.completedProjects = d.completedProjects ?? 0;
        state.totalTasks = d.totalTasks ?? 0;
        state.completedTasks = d.completedTasks ?? 0;
        state.overdueTasks = d.overdueTasks ?? 0;
        state.totalBugs = d.totalBugs ?? 0;
        state.resolvedBugs = d.resolvedBugs ?? 0;
        state.activeSprints = d.activeSprints ?? 0;
        state.totalSprints = d.totalSprints ?? 0;
        // Breakdowns
        state.tasksByStatus = d.tasksByStatus || {};
        state.bugsByStatus = d.bugsByStatus || {};
        state.projectProgress = d.projectProgress || [];
        state.teamPerformance = d.teamPerformance || [];
      })
      .addCase(fetchAnalytics.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      // Clear analytics on org switch, logout, and session reset
      .addCase(switchActiveOrg, () => ({ ...analyticsInitialState }))
      .addCase(deleteOrganization.fulfilled, () => ({ ...analyticsInitialState }))
      .addCase(logoutUser.fulfilled, () => ({ ...analyticsInitialState }))
      .addCase(logoutUser.rejected, () => ({ ...analyticsInitialState }))
      .addCase(clearAuth, () => ({ ...analyticsInitialState }))
      .addCase(changePassword.fulfilled, () => ({ ...analyticsInitialState }));
  },
});

export const { clearAnalytics } = analyticsSlice.actions;

// ── Selectors ────────────────────────────────────────────────────
export const selectAnalytics = (state) => state.analytics || analyticsInitialState;
export const selectTasksByStatus = (state) => state.analytics?.tasksByStatus || {};
export const selectBugsByStatus = (state) => state.analytics?.bugsByStatus || {};
export const selectProjectProgress = (state) => state.analytics?.projectProgress || [];
export const selectTeamPerformance = (state) => state.analytics?.teamPerformance || [];
export const selectAnalyticsLoading = (state) => state.analytics?.isLoading || false;

export default analyticsSlice.reducer;
