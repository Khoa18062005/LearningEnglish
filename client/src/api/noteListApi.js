import api from './axiosClient';

export const noteListApi = {
  getAll: async () => {
    const res = await api.get('/note-lists');
    return res.data || [];
  },

  getById: async (id) => {
    const res = await api.get(`/note-lists/${id}`);
    return res.data;
  },

  create: async (payload) => {
    const res = await api.post('/note-lists', payload);
    return res.data;
  },

  update: async (id, payload) => {
    const res = await api.put(`/note-lists/${id}`, payload);
    return res.data;
  },

  // mode: 'LIST_ONLY' | 'WITH_VOCAB'
  delete: async (id, mode = 'LIST_ONLY') => {
    const res = await api.delete(`/note-lists/${id}?mode=${encodeURIComponent(mode)}`);
    return res.data;
  },

  reorder: async (ids) => {
    const res = await api.put('/note-lists/reorder', { ids });
    return res.data;
  },

  // API thao tác từng bài đọc riêng lẻ (tránh gửi toàn bộ HTML cả danh sách)
  addPassage: async (listId, payload) => {
    const res = await api.post(`/note-lists/${listId}/passages`, payload);
    return res.data;
  },

  updatePassage: async (listId, passageId, payload) => {
    const res = await api.put(`/note-lists/${listId}/passages/${passageId}`, payload);
    return res.data;
  },

  deletePassage: async (listId, passageId) => {
    const res = await api.delete(`/note-lists/${listId}/passages/${passageId}`);
    return res.data;
  },

  reorderPassages: async (listId, ids) => {
    const res = await api.put(`/note-lists/${listId}/passages/order`, { ids });
    return res.data;
  },

  // [READING] Câu hỏi đọc hiểu của bài đọc (zdocument/reading.md mục 6)
  getQuestions: async (listId, passageId) => {
    const res = await api.get(`/note-lists/${listId}/passages/${passageId}/questions`);
    return res.data;
  },

  saveQuestions: async (listId, passageId, payload) => {
    const res = await api.put(`/note-lists/${listId}/passages/${passageId}/questions`, payload);
    return res.data;
  },

  parseQuestions: async (listId, passageId, type, text) => {
    const res = await api.post(`/note-lists/${listId}/passages/${passageId}/questions/parse`, { type, text });
    return res.data;
  },
};
