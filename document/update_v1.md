# Kế hoạch Tối ưu Hóa Dữ liệu & Hiệu năng (Update v1)

> **Phiên bản:** 1.0  
> **Mục tiêu hạ tầng:** Cloud Server **1 vCPU / 2GB RAM** (Spring Boot + MongoDB + React Vite)  
> **Cập nhật 09/12/2026:** đã rà soát đối chiếu mã nguồn; các mục ghi **[BỔ SUNG]** là vấn đề bản đầu bỏ sót, **[Hiệu chỉnh]** là chỗ sửa lại cho chính xác.  
> **Phạm vi:** Toàn bộ luồng tải dữ liệu (Client, Server, Database) nhằm loại bỏ request thừa, giảm tiêu thụ RAM/CPU và mang lại trải nghiệm chuyển tab mượt mà tức thì cho người dùng.

---

## Phần 1: Các điểm đang bị nghẽn dữ liệu (Client, Server, Database)

### 1.1. Tầng Client (React + Vite)

1. **Tải thừa kép (`getAll` + `getByCursor`) lúc mở trang và mỗi lần chuyển tab**
   - **Vị trí:** `client/src/App.jsx` (dòng 1054–1068) và `client/src/features/vocabulary/pages/MasterListPage.jsx` (dòng 193–223).
   - **Hiện tượng:** Khi người dùng vừa mở ứng dụng, `App.jsx` gọi song song 5 API qua `loadBackendData()` (`vocabApi.getAll`, `noteListApi.getAll`, `categoryApi.getAll`, `wordFamilyApi.getAll`, `noteFolderApi.getAll`) cùng `authApi.getMe()`. Ngay lúc đó, `MasterListPage` mount lên lại gọi thêm `vocabApi.getByCursor({ cursor: null, limit: 12 })`.
   - **Nghẽn khi chuyển tab:** Mỗi khi người dùng bấm sang tab khác trên sidebar (`Word Families`, `Phrasal Verbs`, `Profile`...), `MasterListPage` bị unmount. Khi bấm quay lại `All Vocabulary`, component mount lại và gọi lại `GET /vocabularies/cursor` lên server dù toàn bộ `vocabList` đã nằm sẵn trong React state của `App.jsx`. Ngoài ra, `fetchInitialBatch` phụ thuộc `fallbackLocalData` (phụ thuộc `vocabList` và `activeSortBy`), nên đổi bộ lọc hoặc cập nhật từ cũng kích hoạt gọi lại `cursor`.

2. **Bùng nổ request đồng thời & độ trễ khi `access_token` hết hạn**
   - **Vị trí:** `client/src/App.jsx` và `client/src/api/axiosClient.js`.
   - **Hiện tượng:** Tổng cộng 6–7 request đổ dồn vào 1 vCPU ngay lúc vào trang. Khi người dùng rời tab quá 15 phút (`app.jwt.expiration-ms=900000`) rồi quay lại chuyển tab, `MasterListPage` gọi `cursor` -> nhận lỗi 401 -> `axiosClient` gọi `/auth/refresh` -> gọi lại `cursor` lần 2, tạo thêm một vòng request (`/auth/refresh` + gọi lại). *[Hiệu chỉnh]* Bình thường chỉ thêm vài trăm mili giây; chậm tới vài giây chỉ khi mạng / server vốn đã chậm — con số "2–4 giây" trong bản đầu chưa được đo.

3. **Bundle JavaScript đơn khối, chưa tách mã (`code-splitting`)**
   - **Vị trí:** `client/vite.config.js` và `client/src/App.jsx` (~4.500 dòng).
   - **Hiện tượng:** `App.jsx` import trực tiếp toàn bộ các màn hình nặng (`ReadingListView`, `QuizStage`, `FlashcardStage`, `ProfilePage`, `TipTapEditor`...). Trình duyệt phải tải và parse một file JS lớn ngay lần mở đầu tiên, gây chậm ở bước hiển thị ban đầu (đặc biệt trên điện thoại).

