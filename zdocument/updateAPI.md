# Rà soát tải API — các điểm sẽ quá tải khi dữ liệu lớn dần

Ngày rà soát: 07/12/2026
Phạm vi: toàn bộ chỗ client gọi API (`client/src`) và các API server tương ứng (`controller`, `service/impl`, `repository`).
Cách làm: đọc mã nguồn, lần theo từng luồng "người dùng làm gì → client gọi API nào → server truy vấn MongoDB thế nào → trả về bao nhiêu dữ liệu". Số liệu ước lượng dựa trên giới hạn trong mã (ví dụ nội dung bài đọc tối đa 200.000 ký tự, 50 bài / danh sách). Chưa đo trên máy chạy thật — mục 6 hướng dẫn cách đo để xác nhận.

---

## 1. Trước hết: những gì KHÔNG phải vấn đề

| Hiện tượng | Giải thích | Cần sửa? |
|---|---|---|
| Tab Network hiện hơn 200 request khi mở trang | Đó là các file `.jsx` / `.js` mà Vite gửi từng file ở chế độ `npm run dev` (Type `script`, Status `304`). Bản `npm run build` gộp lại còn vài file. | Không |
| Mỗi API lúc khởi động bị gọi 2 lần | `main.jsx` bọc `<StrictMode>`: ở chế độ dev, React cố ý chạy mỗi `useEffect` hai lần để phát hiện lỗi. Bản build không bị. | Không |
| Danh sách tỉnh / phường gọi API ngoài | `locationApi` đã lưu kết quả trong bộ nhớ sau lần đầu. | Không |
| Truy vấn MongoDB | Các chỉ mục cần thiết đã có (`MongoIndexConfig`): `userId + _id`, `userId + noteListIds`, `userId + categoryIds`, `userId + wordFamilyId`… Đếm số từ theo danh sách / chủ đề dùng aggregate một lần, không lặp. | Không |

Muốn xem đúng các API thật: trong DevTools → Network bấm bộ lọc **Fetch/XHR**.

---

## 2. Tóm tắt các vấn đề thật

| # | Vấn đề | Nơi | Mức | Khi nào thành nặng |
|---|---|---|---|---|
| A | Mỗi lần thêm / sửa / xóa một từ, client **tải lại toàn bộ dữ liệu** (6 API, gồm cả nội dung mọi bài đọc) | `App.jsx` — `loadBackendData()` gọi sau mỗi thao tác | **Cao** | Ngay từ vài chục bài đọc |
| B | `GET /note-lists` trả **nội dung HTML của mọi bài đọc + toàn bộ câu hỏi** của mọi danh sách, và trả trùng nội dung bài đầu tiên ở trường `passage` | `NoteListServiceImpl.getAllNoteLists` / `toResponse` | **Cao** | Vài chục bài đọc dài → vài MB mỗi lần |
| C | Lưu highlight / sửa một bài đọc gửi **toàn bộ danh sách** (mọi bài, mọi nội dung) lên server và nhận lại toàn bộ | `ReadingListView.jsx` — `handleSaveHighlight`, `handleSaveInlinePassage`, `handleDeletePassage`, kéo thả đổi thứ tự | **Cao** | Danh sách 10+ bài dài; mỗi lần tô 1 từ |
| D | `GET /note-folders` truy vấn danh sách **một lần cho mỗi thư mục** (N+1) và nạp nguyên tài liệu danh sách (kèm nội dung bài đọc) chỉ để lấy tiêu đề / số lượng | `NoteFolderServiceImpl.getAllFolders` | Trung bình | 20+ thư mục, nhiều bài đọc |
| E | Trả từ vựng: nạp nguyên tài liệu **danh sách** (kèm bài đọc) chỉ để lấy mã / tiêu đề danh sách | `VocabularyServiceImpl.mapToDetailResponses` — `noteListRepository.findAllById` | Trung bình | Từ vựng gắn vào danh sách có bài đọc dài |
| F | `GET /vocabularies` trả **toàn bộ từ vựng** không phân trang khi khởi động | `App.jsx` → `vocabApi.getAll()` → `VocabularyServiceImpl.getVocabularies` | Trung bình | Vài nghìn từ |
| G | Trang Tất cả từ vựng gọi API **mỗi lần gõ một ký tự** tìm kiếm và **gọi lại mỗi khi `vocabList` đổi** | `MasterListPage.jsx` — `fetchInitialBatch` phụ thuộc `searchTerm` và `fallbackLocalData` (phụ thuộc `vocabList`) | Trung bình | Gõ nhanh; mọi lần A xảy ra |
| H | Liên kết một từ vào nhiều danh sách / chủ đề gọi API **lần lượt từng cái** | `App.jsx` — `onLinkExisting` (vòng `for … await`) | Thấp | Chọn nhiều danh sách cùng lúc |
| I | `GET /word-families` nạp nguyên tài liệu từ vựng của mọi gia đình từ | `WordFamilyServiceImpl.mapToResponsesBatch` | Thấp | Vài nghìn từ có gia đình từ |

