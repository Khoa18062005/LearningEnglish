import api from './axiosClient';

export const mediaApi = {
  /** Upload ảnh bài đọc (đã nén WebP ở client) lên Cloudinary CDN và nhận về URL HTTPS */
  uploadPassageImage: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/media/passage-image', formData);
    return res?.data || res;
  },
};
