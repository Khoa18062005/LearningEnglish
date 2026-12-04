import { useState, useMemo, useRef, useEffect } from 'react';

/**
 * Format a JS Date object into a local YYYY-MM-DD key (avoids UTC shift from toISOString).
 */
const formatLocalDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Extract local YYYY-MM-DD date key from a vocabulary item.
 * Handles:
 * - Spring Boot LocalDateTime strings without timezone (e.g. "2026-11-29T20:30:15")
 * - ISO timestamps with Z or timezone offset
 * - MongoDB 24-hex ObjectId timestamps
 * - Numeric epoch ms IDs
 */
const getItemDateKey = (item) => {
  if (!item) return null;
  const raw = item.createdAt || item.createdDate || item.date;
  if (raw) {
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      const hasTimezone = /(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
      const datePrefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
      if (datePrefixMatch && !hasTimezone) {
        return datePrefixMatch[1];
      }
    }
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return formatLocalDateKey(d);
    }
  }

  if (typeof item.id === 'string' && /^[0-9a-fA-F]{24}$/.test(item.id)) {
    const timestamp = parseInt(item.id.substring(0, 8), 16) * 1000;
    const d = new Date(timestamp);
    if (!isNaN(d.getTime())) {
      return formatLocalDateKey(d);
    }
  }

  if (typeof item.id === 'number' && item.id > 1650000000000 && item.id < 2500000000000) {
    const d = new Date(item.id);
    if (!isNaN(d.getTime())) {
      return formatLocalDateKey(d);
    }
  }

  return null;
};

const getYearFromDateString = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const match = raw.trim().match(/^(\d{4})-/);
    if (match) return parseInt(match[1], 10);
  }
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d.getFullYear();
};

/**
 * VocabActivityHeatmap: Biểu đồ nhiệt tích lũy từ vựng thực tế theo ngày (GitHub Contribution Graph)
 * - Hiển thị 100% dữ liệu thực tế từ danh sách từ vựng (`vocabList`) của người dùng
 * - Tự động xác định năm hiện tại và danh sách năm có dữ liệu
 * - Tooltip chi tiết số lượng và tên các từ vựng đã tạo trong từng ngày
 */
