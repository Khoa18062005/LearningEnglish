/**
 * Ctrl/Cmd + Enter khi con trỏ còn ở trong một ô đang gõ dở:
 * rời khỏi ô để chốt chữ đang soạn (bộ gõ Telex) và chạy các xử lý khi rời ô,
 * rồi mới chạy hành động lưu ở lượt sau, khi React đã cập nhật state mới nhất.
 */
export function commitActiveInputThen(action) {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (active && active !== document.body && typeof active.blur === 'function') {
    active.blur();
  }
  setTimeout(action, 0);
}

/** Gửi form như khi bấm nút submit (chạy onSubmit của lần render mới nhất) */
export function submitFormSoon(form) {
  commitActiveInputThen(() => {
    if (!form || !form.isConnected) return;
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
}
