import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import orgReducer from './slices/orgSlice';
import projectReducer from './slices/projectSlice';
import taskReducer from './slices/taskSlice';
import notificationReducer from './slices/notificationSlice';
import sprintReducer from './slices/sprintSlice';
import analyticsReducer from './slices/analyticsSlice';
import myTaskReducer from './slices/myTaskSlice';
import bugReducer from './slices/bugSlice';
import labelReducer from './slices/labelSlice';

const store = configureStore({
  reducer: {
    auth: authReducer,
    org: orgReducer,
    project: projectReducer,
    task: taskReducer,
    notification: notificationReducer,
    sprint: sprintReducer,
    analytics: analyticsReducer,
    myTask: myTaskReducer,
    bug: bugReducer,
    label: labelReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST'],
      },
    }),
  devTools: import.meta.env.MODE !== 'production',
});

export { store };