4. **[BỔ SUNG] Tải lại toàn bộ dữ liệu sau mỗi lần Thêm / Sửa / Xóa**
   - **Vị trí:** `client/src/App.jsx` — 11 chỗ gọi `loadBackendData()`, trong đó có `handleSaveVocab` (thêm và sửa từ), `deleteVocabWithMode`, `handleMergeCollocationIntoVocab`, `deleteFolderWithMode`, `deleteReadingListWithMode`, `handleGroupWordFamily`.
   - **Hiện tượng:** Ngay trước lời gọi này, code **đã cập nhật state** bằng dữ liệu server trả về (`setVocabList(...)`). Lời gọi chỉ để làm mới vài con số đếm, nhưng kéo lại cả 5 API (toàn bộ từ vựng + toàn bộ HTML bài đọc + câu hỏi). `vocabList` đổi lại kích hoạt `MasterListPage` gọi thêm `cursor` (mục 1.1.1). Đây là nguồn tải lớn nhất trong lúc dùng thường ngày — lớn hơn chuyển tab.

5. **[BỔ SUNG] Lưu highlight / sửa một bài đọc gửi lên cả danh sách**
   - **Vị trí:** `client/src/features/reading-lists/pages/ReadingListView.jsx` — các payload `passages: updatedPassages.map(...)` (dòng ~702, ~1201, ~1383) dùng trong `handleSaveHighlight`, `handleSaveInlinePassage`, `handleDeletePassage`, kéo thả đổi thứ tự bài.
   - **Hiện tượng:** Tô một từ → `PUT /note-lists/{id}` gửi nội dung **mọi bài** trong danh sách; server làm sạch HTML (jsoup) lại từng bài, lưu cả document rồi trả về toàn bộ danh sách. Danh sách 20 bài × 10.000 ký tự ≈ 400 KB lên + 400 KB về **cho mỗi lần tô**. Hai lần lưu nhanh liên tiếp còn có thể ghi đè nhau (lần sau mang nội dung cũ của bài khác).

6. **[BỔ SUNG] Tìm kiếm gọi API theo từng phím gõ**
   - **Vị trí:** `client/src/features/vocabulary/pages/MasterListPage.jsx` — `fetchInitialBatch` phụ thuộc trực tiếp `searchTerm`, không có debounce.
   - **Hiện tượng:** Gõ "development" = 11 request `GET /vocabularies/cursor`, mỗi request kèm 1 truy vấn regex 6 trường + 1 truy vấn `count` ở server; kết quả về không theo thứ tự có thể ghi đè kết quả mới.

7. **[BỔ SUNG] Liên kết từ vào nhiều danh sách / chủ đề gọi API lần lượt**
   - **Vị trí:** `client/src/App.jsx` — `onLinkExisting` dùng `for (...) { await vocabApi.linkToList(...) }` rồi `linkToCategory(...)`.
   - **Hiện tượng:** Chọn 5 danh sách + 3 chủ đề = 8 request nối tiếp, mỗi cái chờ cái trước.

---

### 1.2. Tầng Server (Spring Boot + JVM)

1. **Query bảng `users` 2 lần liên tiếp cho mọi request có xác thực**
   - **Vị trí:** `JwtAuthenticationFilter.java` (dòng 47) và `SecurityUtils.java` (dòng 24).
   - **Hiện tượng:** Ở mỗi HTTP request, `JwtAuthenticationFilter` gọi `userRepository.findByEmail(email)` để xác thực token; ngay sau đó vào tầng Service, `SecurityUtils.getCurrentUser()` lại gọi `userRepository.findByEmail(email)` lần thứ 2. Với 6–7 request lúc mở trang, riêng khâu xác thực đã phát sinh 12–14 truy vấn thừa vào MongoDB.

2. **`getAllNoteLists()` trả toàn bộ HTML bài Reading và bộ câu hỏi ngay lúc mở trang**
   - **Vị trí:** `NoteListServiceImpl.java` (dòng 157–174).
   - **Hiện tượng:** API `GET /note-lists` tải toàn bộ `NoteList` kèm đầy đủ `passage`, `passages[].content` (HTML bài đọc dài) và toàn bộ `questionGroups` cho mọi danh sách ngay khi người dùng vừa vào trang chủ, kể cả khi người dùng không mở mục Reading.

3. **`VocabularyServiceImpl.mapToDetailResponses()` kéo nguyên document `NoteList` vào Heap RAM**
   - **Vị trí:** `VocabularyServiceImpl.java` (dòng 654–661).
   - **Hiện tượng:** Khi map danh sách từ vựng, hàm gọi `noteListRepository.findAllById(allNoteListIds)` để lấy mỗi `id`, `title`, `code`, nhưng MongoDB trả về toàn bộ document `NoteList` (bao gồm cả HTML bài đọc và câu hỏi Reading). Với giới hạn `-Xmx768m` và `-XX:+UseSerialGC`, lượng dữ liệu rác lớn này dễ kích hoạt Garbage Collection làm khựng toàn server.

