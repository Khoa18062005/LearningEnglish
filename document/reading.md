# Đặc tả Triển khai: Nâng cấp Quản lý Bài đọc theo Phạm trù & Chủ đề

> **Phiên bản:** 1.0  
> **Phạm vi:** Quản lý phân loại bài đọc (`ReadingPassage`) theo **Phạm trù** (`examCategory`) và **Chủ đề** (`topics`), cùng trang tổng hợp **Reading Lists** hỗ trợ 4 góc nhìn gom nhóm (*Danh sách từ vựng*, *Thư mục*, *Phạm trù*, *Chủ đề*).

---

## 1. Mục tiêu & Quy tắc Nghiệp vụ

1. **Mỗi bài đọc (`ReadingPassage`) có thể gắn 2 lớp phân loại độc lập (không bắt buộc):**
   - **Phạm trù (`examCategory`):** 1 giá trị duy nhất thể hiện hệ thống/kỳ thi hoặc nguồn học thuật.
     - Danh sách gợi ý mặc định: `IELTS`, `TOEIC`, `PTE`, `TOEFL`, `SAT`, `Học thuật`, `Giao tiếp`, `Khác`.
     - Người dùng có thể chọn từ danh sách gợi ý hoặc nhập giá trị tùy chỉnh (tối đa **40 ký tự**).
   - **Chủ đề (`topics`):** Danh sách nhãn tùy chỉnh do người dùng tự đặt (ví dụ: `Reading Part 7`, `Công nghệ`, `Môi trường`, `Passage 1`).
     - Hỗ trợ **nhiều nhãn trên mỗi bài đọc** (tối đa **5 nhãn/bài**, mỗi nhãn tối đa **50 ký tự**).
     - Gợi ý tự động (autocomplete) từ các nhãn người dùng đã tạo trước đó trên toàn bộ kho bài đọc để hạn chế trùng lặp chính tả.
     - Khử trùng lặp không phân biệt hoa/thường (`"Công nghệ"` và `"công nghệ"` được chuẩn hóa thành 1 nhãn duy nhất).
2. **4 chế độ xem (Gom nhóm) tại trang `Reading Lists`:**
   - **Theo Danh sách từ vựng (`list` — mặc định):** Mỗi thẻ là 1 `NoteList` (List Vocabulary) có bài đọc.
   - **Theo Thư mục (`folder`):** Mỗi thẻ là 1 `NoteFolder` (gom toàn bộ bài đọc thuộc các danh sách trong thư mục đó) + nhóm *"Danh sách riêng lẻ"* cho các danh sách không thuộc thư mục nào.
   - **Theo Phạm trù (`exam`):** Mỗi thẻ là 1 phạm trù (`IELTS`, `TOEIC`, `PTE`...) + nhóm *"Chưa phân loại"* cho bài đọc chưa gắn phạm trù.
   - **Theo Chủ đề (`topic`):** Mỗi thẻ là 1 nhãn chủ đề tùy chỉnh + nhóm *"Chưa gắn chủ đề"* cho bài đọc chưa có nhãn nào. *(Một bài có 2 chủ đề sẽ xuất hiện ở cả 2 thẻ tương ứng.)*
3. **Tương thích ngược & Chia sẻ mã bài đọc:**
   - Dữ liệu cũ trong MongoDB không cần chạy script migration; khi `examCategory == null` hoặc `topics == null/empty`, hệ thống tự xử lý là *"Chưa phân loại"*.
   - Khi chia sẻ bài đọc bằng mã (`LXR-...`), `examCategory` và `topics` được **hiển thị ở bước xem trước** và **sao chép sang bản sao của người nhận**; người nhận toàn quyền chỉnh sửa lại sau khi lưu.

---

## 2. Thiết kế Triển khai phía Server (Spring Boot + MongoDB)

### 2.1. Entity
- **File:** `server/src/main/java/com/dolvocab/app/entity/ReadingPassage.java`
- Bổ sung 2 trường vào class `ReadingPassage`:

```java
/** Phạm trù bài đọc: IELTS, TOEIC, PTE, TOEFL, SAT... (tùy chọn, tối đa 40 ký tự) */
private String examCategory;

/** Danh sách nhãn chủ đề tùy chỉnh của bài đọc (ví dụ: "Reading Part 7", "Công nghệ") */
@Builder.Default
private List<String> topics = new ArrayList<>();
```

