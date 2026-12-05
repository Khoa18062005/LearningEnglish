# Hướng dẫn làm giao diện LexiconVocab responsive trên điện thoại

Ngày lập: 04/12/2026
Phạm vi: toàn bộ `client/src` (React 19 + Tailwind CSS qua Play CDN trong `client/index.html`).
Số dòng ghi trong tài liệu ứng với mã nguồn tại thời điểm rà soát; khi sửa, tìm theo đoạn class được trích dẫn nếu số dòng đã lệch.

---

## Trạng thái triển khai (cập nhật 04/12/2026)

Đã triển khai trực tiếp vào code, chưa commit. Mọi chỗ sửa đều có chú thích chứa `[MOBILE]`; class mới đều dùng tiền tố `max-sm:`, `max-lg:`, `max-[380px]:`, `[@media(hover:none)]:` hoặc `[@media(pointer:coarse)]:` nên không tác động tới desktop ≥ 1024px có chuột.

Tìm lại toàn bộ thay đổi:

```bash
grep -rn "\[MOBILE\]" client          # chú thích đánh dấu
grep -rnE "max-(sm|lg):|max-\[380px\]:|hover:none|pointer:coarse" client/src   # class bổ sung
```

| Mục | Nội dung | Trạng thái | File |
|---|---|---|---|
| 1.1 | `viewport-fit=cover` | Đã làm | `index.html` |
| 1.2 | Khối CSS mobile: chống phóng to ô nhập iOS, chặn cuộn ngang, bỏ vệt chạm, class `.touch-target` | Đã làm (cỡ chữ 16px chỉ áp dụng cho ô nhập và trình soạn thảo đang sửa, không áp dụng cho bài đọc chỉ xem) | `src/index.css` |
| 1.3 | `dvh` cho khung app, trang chủ, 4 trang xác thực, 3 màn Quiz, Hồ sơ | Đã làm | `App.jsx`, `features/auth/pages/*`, `QuizStage.jsx`, `ProfilePage.jsx` |
| 1.4 | Hook `useMediaQuery`, `useIsCompactLayout`, `isCompactLayout`, `isTouchDevice` | Đã làm | `src/hooks/useMediaQuery.js` (file mới) |
| 2.1 | Sidebar mặc định đóng trên màn < 1024px; không ghi đè lựa chọn desktop; tự khôi phục khi xoay/đổi cỡ qua mốc 1024px | Đã làm | `App.jsx` |
| 2.2 | Tự đóng sidebar sau khi chọn mục | Đã làm. Đóng bằng nút Back Android: chưa làm (tùy chọn) | `App.jsx` |
| 2.3 | Lớp phủ sidebar: `max-lg:z-[45] max-lg:touch-none` | Đã làm | `App.jsx` |
| 2.4 | Sidebar rộng `86vw` (tối đa 320px), safe-area; nút thao tác cho cảm ứng (xem 5.1, 5.2) | Đã làm | `components/Sidebar.jsx` |
| 2.5 | Header: ẩn nút "Thêm từ" (đã có FAB), ẩn nút Thông báo/Cài đặt (chưa có chức năng) và vạch ngăn, breadcrumb chỉ giữ tên trang, lề gọn, vùng chạm nút menu | Đã làm. Dropdown avatar giữ nguyên vì đã vừa màn 320px; safe-area cho Header chưa cần (chỉ cần khi chạy toàn màn hình/PWA) | `components/Header.jsx` |
| 2.6 | FAB né thanh Home, ẩn khi ngăn kéo mở; vùng cuộn chính `max-sm:pb-24` | Đã làm | `App.jsx` |
| 3.1 | `touch-target` | Đã gắn cho nút menu Header và nút phát âm thẻ từ. Nút trong Sidebar dùng cách phóng to trên cảm ứng (`[@media(hover:none)]:w-7 h-7`). Các nút khác: chưa làm | `Header.jsx`, `VocabCard.jsx`, `Sidebar.jsx` |
| 3.2 | Nút chỉ hiện khi hover | Đã làm cho Sidebar (qua nút `more_vert`) và 4 nút thao tác của thẻ từ. Lớp máy ảnh trên avatar hồ sơ: không đổi vì sẽ làm tối ảnh đại diện (đổi màu); bấm vào avatar vẫn đổi ảnh được | `Sidebar.jsx`, `VocabCard.jsx`, `ReadingListView.jsx` |
| 3.3 | Ẩn chú thích phím tắt (`kbd`, bảng phím tắt Flashcard, "Phím tắt 1–n" của Quiz) trên cảm ứng | Đã làm | `FlashcardStage.jsx`, `QuizStage.jsx`, `Header.jsx`, `AddVocabModal.jsx` |
| 3.4 | Bôi đen bài đọc trên cảm ứng (`selectionchange`), bong bóng đặt dưới vùng chọn, ô màu to hơn, không tràn | Đã làm | `ReadingPassageReader.jsx` |
| 4 | 16 modal: lề `max-sm:p-2`, chiều cao `100dvh`; lề đầu modal `max-sm:px-4` (AddVocab, AddReadingList); bảng màu `max-sm:gap-1.5` | Đã làm. Chân modal dạng `sticky`: không cần vì các modal cao đã có chân `shrink-0` ngoài vùng cuộn | 16 file ở mục 4 |
| 5.1 | Nút `more_vert` mở hàng thao tác cho thư mục, danh sách, chủ đề trong Sidebar (chỉ hiện khi không có chuột) | Đã làm | `Sidebar.jsx` |
| 5.2 | Đưa lên / Đưa xuống / Chuyển thư mục (dùng bảng chọn gốc của hệ điều hành) thay cho kéo thả trong Sidebar | Đã làm trong Sidebar. Trang List Vocabulary, ReadingListView, WordFamilies, AddReadingListModal: chưa làm | `Sidebar.jsx` |
| 5.3 | Vuốt trái/phải chuyển thẻ Flashcard | Đã làm | `FlashcardStage.jsx` |
| 6.1 | `max-sm:px-4` cho các trang dùng `px-6 lg:px-8` (19 chỗ) | Đã làm | `App.jsx`, `ReadingListView`, `CategoryView`, `MasterListPage`, `WordFamiliesPage`, `PhrasalVerbsPage`, `ProfilePage`, `ProfileHeaderSection` |
| 6.2 | Banner đỏ `max-sm:p-4`, tiêu đề `max-sm:break-words` | Đã làm. Xếp 3 nút thành 1 hàng: chưa làm (tùy chọn) | `ReadingListView.jsx`, `CategoryView.jsx` |
| 6.3 | Ô tìm kiếm `max-sm:basis-full` | Đã làm. Cuộn bám (snap) nhóm lọc: chưa làm | `MasterListPage`, `ReadingListView`, `CategoryView` |
| 6.4 | Popover thẻ từ không tràn mép | Đã làm | `VocabCard.jsx` |
| 6.6 | Flashcard: chiều cao thẻ theo `dvh`, mặt sau `48dvh`, safe-area thanh điều hướng | Đã làm | `FlashcardStage.jsx` |
| 6.7 | Quiz: ô nhập không bị bàn phím che | Đã làm chung cho toàn app (cuộn ô đang focus vào giữa màn hình trên thiết bị cảm ứng). Giảm hiệu ứng hạt nền vũ trụ, vùng chạm đáp án: chưa làm | `App.jsx` |
| 6.8 | Heatmap tự cuộn tới tuần gần nhất | Đã làm. Cỡ chữ radar chart: chưa làm | `VocabActivityHeatmap.jsx` |
| 6.10 | OTP: `autoComplete="one-time-code"`; khối hố đen thu nhỏ ở màn < 380px | Đã làm | `VerifyOtpPage.jsx`, `OtpBlackHoleVerifier.jsx` |
| 9 | Lỗi 403 khi mở bản dev trên điện thoại qua `http://<IP>:5173`: proxy Vite bỏ header `Origin` trước khi chuyển tới Spring | Đã làm (chỉ ảnh hưởng `npx vite`, không ảnh hưởng bản build) | `client/vite.config.js` |
| 4 (bổ sung) | Modal thêm từ trên iPhone giật/nháy khi chuyển ô: hook `useMobileModalViewportRef` không còn gọi `window.scrollTo(0,0)` (giành cuộn với Safari) và không đổi chiều cao `html/body/#root` theo bàn phím (bố cục cả trang nền bị tính lại liên tục); đóng modal trả trang nền về vị trí cũ | Đã làm, chưa thử trên iPhone | `client/src/hooks/useMediaQuery.js` |
| 4 (bổ sung) | Dropdown trong modal thêm từ chồng chéo thanh cuộn khi vuốt: chạm ra ngoài (touchstart) đóng dropdown; 6 danh sách cuộn trong dropdown có `max-lg:overscroll-contain max-lg:touch-pan-y` để không kéo theo thân modal | Đã làm, chưa thử trên iPhone | `AddVocabModal.jsx` |
| 4 (bổ sung, theo video 04/12 22:38) | Modal thêm từ khi bàn phím bật: lớp phủ tối luôn phủ kín màn hình (hết dải trang nền lộ ra giữa modal và bàn phím); chỉ khung modal co theo `visualViewport`; ô đang gõ được cuộn ngay vào vùng thân modal (`data-mobile-scroll-body`) để không bị nút Lưu che | Đã làm, chưa thử trên iPhone | `client/src/hooks/useMediaQuery.js`, `AddVocabModal.jsx` |
| 4 (bổ sung 05/12) | Modal thêm từ giật lên xuống khi chuyển ô: chạm vào ô nhập thì focus với `preventScroll` (Safari không tự cuộn trang nữa); chiều cao khung modal giữ cố định suốt lúc bàn phím mở (thanh gợi ý từ / bàn phím `.com` bật tắt không làm khung co giãn). Đánh đổi: chạm vào ô chưa focus thì con trỏ đặt ở cuối chữ, chạm thêm lần nữa để đặt con trỏ chính xác | Đã làm, chưa thử trên iPhone | `client/src/hooks/useMediaQuery.js` |
| 6.11 | DatePicker không tràn mép | Đã làm. SearchableSelect, SortDropdown, thanh công cụ TipTap: không cần (đã vừa màn hình / đã `flex-wrap`) | `DatePicker.jsx` |