4. **Lỗi N+1 Query trong `NoteFolderServiceImpl.getAllFolders()`**
   - **Vị trí:** `NoteFolderServiceImpl.java` (dòng 94–106).
   - **Hiện tượng:** Vòng lặp `for (NoteFolder f : folders)` gọi `noteListRepository.findAllByFolderIdAndUserIdOrdered(...)` cho từng thư mục một (có $N$ thư mục thì chạy $N$ query lấy full `NoteList`), đồng thời chạy lại `vocabularyRepository.countVocabulariesGroupedByNoteListIds(...)` trùng với `getAllNoteLists()` đang chạy song song.

5. **Chạy thừa truy vấn `count` ở các trang cuộn sau của Cursor Pagination**
   - **Vị trí:** `VocabularyServiceImpl.java` (dòng 132).
   - **Hiện tượng:** Mỗi lần cuộn xuống tải thêm (`cursor != null`), server vẫn chạy lại `countVocabulariesWithFilter(...)`, dù tổng số từ đã biết từ trang đầu (`cursor == null`).

6. **Chưa tối ưu cấu hình Tomcat và nén phản hồi JSON cho VPS 1 vCPU / 2GB RAM**
   - **Vị trí:** `server/src/main/resources/application.properties.example`.
   - **Hiện tượng:** Chưa giới hạn `server.tomcat.threads.max` (mặc định Spring Boot là 200 thread, quá thừa cho 1 vCPU và tốn RAM thread stack) và chưa bật `server.compression.enabled=true` (nếu Nginx chưa bật nén `application/json`, kích thước JSON truyền tải bị phình gấp 4–6 lần).

7. **[BỔ SUNG] `GET /word-families` nạp nguyên document từ vựng**
   - **Vị trí:** `WordFamilyServiceImpl.mapToResponsesBatch()` (~dòng 232): `mongoTemplate.find(vocabQuery, Vocabulary.class)` không có projection.
   - **Hiện tượng:** Chỉ cần danh sách từ thuộc mỗi gia đình nhưng đọc cả `forms`, `meaningDetails`, ví dụ… của mọi từ có gia đình.

8. **[BỔ SUNG] Cập nhật danh sách làm sạch lại HTML của mọi bài đọc**
   - **Vị trí:** `NoteListServiceImpl.updateNoteList()` — vòng lặp gọi `HtmlSanitizer.sanitizeTipTapHtml` + `countWords` cho từng bài.
   - **Hiện tượng:** Hệ quả phía server của mục 1.1.5: mỗi lần tô 1 từ, CPU (1 vCPU) phải parse/làm sạch HTML của cả danh sách.

---

### 1.3. Tầng Database (MongoDB)

1. **Thiếu Projection trên các truy vấn danh sách**
   - Các hàm `findAllById`, `findAllByUserIdOrdered`, `findAllByFolderIdAndUserIdOrdered` trên `NoteList` đọc toàn bộ trường nặng (`passage`, `passages.content`, `passages.questionGroups`) thay vì chỉ lấy metadata cần thiết cho danh sách.

2. **Tìm kiếm bằng `$regex` không phân biệt hoa thường trên 6 trường lồng nhau**
   - **Vị trí:** `VocabularyQueryRepositoryImpl.java` (dòng 111–118).
   - **Hiện tượng:** Truy vấn `keyword` tạo `$or` với 6 biểu thức `regex(quoted, "i")` trên `word`, `meaning` và các mảng lồng nhau trong `forms.senses.*`. MongoDB không tận dụng được B-Tree index thông thường cho regex không neo đầu (`^`), dẫn đến phải quét toàn bộ document **của user đó** và tăng CPU khi kho từ lớn. *[Hiệu chỉnh]* Không phải COLLSCAN cả collection: truy vấn luôn có điều kiện `userId` nên MongoDB dùng index `userId` trước rồi mới lọc regex. Kết hợp mục 1.1.6 (gọi theo từng phím) thì tải mới đáng kể.

