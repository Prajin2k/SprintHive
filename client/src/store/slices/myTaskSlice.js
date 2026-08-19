import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { taskService } from '../../services/taskService';
import { logoutUser, clearAuth, changePassword } from './authSlice';
import { switchActiveOrg, deleteOrganization } from './orgSlice';

/**
 * myTaskSlice — Cross-project "My Tasks" state for the authenticated user.
 *
 * Unlike taskSlice (which holds tasks for a single project/kanban board),
 * this slice holds tasks assigned to the current user across ALL projects
 * in the active organization.
 *
 * State is cleared on logout, org switch, and org deletion.
 */

const myTaskInitialState = {
  tasks: [],
  pagination: { page: 1, pages: 1, total: 0, limit: 50 },
  isLoading: false,
  error: null,
  filters: {},
};

// ── Thunks ────────────────────────────────────────────────────────

export const fetchMyTasks = createAsyncThunk(
  'myTask/fetchMyTasks',
  async ({ orgId, filters = {} }, { rejectWithValue }) => {
    try {
      const response = await taskService.fetchMyTasks(orgId, filters);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to load tasks' });
    }
  }
);

// ── Slice ─────────────────────────────────────────────────────────

const myTaskSlice = createSlice({
  name: 'myTask',
  initialState: myTaskInitialState,
  reducers: {
    clearMyTasks(state) {
      Object.assign(state, { ...myTaskInitialState });
    },
    setMyTaskFilters(state, action) {
      state.filters = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyTasks.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchMyTasks.fulfilled, (state, action) => {
        state.isLoading = false;
        state.tasks = action.payload.data || [];
        state.pagination = action.payload.pagination || myTaskInitialState.pagination;
      })
      .addCase(fetchMyTasks.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
        state.tasks = [];
      })
      // Clear on org switch, logout, and session reset
      .addCase(switchActiveOrg, () => ({ ...myTaskInitialState }))
      .addCase(deleteOrganization.fulfilled, () => ({ ...myTaskInitialState }))
      .addCase(logoutUser.fulfilled, () => ({ ...myTaskInitialState }))
      .addCase(logoutUser.rejected, () => ({ ...myTaskInitialState }))
      .addCase(clearAuth, () => ({ ...myTaskInitialState }))
      .addCase(changePassword.fulfilled, () => ({ ...myTaskInitialState }));
  },
});

export const { clearMyTasks, setMyTaskFilters } = myTaskSlice.actions;

// ── Selectors ─────────────────────────────────────────────────────
export const selectMyTasks = (state) => state.myTask?.tasks || [];
export const selectMyTaskPagination = (state) =>
  state.myTask?.pagination || myTaskInitialState.pagination;
export const selectMyTaskLoading = (state) => state.myTask?.isLoading || false;
export const selectMyTaskError = (state) => state.myTask?.error || null;
export const selectMyTaskFilters = (state) => state.myTask?.filters || {};

export default myTaskSlice.reducer;
