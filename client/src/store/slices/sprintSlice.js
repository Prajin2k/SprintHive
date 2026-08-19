import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { sprintService } from '../../services/sprintService';
import { logoutUser, clearAuth, changePassword } from './authSlice';
import { switchActiveOrg, deleteOrganization } from './orgSlice';

const initialState = {
  sprints: [],
  isLoading: false,
  error: null,
};

const resetSprintState = (state) => {
  state.sprints = [];
  state.isLoading = false;
  state.error = null;
};

export const fetchSprints = createAsyncThunk('sprint/fetchSprints', async (projectId, { rejectWithValue }) => {
  try {
    const response = await sprintService.fetchSprints(projectId);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const createSprint = createAsyncThunk('sprint/createSprint', async ({ projectId, data }, { rejectWithValue }) => {
  try {
    const response = await sprintService.createSprint(projectId, data);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const updateSprint = createAsyncThunk('sprint/updateSprint', async ({ projectId, sprintId, data }, { rejectWithValue }) => {
  try {
    const response = await sprintService.updateSprint(projectId, sprintId, data);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const deleteSprint = createAsyncThunk('sprint/deleteSprint', async ({ projectId, sprintId }, { rejectWithValue }) => {
  try {
    await sprintService.deleteSprint(projectId, sprintId);
    return sprintId;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

const sprintSlice = createSlice({
  name: 'sprint',
  initialState,
  reducers: {
    clearSprintState: resetSprintState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSprints.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(fetchSprints.fulfilled, (state, action) => { state.isLoading = false; state.sprints = action.payload.data || []; })
      .addCase(fetchSprints.rejected, (state, action) => { state.isLoading = false; state.error = action.payload; })

      .addCase(createSprint.fulfilled, (state, action) => { if (action.payload?.data) state.sprints.push(action.payload.data); })

      .addCase(updateSprint.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (!updated) return;
        const index = state.sprints.findIndex(s => s._id === updated._id);
        if (index !== -1) state.sprints[index] = updated;
      })

      .addCase(deleteSprint.fulfilled, (state, action) => {
        state.sprints = state.sprints.filter(s => s._id !== action.payload);
      })

      .addCase(switchActiveOrg, resetSprintState)
      .addCase(deleteOrganization.fulfilled, resetSprintState)
      .addCase(logoutUser.fulfilled, resetSprintState)
      .addCase(logoutUser.rejected, resetSprintState)
      .addCase(clearAuth, resetSprintState)
      .addCase(changePassword.fulfilled, resetSprintState);
  },
});

export const { clearSprintState } = sprintSlice.actions;

export default sprintSlice.reducer;