3. **Chưa giới hạn kết nối và bộ nhớ cache MongoDB cho hạ tầng 2GB RAM**
   - MongoDB Java Driver mặc định `maxPoolSize=100`, quá lớn so với 1 vCPU.
   - Nếu chạy MongoDB trực tiếp trên cùng VPS 2GB RAM mà không cấu hình `wiredTigerCacheSizeGB`, MongoDB có thể chiếm phần lớn RAM trống, gây OOM Kill tiến trình Java.

---

## Phần 2: Phương án khắc phục chuẩn nghiệp vụ

### 2.1. Định hướng kiến trúc chuẩn nghiệp vụ

Để giao diện mượt mà trên hạ tầng 1 vCPU / 2GB RAM mà vẫn giữ dữ liệu chính xác, hệ thống nên áp dụng 4 nguyên tắc sau:

1. **Chuyển tab trong cùng phiên (SPA) = 0 Request:** Lưu dữ liệu danh sách trong bộ nhớ ứng dụng (RAM tại `App.jsx` hoặc chuẩn hóa bằng **TanStack Query**). Không dùng `localStorage` để lưu toàn bộ kho từ vựng nhằm tránh giới hạn 5MB, lỗi đồng bộ giữa nhiều thiết bị và nguy cơ lẫn dữ liệu giữa các tài khoản. Nếu sau này cần tải tức thì ngay khi F5 hoặc học offline, dùng **IndexedDB** kết hợp cơ chế *Stale-While-Revalidate* (hiển thị cache trước, đồng bộ ngầm với server).
2. **Thao tác Thêm / Sửa / Xóa dùng REST API + Optimistic Update (không dùng WebSocket):** Với ứng dụng học từ vựng cá nhân, REST API an toàn và nhẹ hơn WebSocket vì tận dụng được HTTP status code, cơ chế tự refresh token trong `axiosClient.js`, không tốn tài nguyên giữ kết nối sống trên 1 vCPU và không bị rớt gói tin khi Safari/mobile ngủ nền. Cập nhật giao diện ngay lập tức (Optimistic Update) song song gọi `POST/PUT/DELETE`, hoàn tác nếu server báo lỗi.
3. **Tách rõ dữ liệu tóm tắt (Summary) và dữ liệu chi tiết (Detail):** Danh sách chỉ tải metadata nhẹ để hiển thị thẻ/menu; nội dung nặng (HTML bài Reading, bộ câu hỏi) chỉ tải khi người dùng bấm mở đúng bài đó.
4. **Hạn chế công việc lặp trên 1 vCPU:** Loại bỏ truy vấn trùng lặp (`User`, `NoteList`, `count`), nén JSON và giới hạn luồng/kết nối vừa khít tài nguyên phần cứng.

---

### 2.2. Phương án chi tiết phía Client

1. **Loại bỏ gọi thừa `getByCursor` tại `MasterListPage.jsx`**
   - Khi `App.jsx` đã tải `vocabList` thành công, `MasterListPage.jsx` lọc (`searchTerm`, `selectedPos`, `selectedCategory`), sắp xếp (`activeSortBy`) và phân trang cuộn vô hạn (`slice(0, visibleCount)`) trực tiếp trên `vocabList` trong RAM.
   - **Kết quả:** Chuyển qua lại giữa `All Vocabulary`, `Word Families`, `Phrasal Verbs`, `Reading Lists`, `Profile` mất **0ms và 0 request**.
   - Nếu trong tương lai số từ mỗi user vượt ngưỡng lớn (> 5.000 từ), chuyển sang **TanStack Query** với `staleTime: 5 * 60 * 1000`, `refetchOnWindowFocus: false` và bỏ `vocabApi.getAll()` lúc khởi tạo.

2. **Tải lười (Lazy Load) nội dung chi tiết bài Reading**
   - Lúc mở app, `noteListApi.getAll()` chỉ nhận metadata của danh sách và tiêu đề bài đọc (không kèm HTML nội dung & câu hỏi).
   - Khi người dùng bấm mở một danh sách/bài đọc trong `ReadingListView.jsx`, client kiểm tra nếu `list.passages` chưa có `content` thì gọi `noteListApi.getById(listId)` một lần rồi lưu lại vào state `readingLists` trong RAM.

