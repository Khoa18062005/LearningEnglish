import React, { useEffect, useRef } from 'react';
import VocabCard from './VocabCard';

/**
 * VocabDetailModal: Modal hiển thị nhanh thẻ từ vựng đầy đủ của một từ liên quan (như lease khi click từ thẻ hire)
 * Giữ nguyên đầy đủ tính năng: phát âm, pattern, collocation, ví dụ, chỉnh sửa...
 */
export default function VocabDetailModal({
  isOpen,
  vocab,
  vocabList = [],
  onClose,
  onPronounce,
  onEdit,
  onDelete,
  onSelectRelatedWord,
  onOpenRelatedGroup,
  onSelectReadingList,
  onMergeCollocation,
  stacked = false,
}) {
  const modalRef = useRef(null);

  // Close on ESC (Chỉ đóng nếu không có modal lớp trên như AddVocabModal z-[60] đang mở)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        // Chế độ xem nhanh nằm trên form chỉnh sửa: ESC chỉ đóng lớp này
        if (stacked) {
          e.stopImmediatePropagation();
          onClose();
          return;
        }
        const higherModal = document.querySelector('.z-\\[60\\], .z-\\[70\\], .z-\\[80\\]');
        if (higherModal) return;
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, stacked]);

  if (!isOpen || !vocab) return null;

  // Lấy dữ liệu mới nhất từ vocabList nếu từ vừa được chỉnh sửa
  const activeVocab =
    (vocabList || []).find(
      (v) =>
        (v.id && vocab?.id && String(v.id) === String(vocab.id)) ||
        ((v.word || '').trim().toLowerCase() === (vocab?.word || '').trim().toLowerCase())
    ) || vocab;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-stacked-detail={stacked ? 'true' : undefined}
      className={`fixed inset-0 ${stacked ? 'z-[70]' : 'z-[58]'} flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 max-sm:p-2`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
        className="w-full max-w-[1240px] max-h-[92vh] overflow-y-auto rounded-2xl sm:rounded-3xl shadow-2xl custom-scrollbar animate-in zoom-in-95 duration-200 max-sm:max-h-[calc(100dvh-1rem)] max-lg:overscroll-contain"
      >
        <VocabCard
          vocab={activeVocab}
          vocabList={vocabList}
          onPronounce={onPronounce}
          onEdit={onEdit ? (v) => onEdit(v) : undefined}
          onDelete={
            onDelete
              ? (id) => {
                  onClose();
                  onDelete(id);
                }
              : undefined
          }
          onSelectRelatedWord={onSelectRelatedWord}
          onOpenRelatedGroup={onOpenRelatedGroup}
          onSelectReadingList={
            onSelectReadingList
              ? (listId) => {
                  onClose();
                  onSelectReadingList(listId);
                }
              : undefined
          }
          onMergeCollocation={onMergeCollocation}
          onClose={onClose}
          showReadingList={true}
        />
      </div>
    </div>
  );
}