Kiểm tra đã làm: ESLint không phát sinh lỗi mới ở bất kỳ file nào đã sửa (số lỗi mỗi file giữ nguyên so với commit trước). Chưa chạy thử giao diện trên trình duyệt/điện thoại — cần làm theo mục 9.

---

## 0. Nguyên tắc bắt buộc

1. **Không sửa, không xóa class hiện có.** Mọi thay đổi chỉ là *bổ sung* class/CSS áp dụng cho màn hình nhỏ.
2. **Không đổi màu.** Không thêm bất kỳ class `bg-*`, `text-<màu>`, `border-<màu>`, `ring-<màu>`, `shadow-*` màu nào, kể cả trong biến thể mobile.
3. **Giao diện desktop (≥ 1024px) phải giữ nguyên từng pixel.** Chỉ dùng các tiền tố sau:

| Tiền tố | Áp dụng khi | Dùng cho |
|---|---|---|
| `max-sm:` | rộng < 640px | điện thoại dọc (mục tiêu chính) |
| `max-md:` | rộng < 768px | điện thoại ngang, máy tính bảng nhỏ |
| `max-lg:` | rộng < 1024px | mọi thiết bị đang dùng sidebar dạng ngăn kéo |
| `[@media(hover:none)]:` | thiết bị không có chuột | hiện nút vốn chỉ hiện khi rê chuột |
| `[@media(pointer:coarse)]:` | màn hình cảm ứng | mở rộng vùng chạm |