Ước lượng với một tài khoản học nghiêm túc (40 danh sách × 6 bài đọc × ~4.000 ký tự HTML + câu hỏi): `GET /note-lists` ≈ **1–1,5 MB**; vì A, con số này bị tải lại **mỗi lần thêm một từ**. Trên điện thoại 4G đó là 1–3 giây chờ sau mỗi thao tác, và server phải đọc lại toàn bộ dữ liệu người dùng mỗi lần.

---

## 3. Chi tiết và cách sửa — mức Cao

### A. Tải lại toàn bộ dữ liệu sau mỗi thao tác

**Ở đâu:** `client/src/App.jsx`. `loadBackendData()` (dòng ~899) gọi song song `vocabApi.getAll()`, `noteListApi.getAll()`, `categoryApi.getAll()`, `wordFamilyApi.getAll()`, `noteFolderApi.getAll()`. Hàm này được gọi lại trong:

| Dòng (~) | Hàm | Thao tác |
|---|---|---|
| 1510 | `handleMergeCollocationIntoVocab` | Gộp collocation |
| 1648 | `handleSaveVocab` (sửa) | Sửa một từ |
| 1700 | `handleSaveVocab` (thêm) | Thêm một từ |
| 2194 | `deleteFolderWithMode` | Xóa thư mục |
| 2210 | `deleteReadingListWithMode` | Xóa danh sách |
| 2254 | `deleteVocabWithMode` | Xóa từ |
| 2598 | `handleGroupWordFamily` | Gom gia đình từ |
| 1241 | `handleAuthSuccess` | Đăng nhập (hợp lý, giữ nguyên) |

Trong `handleSaveVocab`, ngay trước `loadBackendData()` code **đã cập nhật state** bằng kết quả server trả (`setVocabList(...)`). Lần tải lại toàn bộ chỉ để làm mới vài con số đếm (số từ của danh sách / chủ đề / gia đình từ), nhưng phải trả giá bằng 6 request và toàn bộ nội dung bài đọc.

Thêm nữa: `vocabList` thay đổi → `MasterListPage` gọi lại API trang đầu (mục G) → thêm 1 request + 1 truy vấn đếm.

**Cách sửa:**
1. Thêm hàm làm mới **có chọn lọc** trong `App.jsx`:
   ```js
   // Chỉ tải lại những phần bị ảnh hưởng; mặc định không tải lại bài đọc
   const refreshCounts = useCallback(async ({ lists = false, categories = false, families = false, folders = false } = {}) => {
     const tasks = [];
     if (categories) tasks.push(categoryApi.getAll().then(setCategories));
     if (families) tasks.push(wordFamilyApi.getAll().then(setWordFamilies));
     if (folders) tasks.push(noteFolderApi.getAll().then(setNoteFolders));
     if (lists) tasks.push(noteListApi.getSummaries().then(mergeListCounts)); // xem B
     await Promise.allSettled(tasks);
   }, []);
   ```
