// [READING] Chia sẻ bài đọc bằng mã (zdocument/reading.md mục 14.7)
import api from './axiosClient';

const ownerPath = (listId, passageId) => `/note-lists/${listId}/passages/${passageId}/share-code`;

export const readingShareApi = {
  getShareCode: async (listId, passageId) => {
    const res = await api.get(ownerPath(listId, passageId));
    return res.data || null;
  },

  createShareCode: async (listId, passageId) => {
    const res = await api.post(ownerPath(listId, passageId), {});
    return res.data;
  },

  regenerateShareCode: async (listId, passageId) => {
    const res = await api.post(`${ownerPath(listId, passageId)}/regenerate`, {});
    return res.data;
  },

  revokeShareCode: async (listId, passageId) => {
    const res = await api.delete(ownerPath(listId, passageId));
    return res.data;
  },

  // Mã gửi trong body (không đặt trên URL) để không lọt vào log và lịch sử trình duyệt
  previewSharedPassage: async (code) => {
    const res = await api.post('/shared-passages/preview', { code });
    return res.data;
  },

  /** payload: { code, targetListId } hoặc { code, newList: { title, folderId } } */
  redeemSharedPassage: async (payload) => {
    const res = await api.post('/shared-passages/redeem', payload);
    return res.data;
  },
};

export default readingShareApi;