Các tiền tố `max-*`, biến thể tùy biến `[@media(...)]:` và đơn vị `dvh` (`h-dvh`, `min-h-dvh`) đều có trong Tailwind 3.4 (bản Play CDN đang dùng). Không dùng `sm:`/`md:`/`lg:` để thêm style mới, vì những tiền tố đó tác động lên cả desktop.

4. CSS thuần (khi Tailwind không đủ) đặt **duy nhất** trong một khối ở cuối `client/src/index.css`:

```css
/* ===== RESPONSIVE MOBILE — chỉ bổ sung, không ghi đè desktop ===== */
@media (max-width: 1023.98px) { /* ... */ }
@media (max-width: 639.98px)  { /* ... */ }
@media (hover: none)          { /* ... */ }
```

5. Logic JS phân biệt điện thoại dùng một hook chung (mục 1.4), không rải `window.innerWidth` khắp nơi.

---

## 1. Nền tảng chung (làm trước tiên)

### 1.1. `client/index.html` — viewport cho tai thỏ / thanh Home của iPhone

Dòng 6, thay nội dung thẻ meta viewport (chỉ thêm `viewport-fit=cover`, không ảnh hưởng desktop):

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
```

### 1.2. `client/src/index.css` — khối CSS mobile

```css
/* ===== RESPONSIVE MOBILE — chỉ bổ sung, không ghi đè desktop ===== */
@media (max-width: 767.98px) {
  /* iOS Safari tự phóng to khi focus ô nhập có cỡ chữ < 16px (dự án dùng text-xs/text-sm).
     Chỉ nâng cỡ chữ ô nhập trên điện thoại, không đổi màu hay bố cục. */
  input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),
  select,
  textarea,
  .ProseMirror {
    font-size: 16px !important;
  }
}

@media (max-width: 1023.98px) {
  /* Không cho trang bị kéo ngang ngoài ý muốn bởi các khối trang trí absolute rộng */
  html, body { overflow-x: hidden; }
  /* Chặn hiệu ứng "kéo dãn" làm lộ nền khi cuộn trong modal */
  body { overscroll-behavior-y: none; }
}

@media (hover: none) {
  /* Bỏ vệt xám mặc định khi chạm trên iOS/Android */
  * { -webkit-tap-highlight-color: transparent; }
}
```

Lưu ý: dòng 21 `index.css` có `min-height: 100vh` cho `body` — không sửa, các chỗ cần chiều cao động sẽ thêm `max-lg:min-h-dvh` ở cấp component (mục 1.3).

### 1.3. Chiều cao `100vh` / `h-screen` trên điện thoại

Trên Safari/Chrome di động, `100vh` tính cả thanh địa chỉ nên phần đáy bị che. Bổ sung `dvh` cho màn hình nhỏ:

| File | Dòng | Class hiện có | Thêm |
|---|---|---|---|
| `App.jsx` | 2719 | `h-screen overflow-hidden ...` (khung chính) | `max-lg:h-dvh` |
| `App.jsx` | 2575 | `min-h-screen bg-white` (trang chủ) | `max-lg:min-h-dvh` |
| `App.jsx` | 2607, 2654, 2687 | `h-screen w-full overflow-hidden ...` (đăng nhập/đăng ký/quên mật khẩu) | `max-lg:h-dvh` |
| `features/auth/pages/LoginPage.jsx`, `RegisterPage.jsx`, `ForgotPasswordPage.jsx`, `VerifyOtpPage.jsx` | khối gốc `h-screen` | như trên | `max-lg:h-dvh` |
| `features/quiz/components/QuizStage.jsx` | 1034, 1517, 1855 | `min-h-[calc(100vh-64px)]` | `max-lg:min-h-[calc(100dvh-64px)]` |
| Mọi modal có `max-h-[92vh]` / `max-h-[90vh]` (xem mục 4) | | | `max-sm:max-h-[calc(100dvh-1rem)]` |

### 1.4. Hook dùng chung `useIsMobile`

Tạo file mới `client/src/hooks/useMediaQuery.js`:

```js
import { useEffect, useState } from 'react';