export default function VocabActivityHeatmap({
  vocabList = [],
  currentUser,
}) {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [showYearDropdown, setShowYearDropdown] = useState(false);
  const [hoveredCell, setHoveredCell] = useState(null);
  const [hoveredScale, setHoveredScale] = useState(null);

  const containerRef = useRef(null);
  const scaleContainerRef = useRef(null);
  const yearDropdownRef = useRef(null);
  // [MOBILE] Trên màn hình hẹp, heatmap cuộn ngang: tự cuộn tới cuối để thấy các tuần gần nhất
  const heatmapScrollRef = useRef(null);
  useEffect(() => {
    const el = heatmapScrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = el.scrollWidth;
    }
  }, []);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (yearDropdownRef.current && !yearDropdownRef.current.contains(e.target)) {
        setShowYearDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Gom nhóm từ vựng thực tế theo ngày (YYYY-MM-DD theo giờ địa phương)
  const realVocabMap = useMemo(() => {
    const map = {};
    (vocabList || []).forEach((item) => {
      const key = getItemDateKey(item);
      if (key) {
        if (!map[key]) {
          map[key] = { count: 0, words: [] };
        }
        map[key].count += 1;
        if (item.word && !map[key].words.includes(item.word)) {
          map[key].words.push(item.word);
        }
      }
    });
    return map;
  }, [vocabList]);

  // Danh sách năm khả dụng dựa trên năm hiện tại, năm tạo tài khoản và dữ liệu thực tế
  const availableYears = useMemo(() => {
    let minYear = currentYear;
    const joinedYear = getYearFromDateString(currentUser?.createdAt);
    if (joinedYear && joinedYear <= currentYear && joinedYear >= 2020) {
      minYear = Math.min(minYear, joinedYear);
    }

    Object.keys(realVocabMap).forEach((dateKey) => {
      const y = parseInt(dateKey.slice(0, 4), 10);
      if (!isNaN(y) && y >= 2020 && y <= currentYear) {
        minYear = Math.min(minYear, y);
      }
    });

    const years = [];
    for (let y = currentYear; y >= minYear; y -= 1) {
      years.push(y);
    }
    return years.length > 0 ? years : [currentYear];
  }, [currentYear, currentUser?.createdAt, realVocabMap]);

  // Đảm bảo năm hiển thị luôn nằm trong availableYears mà không cần setState trong effect
  const activeYear = availableYears.includes(selectedYear)
    ? selectedYear
    : availableYears[0];

  // Tính toán lưới lịch trọn năm dương lịch cho năm được chọn
  const { weeks, monthLabels, totalCountForYear, activeDaysCount } = useMemo(() => {
    const now = new Date();
    const todayKey = formatLocalDateKey(now);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const jan1 = new Date(activeYear, 0, 1);
    const startDate = new Date(jan1);
    startDate.setDate(jan1.getDate() - jan1.getDay());

    const dec31 = new Date(activeYear, 11, 31);
    const endDate = new Date(dec31);
    endDate.setDate(dec31.getDate() + (6 - dec31.getDay()));

    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];

    const weeksArr = [];
    const cur = new Date(startDate);
    let total = 0;
    let activeDays = 0;
    let col = 0;

    while (cur <= endDate && col < 54) {
      const daysInWeek = [];
      for (let row = 0; row < 7; row++) {
        const dateObj = new Date(cur);
        const dateStr = formatLocalDateKey(dateObj);
        const isOutsideYear = dateObj.getFullYear() !== activeYear;
        const isFuture = !isOutsideYear && dateObj > todayEnd;
        const isToday = !isOutsideYear && dateStr === todayKey;

        const realData = !isOutsideYear && !isFuture ? realVocabMap[dateStr] : null;
        const count = realData ? realData.count : 0;
        const words = realData ? realData.words : [];

        if (!isOutsideYear && !isFuture && count > 0) {
          total += count;
          activeDays += 1;
        }

        let level = 0;
        if (count >= 30) {
          level = 4;
        } else if (count >= 20) {
          level = 3;
        } else if (count >= 10) {
          level = 2;
        } else if (count >= 1) {
          level = 1;
        }

        daysInWeek.push({
          dateStr,
          dateObj,
          dayOfWeek: row,
          count,
          words,
          level,
          isOutsideYear,
          isFuture,
          isToday,
          col,
          row,
        });

        cur.setDate(cur.getDate() + 1);
      }
      weeksArr.push(daysInWeek);
      col += 1;
    }

    // Nhãn tháng hàng trên (chỉ tính các ngày thuộc selectedYear)
    const labels = [];
    let lastMonth = -1;
    let lastCol = -10;

    weeksArr.forEach((days, colIdx) => {
      const inYearDay = days.find((d) => !d.isOutsideYear && d.dateObj.getDate() <= 7) ||
        days.find((d) => !d.isOutsideYear);
      if (!inYearDay) return;
      const m = inYearDay.dateObj.getMonth();
      if (m !== lastMonth && colIdx - lastCol >= 2) {
        labels.push({ col: colIdx, name: monthNames[m] });
        lastMonth = m;
        lastCol = colIdx;
      }
    });

    return {
      weeks: weeksArr,
      monthLabels: labels,
      totalCountForYear: total,
      activeDaysCount: activeDays,
    };
  }, [activeYear, realVocabMap]);

  // Hệ màu LexiconVocab Crimson
  const currentColors = {
    0: '#F1F5F9', // Xám nền trung tính (0 từ)
    1: '#FECDD3', // Đỏ hồng phấn nhẹ (1 - 9 từ)
    2: '#FB7185', // Đỏ san hô tươi (10 - 19 từ)
    3: '#E11D48', // Đỏ thắm LexiconVocab (20 - 29 từ)
    4: '#9F1239', // Đỏ bordeaux thẫm (30+ từ)
    badgeWord: 'text-rose-300',
  };

  // Thang đo mức độ đóng góp khớp chính xác với logic tính level
  const scaleLevelDetails = [
    {
      level: 0,
      minLabel: '0 từ',
      rangeLabel: 'Chưa có từ vựng',
    },
    {
      level: 1,
      minLabel: 'Tối thiểu 1 từ',
      rangeLabel: '1 - 9 từ / ngày',
    },
    {
      level: 2,
      minLabel: 'Tối thiểu 10 từ',
      rangeLabel: '10 - 19 từ / ngày',
    },
    {
      level: 3,
      minLabel: 'Tối thiểu 20 từ',
      rangeLabel: '20 - 29 từ / ngày',
    },
    {
      level: 4,
      minLabel: 'Tối thiểu 30 từ',
      rangeLabel: '30+ từ / ngày',
    },
  ];

  // Xử lý hover từng ô ngày trong lưới SVG (kèm kẹp tọa độ ngang để không tràn mép thẻ)
  const handleCellMouseEnter = (e, day) => {
    if (day.isOutsideYear || day.isFuture) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const containerRect = containerRef.current
      ? containerRef.current.getBoundingClientRect()
      : { left: 0, top: 0, width: 900 };

    const weekdayNames = [
      'Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy',
    ];
    const d = day.dateObj;
    const formattedDate = `${weekdayNames[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;

    const rawX = rect.left - containerRect.left + rect.width / 2;
    const clampedX = Math.max(115, Math.min(containerRect.width - 115, rawX));

    setHoveredCell({
      x: clampedX,
      y: rect.top - containerRect.top,
      count: day.count,
      formattedDate,
      words: day.words,
      isToday: day.isToday,
    });
  };

  const handleCellMouseLeave = () => {
    setHoveredCell(null);
  };

  // Xử lý hover khối màu trong thang đo Less -> More ở chân thẻ
  const handleScaleMouseEnter = (e, item) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const parentRect = scaleContainerRef.current
      ? scaleContainerRef.current.getBoundingClientRect()
      : { left: 0, top: 0 };

    setHoveredScale({
      x: rect.left - parentRect.left + rect.width / 2,
      level: item.level,
      minLabel: item.minLabel,
      rangeLabel: item.rangeLabel,
      color: currentColors[item.level] || currentColors[0],
    });
  };

  const handleScaleMouseLeave = () => {
    setHoveredScale(null);
  };

  const svgWidth = 36 + weeks.length * 17;

  return (
    <div className="w-full font-sans select-none" ref={containerRef}>
      {/* ======================================================== */}
      {/* THẺ TRẮNG CHỨA BIỂU ĐỒ HEATMAP & MENU DROPDOWN CHỌN NĂM   */}
      {/* ======================================================== */}
      <div className="w-full bg-white rounded-xl border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] p-4 sm:p-5 relative">
        {/* HÀNG HEADER TRONG THẺ: TIÊU ĐỀ + MENU DROPDOWN CHỌN NĂM */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-crimson-primary animate-pulse" />
            <h3 className="font-bold text-xs sm:text-sm text-slate-800 tracking-tight">
              Ma trận tích lũy từ vựng theo ngày
            </h3>
          </div>

          {/* Menu Dropdown chọn năm */}
          <div className="relative" ref={yearDropdownRef}>
            <button
              type="button"
              onClick={() => setShowYearDropdown(!showYearDropdown)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer hover:border-slate-300"
            >
              <span className="material-symbols-outlined text-[15px] text-crimson-primary">
                calendar_month
              </span>
              <span>Năm {activeYear}</span>
              <span
                className={`material-symbols-outlined text-[16px] text-slate-400 transition-transform duration-150 ${
                  showYearDropdown ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* Dropdown Menu */}
            {showYearDropdown && (
              <div className="absolute right-0 top-full mt-1.5 w-36 bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 z-40 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Chọn năm
                </div>
                {availableYears.map((year) => {
                  const isSelected = activeYear === year;
                  return (
                    <button
                      key={`year-opt-${year}`}
                      type="button"
                      onClick={() => {
                        setSelectedYear(year);
                        setShowYearDropdown(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        isSelected
                          ? 'bg-red-50 text-crimson-primary font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>Năm {year}</span>
                      {isSelected && (
                        <span className="material-symbols-outlined text-[15px] text-crimson-primary">
                          check
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* LƯỚI BIỂU ĐỒ HEATMAP */}
        <div ref={heatmapScrollRef} className="w-full overflow-x-auto py-4 sm:py-5 flex items-center">
          <div className="min-w-[860px] w-full">
            <svg
              width="100%"
              viewBox={`0 0 ${svgWidth} 140`}
              className="w-full h-auto overflow-visible"
            >
              {/* 1. Nhãn thứ (Mon, Wed, Fri) bên trái */}
              <g className="text-[10px] font-medium fill-slate-400 select-none">
                <text x="0" y="46" dominantBaseline="middle">
                  Mon
                </text>
                <text x="0" y="80" dominantBaseline="middle">
                  Wed
                </text>
                <text x="0" y="114" dominantBaseline="middle">
                  Fri
                </text>
              </g>

              {/* 2. Nhãn tháng ở hàng trên */}
              <g className="text-[10px] font-medium fill-slate-500 select-none">
                {monthLabels.map((lbl, idx) => {
                  const x = 36 + lbl.col * 17;
                  return (
                    <text key={`month-${idx}`} x={x} y="11" textAnchor="start">
                      {lbl.name}
                    </text>
                  );
                })}
              </g>

              {/* 3. Lưới ô vuông các tuần x 7 ngày */}
              <g transform="translate(36, 22)">
                {weeks.map((week, colIdx) => (
                  <g key={`week-${colIdx}`} transform={`translate(${colIdx * 17}, 0)`}>
                    {week.map((day) => {
                      if (day.isOutsideYear) {
                        return null;
                      }

                      const y = day.row * 17;
                      const fill = day.isFuture
                        ? '#F8FAFC'
                        : currentColors[day.level] || currentColors[0];

                      const strokeColor = day.isToday
                        ? '#E11D48'
                        : day.isFuture
                        ? '#E2E8F0'
                        : 'rgba(27,31,35,0.06)';

                      return (
                        <rect
                          key={`cell-${day.dateStr}`}
                          x="0"
                          y={y}
                          width="13.5"
                          height="13.5"
                          rx="2.5"
                          fill={fill}
                          className={`transition-all duration-100 ${
                            day.isFuture
                              ? 'opacity-40 cursor-default'
                              : 'cursor-pointer hover:stroke-slate-900 hover:stroke-[1.5px]'
                          }`}
                          stroke={strokeColor}
                          strokeWidth={day.isToday ? '1.5' : '1'}
                          onMouseEnter={(e) => handleCellMouseEnter(e, day)}
                          onMouseLeave={handleCellMouseLeave}
                        />
                      );
                    })}
                  </g>
                ))}
              </g>
            </svg>
          </div>
        </div>

        {/* ======================================================== */}
        {/* CHÂN KHUNG: THỐNG KÊ NĂM + THANG ĐO MÀU (LESS -> MORE)   */}
        {/* ======================================================== */}
        <div className="pt-3 border-t border-slate-100/90 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
            <span className="font-bold text-slate-700">{totalCountForYear}</span>
            <span>từ vựng trong năm {activeYear}</span>
            <span className="text-slate-300">•</span>
            <span className="font-bold text-slate-700">{activeDaysCount}</span>
            <span>ngày hoạt động</span>
          </div>

          {/* Thang đo mức độ màu (Less -> More) bên phải kèm Tooltip */}
          <div
            className="relative flex items-center gap-1.5 select-none"
            ref={scaleContainerRef}
          >
            <span className="text-[11px] text-slate-400 font-medium mr-1">Less</span>
            {scaleLevelDetails.map((item) => (
              <div
                key={`scale-${item.level}`}
                onMouseEnter={(e) => handleScaleMouseEnter(e, item)}
                onMouseLeave={handleScaleMouseLeave}
                className="w-3.5 h-3.5 rounded-[3px] border border-black/10 cursor-pointer transition-all duration-150 hover:scale-125 hover:shadow-sm"
                style={{ backgroundColor: currentColors[item.level] }}
                title={`${item.minLabel} (${item.rangeLabel})`}
              />
            ))}
            <span className="text-[11px] text-slate-400 font-medium ml-1">More</span>

            {/* Tooltip nổi khi hover từng khối màu trong thang đo */}
            {hoveredScale && (
              <div
                className="absolute bottom-full mb-2.5 -translate-x-1/2 z-50 pointer-events-none bg-slate-900/95 backdrop-blur-xs text-white text-xs px-2.5 py-1.5 rounded-lg shadow-xl border border-slate-700/80 whitespace-nowrap animate-in fade-in duration-100 flex items-center gap-2"
                style={{ left: `${hoveredScale.x}px` }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-[2px] shrink-0 border border-white/20"
                  style={{ backgroundColor: hoveredScale.color }}
                />
                <div className="flex items-center gap-1.5 leading-none">
                  <span className="font-bold text-white text-[11px]">
                    {hoveredScale.minLabel}
                  </span>
                  <span className="text-slate-300 text-[10px]">
                    ({hoveredScale.rangeLabel})
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ======================================================== */}
        {/* TOOLTIP NỔI KHI HOVER CELL                               */}
        {/* ======================================================== */}
        {hoveredCell && (
          <div
            className="absolute z-50 pointer-events-none -translate-x-1/2 -translate-y-full -mt-2 bg-slate-900/95 backdrop-blur-xs text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-slate-700/80 whitespace-nowrap animate-in fade-in duration-100"
            style={{
              left: `${hoveredCell.x}px`,
              top: `${hoveredCell.y}px`,
            }}
          >
            <div className="font-bold flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  backgroundColor:
                    hoveredCell.count > 0 ? currentColors[3] : currentColors[0],
                }}
              />
              <span>
                {hoveredCell.count > 0
                  ? `${hoveredCell.count} từ vựng được tạo`
                  : 'Không có từ vựng nào'}
              </span>
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5">
              {hoveredCell.formattedDate}
              {hoveredCell.isToday ? ' (Hôm nay)' : ''}
            </div>
            {hoveredCell.words && hoveredCell.words.length > 0 && (
              <div
                className={`text-[10px] ${currentColors.badgeWord} mt-1 max-w-[220px] truncate border-t border-slate-700/80 pt-1`}
              >
                {hoveredCell.words.slice(0, 3).join(', ')}
                {hoveredCell.words.length > 3 && ` +${hoveredCell.words.length - 3} từ khác`}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
