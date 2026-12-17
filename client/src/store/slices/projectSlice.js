import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { projectService } from '../../services/projectService';
import { logoutUser, clearAuth, changePassword } from './authSlice';
import { switchActiveOrg, deleteOrganization } from './orgSlice';

const initialState = {
  projects: [],
  activeProject: null,
  isLoading: false,
  error: null,
};

const resetProjectState = (state) => {
  state.projects = [];
  state.activeProject = null;
  state.isLoading = false;
  state.error = null;
};

export const fetchProjects = createAsyncThunk(
  'project/fetchProjects',
  async (arg, { rejectWithValue }) => {
    try {
      const orgId = typeof arg === 'string' ? arg : arg.orgId;
      const archived = typeof arg === 'object' ? Boolean(arg.archived) : false;
      const response = await projectService.fetchProjects(orgId, archived);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const fetchProject = createAsyncThunk(
  'project/fetchProject',
  async (id, { rejectWithValue }) => {
    try {
      const response = await projectService.fetchProject(id);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const createProject = createAsyncThunk(
  'project/createProject',
  async (data, { rejectWithValue }) => {
    try {
      const response = await projectService.createProject(data);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const updateProject = createAsyncThunk(
  'project/updateProject',
  async ({ projectId, data }, { rejectWithValue }) => {
    try {
      const response = await projectService.updateProject(projectId, data);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const archiveProject = createAsyncThunk(
  'project/archiveProject',
  async (projectId, { rejectWithValue }) => {
    try {
      const response = await projectService.archiveProject(projectId);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const restoreProject = createAsyncThunk(
  'project/restoreProject',
  async (projectId, { rejectWithValue }) => {
    try {
      const response = await projectService.restoreProject(projectId);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const addProjectMember = createAsyncThunk(
  'project/addMember',
  async ({ projectId, userId }, { rejectWithValue }) => {
    try {
      const response = await projectService.addMember(projectId, userId);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const removeProjectMember = createAsyncThunk(
  'project/removeMember',
  async ({ projectId, userId, options }, { rejectWithValue }) => {
    try {
      const response = await projectService.removeMember(projectId, userId, options);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const deleteProject = createAsyncThunk(
  'project/deleteProject',
  async (projectId, { rejectWithValue }) => {
    try {
      await projectService.deleteProject(projectId);
      return projectId;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

const projectSlice = createSlice({
  name: 'project',
  initialState,
  reducers: {
    clearProjectState: resetProjectState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProjects.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchProjects.fulfilled, (state, action) => {
        state.isLoading = false;
        state.projects = action.payload.data || [];
      })
      .addCase(fetchProjects.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      .addCase(fetchProject.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchProject.fulfilled, (state, action) => {
        state.isLoading = false;
        state.activeProject = action.payload.data;
      })
      .addCase(fetchProject.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      .addCase(createProject.fulfilled, (state, action) => {
        if (action.payload?.data) {
          state.projects.push(action.payload.data);
        }
      })

      .addCase(updateProject.fulfilled, (state, action) => {
        const updated = action.payload.data;
        if (!updated) return;

        const index = state.projects.findIndex((p) => p._id === updated._id);
        if (index !== -1) {
          state.projects[index] = updated;
        }

        if (state.activeProject?._id === updated._id) {
          state.activeProject = updated;
        }
      })

      .addCase(deleteProject.fulfilled, (state, action) => {
        state.projects = state.projects.filter((p) => p._id !== action.payload);
        if (state.activeProject?._id === action.payload) {
          state.activeProject = null;
        }
      })

      .addCase(archiveProject.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (!updated) return;
        state.projects = state.projects.filter((p) => p._id !== updated._id);
        if (state.activeProject?._id === updated._id) {
          state.activeProject = updated;
        }
      })

      .addCase(restoreProject.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (!updated) return;
        state.projects = state.projects.filter((p) => p._id !== updated._id);
        if (state.activeProject?._id === updated._id) {
          state.activeProject = updated;
        }
      })

      .addCase(addProjectMember.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (updated && state.activeProject?._id === updated._id) {
          state.activeProject = updated;
        }
      })

      .addCase(removeProjectMember.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (updated && state.activeProject?._id === updated._id) {
          state.activeProject = updated;
        }
      })

      .addCase(switchActiveOrg, resetProjectState)
      .addCase(deleteOrganization.fulfilled, resetProjectState)
      .addCase(logoutUser.fulfilled, resetProjectState)
      .addCase(logoutUser.rejected, resetProjectState)
      .addCase(clearAuth, resetProjectState)
      .addCase(changePassword.fulfilled, resetProjectState);
  },
});

export const { clearProjectState } = projectSlice.actions;

export const selectProjects = (state) => state.project?.projects || [];
export const selectActiveProject = (state) => state.project?.activeProject || null;
export const selectProjectLoading = (state) => state.project?.isLoading || false;

export default projectSlice.reducer;