2. Thay `loadBackendData()` ở các dòng trên:
   - Thêm / sửa / xóa từ: **không gọi lại `vocabApi.getAll()`** (state đã cập nhật). Chỉ cập nhật số đếm: tự tính lại ở client từ `vocabList` (đếm theo `noteListIds`, `categoryIds`, `wordFamilyId`), hoặc gọi `refreshCounts({ categories: true, families: true })`.
   - Xóa danh sách / thư mục: bỏ khỏi state cục bộ (đã làm) và chỉ gọi `refreshCounts({ folders: true })`.
   - Gom gia đình từ: `refreshCounts({ families: true })` và cập nhật `wordFamilyId` của các từ trong state.
3. Giữ `loadBackendData()` cho: đăng nhập, khởi động, `online` trở lại.

**Kết quả:** thêm 1 từ từ 6–7 request (vài trăm KB – vài MB) còn 0–2 request nhỏ.

### B. `GET /note-lists` trả nội dung mọi bài đọc khi khởi động

**Ở đâu:** `server/.../NoteListServiceImpl.java` — `getAllNoteLists()` → `toResponse()` → `mapPassagesToResponse()` trả `content` (HTML đến 200.000 ký tự / bài), `questionGroups` đầy đủ cho **mọi bài của mọi danh sách**. Ngoài ra `toResponse` còn trả `.passage(list.getPassage())` — trường cũ thường trùng nội dung bài đầu tiên → gửi hai lần.

Client chỉ cần nội dung bài đọc khi người dùng mở đúng danh sách đó (`ReadingListView`). Sidebar, List Vocabulary, AddVocabModal chỉ dùng `id`, `code`, `title`, `folderId`, số bài, số từ.

**Cách sửa (2 bước, không phá vỡ code hiện có):**
1. Server — thêm chế độ tóm tắt:
   ```java
   // NoteListController
   @GetMapping
   public ResponseEntity<ApiResponse<List<NoteListResponse>>> getAll(
           @RequestParam(defaultValue = "false") boolean summary) { ... }
   ```
   - `summary=true`: truy vấn có **projection** loại `passages.content`, `passages.questionGroups`, `passage`:
     ```java
     Query q = Query.query(Criteria.where("userId").is(new ObjectId(userId)))
             .with(Sort.by("sortOrder", "createdAt"));
     q.fields().exclude("passage").exclude("passages.content").exclude("passages.questionGroups");
     ```
     và trả mỗi bài `{id, title, wordCount, sortOrder, questionCount}` (đếm câu hỏi tính sẵn khi lưu, hoặc lưu thêm trường `questionCount` vào `ReadingPassage`).
   - Bỏ trường `passage` khỏi response khi `passages` đã có dữ liệu.
2. Client:
   - `loadBackendData()` gọi `noteListApi.getAll({ summary: true })`.
   - `ReadingListView` khi mở danh sách gọi `noteListApi.getById(id)` (API đã có) để lấy nội dung đầy đủ, lưu vào `readingLists` (thay danh sách đó bằng bản đầy đủ), có cờ `loadedFull` để không tải lại khi quay lại.
   - Những chỗ đang đọc `list.passages[i].content` ngoài `ReadingListView` (tìm `passages` trong `App.jsx`, `ListVocabularyPage.jsx`, `AddVocabModal.jsx`) chuyển sang dùng bản đầy đủ hoặc chỉ dùng `title` / `wordCount`.

**Kết quả:** khởi động từ ~1–1,5 MB (ví dụ trên) còn vài chục KB; nội dung chỉ tải khi mở danh sách.

### C. Sửa một bài đọc gửi lại toàn bộ danh sách