### 2.2. DTO Request & Response
1. **`server/src/main/java/com/dolvocab/app/dto/request/ReadingPassageRequest.java`**
   - Bổ sung:
     ```java
     @Size(max = 40, message = "Phạm trù không được vượt quá 40 ký tự")
     private String examCategory;

     @Size(max = 5, message = "Mỗi bài đọc chỉ được gắn tối đa 5 chủ đề")
     private List<@Size(max = 50, message = "Tên chủ đề không quá 50 ký tự") String> topics;
     ```
2. **`server/src/main/java/com/dolvocab/app/dto/response/ReadingPassageResponse.java`**
   - Bổ sung:
     ```java
     private String examCategory;
     private List<String> topics;
     ```
3. **`server/src/main/java/com/dolvocab/app/dto/response/SharedPassagePreviewResponse.java`**
   - Bổ sung:
     ```java
     private String examCategory;
     private List<String> topics;
     ```

### 2.3. Chuẩn hóa & Lưu dữ liệu trong Service
- **File:** `server/src/main/java/com/dolvocab/app/service/impl/NoteListServiceImpl.java`
- Thêm 2 hàm chuẩn hóa dùng chung (có thể tách vào utility riêng `PassageTaxonomyNormalizer` nếu cần tái sử dụng):
  - `normalizeExamCategory(String raw)`:
    - `trim()`, gộp khoảng trắng thừa; nếu rỗng trả `null`.
    - Cắt tối đa 40 ký tự.
    - Nếu khớp không phân biệt hoa/thường với các mã viết tắt chuẩn (`ielts`, `toeic`, `pte`, `toefl`, `sat`) thì chuẩn hóa thành chữ in hoa (`IELTS`, `TOEIC`, `PTE`, `TOEFL`, `SAT`).
  - `normalizeTopics(List<String> rawTopics)`:
    - Nếu `null` trả `new ArrayList<>()`.
    - Với từng phần tử: `trim()`, gộp khoảng trắng thừa, bỏ chuỗi rỗng, cắt tối đa 50 ký tự.
    - Khử trùng lặp theo `toLowerCase(Locale.ROOT)` (giữ nguyên cách viết hoa của lần xuất hiện đầu tiên).
    - Giới hạn tối đa **5 phần tử**.
- Khi tạo/cập nhật `NoteList` (`buildPassages` / mapping `ReadingPassageRequest` → `ReadingPassage`):
  - Lưu `examCategory = normalizeExamCategory(req.getExamCategory())`.
  - Lưu `topics = normalizeTopics(req.getTopics())`.
  - **Quan trọng:** Bảo toàn `questionGroups`, `questionStartNumber`, `paragraphLabels` như logic hiện tại khi cập nhật bài đọc.
- Khi map sang `ReadingPassageResponse`:
  - Trả về `examCategory` và `topics` (luôn trả danh sách không null `List.of()` nếu rỗng).

### 2.4. Cập nhật Luồng Chia sẻ Bài đọc (`ReadingShareServiceImpl`)
- **File:** `server/src/main/java/com/dolvocab/app/service/impl/ReadingShareServiceImpl.java`
- Trong `preview(String rawCode)`:
  - Điền thêm `.examCategory(source.getExamCategory())` và `.topics(source.getTopics() == null ? List.of() : new ArrayList<>(source.getTopics()))` vào `SharedPassagePreviewResponse`.
- Trong `copyPassage(ReadingPassage source, int sortOrder)`:
  - Sao chép độc lập `.examCategory(source.getExamCategory())` và `.topics(source.getTopics() == null ? new ArrayList<>() : new ArrayList<>(source.getTopics()))` sang bài đọc của người nhận.

### 2.5. Ghi chú API
- **Không cần thêm endpoint mới** cho CRUD cơ bản vì `examCategory` và `topics` đi trực tiếp qua payload `passages[]` của:
  - `POST /api/v1/note-lists`
  - `PUT /api/v1/note-lists/{id}`
  - `GET /api/v1/note-lists` & `GET /api/v1/note-lists/{id}`
  - `POST /api/v1/shared-passages/preview` & `POST /api/v1/shared-passages/redeem`

