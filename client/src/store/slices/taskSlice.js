import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import { taskService } from '../../services/taskService';
import { logoutUser, clearAuth, changePassword } from './authSlice';
import { switchActiveOrg, deleteOrganization } from './orgSlice';

const initialState = {
  tasks: [],
  activeTask: null,
  isLoading: false,
  error: null,
};

const resetTaskState = (state) => {
  state.tasks = [];
  state.activeTask = null;
  state.isLoading = false;
  state.error = null;
};

export const fetchTasks = createAsyncThunk('task/fetchTasks', async ({ projectId, filters }, { rejectWithValue }) => {
  try {
    const response = await taskService.fetchTasks(projectId, filters);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const createTask = createAsyncThunk('task/createTask', async ({ projectId, data }, { rejectWithValue }) => {
  try {
    const response = await taskService.createTask(projectId, data);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const updateTask = createAsyncThunk('task/updateTask', async ({ projectId, taskId, data }, { rejectWithValue }) => {
  try {
    const response = await taskService.updateTask(projectId, taskId, data);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const deleteTask = createAsyncThunk('task/deleteTask', async ({ projectId, taskId }, { rejectWithValue }) => {
  try {
    await taskService.deleteTask(projectId, taskId);
    return taskId;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const setTaskStatus = createAsyncThunk('task/setTaskStatus', async ({ projectId, taskId, status }, { rejectWithValue }) => {
  try {
    const response = await taskService.setTaskStatus(projectId, taskId, status);
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

const taskSlice = createSlice({
  name: 'task',
  initialState,
  reducers: {
    clearTaskState: resetTaskState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTasks.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(fetchTasks.fulfilled, (state, action) => { state.isLoading = false; state.tasks = action.payload.data || []; })
      .addCase(fetchTasks.rejected, (state, action) => { state.isLoading = false; state.error = action.payload; })

      .addCase(createTask.fulfilled, (state, action) => { if (action.payload?.data) state.tasks.push(action.payload.data); })

      .addCase(updateTask.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (!updated) return;
        const index = state.tasks.findIndex(t => t._id === updated._id);
        if (index !== -1) state.tasks[index] = updated;
      })
      .addCase(setTaskStatus.fulfilled, (state, action) => {
        const updated = action.payload?.data;
        if (!updated) return;
        const index = state.tasks.findIndex(t => t._id === updated._id);
        if (index !== -1) state.tasks[index] = updated;
      })

      .addCase(deleteTask.fulfilled, (state, action) => {
        state.tasks = state.tasks.filter(t => t._id !== action.payload);
      })

      .addCase(switchActiveOrg, resetTaskState)
      .addCase(deleteOrganization.fulfilled, resetTaskState)
      .addCase(logoutUser.fulfilled, resetTaskState)
      .addCase(logoutUser.rejected, resetTaskState)
      .addCase(clearAuth, resetTaskState)
      .addCase(changePassword.fulfilled, resetTaskState);
  },
});

export const { clearTaskState } = taskSlice.actions;

export const selectTasks = (state) => state.task?.tasks || [];
export const selectTaskLoading = (state) => state.task?.isLoading || false;

export const selectTasksByStatus = createSelector([selectTasks], (tasks) => {
  const grouped = {
    backlog: [],
    todo: [],
    'in-progress': [],
    'code-review': [],
    testing: [],
    completed: [],
  };
  tasks.forEach(t => {
    if (grouped[t.status]) {
      grouped[t.status].push(t);
    } else {
      grouped.backlog.push(t);
    }
  });
  return grouped;
});

export default taskSlice.reducer;