**Ở đâu:** `client/src/features/reading-lists/pages/ReadingListView.jsx`:
- `handleSaveHighlight` (tô / bỏ tô một từ) — tạo `payload.passages` gồm **mọi bài** với nguyên `content`, gọi `onUpdateReadingList(..., { silent: true })` → `PUT /note-lists/{id}`.
- `handleSaveInlinePassage`, `handleDeletePassage`, kéo thả đổi thứ tự bài — cùng cách.

Server `updateNoteList` nhận lại toàn bộ, chạy jsoup làm sạch **mọi bài** (`HtmlSanitizer.sanitizeTipTapHtml` cho từng bài), đếm từ từng bài, lưu cả tài liệu, rồi trả về **toàn bộ danh sách** (kèm mọi bài, mọi câu hỏi). Với danh sách 20 bài × 10.000 ký tự: ~400 KB gửi lên + ~400 KB nhận về **cho mỗi lần tô một từ**. Hai lần tô nhanh liên tiếp còn có thể ghi đè nhau (lần sau gửi nội dung cũ của bài khác).

**Cách sửa:** thêm API sửa **một bài đọc**:
```java
// NoteListController (hoặc ReadingPassageController)
@PutMapping("/{listId}/passages/{passageId}")
public ResponseEntity<ApiResponse<ReadingPassageResponse>> updatePassage(
        @PathVariable String listId, @PathVariable String passageId,
        @Valid @RequestBody ReadingPassageRequest request) { ... }
```
- Service: tìm danh sách theo `listId + userId`, chỉ làm sạch & cập nhật **bài đó** bằng `$set` theo vị trí (`passages.$[p].content`, `passages.$[p].title`, `passages.$[p].wordCount`, `passages.$[p].updatedAt` với `arrayFilters p._id = passageId`), giữ nguyên câu hỏi; trả về **chỉ bài đó**.
- Thêm `POST /{listId}/passages` (tạo bài), `DELETE /{listId}/passages/{passageId}` (xóa bài + thu hồi mã chia sẻ), `PUT /{listId}/passages/order` (chỉ gửi mảng id).
- Client: `handleSaveHighlight` / `handleSaveInlinePassage` gọi API một bài và cập nhật đúng bài đó trong state; highlight nên **gộp nhiều lần tô trong 800 ms thành một lần lưu** (debounce).

**Kết quả:** mỗi lần tô gửi đúng nội dung một bài (vài KB) thay vì cả danh sách; hết lỗi ghi đè giữa các bài.

---

## 4. Chi tiết và cách sửa — mức Trung bình

### D. `GET /note-folders`: N+1 truy vấn và nạp thừa nội dung

**Ở đâu:** `NoteFolderServiceImpl.getAllFolders()`:
```java
for (NoteFolder f : folders) {
    List<NoteList> lists = noteListRepository.findAllByFolderIdAndUserIdOrdered(f.getId(), userId); // 1 truy vấn / thư mục
    responses.add(toResponse(f, lists, vocabCountMap));
}
```
Mỗi truy vấn nạp nguyên tài liệu danh sách (kèm toàn bộ bài đọc + câu hỏi) chỉ để lấy tiêu đề / số lượng. 30 thư mục = 31 truy vấn.

**Cách sửa:** một truy vấn duy nhất có projection rồi nhóm trong bộ nhớ:
```java
Query q = Query.query(Criteria.where("userId").is(new ObjectId(userId)));
q.fields().include("_id").include("title").include("code").include("folderId").include("sortOrder").include("createdAt");
Map<String, List<NoteList>> byFolder = mongoTemplate.find(q, NoteList.class).stream()
        .filter(l -> l.getFolderId() != null)
        .collect(Collectors.groupingBy(NoteList::getFolderId));
for (NoteFolder f : folders) responses.add(toResponse(f, byFolder.getOrDefault(f.getId(), List.of()), vocabCountMap));
```
(Sắp xếp trong nhóm theo `sortOrder` như `findAllByFolderIdAndUserIdOrdered`.)

### E. Trả từ vựng nạp nguyên tài liệu danh sách

