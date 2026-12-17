import api from './api';

export const labelService = {
  fetchLabels: (orgId) => api.get(`/organizations/${orgId}/labels`),
  createLabel: (orgId, data) => api.post(`/organizations/${orgId}/labels`, data),
  updateLabel: (orgId, labelId, data) => api.patch(`/organizations/${orgId}/labels/${labelId}`, data),
  deleteLabel: (orgId, labelId) => api.delete(`/organizations/${orgId}/labels/${labelId}`),
};