3. **Áp dụng Optimistic Update cho thao tác CRUD**
   - Khi người dùng thêm/sửa/xóa từ vựng hoặc gắn từ vào danh sách, cập nhật ngay state `vocabList` trên giao diện trước (hoặc hiển thị trạng thái lưu mượt) song song gọi REST API, đồng bộ lại ID thật từ server trả về; nếu API thất bại thì khôi phục state cũ và hiện thông báo lỗi.

4. **[BỔ SUNG] Bỏ tải lại toàn bộ sau Thêm / Sửa / Xóa (xử lý mục 1.1.4)**
   - Xóa `loadBackendData()` trong `handleSaveVocab`, `deleteVocabWithMode`, `handleMergeCollocationIntoVocab`, `handleGroupWordFamily`; giữ lại cho đăng nhập, khởi động và sự kiện `online`.
   - Số đếm (số từ của danh sách / chủ đề / gia đình từ) tính lại ngay ở client từ `vocabList` (đếm theo `noteListIds`, `categoryIds`, `wordFamilyId`), hoặc chỉ gọi API nhẹ cần thiết:
     ```js
     const refreshCounts = async ({ categories = false, families = false, folders = false } = {}) => {
       const tasks = [];
       if (categories) tasks.push(categoryApi.getAll().then(setCategories));
       if (families) tasks.push(wordFamilyApi.getAll().then(setWordFamilies));
       if (folders) tasks.push(noteFolderApi.getAll().then(setNoteFolders));
       await Promise.allSettled(tasks);
     };
     ```
   - Xóa danh sách / thư mục: bỏ khỏi state cục bộ (đã làm) + `refreshCounts({ folders: true })`.
   - **Kết quả:** thêm 1 từ từ 6–7 request (gồm toàn bộ bài đọc) còn 0–2 request nhỏ.

5. **[BỔ SUNG] Sửa / highlight từng bài đọc riêng (xử lý mục 1.1.5, 1.2.8)**
   - Server thêm API theo bài: `PUT /note-lists/{listId}/passages/{passageId}` (cập nhật `title`, `content`, `wordCount` của đúng bài bằng `$set` với `arrayFilters`, giữ nguyên câu hỏi, chỉ làm sạch HTML bài đó, trả về chỉ bài đó); `POST /note-lists/{listId}/passages`; `DELETE /note-lists/{listId}/passages/{passageId}` (kèm thu hồi mã chia sẻ của bài); `PUT /note-lists/{listId}/passages/order` (chỉ gửi mảng id).
   - Client: `handleSaveHighlight`, `handleSaveInlinePassage`, `handleDeletePassage`, kéo thả gọi API theo bài và chỉ cập nhật bài đó trong state. Highlight gộp nhiều lần tô trong ~800 ms thành một lần lưu (debounce).
   - **Kết quả:** mỗi lần tô gửi vài KB thay vì cả danh sách; hết lỗi ghi đè giữa các bài.

6. **[BỔ SUNG] Debounce tìm kiếm & hủy request cũ (xử lý mục 1.1.6)** — cần ngay cả khi đã lọc trong RAM, vì khi kho từ vượt ngưỡng và quay lại dùng API thì vẫn gặp:
   ```js
   const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
   useEffect(() => {
     const t = setTimeout(() => setDebouncedSearch(searchTerm), 300);
     return () => clearTimeout(t);
   }, [searchTerm]);
   ```
   - Dùng `debouncedSearch` trong `fetchInitialBatch` / `loadNextBatch`; dùng `AbortController` hủy request trước khi gửi request mới.
   - Đưa `fallbackLocalData` vào `useRef` để `fetchInitialBatch` không bị tạo lại mỗi khi `vocabList` đổi.

7. **[BỔ SUNG] Liên kết song song (xử lý mục 1.1.7)** — thay vòng `for … await` bằng `await Promise.all([...listIds.map(...), ...categoryIds.map(...)])`, hoặc thêm API gộp `PUT /vocabularies/{id}/links` với `{ addNoteListIds, addCategoryIds }` dùng `$addToSet` một lần.

8. **[Hiệu chỉnh] Lọc trong RAM ở `MasterListPage` chỉ phù hợp giai đoạn hiện tại** — mục 2.2.1 cần `App.jsx` tải toàn bộ từ vựng lúc khởi động, ngược hướng với việc giảm tải khi kho từ lớn. Đặt mốc cụ thể: khi một tài khoản vượt **3.000–5.000 từ** hoặc phản hồi `GET /vocabularies` vượt ~1 MB (đo bằng DevTools), chuyển sang API phân trang (`/vocabularies/cursor`) + TanStack Query như mục 2.2.1 đã nêu.