---

## 3. Thiết kế Triển khai phía Client (React + Tailwind CSS)

### 3.1. Helper & Hằng số Phân loại
- **File mới:** `client/src/features/reading-lists/utils/passageTaxonomy.js`
- Nội dung gồm:
  1. `DEFAULT_EXAM_CATEGORIES`: `['IELTS', 'TOEIC', 'PTE', 'TOEFL', 'SAT', 'Học thuật', 'Giao tiếp', 'Khác']`
  2. `MAX_TOPICS_PER_PASSAGE = 5`
  3. `normalizeExamCategory(value)` & `normalizeTopics(topics)` — đồng bộ quy tắc với server.
  4. `collectUserTopics(readingLists)` — gom toàn bộ nhãn chủ đề người dùng đã từng tạo (khử trùng lặp không phân biệt hoa/thường, sắp xếp theo tần suất dùng giảm dần) để làm danh sách gợi ý autocomplete.
  5. `collectUserExamCategories(readingLists)` — gộp `DEFAULT_EXAM_CATEGORIES` với các phạm trù tùy chỉnh người dùng đã nhập.
  6. `groupPassagesByMode({ readingLists, noteFolders, groupBy })` — hàm thuần chuẩn hóa toàn bộ bài đọc và gom nhóm theo 4 chế độ:
     - `'list'`: gom theo `NoteList` (mỗi group có `id`, `title`, `subtitle` = tên thư mục, `passages[]`, `latestAt`, `listId`).
     - `'folder'`: gom theo `NoteFolder` + nhóm `id: '__standalone__'` (*"Danh sách riêng lẻ"*).
     - `'exam'`: gom theo `examCategory` (khớp case-insensitive) + nhóm `id: '__uncategorized__'` (*"Chưa phân loại"*).
     - `'topic'`: gom theo từng phần tử trong `topics` (1 bài có thể nằm ở nhiều nhóm) + nhóm `id: '__untagged__'` (*"Chưa gắn chủ đề"*).

### 3.2. Cập nhật Tính năng Bài đọc trong `List Vocabulary` (`ReadingListView.jsx`)
- **File:** `client/src/features/reading-lists/pages/ReadingListView.jsx`
- **State bổ sung:**
  - `editingPassageExamCategory` (`string`, mặc định `''`)
  - `editingPassageTopics` (`string[]`, mặc định `[]`)
- **Chế độ XEM bài đọc (`!isInEditPassageMode`):**
  - **Giữ nguyên bố cục thanh tiêu đề bài đọc** và đảm bảo **2 đường kẻ ngang** giữa cột Bài đọc và cột Câu hỏi vẫn thẳng hàng tuyệt đối.
  - Nếu bài đọc có `examCategory` hoặc `topics`, hiển thị 1 dải nhãn siêu gọn **bên trong vùng thân bài đọc (ngay phía trên đoạn văn đầu tiên)**:
    - Badge Phạm trù: `bg-slate-900 text-white` (ví dụ `TOEIC`, `IELTS`).
    - Badge Chủ đề: `bg-slate-100 text-slate-700 border border-slate-200` (ví dụ `Reading Part 7`, `Email`).
  - Nếu bài đọc chưa gắn Phạm trù và chưa có Chủ đề → **không hiển thị vùng nhãn** để giữ nguyên độ thoáng như hiện tại.
- **Chế độ THÊM MỚI / CHỈNH SỬA bài đọc (`isInEditPassageMode`):**
  - Đặt một hàng gọn ngay dưới dòng tiêu đề bài đọc (trước `TipTapEditor` / `PassageImageEditor`):
    - **Ô chọn Phạm trù:** Dropdown có tìm kiếm + cho nhập tự do (chọn từ `DEFAULT_EXAM_CATEGORIES` + các phạm trù đã dùng, có nút xóa nhanh, **không bắt buộc**).
    - **Ô gắn Chủ đề (Tag Input):** Hiển thị các chip chủ đề đã gắn (nền `bg-slate-900 text-white` hoặc `bg-slate-100 text-slate-800 border border-slate-200`, **không dùng màu pastel**), nút `×` xóa từng chip, ô input gõ chủ đề mới (nhấn `Enter` hoặc dấu `,` để thêm) kèm dropdown gợi ý các chủ đề đã có của người dùng.
