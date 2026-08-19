import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api';

/**
 * bugSlice — RBAC-aware bug state
 *
 * Bug reporting permissions (aligns with backend bug.routes.js):
 *   - Create: owner, manager, teamlead, developer, tester
 *   - Read:   all roles
 *   - Update: all roles (with fine-grained field restrictions in controller)
 *   - Delete: owner only
 */

// ── Thunks ───────────────────────────────────────────────────────

export const fetchBugs = createAsyncThunk(
  'bug/fetchBugs',
  async (projectId, { rejectWithValue }) => {
    try {
      const res = await api.get(`/projects/${projectId}/bugs`);
      return { projectId, bugs: res.data?.data || [] };
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to load bugs' });
    }
  }
);

export const reportBug = createAsyncThunk(
  'bug/reportBug',
  async ({ projectId, data }, { rejectWithValue }) => {
    try {
      const res = await api.post(`/projects/${projectId}/bugs`, data);
      return res.data?.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to report bug' });
    }
  }
);

export const updateBug = createAsyncThunk(
  'bug/updateBug',
  async ({ projectId, bugId, data }, { rejectWithValue }) => {
    try {
      const res = await api.patch(`/projects/${projectId}/bugs/${bugId}`, data);
      return res.data?.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to update bug' });
    }
  }
);

export const deleteBug = createAsyncThunk(
  'bug/deleteBug',
  async ({ projectId, bugId }, { rejectWithValue }) => {
    try {
      await api.delete(`/projects/${projectId}/bugs/${bugId}`);
      return bugId;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to delete bug' });
    }
  }
);

// ── Slice ────────────────────────────────────────────────────────
const bugSlice = createSlice({
  name: 'bug',
  initialState: {
    bugs: [],
    activeProjectId: null,
    isLoading: false,
    error: null,
  },
  reducers: {
    clearBugs(state) {
      state.bugs = [];
      state.activeProjectId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // fetchBugs
      .addCase(fetchBugs.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(fetchBugs.fulfilled, (state, action) => {
        state.isLoading = false;
        state.bugs = action.payload.bugs;
        state.activeProjectId = action.payload.projectId;
      })
      .addCase(fetchBugs.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      // reportBug
      .addCase(reportBug.fulfilled, (state, action) => {
        if (action.payload) {
          state.bugs.unshift(action.payload);
        }
      })
      .addCase(reportBug.rejected, (state, action) => {
        state.error = action.payload;
      })

      // updateBug
      .addCase(updateBug.fulfilled, (state, action) => {
        const updated = action.payload;
        if (updated) {
          const idx = state.bugs.findIndex(b => b._id === updated._id);
          if (idx !== -1) state.bugs[idx] = updated;
        }
      })
      .addCase(updateBug.rejected, (state, action) => {
        state.error = action.payload;
      })

      // deleteBug (owner only)
      .addCase(deleteBug.fulfilled, (state, action) => {
        state.bugs = state.bugs.filter(b => b._id !== action.payload);
      })
      .addCase(deleteBug.rejected, (state, action) => {
        state.error = action.payload;
      });
  },
});

export const { clearBugs } = bugSlice.actions;

// ── Selectors ────────────────────────────────────────────────────
export const selectBugs = (state) => state.bug?.bugs || [];
export const selectBugLoading = (state) => state.bug?.isLoading || false;
export const selectBugError = (state) => state.bug?.error || null;

export default bugSlice.reducer;
