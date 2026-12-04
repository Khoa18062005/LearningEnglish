// [MOBILE] Hook dùng chung để phân biệt điện thoại / thiết bị cảm ứng (xem zdocument/responsive.md mục 1.4)
import { useEffect, useRef, useState } from 'react';

export const COMPACT_LAYOUT_QUERY = '(max-width: 1023.98px)';
export const MOBILE_QUERY = '(max-width: 639.98px)';
export const TOUCH_QUERY = '(hover: none)';

const matchQuery = (query) =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;

/** Kiểm tra tức thời (dùng trong handler / khởi tạo state) */
export const isCompactLayout = () => matchQuery(COMPACT_LAYOUT_QUERY);
export const isMobileLayout = () => matchQuery(MOBILE_QUERY);
export const isTouchDevice = () => matchQuery(TOUCH_QUERY);

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => matchQuery(query));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Thiết bị đang dùng sidebar dạng ngăn kéo (cùng mốc lg của layout hiện tại) */
export const useIsCompactLayout = () => useMediaQuery(COMPACT_LAYOUT_QUERY);
/** Điện thoại dọc (< 640px, cùng mốc max-sm:) */
export const useIsMobile = () => useMediaQuery(MOBILE_QUERY);
/** Màn hình cảm ứng, không có chuột */
export const useIsTouch = () => useMediaQuery(TOUCH_QUERY);

/**
 * [MOBILE] Giữ modal khớp đúng vùng nhìn thấy khi bàn phím ảo bật trên điện thoại (< 640px).
 *
 * Cách làm (không setState, 0 re-render):
 * - Lớp phủ tối giữ nguyên `fixed inset-0` phủ kín màn hình, nên không còn dải trang nền chưa làm tối
 *   lộ ra giữa modal và bàn phím.
 * - Chỉ khung modal (phần tử con đầu tiên của lớp phủ) được đặt chiều cao = window.visualViewport.height
 *   và dịch xuống theo visualViewport.offsetTop, nên luôn nằm gọn trong phần nhìn thấy phía trên bàn phím.
 * - Ô đang nhập được cuộn vào giữa vùng thân modal (phần tử có `data-mobile-scroll-body`) ngay lập tức,
 *   không dùng cuộn mượt, để không bị nút "Lưu" che và không giật.
 * - Không đổi chiều cao html/body/#root và không gọi window.scrollTo: tránh giành cuộn với iOS Safari.
 */
export function useMobileModalViewportRef(enabled = true) {
  const isMobile = useIsMobile();
  const overlayRef = useRef(null);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return undefined;
    const card = overlay.firstElementChild;

    const resetCard = () => {
      if (!card) return;
      card.style.removeProperty('height');
      card.style.removeProperty('max-height');
      card.style.removeProperty('transform');
    };

    if (!enabled || !isMobile || typeof window === 'undefined' || !window.visualViewport || !card) {
      resetCard();
      return undefined;
    }

    const vv = window.visualViewport;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevScrollY = window.scrollY;
    // Chỉ khóa cuộn trang nền
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    // Khoảng cách trên/dưới giữa khung modal và mép vùng nhìn thấy (khớp max-sm:p-2 = 8px)
    const GAP = 8;
    let lastHeight = -1;
    let lastOffsetTop = -1;

    const keepFocusedFieldVisible = () => {
      const active = document.activeElement;
      if (!active || !card.contains(active)) return;
      if (!active.matches('input, textarea, select, [contenteditable="true"]')) return;
      const scrollBody = active.closest('[data-mobile-scroll-body]');
      if (!scrollBody) return;
      const bodyRect = scrollBody.getBoundingClientRect();
      const fieldRect = active.getBoundingClientRect();
      const margin = 24;
      if (fieldRect.bottom > bodyRect.bottom - margin) {
        scrollBody.scrollTop += fieldRect.bottom - bodyRect.bottom + margin;
      } else if (fieldRect.top < bodyRect.top + margin) {
        scrollBody.scrollTop -= bodyRect.top + margin - fieldRect.top;
      }
    };

    const applyViewport = () => {
      const height = Math.max(200, Math.round(vv.height) - GAP * 2);
      const heightChanged = height !== lastHeight;
      if (heightChanged) {
        lastHeight = height;
        card.style.setProperty('height', `${height}px`);
        card.style.setProperty('max-height', `${height}px`);
      }
      const offsetTop = Math.max(0, Math.round(vv.offsetTop));
      if (offsetTop !== lastOffsetTop) {
        lastOffsetTop = offsetTop;
        if (offsetTop > 0) {
          card.style.setProperty('transform', `translate3d(0, ${offsetTop}px, 0)`);
        } else {
          card.style.removeProperty('transform');
        }
      }
      // Chỉ canh lại ô nhập khi bàn phím bật/tắt/đổi cỡ, không giành cuộn khi người dùng đang tự vuốt
      if (heightChanged) keepFocusedFieldVisible();
    };

    // Khi chuyển ô: đợi Safari đổi bàn phím xong (1 khung hình) rồi canh ô vào vùng nhìn thấy
    let focusFrame = 0;
    const onFocusIn = () => {
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(keepFocusedFieldVisible);
    };

    applyViewport();
    vv.addEventListener('resize', applyViewport);
    vv.addEventListener('scroll', applyViewport);
    window.addEventListener('orientationchange', applyViewport);
    overlay.addEventListener('focusin', onFocusIn);

    return () => {
      cancelAnimationFrame(focusFrame);
      vv.removeEventListener('resize', applyViewport);
      vv.removeEventListener('scroll', applyViewport);
      window.removeEventListener('orientationchange', applyViewport);
      overlay.removeEventListener('focusin', onFocusIn);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      resetCard();
      // Đóng modal: trả trang nền về đúng vị trí cũ nếu Safari đã cuộn nó khi focus ô nhập
      if (window.scrollY !== prevScrollY) window.scrollTo(0, prevScrollY);
    };
  }, [enabled, isMobile]);

  return overlayRef;
}
