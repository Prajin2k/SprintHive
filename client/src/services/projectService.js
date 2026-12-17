import api from './api';

export const projectService = {
  fetchProjects: (orgId, archived = false) =>
    api.get('/projects', { params: { orgId, ...(archived ? { archived: 'true' } : {}) } }),
  fetchProject: (id) => api.get(`/projects/${id}`),
  createProject: (data) => api.post('/projects', data),
  updateProject: (id, data) => api.patch(`/projects/${id}`, data),
  archiveProject: (id) => api.patch(`/projects/${id}/archive`),
  restoreProject: (id) => api.patch(`/projects/${id}/restore`),
  deleteProject: (id) => api.delete(`/projects/${id}`),
  addMember: (projectId, userId) => api.post(`/projects/${projectId}/members`, { userId }),
  removeMember: (projectId, userId, options = {}) =>
    api.delete(`/projects/${projectId}/members/${userId}`, { data: options }),
};