**Ở đâu:** `VocabularyServiceImpl.mapToDetailResponses()` — `noteListRepository.findAllById(allNoteListIds)` để lấy mã / tiêu đề danh sách cho từng từ. Mỗi lần `GET /vocabularies`, `/vocabularies/cursor`, tạo / sửa từ đều kéo theo nội dung mọi bài đọc của các danh sách liên quan.

**Cách sửa:** thay bằng truy vấn projection:
```java
Query q = Query.query(Criteria.where("_id").in(allNoteListIds.stream().filter(ObjectId::isValid).map(ObjectId::new).toList())
        .and("userId").is(new ObjectId(userId)));
q.fields().include("_id").include("code").include("title").include("userId");
for (NoteList nl : mongoTemplate.find(q, NoteList.class)) noteListMap.put(nl.getId(), nl);
```
Làm tương tự ở mọi chỗ khác chỉ cần thông tin tóm tắt của danh sách (tìm `noteListRepository.findAllById` / `findById` trong `service/impl`).

### F. `GET /vocabularies` trả toàn bộ từ vựng

**Ở đâu:** `App.jsx` `loadBackendData()` → `vocabApi.getAll()` → `VocabularyServiceImpl.getVocabularies(...)` gọi `findVocabulariesWithFilter(..., 0)` (không giới hạn). Mỗi từ kèm `meaningDetails`, `forms`, ví dụ… 5.000 từ ≈ 3–5 MB.

Toàn app đang dùng `vocabList` trong bộ nhớ cho: đếm số, flashcard / quiz, kiểm tra trùng khi thêm từ, highlight từ trong bài đọc, gợi ý gia đình từ. Vì vậy không thể bỏ ngay mà phải chia từng bước:
1. **Ngắn hạn (làm ngay, rủi ro thấp):** thêm `GET /vocabularies?fields=summary` trả trường nhẹ (`id, word, pos, meaning, noteListIds, categoryIds, wordFamilyId, createdAt`) cho lúc khởi động; chi tiết đầy đủ chỉ tải khi mở thẻ từ (`GET /vocabularies/{id}` đã có).
2. **Trung hạn:** các trang danh sách từ dùng `/vocabularies/cursor` (MasterListPage đã dùng); trang danh sách bài đọc / chủ đề truyền `noteListId` / `categoryName` để chỉ lấy từ của trang đó; quiz / flashcard gọi API theo bộ lọc khi bắt đầu.
3. Bật nén HTTP ở server: `server.compression.enabled=true`, `server.compression.mime-types=application/json`, `server.compression.min-response-size=2KB` — JSON từ vựng nén được 70–85 %, áp dụng được ngay cho mọi API.

### G. Trang Tất cả từ vựng gọi API theo từng phím gõ

**Ở đâu:** `client/src/features/vocabulary/pages/MasterListPage.jsx`:
- `fetchInitialBatch` (dòng ~193) phụ thuộc `searchTerm` → mỗi ký tự gõ = 1 request `GET /vocabularies/cursor` + 1 truy vấn đếm ở server. Gõ "development" = 11 request.
- `fetchInitialBatch` còn phụ thuộc `fallbackLocalData`, mà hàm này phụ thuộc `vocabList` (dòng ~117–155) → mỗi khi `vocabList` đổi (sau mỗi lần A) trang gọi lại API dù bộ lọc không đổi.

**Cách sửa:**
1. Debounce từ khóa 300 ms:
   ```js
   const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
   useEffect(() => {
     const t = setTimeout(() => setDebouncedSearch(searchTerm), 300);
     return () => clearTimeout(t);
   }, [searchTerm]);
   ```
   và dùng `debouncedSearch` trong `fetchInitialBatch` / `loadNextBatch`.
2. Bỏ `fallbackLocalData` khỏi phụ thuộc của `fetchInitialBatch`: lưu nó vào `useRef` (`fallbackRef.current = fallbackLocalData`) và gọi `fallbackRef.current(...)` trong khối `catch`.
3. Hủy request cũ khi có request mới (`AbortController`) để kết quả cũ về muộn không ghi đè kết quả mới.

