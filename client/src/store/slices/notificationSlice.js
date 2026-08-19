import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { notificationService } from '../../services/notificationService';
import { logoutUser, clearAuth, changePassword } from './authSlice';

const initialState = {
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  error: null,
};

export const fetchNotifications = createAsyncThunk('notification/fetchNotifications', async (_, { rejectWithValue }) => {
  try {
    const response = await notificationService.fetchNotifications();
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const fetchUnreadCount = createAsyncThunk('notification/fetchUnreadCount', async (_, { rejectWithValue }) => {
  try {
    const response = await notificationService.fetchUnreadCount();
    return response.data;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const markRead = createAsyncThunk('notification/markRead', async (id, { rejectWithValue }) => {
  try {
    await notificationService.markRead(id);
    return id;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const markAllRead = createAsyncThunk('notification/markAllRead', async (_, { rejectWithValue }) => {
  try {
    await notificationService.markAllRead();
    return true;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

export const deleteNotification = createAsyncThunk('notification/deleteNotification', async (id, { rejectWithValue }) => {
  try {
    await notificationService.deleteNotification(id);
    return id;
  } catch (err) {
    return rejectWithValue(err.response?.data || err.message);
  }
});

const notificationSlice = createSlice({
  name: 'notification',
  initialState,
  reducers: {
    clearNotifications: () => initialState,
    addNotification: (state, action) => {
      const notif = {
        ...action.payload,
        isRead: action.payload.isRead ?? action.payload.read ?? false,
      };
      // Prevent duplicate socket-delivered notifications
      const exists = state.notifications.some((n) => n._id === notif._id);
      if (!exists) {
        state.notifications.unshift(notif);
        if (!notif.isRead) {
          state.unreadCount += 1;
        }
      }
    },
    removeNotification: (state, action) => {
      const id = action.payload;
      const idx = state.notifications.findIndex((n) => n._id === id);
      if (idx !== -1) {
        if (!state.notifications[idx].isRead) {
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
        state.notifications.splice(idx, 1);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.isLoading = false;
        state.notifications = (action.payload.data || []).map((n) => ({
          ...n,
          isRead: n.isRead ?? n.read ?? false,
        }));
      })
      .addCase(fetchNotifications.rejected, (state, action) => { state.isLoading = false; state.error = action.payload; })

      .addCase(fetchUnreadCount.fulfilled, (state, action) => { state.unreadCount = action.payload.data?.count || 0; })

      .addCase(markRead.fulfilled, (state, action) => {
        const notif = state.notifications.find(n => n._id === action.payload);
        if (notif && !notif.isRead) {
          notif.isRead = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })

      .addCase(markAllRead.fulfilled, (state) => {
        state.notifications.forEach(n => { n.isRead = true; });
        state.unreadCount = 0;
      })

      .addCase(deleteNotification.fulfilled, (state, action) => {
        const id = action.payload;
        const idx = state.notifications.findIndex((n) => n._id === id);
        if (idx !== -1) {
          if (!state.notifications[idx].isRead) {
            state.unreadCount = Math.max(0, state.unreadCount - 1);
          }
          state.notifications.splice(idx, 1);
        }
      })

      .addCase(logoutUser.fulfilled, () => initialState)
      .addCase(logoutUser.rejected, () => initialState)
      .addCase(clearAuth, () => initialState)
      .addCase(changePassword.fulfilled, () => initialState);
  },
});

export const { addNotification, clearNotifications, removeNotification } = notificationSlice.actions;
export default notificationSlice.reducer;