- **Bảo toàn dữ liệu & Trải nghiệm an toàn:**
  - Gửi kèm `examCategory` và `topics` trong payload `passages[]` của `handleSaveInlinePassage`.
  - **Khi kéo thả sắp xếp lại thứ tự tab bài đọc** hoặc sửa bài đọc khác trong cùng danh sách: giữ nguyên vẹn `examCategory` và `topics` của toàn bộ các bài đọc còn lại trong payload `passages[]`.
  - Cập nhật `hasUnsavedPassageChanges()` để phát hiện thay đổi khi người dùng đổi Phạm trù hoặc Chủ đề (kích hoạt hộp thoại *"Các thay đổi chưa được lưu"* khi bấm Hủy).
  - Cập nhật `client/src/features/reading-lists/utils/passageDraftStorage.js` lưu thêm `examCategory` và `topics` vào `localStorage` để không mất dữ liệu khi F5 hoặc mất mạng.

### 3.3. Nâng cấp Trang Tổng hợp `Reading Lists`
- **File:** `client/src/features/reading-lists/pages/ReadingListsOverviewPage.jsx`
- **Thanh công cụ (Sticky Toolbar):**
  - Hàng 1: Ô tìm kiếm (tìm theo tên danh sách, thư mục, tiêu đề bài đọc, nội dung, **phạm trù**, **chủ đề**) + 4 nút sắp xếp (`Ngày tạo gần nhất`, `Nhiều bài nhất`, `A–Z`, `Z–A`).
  - Hàng 2 (hoặc thanh chuyển chế độ gọn ngay dưới thanh tìm kiếm): **4 tab chuyển góc nhìn (`Nhóm theo`)**:
    1. `Danh sách` (`list` — mặc định)
    2. `Thư mục` (`folder`)
    3. `Phạm trù` (`exam`)
    4. `Chủ đề` (`topic`)
  - Style tab active: nền đặc `bg-slate-900 text-white` (hoặc `bg-crimson-primary text-white`), **không dùng màu pastel**.
- **Hiển thị thẻ trong lưới 3 cột:**
  - Giữ nguyên nguyên tắc thiết kế đã chốt:
    - Tối đa **3 bài đọc hiển thị**, từ bài thứ 4 nằm trong vùng cuộn dọc (`max-h-[214px] overflow-y-auto custom-scrollbar`).
    - **Không dùng màu pastel** cho số thứ tự, badge hay hiệu ứng hover (dùng `bg-slate-900 text-white` chuyển `bg-crimson-primary text-white` khi hover; dòng bài đọc hover `bg-white border-slate-300 shadow-2xs`).
    - **Không hiện số lượng câu hỏi / số lượng bài đọc** gây rối trên thẻ.
  - Thông tin phụ dưới mỗi dòng bài đọc tùy góc nhìn:
    - Khi xem theo `Thư mục` / `Phạm trù` / `Chủ đề`: hiển thị thêm tên danh sách chứa bài đọc ở dòng phụ (hoặc badge phạm trù nhỏ gọn) để người dùng nhận diện ngữ cảnh nhanh.
    - Click vào bất kỳ bài đọc nào đều mở thẳng `ReadingListView` tại đúng `listId` và `passageId` đó (`onOpenPassage(p.listId, p.realId)`).

### 3.4. Cập nhật Tính năng Chia sẻ Bài đọc (`ShareCodeModal.jsx` & `RedeemShareCodeModal.jsx`)
- **Phía chủ bài (`ShareCodeModal.jsx`):**
  - **Giữ nguyên hoàn toàn luồng thao tác** (Tạo mã / Sao chép mã / Tạo mã mới / Thu hồi mã).
  - **Không bắt buộc** bài đọc phải có Phạm trù hoặc Chủ đề mới được tạo mã chia sẻ.
- **Phía người nhận — Bước xem trước (`RedeemShareCodeModal.jsx` — modal `Thông tin bài đọc`):**
  - Ngay dưới tên tác giả / dòng thống kê từ & câu hỏi:
    - Nếu `preview.examCategory` có giá trị → hiển thị badge Phạm trù (`bg-slate-900 text-white`).
    - Nếu `preview.topics?.length > 0` → hiển thị các nhãn Chủ đề (`bg-slate-100 text-slate-700 border border-slate-200`).
  - Giúp người nhận nhận diện ngay kỳ thi và dạng bài trước khi bấm **Lấy bài đọc**.
