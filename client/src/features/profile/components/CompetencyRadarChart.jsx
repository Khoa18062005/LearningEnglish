import { useState, useMemo, useCallback } from 'react';
import {
  computeCompetencyDimensions,
  computeNiceRadarScale,
} from '../utils/profileStatsUtils';

/**
 * CompetencyRadarChart: Sơ đồ cơ cấu kho từ vựng 9 chiều (Nonagon Radar Matrix)
 * Hiển thị dữ liệu thực tế từ kho từ vựng, danh sách bài đọc, chủ đề và gia đình từ.
 *
 * 9 Trục thể hiện 9 trường thông tin:
 * 1. Danh từ (Nouns)
 * 2. Động từ (Verbs)
 * 3. Tính từ (Adjectives)
 * 4. Trạng từ (Adverbs)
 * 5. Collocation & Cụm từ
 * 6. Idioms & Phrasal Verbs
 * 7. Word Family (Gia đình từ)
 * 8. List vocabulary (Danh sách bài đọc)
 * 9. Topic (Chủ đề từ vựng)
 */
export default function CompetencyRadarChart({
  vocabList = [],
  readingLists = [],
  categories = [],
  wordFamilies = [],
  onOpenDetailModal,
}) {
  const [hoveredDimension, setHoveredDimension] = useState(null);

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

  // Thang đo tự động co giãn theo giá trị thực tế lớn nhất trong 9 trục
  const maxCount = useMemo(
    () => dimensions.reduce((max, d) => Math.max(max, d.count || 0), 0),
    [dimensions]
  );

  const { maxScale, levels } = useMemo(
    () => computeNiceRadarScale(maxCount),
    [maxCount]
  );

  // Thông số toán học cho biểu đồ Nonagon (9 trục)
  const totalAxes = dimensions.length; // 9
  const width = 720;
  const height = 540;
  const centerX = width / 2; // 360
  const centerY = height / 2; // 270
  const radius = 210;
  const labelRadius = 242;

  // Hàm chuyển đổi tọa độ Cực (Polar) sang Descartes (Cartesian)
  const getCoordinates = useCallback(
    (value, index, customRadius = radius) => {
      const angle = ((Math.PI * 2) / totalAxes) * index - Math.PI / 2;
      const clampedValue = Math.max(0, Math.min(value, maxScale));
      const r = (clampedValue / maxScale) * customRadius;
      const x = centerX + r * Math.cos(angle);
      const y = centerY + r * Math.sin(angle);
      return { x, y, angle };
    },
    [totalAxes, maxScale, centerX, centerY, radius]
  );

  // Tạo các vòng đa giác lưới nền 9 cạnh
  const getPolygonPoints = (levelValue) => {
    return dimensions
      .map((_, i) => {
        const { x, y } = getCoordinates(levelValue, i);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  // Tọa độ thực tế của 9 đỉnh trên biểu đồ
  const dataPoints = useMemo(() => {
    return dimensions.map((d, i) => ({
      ...d,
      index: i,
      ...getCoordinates(d.count, i),
    }));
  }, [dimensions, getCoordinates]);

  const dataPolygonPoints = useMemo(() => {
    return dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  }, [dataPoints]);

  const hasAnyData = maxCount > 0;
  const totalVocabCount = Array.isArray(vocabList) ? vocabList.length : 0;

  return (
    <div className="h-full bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] p-5 flex flex-col justify-between relative overflow-hidden group/chart hover:shadow-md transition-all duration-200">
      {/* Top Header Row (Title & Actions) */}
      {/* [MOBILE] max-sm:flex-row max-sm:items-center: giữ "Biểu đồ thống kê" và "Chi tiết" trên cùng 1 hàng */}
      <div className="flex flex-col max-sm:flex-row max-sm:items-center sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 relative min-w-0">
          <h2 className="font-headline text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Biểu đồ thống kê</span>
          </h2>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2.5 self-end max-sm:self-auto sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onOpenDetailModal}
            className="inline-flex items-center gap-0.5 text-xs font-bold text-crimson-primary hover:text-crimson-dark transition-colors cursor-pointer group/link pl-1"
          >
            <span>Chi tiết</span>
            <span className="material-symbols-outlined text-[16px] group-hover/link:translate-x-0.5 transition-transform">
              chevron_right
            </span>
          </button>
        </div>
      </div>

      {/* Main Radar Chart Visualization Area */}
      <div className="relative flex-1 flex flex-col items-center justify-center py-1 min-h-0 w-full">
        {/* SVG Radar Chart (Nonagon 9 Đỉnh) */}
        <div className="relative w-full max-w-[760px] aspect-[720/540] max-h-[530px] flex items-center justify-center">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full max-h-full object-contain overflow-visible select-none drop-shadow-xs"
          >
            <defs>
              {/* Red / Crimson Gradient cho vùng dữ liệu thực tế */}
              <linearGradient id="redRadarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#E31E24" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#FDA4AF" stopOpacity="0.12" />
              </linearGradient>

              {/* Glowing filter cho vùng dữ liệu đỏ */}
              <filter id="glowRed" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* 1. Lớp nền đa giác xen kẽ (vẽ từ ngoài vào trong) */}
            {levels
              .slice()
              .reverse()
              .map((lvl, idx) => {
                const points = getPolygonPoints(lvl);
                const isEven = idx % 2 === 0;
                return (
                  <polygon
                    key={`bg-${lvl}`}
                    points={points}
                    fill={isEven ? '#F8FAFC' : '#FFFFFF'}
                  />
                );
              })}

            {/* 2. Khung lưới đa giác 9 cạnh theo từng mức thang đo */}
            {levels.map((lvl) => {
              const points = getPolygonPoints(lvl);
              return (
                <polygon
                  key={`wireframe-${lvl}`}
                  points={points}
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth={lvl === maxScale ? '1.5' : '1.2'}
                  className="transition-colors"
                />
              );
            })}

            {/* 3. 9 Trục nan quạt (Spokes) nối từ tâm ra 9 đỉnh */}
            {dimensions.map((d, i) => {
              const { x, y } = getCoordinates(maxScale, i);
              const isHovered = hoveredDimension?.id === d.id;
              return (
                <line
                  key={`spoke-${i}`}
                  x1={centerX}
                  y1={centerY}
                  x2={x}
                  y2={y}
                  stroke={isHovered ? '#E31E24' : '#CBD5E1'}
                  strokeWidth={isHovered ? '1.8' : '1.2'}
                  strokeOpacity={isHovered ? 0.65 : 1}
                  className="transition-all duration-150"
                />
              );
            })}

            {/* Vạch chia mức thang đo - Trục xoay nghiêng từ tâm sang phải -70° */}
            {levels.map((lvl) => {
              const r = (lvl / maxScale) * radius;
              const rotatedAngleRad = (-70 * Math.PI) / 180;
              const x = centerX + r * Math.cos(rotatedAngleRad);
              const y = centerY + r * Math.sin(rotatedAngleRad) + 3.5;

              return (
                <g key={`lvl-${lvl}`}>
                  <text
                    x={x}
                    y={y}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#64748B"
                    stroke="#FFFFFF"
                    strokeWidth="3"
                    paintOrder="stroke fill"
                    strokeLinejoin="round"
                    className="select-none pointer-events-none"
                  >
                    {lvl}
                  </text>
                </g>
              );
            })}

            {/* VÙNG DỮ LIỆU THỰC TẾ (DOL Red #E31E24) */}
            <g className="transition-opacity duration-300">
              {hasAnyData && (
                <polygon
                  points={dataPolygonPoints}
                  fill="url(#redRadarGradient)"
                  stroke="#E31E24"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                  filter="url(#glowRed)"
                  className="transition-all duration-500"
                />
              )}

              {/* Các đỉnh dữ liệu thực tế */}
              {dataPoints.map((pt) => {
                const isHovered = hoveredDimension?.id === pt.id;
                const isZero = pt.count === 0;
                return (
                  <g
                    key={`ring-node-${pt.id}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDimension(pt)}
                    onMouseLeave={() => setHoveredDimension(null)}
                  >
                    {/* Vùng cảm ứng chuột mở rộng */}
                    {!isZero && <circle cx={pt.x} cy={pt.y} r={16} fill="transparent" />}

                    {/* Vầng sáng viền khi hover */}
                    {isHovered && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={12}
                        fill="#FDA4AF"
                        fillOpacity={0.4}
                        className="pointer-events-none"
                      />
                    )}

                    {/* Chấm tròn đỉnh chính (chỉ vẽ nổi bật nếu > 0 hoặc đang hover) */}
                    {(!isZero || isHovered) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 7.5 : 5}
                        fill="#FFFFFF"
                        stroke="#E31E24"
                        strokeWidth={isHovered ? 3.5 : 2.5}
                        className="pointer-events-none transition-all duration-150"
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* Điểm tâm trung tâm */}
            <circle cx={centerX} cy={centerY} r={4} fill="#E31E24" opacity="0.7" />

            {/* 9 Nhãn chữ hiển thị Tên trường quanh viền */}
            {dimensions.map((d, i) => {
              const { x, y, angle } = getCoordinates(maxScale, i, labelRadius);
              const isHovered = hoveredDimension?.id === d.id;

              const cos = Math.cos(angle);
              let textAnchor = 'middle';
              if (cos > 0.25) textAnchor = 'start';
              else if (cos < -0.25) textAnchor = 'end';

              const sin = Math.sin(angle);
              const dy = sin > 0.6 ? 16 : sin < -0.6 ? -6 : 4;

              return (
                <g
                  key={`label-${d.id}`}
                  className="cursor-pointer group/axis"
                  onMouseEnter={() => setHoveredDimension(dataPoints[i])}
                  onMouseLeave={() => setHoveredDimension(null)}
                >
                  <text
                    x={x}
                    y={y + dy}
                    textAnchor={textAnchor}
                    fontSize="12.5"
                    fontWeight={isHovered ? '800' : '650'}
                    fill={isHovered ? '#BA0013' : '#334155'}
                    className="transition-colors duration-150 select-none"
                  >
                    {d.name}
                  </text>
                </g>
              );
            })}

            {/* Floating Number Badge on Hovered Node */}
            {hoveredDimension && (() => {
              const pt = dataPoints.find((item) => item.id === hoveredDimension.id);
              if (!pt) return null;
              const { x, y } = pt;
              const countVal = pt.count ?? 0;
              const countStr = `${countVal} ${pt.unit}`;
              const badgeWidth = Math.max(54, countStr.length * 7.2 + 20);
              const badgeHeight = 25;
              const badgeY = y - 35;

              return (
                <g key="hover-number-badge" className="pointer-events-none select-none">
                  {/* Shadow */}
                  <rect
                    x={x - badgeWidth / 2}
                    y={badgeY + 2}
                    width={badgeWidth}
                    height={badgeHeight}
                    rx={6}
                    fill="#000000"
                    opacity={0.15}
                  />
                  {/* Badge pill */}
                  <rect
                    x={x - badgeWidth / 2}
                    y={badgeY}
                    width={badgeWidth}
                    height={badgeHeight}
                    rx={6}
                    fill="#E31E24"
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                  {/* Triangle pointer pointing down to node */}
                  <polygon
                    points={`${x - 4},${badgeY + badgeHeight} ${x + 4},${badgeY + badgeHeight} ${x},${badgeY + badgeHeight + 5}`}
                    fill="#E31E24"
                  />
                  {/* Value text */}
                  <text
                    x={x}
                    y={badgeY + 16.5}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="800"
                    fill="#FFFFFF"
                  >
                    {countStr}
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>
      </div>

      {/* Bottom Summary Pill */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
        {!hasAnyData && (
          <span className="text-[11px] text-slate-400 font-medium">
            Chưa có dữ liệu — Hãy thêm từ vựng, danh sách hoặc chủ đề
          </span>
        )}

        {/* Tổng dung lượng kho - Màu đỏ */}
        <div className="inline-flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-slate-500 font-medium">Tổng kho từ vựng:</span>
          <span className="px-2.5 py-0.5 rounded-lg bg-red-50 text-crimson-primary border border-red-200 font-extrabold text-xs shadow-xs">
            {totalVocabCount} từ vựng & cụm từ
          </span>
        </div>
      </div>
    </div>
  );
}
