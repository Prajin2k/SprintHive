import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { labelService } from '../../services/labelService';
import { logoutUser, clearAuth, changePassword } from './authSlice';
import { switchActiveOrg, deleteOrganization } from './orgSlice';

const initialState = {
  labels: [],
  isLoading: false,
  error: null,
};

const resetLabelState = (state) => {
  state.labels = [];
  state.isLoading = false;
  state.error = null;
};

export const fetchLabels = createAsyncThunk(
  'label/fetchLabels',
  async (orgId, { rejectWithValue }) => {
    try {
      const res = await labelService.fetchLabels(orgId);
      return res.data?.data || [];
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to load labels' });
    }
  }
);

export const createLabel = createAsyncThunk(
  'label/createLabel',
  async ({ orgId, data }, { rejectWithValue }) => {
    try {
      const res = await labelService.createLabel(orgId, data);
      return res.data?.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to create label' });
    }
  }
);

export const updateLabel = createAsyncThunk(
  'label/updateLabel',
  async ({ orgId, labelId, data }, { rejectWithValue }) => {
    try {
      const res = await labelService.updateLabel(orgId, labelId, data);
      return res.data?.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to update label' });
    }
  }
);

export const deleteLabel = createAsyncThunk(
  'label/deleteLabel',
  async ({ orgId, labelId }, { rejectWithValue }) => {
    try {
      await labelService.deleteLabel(orgId, labelId);
      return labelId;
    } catch (err) {
      return rejectWithValue(err.response?.data || { message: 'Failed to delete label' });
    }
  }
);

const labelSlice = createSlice({
  name: 'label',
  initialState,
  reducers: {
    clearLabels: resetLabelState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchLabels.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchLabels.fulfilled, (state, action) => {
        state.isLoading = false;
        state.labels = action.payload || [];
      })
      .addCase(fetchLabels.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(createLabel.fulfilled, (state, action) => {
        if (action.payload) {
          state.labels.push(action.payload);
          state.labels.sort((a, b) => a.name.localeCompare(b.name));
        }
      })
      .addCase(updateLabel.fulfilled, (state, action) => {
        const updated = action.payload;
        if (!updated) return;
        const idx = state.labels.findIndex((l) => l._id === updated._id);
        if (idx !== -1) state.labels[idx] = updated;
      })
      .addCase(deleteLabel.fulfilled, (state, action) => {
        state.labels = state.labels.filter((l) => l._id !== action.payload);
      })
      .addCase(switchActiveOrg, resetLabelState)
      .addCase(deleteOrganization.fulfilled, resetLabelState)
      .addCase(logoutUser.fulfilled, resetLabelState)
      .addCase(logoutUser.rejected, resetLabelState)
      .addCase(clearAuth, resetLabelState)
      .addCase(changePassword.fulfilled, resetLabelState);
  },
});

export const { clearLabels } = labelSlice.actions;

export const selectLabels = (state) => state.label?.labels || [];
export const selectLabelLoading = (state) => state.label?.isLoading || false;
export const selectLabelError = (state) => state.label?.error || null;

export default labelSlice.reducer;