---

## 5. Chi tiết và cách sửa — mức Thấp

### H. Liên kết từ vào nhiều danh sách lần lượt

**Ở đâu:** `App.jsx` (~3535) `onLinkExisting`: `for (listId of listIds) await vocabApi.linkToList(...)`, rồi tương tự cho chủ đề. Chọn 5 danh sách + 3 chủ đề = 8 request nối tiếp.

**Cách sửa:** chạy song song `await Promise.all([...listIds.map(...), ...categoryIds.map(...)])`, hoặc tốt hơn thêm API gộp `PUT /vocabularies/{id}/links` với `{ addNoteListIds, addCategoryIds }` cập nhật một lần bằng `$addToSet`.

### I. `GET /word-families` nạp nguyên tài liệu từ vựng

**Ở đâu:** `WordFamilyServiceImpl.mapToResponsesBatch` (~dòng 232): `mongoTemplate.find(vocabQuery, Vocabulary.class)` không giới hạn trường, chỉ để lấy danh sách từ của mỗi gia đình.

**Cách sửa:** thêm projection như `VocabularyServiceImpl` đã làm ở chỗ tương tự:
```java
vocabQuery.fields().include("word").include("wordFamilyId").include("pos").include("_id");
```
(giữ đúng các trường mà `mapToResponsesBatch` thực sự dùng.)

---

## 6. Cách đo để xác nhận (trước và sau khi sửa)

1. DevTools → Network → bộ lọc **Fetch/XHR**, tích **Disable cache**.
2. Tải lại trang: ghi lại số request và cột **Size** của `note-lists`, `vocabularies`, `note-folders`.
3. Thêm một từ mới: đếm số request xuất hiện sau khi bấm Lưu (hiện tại kỳ vọng 6–8).
4. Mở một danh sách có nhiều bài, tô 1 từ: xem Size của `PUT /note-lists/{id}` (Payload và Response).
5. Ở trang Tất cả từ vựng gõ một từ 10 ký tự: đếm số request `vocabularies/cursor`.
6. Đo bằng bản build (`npm run build && npm run preview`) để không bị nhân đôi do StrictMode.

---

## 7. Thứ tự sửa đề xuất

| Bước | Việc | Ảnh hưởng | Độ khó |
|---|---|---|---|
| 1 | Bật nén HTTP (F.3) | Mọi API nhỏ đi 70–85 % | Rất dễ — 3 dòng cấu hình |
| 2 | G: debounce tìm kiếm, bỏ phụ thuộc `vocabList` | Bớt request khi gõ / sau mỗi thao tác | Dễ |
| 3 | A: bỏ `loadBackendData()` sau thêm / sửa / xóa từ, cập nhật state cục bộ | Bớt 6 request mỗi thao tác | Trung bình |
| 4 | D, E, I: projection + bỏ N+1 ở server | Server đọc ít dữ liệu hơn, không đổi API | Dễ |
| 5 | C: API sửa một bài đọc | Hết gửi cả danh sách khi tô từ; hết ghi đè | Trung bình |
| 6 | B: `note-lists?summary=true` + tải bài đọc khi mở danh sách | Khởi động nhẹ hẳn | Trung bình – cần sửa nhiều chỗ client |
| 7 | F.1–F.2: từ vựng dạng tóm tắt / theo trang | Khởi động nhẹ khi có hàng nghìn từ | Lớn |
| 8 | H | Nhỏ | Dễ |

Bước 1–4 không đổi hành vi người dùng thấy, có thể làm ngay. Bước 5–7 đổi cách client lấy dữ liệu, nên làm từng bước và kiểm tra lại các màn hình liên quan (Sidebar, List Vocabulary, AddVocabModal, Reading List, Quiz, Flashcard) sau mỗi bước.