export function useMediaQuery(query) {
  const get = () => typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Thiết bị đang dùng sidebar dạng ngăn kéo (cùng mốc lg của layout hiện tại) */
export const useIsCompactLayout = () => useMediaQuery('(max-width: 1023.98px)');
/** Màn hình cảm ứng, không có chuột */
export const useIsTouch = () => useMediaQuery('(hover: none)');
```

---

## 2. Khung ứng dụng: Sidebar, Header, nút thêm nhanh

### 2.1. Sidebar mặc định đang MỞ khi vào lần đầu trên điện thoại

`App.jsx` dòng 548: `isSidebarCollapsed` lấy từ `localStorage.sidebar_collapsed`, mặc định `false`. Trên điện thoại, lần đầu mở app thì sidebar rộng 260px che gần hết màn hình.

Cách sửa (desktop giữ nguyên hành vi cũ):

```js
const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
  // Thiết bị nhỏ: luôn bắt đầu ở trạng thái đóng, không đọc/ghi lựa chọn của desktop
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023.98px)').matches) {
    return true;
  }
  try {
    return localStorage.getItem('sidebar_collapsed') === 'true';
  } catch {
    return false;
  }
});
```

Trong `handleToggleSidebar` (dòng 556), chỉ ghi `localStorage` khi **không** ở layout nhỏ, để thao tác mở/đóng ngăn kéo trên điện thoại không làm đổi trạng thái sidebar trên máy tính:

```js
if (!window.matchMedia('(max-width: 1023.98px)').matches) {
  localStorage.setItem('sidebar_collapsed', String(next));
}
```

### 2.2. Tự đóng sidebar sau khi chọn mục trên điện thoại

Hiện chọn một danh sách/chủ đề/thư mục trong Sidebar vẫn để ngăn kéo mở che nội dung. Thêm vào effect điều hướng có sẵn ở `App.jsx` dòng ~271 (effect theo `navKey`), ngay sau `prevNavKeyRef.current = navKey;`:

```js
if (window.matchMedia('(max-width: 1023.98px)').matches) {
  setIsSidebarCollapsed(true);
}
```

Đồng thời cho phép đóng bằng phím Back của Android và vuốt: khi sidebar mở trên layout nhỏ, `history.pushState({ sidebar: true }, '')`; lắng nghe `popstate` để đóng. (Không bắt buộc, làm sau.)

### 2.3. Lớp phủ tối phía sau sidebar

`App.jsx` dòng 2784: class `z-45` và `backdrop-blur-2xs` **không tồn tại** trong Tailwind 3 nên lớp phủ hiện không có z-index (Header `z-40` vẫn nổi trên lớp phủ, bấm được nút Header khi ngăn kéo đang mở). Bổ sung (lớp phủ vốn đã `lg:hidden` nên desktop không bị ảnh hưởng):

```
max-lg:z-[45]
```

Thêm `max-lg:touch-none` cho lớp phủ để vuốt trên nền tối không cuộn nội dung phía dưới.

### 2.4. Sidebar (`components/Sidebar.jsx`)

| Vấn đề | Vị trí | Bổ sung |
|---|---|---|
| Rộng cố định 260px, điện thoại 320px chỉ còn 60px mép | dòng 830 `w-[260px]` | `max-sm:w-[86vw] max-sm:max-w-[320px]` |
| Không tránh tai thỏ / thanh Home | dòng 830 | `max-lg:pt-[env(safe-area-inset-top)] max-lg:pb-[env(safe-area-inset-bottom)]` |
| Nút sửa/xóa/thêm của thư mục và danh sách chỉ hiện khi rê chuột (`hidden group-hover:flex`) → trên cảm ứng không bao giờ thấy | dòng 1281 (`group-hover/folder:flex`), 1464, 1660, 1851 | thêm `[@media(hover:none)]:flex` vào đúng phần tử đó |
| Kéo thả sắp xếp/chuyển thư mục dùng HTML5 drag (`draggable`, `onDragStart`) — trình duyệt điện thoại không hỗ trợ ổn định | các phần tử `draggable` | xem mục 5.2 |
| Cây danh sách giới hạn `max-h-[300px]`, `max-h-[220px]` | dòng 1125, 1802 | `max-sm:max-h-[45dvh]` (tùy chọn) |

Lưu ý khi thêm `[@media(hover:none)]:flex`: nếu một hàng có cả nhãn dài và 3 nút, thêm `[@media(hover:none)]:gap-0` hoặc ẩn bớt nút ít dùng bằng `[@media(hover:none)]:hidden`, và giao các thao tác đó cho menu "..." (mục 5.1) để không làm vỡ dòng.

### 2.5. Header (`components/Header.jsx`)

Trên màn 360px, Header phải chứa: nút menu (36px) + breadcrumb + nút "Thêm" + thông báo (36px) + cài đặt (36px) + vạch ngăn + avatar → breadcrumb chỉ còn ~50px.

| Vấn đề | Vị trí | Bổ sung |
|---|---|---|
| Trùng nút thêm: Header có nút `lg:hidden` "Thêm" và App có FAB tròn | Header dòng 230 | `max-sm:hidden` cho nút Header (giữ FAB) |
| Nút thông báo, cài đặt chiếm chỗ | dòng 240, 252 | `max-sm:hidden`; đưa 2 mục này vào dropdown avatar dưới dạng mục menu chỉ hiện trên mobile (`hidden max-sm:flex`) |
| Vạch ngăn | dòng 261 | `max-sm:hidden` |
| Khoảng đệm ngang | dòng 50 `px-4 sm:px-6 gap-3` | `max-sm:px-3 max-sm:gap-2` |
| Breadcrumb nhiều cấp | dòng 103–165 | trên `max-sm`, chỉ giữ cấp cuối: thêm `max-sm:hidden` cho các phần tử cấp trước và dấu `/` (dòng 140), giữ phần tử `truncate` cuối cùng |
| Dropdown avatar `w-56` neo `right-0` | dòng 305 | `max-sm:fixed max-sm:right-2 max-sm:top-14 max-sm:w-[min(16rem,calc(100vw-1rem))]` |
| Tai thỏ khi cài PWA/WebView | dòng 50 | `max-lg:pt-[env(safe-area-inset-top)] max-lg:h-[calc(4rem+env(safe-area-inset-top))]` (chỉ cần nếu chạy toàn màn hình) |

### 2.6. Nút thêm từ vựng nổi (FAB)

`App.jsx` dòng 2731: `fixed bottom-6 right-6 ... w-14 h-14`.
- Né thanh Home iPhone: `max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-sm:right-4`.
- Nội dung cuối trang bị FAB che: thêm khoảng trống đáy cho vùng cuộn `<main id="app-main-scroll">` (dòng ~2875): `max-sm:pb-24`.
- Ẩn FAB khi sidebar đang mở trên mobile (nó nằm `z-40`, dưới sidebar `z-50` nhưng vẫn lộ ở mép phải): điều kiện render thêm `&& !(isCompactLayout && !isSidebarCollapsed)`.

---

## 3. Vùng chạm và tương tác cảm ứng

### 3.1. Kích thước vùng chạm tối thiểu 44×44px

Phần lớn nút icon là `w-9 h-9` (36px), `w-8 h-8`, `w-7 h-7`. Không đổi kích thước hiển thị; chỉ mở rộng vùng nhận chạm bằng pseudo-element trong suốt. Thêm vào `index.css`:

```css
@media (pointer: coarse) {
  .touch-target { position: relative; }
  .touch-target::after {
    content: '';
    position: absolute;
    inset: 50% auto auto 50%;
    width: 44px;
    height: 44px;
    transform: translate(-50%, -50%);
  }
}
```

Gắn class `touch-target` (không có hiệu ứng gì trên desktop) cho: nút menu/thông báo/cài đặt/avatar ở Header; các nút sửa/xóa trong Sidebar; nút phát âm, nút bánh răng, sao yêu thích trong `VocabCard.jsx`; nút đóng (`close`) của mọi modal; nút điều hướng trong `FlashcardStage.jsx` (dòng 1804, 1818, 1848).

Lưu ý: chỉ gắn cho nút **không** nằm sát nhau dưới 44px; với cụm nút sát nhau (ví dụ 4 icon trong `VocabCard` dòng 1208) dùng `max-sm:gap-2` thay vì `touch-target`.

### 3.2. Các thành phần chỉ hiện khi rê chuột

| File | Dòng | Hiện tại | Bổ sung |
|---|---|---|---|
| `components/Sidebar.jsx` | 1281, 1464, 1660, 1851 | `hidden group-hover:flex` | `[@media(hover:none)]:flex` |
| `features/vocabulary/components/VocabCard.jsx` | 1208 | 4 icon `max-w-0 opacity-0`, chỉ mở khi hover/focus bánh răng | đã có `group-focus-within` nên chạm vào bánh răng vẫn mở được; bổ sung `[@media(hover:none)]:max-w-[160px] [@media(hover:none)]:opacity-100` nếu muốn luôn hiện trên điện thoại |
| `features/profile/components/UserProfileCard.jsx` | 109 | lớp phủ máy ảnh `opacity-0 group-hover/avatar:opacity-100` | `[@media(hover:none)]:opacity-100` hoặc thêm một nút nhỏ "Đổi ảnh" chỉ hiện `[@media(hover:none)]:flex` |
| `features/reading-lists/pages/ReadingListView.jsx` | 1055, 1371, tooltip 1465–1471 | tooltip/tên từ hiện khi `onMouseEnter` | trên cảm ứng không có hover: giữ nguyên, đảm bảo thông tin đó cũng có ở chỗ khác (title của tab đã `truncate`). Với tooltip `whitespace-nowrap max-w-[340px]`, thêm `max-sm:max-w-[80vw]` |
| `features/auth/components/AuthBanner.jsx` | 435 | hiệu ứng trang trí | chỉ hiển thị trên `lg`, không cần xử lý |

### 3.3. Phím tắt không có trên điện thoại

| Màn hình | Phím tắt | Nút tương đương trên màn hình |
|---|---|---|
| `FlashcardStage.jsx` dòng 862–880 | Space/Enter lật thẻ, ←/→ chuyển thẻ, Esc thoát | Có nút ←/→ (dòng 1804, 1818, 1848) và chạm để lật. Bổ sung vuốt ngang (mục 5.3). Ẩn chú thích phím `kbd` trên cảm ứng: `[@media(hover:none)]:hidden` |
| `QuizStage.jsx` dòng 898–922 | Esc, Enter (câu tiếp), R (nghe lại) | Kiểm tra mỗi phím đều có nút bấm hiển thị trên `max-sm`; nếu nút "Nghe lại" chỉ có phím R thì thêm nút icon `hidden [@media(hover:none)]:inline-flex` |
| Mọi modal (`<kbd>ESC</kbd>`) | Esc | Đã `hidden sm:inline-flex`, giữ nguyên; đảm bảo có nút X |

### 3.4. Bôi đen văn bản trong bài đọc (`ReadingPassageReader.jsx`)

Dòng 546–547: bong bóng tô màu/thêm từ chỉ mở qua `onMouseUp` và `onDoubleClick`. Trên điện thoại, chọn văn bản bằng nhấn giữ không phát `mouseup`, nên bong bóng không bao giờ xuất hiện.

Bổ sung (không đổi hành vi chuột):

```js
// Trên thiết bị cảm ứng: mở bong bóng khi vùng chọn ổn định
useEffect(() => {
  if (!window.matchMedia('(hover: none)').matches) return;
  let timer;
  const onSelectionChange = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && containerRef.current?.contains(sel.anchorNode)) {
        handleMouseUp();
      }
    }, 350);
  };
  document.addEventListener('selectionchange', onSelectionChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('selectionchange', onSelectionChange);
  };
}, [handleMouseUp]);
```

- Vị trí bong bóng (dòng 528–529) giả định bong bóng rộng 240px; trên màn nhỏ đặt bong bóng **dưới** vùng chọn để không trùng menu Copy/Paste của hệ điều hành: khi `hover:none`, dùng `top = rect.bottom - containerRect.top + 12`.
- Phần tử bong bóng (dòng 586): thêm `max-sm:max-w-[calc(100vw-2rem)] max-sm:flex-wrap`.

---

## 4. Modal và hộp thoại

Tất cả modal đã có `fixed inset-0 flex items-center justify-center p-3 sm:p-5` và `w-full max-w-[...]` nên không tràn ngang. Cần bổ sung cho điện thoại:

| Việc | Bổ sung trên khung modal (phần tử có `max-w-[...]`) |
|---|---|
| Chiều cao theo màn hình thật, không bị thanh địa chỉ che | `max-sm:max-h-[calc(100dvh-1.5rem)]` |
| Lề quanh modal nhỏ hơn | trên lớp phủ: `max-sm:p-2` |
| Nút hành động ở chân modal luôn thấy khi bàn phím mở | phần chân: `max-sm:sticky max-sm:bottom-0` (phần chân đã có nền trắng nên không đổi màu) |
| Né thanh Home iPhone | phần chân: `max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))]` |
| Cuộn bên trong modal không kéo theo trang | vùng thân cuộn: `overscroll-contain` |

Danh sách modal cần áp dụng:

| File | Dòng khung modal |
|---|---|
| `features/vocabulary/components/AddVocabModal.jsx` | 2683–2684 |
| `features/vocabulary/components/VocabDetailModal.jsx` | 59 |
| `features/vocabulary/components/RelatedVocabGroupModal.jsx` | 60 |
| `features/reading-lists/components/AddReadingListModal.jsx` | 318 |
| `features/reading-lists/components/AddNoteFolderModal.jsx` | 163 |
| `features/reading-lists/components/MoveFolderConfirmModal.jsx` | 196 |
| `features/reading-lists/pages/ListVocabularyPage.jsx` | 2164 (modal quản lý thư mục) |
| `features/profile/components/EditProfileModal.jsx` | 264 |
| `features/profile/components/CompetencyDetailModal.jsx` | 57 |
| `features/profile/components/AssessmentQuizModal.jsx` | 87 |
| `components/CategoryModal.jsx` | 152 |
| `components/DeleteOptionsModal.jsx` | 50 |
| `components/NotificationModal.jsx` | 99 |
| `components/AuthModal.jsx` | 138 |
| `features/auth/pages/RegisterPage.jsx` | 679 |
| `features/quiz/components/QuizStage.jsx` | 2510 |

Chi tiết riêng:
- **AddVocabModal**: đã responsive tốt theo hướng mobile-first (`grid-cols-1 md:grid-cols-12`, `grid-cols-2 sm:grid-cols-4`). Còn lại: phần đầu `px-6 sm:px-8` (dòng 2686) thêm `max-sm:px-4`; menu gợi ý dòng 4145 `w-full sm:w-[520px]` trên mobile mở xuống trong modal — thêm `max-sm:max-h-[50dvh] max-sm:overflow-y-auto` cho khối `max-h-[300px]` dòng 4146.
- **CategoryModal**: bảng màu `grid grid-cols-8 gap-2` (dòng 380) trên màn 320px mỗi ô còn khoảng 26px — thêm `max-sm:gap-1.5`; không đổi số cột hay màu.
- **Lớp `fixed inset-0 z-40` đóng menu** (`AddVocabModal.jsx` dòng 2247): đúng cách cho cảm ứng, giữ nguyên.

---

## 5. Thao tác chỉ dùng được bằng chuột

### 5.1. Menu "..." thay cho nút hover

Với các hàng trong Sidebar và thẻ danh sách, khi `hover:none` nên có một nút `more_vert` (`hidden [@media(hover:none)]:inline-flex`) mở menu gồm: Sửa, Xóa, Chuyển thư mục, Đưa lên/xuống. Menu dùng lại phong cách của dropdown avatar trong Header (cùng màu nền/viền), chỉ khác vị trí.

### 5.2. Kéo thả sắp xếp

Các file dùng HTML5 drag-and-drop: `Sidebar.jsx`, `ListVocabularyPage.jsx`, `ReadingListView.jsx`, `WordFamiliesPage.jsx`, `AddReadingListModal.jsx`. Trên iPhone/Android, `dragstart` không phát từ thao tác chạm, nên không sắp xếp/chuyển thư mục được.

Hai cách, chọn một:
1. **Đơn giản (khuyến nghị)**: trên `hover:none`, thêm vào menu "..." (mục 5.1) các lệnh "Đưa lên", "Đưa xuống", "Chuyển vào thư mục…". Các lệnh này gọi lại đúng các hàm đã có: `onReorderReadingLists`, `onReorderNoteFolders`, `onMoveReadingListToFolder` (truyền từ `App.jsx`), nên không phải viết lại logic.
2. **Kéo thả cảm ứng**: dùng Pointer Events (`onPointerDown/Move/Up` với `touch-action: none` trên tay nắm kéo) hoặc thư viện `@dnd-kit/core` (có TouchSensor). Chỉ bật khi `useIsTouch()` trả `true`, giữ nguyên code HTML5 hiện tại cho desktop.

### 5.3. Vuốt chuyển thẻ Flashcard

`FlashcardStage.jsx`: thêm xử lý vuốt trên khung thẻ (phần tử `group/front` dòng 1151), chỉ hoạt động trên cảm ứng:

```js
const swipeRef = useRef(null);
const onTouchStart = (e) => { swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
const onTouchEnd = (e) => {
  if (!swipeRef.current) return;
  const dx = e.changedTouches[0].clientX - swipeRef.current.x;
  const dy = e.changedTouches[0].clientY - swipeRef.current.y;
  swipeRef.current = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    dx < 0 ? goNext() : goPrev(); // dùng đúng hàm mà phím ←/→ đang gọi (dòng 877–880)
  }
};
```

Chạm để lật (click) vẫn giữ như hiện tại.

---

## 6. Từng trang

### 6.1. Khoảng đệm ngang không thống nhất

Một số trang dùng `px-6 lg:px-8` (24px ở điện thoại) trong khi phần còn lại dùng `px-4 sm:px-6`. Thêm `max-sm:px-4` cho:
- `features/vocabulary/pages/PhrasalVerbsPage.jsx` dòng 86, 191
- `features/vocabulary/pages/WordFamiliesPage.jsx` dòng 344, 415, 558
- `features/reading-lists/pages/ReadingListView.jsx` dòng 683
- `App.jsx` dòng ~3126 (`px-6 lg:px-8 pt-5 pb-8 max-w-[1600px]`)
- `features/categories/pages/CategoryView.jsx` khối tương ứng

### 6.2. Banner đỏ đầu trang danh sách / chủ đề (`ReadingListView.jsx` 685–980, `CategoryView.jsx`)

- Khối `p-6 lg:p-7` → thêm `max-sm:p-4`.
- Các vòng tròn trang trí `w-80 h-80`, `w-96 h-96` nằm trong khối `overflow-hidden` nên không tràn; giữ nguyên.
- Nhóm 3 nút hành động `w-full sm:w-auto lg:w-[210px]` (dòng 935) đã xếp dọc; thêm `max-sm:grid max-sm:grid-cols-3 max-sm:gap-2` nếu muốn 3 nút trên một hàng để rút ngắn banner (tùy chọn).
- Tiêu đề `text-xl lg:text-2xl` (dòng 745, 749): thêm `max-sm:break-words` để tên danh sách dài không đẩy tràn.

### 6.3. Thanh tìm kiếm + bộ lọc (`MasterListPage.jsx` 498, `ReadingListView.jsx` 1317–1360, `CategoryView.jsx` 359)

Đã `flex-wrap` và nhóm lọc từ loại `overflow-x-auto no-scrollbar`. Bổ sung:
- Ô tìm kiếm `min-w-[200px]`: thêm `max-sm:basis-full` để chiếm trọn hàng đầu.
- Nhóm lọc cuộn ngang: thêm `max-sm:-mx-4 max-sm:px-4 max-sm:snap-x` và cho từng nút `max-sm:snap-start` để kéo mượt hơn; không đổi màu/kích cỡ nút.
- Nút sắp xếp (`SortDropdown`) dòng 1360 `shrink-0 lg:ml-auto`: thêm `max-sm:ml-auto`.

### 6.4. Thẻ từ vựng (`VocabCard.jsx`)

- Bố cục đã chuyển dọc dưới `md` (`w-full md:w-[270px] lg:w-[340px]`, dòng 836) — tốt.
- Popover dòng 1111 `absolute right-0 top-full w-[310px] sm:w-[360px]`: ở màn 320–360px có thể lòi ra mép trái khi thẻ hẹp. Thêm `max-sm:w-[calc(100vw-2rem)] max-sm:right-[-0.5rem]` (hoặc `max-sm:fixed max-sm:inset-x-4 max-sm:top-auto max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]` để thành bottom sheet).
- Ảnh minh họa khối `h-[260px]`: thêm `max-sm:h-[200px]`.

### 6.5. Trang danh sách bài đọc / thư mục (`ListVocabularyPage.jsx`)

- Lưới thẻ `grid-cols-1 md:grid-cols-2 lg:grid-cols-3` — tốt.
- Tự cuộn khi kéo (dòng 534) chỉ có ý nghĩa với chuột; trên cảm ứng xem mục 5.2.
- Modal quản lý thư mục (dòng 2164): áp dụng mục 4.

### 6.6. Flashcard (`FlashcardStage.jsx`)

- Mặt thẻ `min-h-[430px]` (dòng 1151, 1332): trên iPhone SE (667px cao, trừ Header 64px, thanh điều khiển) thẻ chiếm gần hết màn. Thêm `max-sm:min-h-[min(430px,calc(100dvh-14rem))]`.
- Mặt sau `max-h-[52vh]` (dòng 1508): thêm `max-sm:max-h-[48dvh]`.
- Tên bộ thẻ `max-w-[260px] sm:max-w-[360px]` (dòng 967) — đã ổn.
- Thanh nút điều hướng ở đáy: thêm `max-sm:pb-[env(safe-area-inset-bottom)]`.
- Chú thích phím tắt: `[@media(hover:none)]:hidden` (mục 3.3).

### 6.7. Quiz (`QuizStage.jsx`, `QuizPortalOverlay.jsx`, `CosmicBackdrop2D.jsx`)

- Chiều cao: mục 1.3.
- Câu hỏi dạng gõ (listen_type...): khi bàn phím ảo mở, ô nhập có thể bị che. Sau khi focus, gọi `inputRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })` khi `hover:none` (dòng 1160, 1396 đang có `requestAnimationFrame(... select())`, thêm ngay sau đó).
- Hiệu ứng nền vũ trụ (`CosmicBackdrop2D`, `QuizPortalOverlay` dùng `requestAnimationFrame` liên tục): trên điện thoại yếu gây nóng máy/giật. Giảm số hạt khi `max-width: 767px` hoặc `prefers-reduced-motion` (đã có media `prefers-reduced-motion` ở `index.css` dòng 924, mở rộng cho cả màn nhỏ nếu cần). Không đổi màu.
- Danh sách đáp án nhiều lựa chọn: thêm `touch-target` hoặc `max-sm:min-h-[48px]` cho mỗi đáp án.

### 6.8. Trang hồ sơ (`ProfilePage.jsx`, `VocabActivityHeatmap.jsx`, `CompetencyRadarChart.jsx`)

- Heatmap `min-w-[860px]` (dòng 407) trong khung cuộn ngang — đúng cách. Bổ sung: khi mount trên layout nhỏ, tự cuộn tới cuối (tuần gần nhất): `scrollRef.current.scrollLeft = scrollRef.current.scrollWidth`. Thêm `max-sm:snap-x` tùy chọn.
- Radar chart dùng `viewBox` + `aspect-[720/540]` nên tự co — ổn. Nhãn chữ trong SVG sẽ rất nhỏ ở 320px: cân nhắc tăng cỡ chữ SVG khi `useIsCompactLayout()` (chỉ cỡ chữ, không màu).
- `h-[60vh]` (ProfilePage) → thêm `max-lg:h-[60dvh]`.

### 6.9. Trang chủ (`HomePage.jsx`)

Đã responsive nhiều (65 lượt dùng breakpoint). Khối trang trí `w-[2000px] h-[2000px]` và `w-[1200px]` nằm trong `section relative overflow-hidden` nên không gây cuộn ngang. Chỉ cần kiểm tra lại sau khi thêm `overflow-x: hidden` ở mục 1.2.

### 6.10. Đăng nhập / đăng ký / OTP

- Cột banner `hidden lg:flex` — đúng, điện thoại chỉ thấy form.
- Chiều cao: mục 1.3.
- `OtpBlackHoleVerifier.jsx` dòng 246: `w-[340px] sm:w-[360px] h-[270px]`, ở màn 320px bị tràn 20px. Thêm `max-sm:w-[min(340px,calc(100vw-2.5rem))]` và nếu phần tử con dùng tọa độ tuyệt đối theo 340px thì bọc bằng `max-sm:scale-[0.9] max-sm:origin-center` thay vì đổi kích thước.
- Lớp phủ dòng 239 `fixed inset-0 lg:right-1/2` — đúng.
- Các ô nhập OTP: thêm `inputMode="numeric" autoComplete="one-time-code"` (thuộc tính HTML, không đổi giao diện) để bàn phím số hiện ra và iOS tự điền mã từ email/SMS.

### 6.11. Thành phần dùng chung

| Thành phần | Vấn đề trên điện thoại | Bổ sung |
|---|---|---|
| `components/DatePicker.jsx` | popover lịch `absolute` có thể vượt mép màn hình | `max-sm:fixed max-sm:inset-x-3 max-sm:top-1/2 max-sm:-translate-y-1/2` cho khung popover |
| `components/SearchableSelect.jsx` | danh sách `h-[190px]` mở xuống có thể bị bàn phím che | `max-sm:max-h-[40dvh]`; khi mở trên cảm ứng gọi `scrollIntoView({block:'start'})` cho ô chọn |
| `components/SortDropdown.jsx` | menu neo phải có thể tràn | `max-sm:right-0 max-sm:w-[min(16rem,calc(100vw-2rem))]` |
| `components/TipTapEditor.jsx` | thanh công cụ nhiều nút trên một hàng | thanh công cụ: `max-sm:overflow-x-auto max-sm:flex-nowrap no-scrollbar` (class `no-scrollbar` đã có trong `index.css`) |
| `components/NotificationModal.jsx`, `DeleteOptionsModal.jsx` | mục 4 | mục 4 |

---

## 7. Lỗi có sẵn liên quan (chỉ ghi nhận, không sửa trong phạm vi responsive)

Trang dùng Tailwind **3** qua Play CDN, nhưng mã có nhiều class chỉ có ở Tailwind 4 hoặc plugin chưa cài, nên chúng không sinh CSS: `z-45`, `backdrop-blur-xs`, `backdrop-blur-2xs`, `shadow-xs`, `shadow-2xs`, `animate-in`, `fade-in`, `zoom-in-95`... Giao diện hiện tại đang hiển thị *không có* các hiệu ứng này. Sửa chúng sẽ làm đổi giao diện desktop, nên **không** đụng tới trong đợt responsive; chỉ riêng `z-45` của lớp phủ sidebar được bổ sung `max-lg:z-[45]` (mục 2.3) vì nó chỉ tồn tại trên màn nhỏ.

`client/src/App.css` là file mẫu của Vite, không được import ở đâu — các `@media (max-width: 1024px)` trong đó không có tác dụng; không thêm CSS responsive vào file này.

---

## 8. Thứ tự triển khai đề xuất

1. Mục 1 (viewport, CSS nền, `dvh`, hook) và mục 2 (sidebar mặc định đóng, tự đóng khi chọn, Header gọn, FAB).
2. Mục 4 (modal) — áp dụng cùng một bộ class cho 16 modal.
3. Mục 3.2 + 5.1 + 5.2 (thao tác hover và kéo thả) — đây là phần chức năng đang **không dùng được** trên điện thoại.
4. Mục 3.4 (bôi đen bài đọc) và 5.3 (vuốt flashcard).
5. Mục 6 theo từng trang, mục 3.1 (vùng chạm).

---

## 9. Kiểm thử

**Kích thước cần thử** (Chrome DevTools > Toggle device toolbar): 320×568 (iPhone SE 1), 360×740 (Android phổ biến), 375×667 (iPhone SE 2/3), 390×844 (iPhone 14/15), 430×932 (iPhone Pro Max), 768×1024 (iPad dọc), 1024×768 (iPad ngang — mốc chuyển sang desktop).

**Bắt buộc thử trên máy thật** ít nhất một iPhone (Safari) và một Android (Chrome): `dvh`, bàn phím ảo, chọn văn bản, vùng an toàn, kéo thả, phóng to khi focus ô nhập — những thứ DevTools không mô phỏng đúng. Mở trang dev trên điện thoại qua mạng LAN: `npx vite --host`, rồi truy cập `http://<IP-máy-tính>:5173`; nhớ thêm origin đó vào `APP_CORS_ALLOWED_ORIGIN_PATTERNS` nếu gọi API trực tiếp (khi đi qua proxy của Vite thì không cần).