- **Phía người nhận — Bước lưu (`Lấy bài đọc` / `redeem`):**
  - Backend tự động sao chép kèm `examCategory` và `topics` vào bản sao độc lập của người nhận → bài đọc nhận về sẽ lập tức được phân loại sẵn trên trang **Reading Lists** của người nhận.
  - Người nhận có toàn quyền chỉnh sửa hoặc gỡ lại Phạm trù & Chủ đề trên bản sao của mình mà không ảnh hưởng tới bài gốc của chủ bài.

---

## 4. Nguyên tắc Thiết kế UX/UI Bắt buộc

1. **Không dùng tông màu pastel** cho badge, số thứ tự, chip chủ đề hoặc trạng thái hover (tránh `bg-rose-50`, `bg-red-50`, `bg-crimson-primary/10`, `bg-surface-crimson-subtle`).
2. **Hệ màu chuẩn:**
   - Điểm nhấn chính: `bg-crimson-primary text-white` (`#E31E24`).
   - Điểm nhấn phụ / trạng thái active: `bg-slate-900 text-white`.
   - Trung tính: `bg-white`, `bg-slate-50/80`, `bg-slate-100`, viền `border-slate-200`, chữ `text-slate-900` / `text-slate-600`.
3. **Mật độ hiển thị:** Thẻ trong trang `Reading Lists` luôn giữ chiều cao gọn đồng đều (tối đa 3 bài đọc hiển thị + scroll dọc).

---

## 5. Checklist Kiểm thử

### Backend (`server/`)
- [ ] Tạo / cập nhật `NoteList` kèm bài đọc có `examCategory` và `topics` → lưu MongoDB và trả về đúng trong `NoteListResponse`.
- [ ] Chuẩn hóa dữ liệu: `" ielts "` → `"IELTS"`; `["Công nghệ", "công nghệ", "  "]` → `["Công nghệ"]`.
- [ ] Validation: từ chối `examCategory > 40` ký tự, `topics.size() > 5`, hoặc tên topic `> 50` ký tự.
- [ ] Tương thích ngược: bài đọc cũ trong DB (không có 2 trường này) đọc lên không lỗi, `topics` không null.
- [ ] Chia sẻ mã: `preview` trả về `examCategory` & `topics`; `redeem` sao chép đầy đủ sang bản sao của người nhận.
- [ ] `./mvnw test-compile` & test suite pass.

### Frontend (`client/`)
- [ ] Tạo mới / sửa bài đọc: chọn Phạm trù, thêm/xóa nhiều Chủ đề (autocomplete gợi ý hoạt động), lưu thành công và giữ nguyên sau F5.
- [ ] Chưa lưu mà đổi Phạm trù/Chủ đề → bấm Hủy hiện cảnh báo *"Các thay đổi chưa được lưu"* và lưu nháp vào `localStorage`.
- [ ] Trang `Reading Lists`: chuyển qua lại 4 chế độ (`Danh sách`, `Thư mục`, `Phạm trù`, `Chủ đề`) hiển thị đúng nhóm, không bị kéo dài thẻ quá 3 bài, tìm kiếm lọc đúng theo cả phạm trù & chủ đề.
- [ ] Click bài đọc ở bất kỳ chế độ gom nhóm nào đều nhảy đúng `listId` + `passageId`.
- [ ] Kéo thả đổi thứ tự tab bài đọc trong `List Vocabulary` không làm mất `examCategory` & `topics` của bất kỳ bài nào; 2 đường kẻ ngang giữa cột Bài đọc và cột Câu hỏi vẫn thẳng hàng.
- [ ] Chia sẻ bài đọc: bài không có Phạm trù/Chủ đề vẫn tạo mã bình thường; bài có Phạm trù/Chủ đề hiển thị đủ nhãn ở modal `Thông tin bài đọc` và sao chép sang bản sao của người nhận.
- [ ] `npm --prefix client run build` thành công không lỗi.