9. **Tách bundle JS (`code-splitting`)**
   - Dùng `React.lazy()` + `Suspense` trong `App.jsx` cho các module nặng: `ReadingListView`, `QuizStage`, `FlashcardStage`, `ProfilePage`, `TipTapEditor`.
   - Cấu hình `build.rollupOptions.output.manualChunks` trong `client/vite.config.js` để tách riêng `react-vendor`, `tiptap-vendor` và code ứng dụng, giúp trình duyệt cache thư viện lâu dài.

---

### 2.3. Phương án chi tiết phía Server

1. **Xóa lần query `User` thứ 2 trên mỗi request**
   - Tạo lớp `UserPrincipal` (implements `UserDetails`) chứa `id`, `email`, `password`, `role` và đối tượng `User`.
   - Trong `JwtAuthenticationFilter.java`, đặt `UserPrincipal` làm principal của `UsernamePasswordAuthenticationToken`.
   - Trong `SecurityUtils.java`, lấy `User` trực tiếp từ `Authentication.getPrincipal()` thay vì gọi `userRepository.findByEmail(email)` lần nữa.
   - *(Mở rộng)* Có thể gắn **Caffeine Cache** (TTL 2–5 phút, tối đa 1.000 mục) cho `findByEmail` trong `JwtAuthenticationFilter` và evict cache khi user đổi mật khẩu hoặc cập nhật profile.

2. **Dùng MongoDB Projection cho `NoteList`**
   - Trong `VocabularyServiceImpl.mapToDetailResponses()`: thay `noteListRepository.findAllById(allNoteListIds)` bằng `mongoTemplate.find(...)` kèm `query.fields().include("_id").include("title").include("code").include("userId")`.
   - Trong `NoteListServiceImpl.getAllNoteLists()`: thêm projection loại trừ `passage`, `passages.content`, `passages.questionGroups` (vẫn giữ `passages.id`, `passages.title`, `passages.wordCount`, `passages.examCategory`, `passages.topics` để trang `Reading Lists` hiển thị đủ 4 góc nhìn gom nhóm).

3. **Khử lỗi N+1 Query trong `NoteFolderServiceImpl.getAllFolders()`**
   - Thay vòng lặp gọi DB theo từng folder bằng **1 truy vấn duy nhất** lấy toàn bộ `NoteList` (đã projection bỏ `passage`/`passages`) của `currentUser.getId()` có `folderId != null`, sau đó gom nhóm `Map<String, List<NoteList>>` trong Java.

4. **Tối ưu `getVocabulariesCursor()`**
   - Chỉ gọi `vocabularyRepository.countVocabulariesWithFilter(...)` khi `cursor == null`. Với các trang kế tiếp (`cursor != null`), trả `totalCount = null` (client giữ nguyên số tổng của trang đầu).

5. **[BỔ SUNG] Projection cho `WordFamilyServiceImpl.mapToResponsesBatch()` (xử lý mục 1.2.7)**
   ```java
   vocabQuery.fields()
           .include("_id")
           .include("word")
           .include("wordFamilyId")
           .include("forms.partOfSpeech")
           .include("meaning")
           .include("phonetic")
           .include("imageUrl");
   ```
   (giữ đúng toàn bộ các trường mà `buildWordFamilyResponse()` thực sự dùng.)

6. **[Hiệu chỉnh bảo mật cho mục 2.3.1 — Caffeine cache]**
   - Làm `UserPrincipal` trước (an toàn, không đổi hành vi).
   - Nếu thêm cache `findByEmail`: **bắt buộc** xóa cache của user khi đổi mật khẩu, đặt lại mật khẩu, đổi email, xóa tài khoản. `JwtAuthenticationFilter` đang dùng `isIssuedBeforePasswordChange(...)` để vô hiệu token cũ; cache cũ sẽ khiến token phát hành trước lần đổi mật khẩu **vẫn còn hiệu lực** đến khi hết TTL. Đây là điều kiện an toàn, không phải tùy chọn.

---

### 2.4. Phương án tối ưu Database & Hạ tầng (1 vCPU / 2GB RAM)