**Checklist từng màn hình**
- [ ] Không có thanh cuộn ngang ở bất kỳ trang nào (kiểm tra nhanh: DevTools Console chạy `document.documentElement.scrollWidth > innerWidth`).
- [ ] Mở app lần đầu trên điện thoại: sidebar đóng; chọn một mục trong sidebar thì sidebar tự đóng.
- [ ] Mọi nút sửa/xóa/chuyển đều bấm được bằng ngón tay, không cần hover.
- [ ] Sắp xếp danh sách / chuyển thư mục làm được trên cảm ứng.
- [ ] Mọi modal: thấy nút đóng và nút lưu khi bàn phím đang mở; cuộn được tới trường cuối.
- [ ] Focus ô nhập trên iPhone không bị phóng to trang.
- [ ] Bôi đen chữ trong bài đọc hiện bong bóng tô màu.
- [ ] Flashcard: lật bằng chạm, chuyển thẻ bằng vuốt và nút.
- [ ] Quiz dạng gõ: ô nhập không bị bàn phím che.
- [ ] FAB và thanh nút đáy không bị thanh Home iPhone che.

**Kiểm tra desktop không đổi**: chụp màn hình các trang chính ở 1440×900 trước khi sửa, sau khi sửa chụp lại và so sánh (ví dụ bằng Playwright `toHaveScreenshot`). Mọi khác biệt ở ≥ 1024px đều là lỗi cần gỡ.
