/**
 * Danh sách bài đọc chứa một từ vựng (một từ thuộc được nhiều danh sách).
 * Ưu tiên dữ liệu đầy đủ từ server (noteLists / noteListIds); readingListId chỉ là dữ liệu cũ 1 danh sách.
 */
export function getVocabNoteListIds(vocab) {
  if (!vocab) return [];
  const unique = (ids) => Array.from(new Set(ids.filter((id) => id != null && id !== '').map(String)));

  if (Array.isArray(vocab.noteLists) && vocab.noteLists.length > 0) {
    return unique(vocab.noteLists.map((nl) => (nl && typeof nl === 'object' ? nl.id : nl)));
  }
  if (Array.isArray(vocab.noteListIds) && vocab.noteListIds.length > 0) {
    return unique(vocab.noteListIds);
  }
  const single = vocab.readingListId ?? vocab.noteListId;
  return single != null && single !== '' ? [String(single)] : [];
}

export function vocabInList(vocab, listId) {
  if (listId == null) return false;
  return getVocabNoteListIds(vocab).includes(String(listId));
}