1. **Cấu hình Spring Boot (`application.properties`)**
   ```properties
   # Giới hạn thread Tomcat phù hợp 1 vCPU / 2GB RAM
   server.tomcat.threads.max=25
   server.tomcat.threads.min-spare=5
   server.tomcat.accept-count=50

   # Bật nén Gzip cho JSON API (nếu Nginx chưa bật)
   server.compression.enabled=true
   server.compression.min-response-size=1024
   server.compression.mime-types=application/json,text/html,text/plain,text/css,application/javascript
   ```

   > *[Hiệu chỉnh]* Chỉ nén ở **một** nơi. Nếu dùng Nginx (mục 2 dưới đây) thì đặt `server.compression.enabled=false` để JVM không tốn CPU nén. Bật nén ở Spring chỉ khi không có Nginx đứng trước. Với API chỉ cần `application/json`; `text/html`, `application/javascript` là file tĩnh do Nginx phục vụ.

2. **Cấu hình Nginx (ưu tiên nén tại Nginx để tiết kiệm CPU cho JVM)**
   - Bật `gzip on; gzip_comp_level 5; gzip_types application/json text/plain text/css application/javascript;` cho cả static frontend và reverse proxy `/api`.
   - Bật cache header dài hạn (`Cache-Control: public, max-age=31536000, immutable`) cho các file tĩnh có hash trong `dist/assets/`.

3. **Cấu hình MongoDB**
   - Giới hạn connection pool trong `MONGODB_URI`: thêm `?maxPoolSize=15&minPoolSize=2&maxIdleTimeMS=60000`.
   - Nếu MongoDB cài chung trên VPS 2GB RAM, cấu hình `/etc/mongod.conf`:
     ```yaml
     storage:
       wiredTiger:
         engineConfig:
           cacheSizeGB: 0.25
     ```
   - Giữ cấu hình JVM gọn nhẹ trong systemd: `-Xms256m -Xmx768m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError` (đảm bảo tổng JVM + MongoDB + OS + Nginx luôn nằm an toàn dưới 2GB RAM).

---

### 2.5. Lộ trình triển khai đề xuất

| Giai đoạn | Hạng mục triển khai | Tác động trực tiếp | Độ rủi ro |
| :--- | :--- | :--- | :--- |
| **Phase 1 (Làm ngay)** | 1. Sửa `MasterListPage.jsx` dùng sẵn `vocabList` trong RAM<br>2. Xóa query `User` lần 2 ở `SecurityUtils.java`<br>3. Projection `NoteList` trong `VocabularyServiceImpl.java`<br>4. Giới hạn Tomcat threads + bật Gzip tại Nginx (tắt ở Spring) + `maxPoolSize=15`<br>5. **[Bổ sung]** Bỏ `loadBackendData()` sau Thêm / Sửa / Xóa (2.2.4)<br>6. **[Bổ sung]** Debounce tìm kiếm + `useRef` cho `fallbackLocalData` (2.2.6)<br>7. **[Bổ sung]** Liên kết song song (2.2.7) | Chuyển tab 0 request, mỗi thao tác từ vựng từ 6–7 request còn 0–2, giảm ~50% query DB lúc mở trang, giảm mạnh payload & RAM Heap | Thấp |
| **Phase 2 (Tối ưu sâu)** | 1. Khử N+1 trong `NoteFolderServiceImpl.getAllFolders()`<br>2. Tách `NoteList` summary (bỏ HTML/câu hỏi) & lazy-load khi mở Reading<br>3. Bỏ đếm `count` khi `cursor != null`<br>4. **[Bổ sung]** API sửa từng bài đọc + debounce lưu highlight (2.2.5)<br>5. **[Bổ sung]** Projection `WordFamily` (2.3.5) | Giảm mạnh thời gian tải trang đầu khi kho Reading lớn; tô highlight gửi vài KB thay vì cả danh sách | Trung bình |
| **Phase 3 (Mở rộng)** | 1. `React.lazy()` + `manualChunks` trong `vite.config.js`<br>2. Caffeine cache cho `User` ở `JwtAuthenticationFilter`<br>3. Chuyển quản lý cache client sang TanStack Query (nếu mở rộng tính năng) | Giảm thời gian tải JS lần đầu trên mobile, sẵn sàng mở rộng số lượng người dùng | Thấp |
