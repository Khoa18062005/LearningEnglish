import { useMemo } from 'react';
import { computeCompetencyDimensions } from '../utils/profileStatsUtils';

/**
 * CompetencyDetailModal: Hiển thị báo cáo chi tiết khi người dùng nhấn "Chi tiết >"
 * Phân tích trực tiếp từ dữ liệu thực tế của 9 trục năng lực trong kho từ vựng.
 */
export default function CompetencyDetailModal({
  isOpen,
  onClose,
  vocabList = [],
  readingLists = [],
  categories = [],
  wordFamilies = [],
  onOpenAddModal,
}) {
  const dimensions = useMemo(
    () =>
      computeCompetencyDimensions({
        vocabList,
        readingLists,
        categories,
        wordFamilies,
      }),
    [vocabList, readingLists, categories, wordFamilies]
  );

  const summary = useMemo(() => {
    const totalVocab = Array.isArray(vocabList) ? vocabList.length : 0;
    const avgProgress =
      dimensions.length > 0
        ? Math.round(
            dimensions.reduce((sum, d) => sum + d.progress, 0) / dimensions.length
          )
        : 0;
    const activeAxes = dimensions.filter((d) => d.count > 0).length;

    const sortedByCount = [...dimensions].sort((a, b) => b.count - a.count);
    const strongest = sortedByCount[0]?.count > 0 ? sortedByCount[0] : null;

    const sortedByProgressAsc = [...dimensions].sort((a, b) => a.progress - b.progress);
    const weakest = sortedByProgressAsc[0] || null;

    return {
      totalVocab,
      avgProgress,
      activeAxes,
      strongest,
      weakest,
    };
  }, [dimensions, vocabList]);

  if (!isOpen) return null;

  return (
    <div
      /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 max-sm:p-2"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] max-sm:max-h-[calc(100dvh-1rem)] bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-crimson-primary/10 text-crimson-primary flex items-center justify-center font-bold">
              <span className="material-symbols-outlined text-[20px]">analytics</span>
            </div>
            <div>
              <h2 className="font-headline font-bold text-base text-slate-900">
                Báo cáo chi tiết Biểu đồ thống kê
              </h2>
              <p className="text-xs text-slate-500">
                Số liệu thực tế trên 9 trục cơ cấu kho từ vựng của bạn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top Metric Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-red-50/60 border border-red-100 flex flex-col justify-between">
              <span className="text-xs font-semibold text-red-700">Tổng kho từ vựng</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-crimson-primary">
                  {summary.totalVocab}
                </span>
                <span className="text-xs text-red-500">từ & cụm từ</span>
              </div>
              <span className="text-[10px] text-red-600/80 mt-1">
                {summary.activeAxes}/9 trục đã có dữ liệu
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 flex flex-col justify-between">
              <span className="text-xs font-semibold text-blue-700">Mức hoàn thành mục tiêu</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-blue-600">
                  {summary.avgProgress}%
                </span>
                <span className="text-xs text-blue-500">/ 100%</span>
              </div>
              <span className="text-[10px] text-blue-600/80 mt-1">
                Trung bình trên cả 9 trục mục tiêu
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-100 flex flex-col justify-between">
              <span className="text-xs font-semibold text-emerald-700">Trục nổi bật nhất</span>
              <div className="mt-1 flex items-baseline gap-1.5 min-w-0">
                <span className="text-lg font-black text-emerald-600 truncate">
                  {summary.strongest ? summary.strongest.name : 'Chưa có'}
                </span>
                {summary.strongest && (
                  <span className="text-xs font-bold text-emerald-700 shrink-0">
                    ({summary.strongest.count} {summary.strongest.unit})
                  </span>
                )}
              </div>
              <span className="text-[10px] text-emerald-600/80 mt-1 truncate">
                {summary.weakest
                  ? `Cần bổ sung thêm: ${summary.weakest.name}`
                  : 'Hãy bắt đầu thêm từ vựng mới'}
              </span>
            </div>
          </div>

          {/* Competency Breakdown List */}
          <div className="space-y-3">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Chi tiết 9 trục dữ liệu
            </h3>

            <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden bg-white">
              {dimensions.map((item) => (
                <div key={item.id} className="p-4 hover:bg-slate-50/60 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm">
                        {item.name}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {item.en}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${item.statusColor}`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-crimson-primary font-extrabold">
                        {item.count} {item.unit}
                      </span>
                      <span className="text-slate-300">/</span>
                      <span className="text-slate-500 font-semibold">
                        Mục tiêu {item.target}
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-red-500 to-crimson-primary rounded-full transition-all duration-500"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-slate-600 w-9 text-right">
                      {item.progress}%
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{item.comment}</p>
                  <p className="text-[11px] text-amber-800 bg-amber-50/70 px-2.5 py-1 rounded-lg mt-1.5 border border-amber-100 inline-block">
                    <strong>Gợi ý:</strong> {item.recommendation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          {onOpenAddModal ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAddModal();
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>Thêm từ vựng mới</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
