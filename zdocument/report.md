# Báo cáo rà soát dự án LexiconVocab (LearningEnglish)

Ngày rà soát: 03/12/2026
Phạm vi: toàn bộ `server/` (Spring Boot 3.4.2 + MongoDB), `client/` (React 19 + Vite), cấu hình Git, tài liệu trong `zdocument/`.
Nhánh: `main` (đang có nhiều file `client/` sửa chưa commit — báo cáo dựa trên bản đang có trên đĩa).

Cách làm: đọc mã nguồn server (config, security, controller, service, repository, DTO), đọc các phần chính của client (API, App, các trang lớn), chạy `eslint` cho client, xem kết quả test lần chạy gần nhất trong `server/target/surefire-reports`, kiểm tra lịch sử Git với các file bí mật.

Mức độ:
- **Nghiêm trọng**: gây sập chức năng hoặc lỗ hổng bảo mật có thể khai thác ngay.
- **Cao**: sai hành vi rõ ràng hoặc rủi ro bảo mật đáng kể.
- **Trung bình**: lỗi tiềm ẩn, hiệu năng, khó mở rộng khi triển khai thật.
- **Thấp**: chất lượng mã, bảo trì, tài liệu.

---

## Tóm tắt

| Mức độ | Số mục | Nổi bật |
|---|---|---|
| Nghiêm trọng | 3 | Biến chưa khai báo gây crash khi kéo thả; hooks gọi có điều kiện; Spring Security dính CVE-2025-22228 |
| Cao | 6 | Mọi lỗi không lường trước đều trả 500; dò được email đã đăng ký; token lưu localStorage; không giới hạn kích thước dữ liệu vào; thiếu unique index gây trùng dữ liệu |
| Trung bình | 14 | Hiệu năng N+1 và đếm tổng bằng cách tải hết; rate limit theo IP chưa đúng khi có proxy; CORS cứng localhost; ghi đè địa chỉ thành null; ... |
| Thấp | 12 | File quá lớn (AddVocabModal 5215 dòng), 196 lỗi ESLint, gói `all` lạ trong dependencies, test tích hợp bị skip, tài liệu cũ |

Điểm làm tốt (giữ nguyên): JWT secret bắt buộc và chặn giá trị mẫu đã lộ; refresh token lưu dạng băm SHA-256 và xoay vòng; OTP dùng `SecureRandom`, có TTL index, giới hạn 5 lần nhập; thu hồi phiên khi đổi mật khẩu (`passwordChangedAt`); mọi truy vấn dữ liệu đều lọc theo `userId` (không thấy lỗi IDOR); từ khóa tìm kiếm được `Pattern.quote` chống ReDoS; quên mật khẩu không tiết lộ email có tồn tại hay không; `imageUrl` chỉ nhận http(s).

---

## 1. Nghiêm trọng

### 1.1. Client: gọi biến không tồn tại khi kéo thả danh sách
- File: `client/src/features/reading-lists/pages/ListVocabularyPage.jsx`
  - Dòng 534: `if (!isManageModalOpen)` — `isManageModalOpen` không được khai báo ở đâu trong file.
  - Dòng 736: `setDropPosition(null)` — không có `useState` nào tạo `setDropPosition`.
- Hậu quả: `ReferenceError` ngay khi người dùng kéo một danh sách qua lưới (dòng 534) và khi thả/kết thúc kéo (dòng 736). Màn hình danh sách bị lỗi, trạng thái kéo không được dọn.
- Cách sửa: khai báo state tương ứng (hoặc lấy từ props nếu modal quản lý nằm ở component cha) và xóa lệnh gọi thừa. Sau đó bật rule `no-undef` ở mức error trong CI để chặn lỗi kiểu này.

### 1.2. Client: React hooks được gọi sau `return` sớm (vi phạm Rules of Hooks)
ESLint báo 20 lỗi `react-hooks/rules-of-hooks`:
- `features/vocabulary/components/VocabCard.jsx`: dòng 219 có `if (!vocab) return null;`, sau đó là 14 lần `useMemo` (dòng 259 – 637).
- `features/reading-lists/pages/ReadingListView.jsx`: dòng 593, 624, 636, 639 (`useMemo`, `useState`, `useCallback`).
- `features/categories/pages/CategoryView.jsx`: dòng 93, 143, 150.
- `features/vocabulary/components/RelatedVocabGroupModal.jsx`: dòng 46.
- Hậu quả: khi prop chuyển từ có giá trị sang `null` (hoặc ngược lại) trong cùng một component đang mount, React báo "Rendered fewer/more hooks than during the previous render" và sập cả cây giao diện. Lỗi xảy ra không đều nên khó tái hiện.
- Cách sửa: chuyển toàn bộ hook lên trước mọi lệnh `return`; trong hook tự xử lý trường hợp `vocab` rỗng.

Cùng nhóm, nên sửa luôn:
- `MoveFolderConfirmModal.jsx` dòng 168: dùng `handleExecuteConfirm` trước khi khai báo (lỗi TDZ nếu effect chạy trước).
- `TipTapEditor.jsx` dòng 97: sửa trực tiếp giá trị props.
- `App.jsx` dòng 1473, 1572, 1612, 1757: gọi `Date.now()` trong lúc render (kết quả không ổn định giữa các lần render, sai với React Compiler đang bật trong `vite.config.js`).

### 1.3. Server: Spring Security 6.4.2 dính CVE-2025-22228 (BCrypt chỉ so 72 ký tự đầu)
- `server/pom.xml` dùng `spring-boot-starter-parent 3.4.2`, kéo theo Spring Security 6.4.2.
- Lỗ hổng: `BCryptPasswordEncoder.matches` trả về `true` cho mật khẩu dài hơn 72 ký tự miễn là 72 ký tự đầu trùng nhau; Spring xếp mức HIGH, ảnh hưởng 6.4.0 – 6.4.3, bản sửa là 6.4.4 (https://spring.io/security/cve-2025-22228).
- Trong dự án: `LoginRequest.password`, `RegisterRequest.password`, `ResetPasswordRequest.newPassword` đều không giới hạn độ dài tối đa.
- Cách sửa:
  1. Nâng `spring-boot-starter-parent` lên bản vá mới nhất của nhánh 3.4.x hoặc 3.5.x.
  2. Thêm `@Size(max = 72)` (hoặc kiểm tra số byte UTF-8 ≤ 72) cho các trường mật khẩu, để người dùng biết giới hạn thay vì bị cắt ngầm.

---

## 2. Cao

### 2.1. Mọi lỗi không lường trước đều thành HTTP 500
`server/.../config/GlobalExceptionHandler.java` có `@ExceptionHandler(Exception.class)` bắt tất cả. Các ngoại lệ sau đáng lẽ là 4xx nhưng hiện trả 500 "Đã xảy ra lỗi máy chủ":
- `AccessDeniedException` (ném từ `SecurityUtils.getCurrentUser`) → nên là 401/403.
- `HttpMessageNotReadableException` (JSON sai cú pháp, enum `gender` sai) → 400.
- `MethodArgumentTypeMismatchException`, `MissingServletRequestParameterException` → 400.
- `HttpRequestMethodNotSupportedException` → 405; `NoResourceFoundException` (URL không tồn tại) → 404.
- `DuplicateKeyException` của MongoDB (xem 2.5) → 409.
- `ClassCastException` trong `WordFamilyController` khi client gửi `rootWord` không phải chuỗi hoặc `vocabIds` không phải mảng chuỗi (controller ép kiểu `Map<String,Object>` thủ công) → 400.

Hậu quả: client không phân biệt được lỗi người dùng với lỗi server; log bị spam ở mức ERROR; mất ý nghĩa của mã trạng thái.
Cách sửa: thêm handler riêng cho từng loại trên, hoặc kế thừa `ResponseEntityExceptionHandler`. Với `WordFamilyController`, tạo DTO có `@Valid` thay cho `Map` thô (áp dụng tương tự cho hai endpoint `/reorder` đang nhận `@RequestBody Object`).

### 2.2. Dò được email đã đăng ký qua API gửi OTP đăng ký
- `AuthServiceImpl.sendRegistrationOtp` và `register` trả lỗi `"Email 'x' đã được sử dụng..."`.
- Endpoint quên mật khẩu đã cố ý giấu việc email có tồn tại hay không, nhưng endpoint đăng ký lại lộ ra, nên biện pháp kia mất tác dụng. Chỉ bị giới hạn 10 lần/giờ/IP.
- Cách sửa (chọn một):
  - Luôn trả "đã gửi mã"; nếu email đã có tài khoản thì gửi email thông báo "bạn đã có tài khoản, hãy đăng nhập/đặt lại mật khẩu" thay vì gửi OTP.
  - Hoặc chấp nhận rủi ro nhưng thêm giới hạn theo email và CAPTCHA cho bước này.

Liên quan: đăng nhập không chạy BCrypt khi email không tồn tại (`AuthServiceImpl.login`), nên thời gian phản hồi khác nhau cho phép dò email theo thời gian. Nên so sánh với một hash giả khi `user == null`.

### 2.3. Access token và refresh token lưu trong `localStorage`
- `client/src/api/axiosClient.js` lưu `access_token`, `refresh_token` (sống 30 ngày) và `current_user` (có ngày sinh, địa chỉ) trong `localStorage`.
- Chỉ cần một lỗi XSS (kể cả từ thư viện bên thứ ba) là lấy được refresh token và giữ phiên 30 ngày.
- Cách sửa: chuyển refresh token sang cookie `HttpOnly; Secure; SameSite=Strict` do server đặt ở `/auth/refresh`; access token giữ trong bộ nhớ (biến JS). Không lưu dữ liệu cá nhân (ngày sinh, địa chỉ) vào `localStorage`. Bổ sung header Content-Security-Policy khi triển khai.

### 2.4. Không giới hạn kích thước dữ liệu đầu vào
- Hầu hết DTO không có `@Size(max=...)`: `VocabCreateRequest` (word, meaning, generalNote, meaningDetailsJson, forms, senses, examples...), `NoteListCreateRequest` (passage, note, passages), `ReadingPassageRequest.content`, `CategoryCreateRequest`, `RegisterRequest.fullName`, `UpdateProfileRequest`...
- `VocabCreateRequest.newRelatedVocabs` không giới hạn số phần tử, và `createMissingRelatedVocabs` gọi lại `createVocabulary` cho từng phần tử (mỗi lần nhiều truy vấn DB).
- Hậu quả: một request có thể tạo hàng nghìn thẻ hoặc đẩy tài liệu MongoDB tới giới hạn 16 MB (ghi lỗi, trả 500); dễ bị làm chậm server.
- Cách sửa: thêm `@Size` cho chuỗi và danh sách (ví dụ word ≤ 100, meaning ≤ 2000, passage content ≤ 200 KB, newRelatedVocabs ≤ 20, forms ≤ 20); đặt `server.tomcat.max-http-form-post-size` và giới hạn kích thước body ở reverse proxy.

### 2.5. Thiếu unique index cho các ràng buộc "không trùng"
Code kiểm tra trùng bằng "tìm trước rồi lưu", nên hai request đồng thời (bấm đúp, hai tab) vẫn tạo được bản ghi trùng:
- Từ vựng: không có unique index trên `(userId, wordLower, pos)` trong `MongoIndexConfig` — trùng thẻ cùng từ, cùng từ loại.
- `note_lists.codeLower` và `note_folders.code`: index thường, không unique — trùng mã danh sách/thư mục.
- Ngược lại, `categories (userId, nameLower)` và `word_families (userId, rootWordLower)` có unique, nhưng `getOrCreateCategory` / `getOrCreateWordFamily` không bắt `DuplicateKeyException`, nên khi đua nhau sẽ trả 500 thay vì dùng bản ghi vừa tạo.
- `WordFamilyServiceImpl.updateWordFamily`: đổi `rootWord` thành một từ gốc đã có → `DuplicateKeyException` → 500 thay vì 409 có thông báo rõ.
- Cách sửa: thêm unique index (sau khi dọn dữ liệu trùng hiện có), bắt `DuplicateKeyException` và chuyển thành `ConflictException` hoặc đọc lại bản ghi đã có.

### 2.6. Mã danh sách tự sinh có thể trùng
- `NoteListServiceImpl.getOrCreateNoteList` sinh mã `"LIST %02d"` theo `countByUserId + 1`. Sau khi xóa một danh sách, số đếm giảm và mã mới có thể trùng mã đang dùng (ví dụ có LIST 01, LIST 03 → sinh LIST 03 lần nữa).
- `createNoteList` thì đúng (vòng lặp tìm mã trống), nên hai đường tạo danh sách đang xử lý khác nhau.
- Cách sửa: dùng chung một hàm sinh mã kiểu vòng lặp của `createNoteList`, cộng với unique index ở 2.5.

---

## 3. Trung bình

### 3.1. Hiệu năng: đếm tổng bằng cách tải toàn bộ dữ liệu
`VocabularyServiceImpl.getVocabulariesCursor`: mỗi lần lấy một trang (≤ 50 thẻ) lại gọi `findVocabulariesWithFilter(..., limit 0)` để lấy **toàn bộ** tài liệu khớp rồi `.size()`. Kho 5.000 từ thì mỗi lần cuộn tải cả 5.000 tài liệu đầy đủ.
Cách sửa: dùng `mongoTemplate.count(query, Vocabulary.class)` với cùng tiêu chí (bỏ cursor/limit), hoặc chỉ đếm ở trang đầu.

### 3.2. Hiệu năng: N+1 truy vấn khi trả từ vựng
`mapToDetailResponse` chạy cho từng từ: `categoryRepository.findAllById`, `noteListRepository.findAllById`, `wordFamilyRepository.findByIdAndUserId` và thêm một `find` lấy các từ cùng word family. Tức 3–4 truy vấn cho mỗi từ.
- `GET /api/v1/vocabularies` (không phân trang) được `App.jsx` gọi ngay khi mở ứng dụng (`loadBackendData`) → với 1.000 từ là khoảng 3.000–4.000 truy vấn cho một lần tải trang.
- `WordFamilyServiceImpl.searchWordFamilies` tải tất cả word family, map từng cái (mỗi cái một truy vấn), rồi mới lọc theo keyword trong bộ nhớ.
Cách sửa: gom ID của cả trang, truy vấn category/noteList/wordFamily một lần rồi tra bằng Map; lọc keyword ở MongoDB; client chuyển hẳn sang API cursor thay cho tải toàn bộ.

### 3.3. `JwtAuthenticationFilter` giải mã token 3 lần và đọc DB mỗi request
`validateToken`, `getEmailFromToken`, `getIssuedAtFromToken` mỗi hàm đều parse và verify chữ ký lại. Nên parse một lần lấy `Claims`. Truy vấn user mỗi request là chấp nhận được (cần cho `passwordChangedAt`) nhưng nên ghi chú hoặc cache ngắn hạn khi tải tăng.

### 3.4. Số lần nhập sai OTP không được cập nhật nguyên tử
`AuthServiceImpl.checkOtp` đọc `attempts`, so sánh, rồi `save(attempts + 1)`. Gửi song song nhiều request thì nhiều request cùng đọc giá trị cũ → vượt giới hạn 5 lần. Mức rủi ro thấp (6 chữ số, mã sống 3 phút) nhưng nên sửa bằng `findAndModify` với `$inc` và điều kiện `attempts < 5`.
Ngoài ra chỉ có cooldown 60 giây theo email, không có giới hạn tổng theo email trong ngày → từ nhiều IP vẫn spam được khoảng 60 email/giờ vào một hộp thư.

### 3.5. Rate limit theo IP sai khi chạy sau proxy, và không dùng được khi chạy nhiều instance
- `AuthController.clientIp` dùng `getRemoteAddr()`. Sau Nginx/Cloudflare/Render... mọi request có chung IP của proxy → 20 lần sai bất kỳ là khóa đăng nhập toàn bộ người dùng 15 phút. Cần bật `server.forward-headers-strategy=native` (và chỉ tin proxy của mình).
- `RequestRateLimiter` lưu trong bộ nhớ (code đã ghi chú): khởi động lại là mất, nhiều instance thì mỗi instance đếm riêng. Khi triển khai thật nên chuyển sang Redis hoặc collection MongoDB có TTL.

### 3.6. Refresh token: nhiều tab bị đăng xuất, không phát hiện token bị đánh cắp
- Mỗi lần refresh là xoá token cũ (`RefreshTokenService.consume`). Hai tab cùng hết hạn access token: tab A làm mới thành công, tab B gửi refresh token cũ (đã bị xóa) → 401 → `expireSession()` xóa luôn phiên chung trong `localStorage` → cả hai tab bị đăng xuất. `refreshPromise` chỉ chống trùng trong một tab.
- Không có "reuse detection": nếu refresh token cũ bị dùng lại, đó là dấu hiệu bị đánh cắp nhưng server chỉ trả 401 mà không thu hồi cả chuỗi phiên.
- Cách sửa: trên client, trước khi đăng xuất, đọc lại `refresh_token` trong storage xem tab khác đã đổi chưa (hoặc dùng `BroadcastChannel`/sự kiện `storage`); trên server, lưu "family id" và thu hồi cả family khi phát hiện dùng lại.

### 3.7. Mất đăng nhập khi backend tạm thời không truy cập được
`App.jsx` → `checkAuthSession`: mọi lỗi của `authApi.getMe()` (kể cả lỗi mạng, server đang khởi động) đều gọi `authApi.logout()` và xóa token. Chỉ nên đăng xuất khi lỗi là 401; lỗi mạng thì giữ phiên và báo "không kết nối được máy chủ".

### 3.8. CORS cứng `localhost` và khai báo hai lần
- CORS được cấu hình ở cả `SecurityConfig.corsConfigurationSource()` và `CorsConfig` (`WebMvcConfigurer`) với cùng giá trị cứng `http://localhost:*`, `http://127.0.0.1:*`.
- Khi triển khai domain thật hoặc làm app iOS gọi API, phải sửa code. Cho phép mọi cổng localhost kèm `allowCredentials(true)` cũng nghĩa là bất kỳ ứng dụng nào chạy trên máy người dùng đều gọi được API.
- Cách sửa: giữ một nơi cấu hình (trong `SecurityConfig`), đọc danh sách origin từ `application.properties` / biến môi trường theo profile, xóa `CorsConfig`.

### 3.9. Cập nhật hồ sơ xóa mất địa chỉ
`AuthServiceImpl.updateProfile` gán thẳng `provinceCode`, `provinceName`, `wardCode`, `wardName` từ request; nếu client không gửi các trường này (ví dụ chỉ sửa tên), địa chỉ bị ghi thành `null`. Các trường khác lại được kiểm tra `!= null`. Nên thống nhất: chỉ cập nhật khi trường có trong request, hoặc tách API đổi địa chỉ.

### 3.10. `meaningDetailsJson` nhận chuỗi thô, lỗi bị nuốt im lặng
- `serializeMeaningDetails` lưu nguyên chuỗi client gửi mà không kiểm tra có phải JSON hợp lệ.
- Khi đọc, `mapToDetailResponse` parse trong `try { ... } catch (Exception ignored) {}` → dữ liệu hỏng thì `meaningDetails` trả về rỗng, người dùng thấy "mất nét nghĩa" mà không có log nào.
- Cách sửa: parse và validate ngay khi ghi (trả 400 nếu sai), lưu dạng mảng tài liệu con thay vì chuỗi JSON; ít nhất ghi `log.warn` khi parse lỗi.
- Tương tự: `serializeMeaningDetails` trả `null` khi lỗi serialize, làm mất dữ liệu không báo.

### 3.11. Từ loại không nhận diện được bị gán thành động từ
`createVocabulary`/`updateVocabulary`/`handleFormsAndSenses`: `parsePos` trả `null` thì mặc định `PartOfSpeech.V`. Gửi `pos = "pronoun"` hay gõ sai sẽ âm thầm thành "Verb", và còn ảnh hưởng kiểm tra trùng. Nên trả 400 khi `pos` có giá trị nhưng không hợp lệ.

### 3.12. Nội dung HTML bài đọc không được làm sạch phía server
Bài đọc (`ReadingPassage.content`) là HTML từ TipTap, lưu và trả nguyên văn. Client hiện hiển thị qua TipTap (schema tự lọc thẻ lạ) và không có `dangerouslySetInnerHTML`, nên rủi ro hiện tại thấp. Nhưng nếu làm app iOS (WebView) hoặc màn hình khác render HTML trực tiếp thì thành XSS lưu trữ. Nên sanitize khi ghi bằng jsoup `Safelist` chỉ giữ các thẻ TipTap dùng.

### 3.13. Kiểm tra URL và màu chưa đồng nhất
- `audioUrl` không được kiểm tra như `imageUrl` (chỉ http/https); client gọi `new Audio(audioUrl)` trong `App.jsx` dòng 931 và `AddVocabModal.jsx` dòng 2627.
- `Category.colorCode` không kiểm tra định dạng (nên `@Pattern("^#[0-9A-Fa-f]{6}$")`).

### 3.14. MongoDB transaction yêu cầu replica set
`MongoConfig` khai báo `MongoTransactionManager`, nên mọi phương thức `@Transactional` cần MongoDB chạy dạng replica set. File `.env` hiện tại có `replicaSet` nên chạy được, nhưng `.env.example` và tài liệu chưa nói rõ; ai cài MongoDB standalone sẽ gặp lỗi ở mọi thao tác ghi. Nên ghi rõ trong `.env.example` / README (ví dụ lệnh chạy `mongod --replSet rs0` hoặc docker-compose mẫu).

---

## 4. Thấp (chất lượng mã, bảo trì)

### 4.1. File quá lớn
| File | Số dòng |
|---|---|
| `client/src/features/vocabulary/components/AddVocabModal.jsx` | 5215 |
| `client/src/App.jsx` | 3088 |
| `client/src/features/reading-lists/pages/ListVocabularyPage.jsx` | 2190 |
| `client/src/components/Sidebar.jsx` | 1818 |
| `client/src/features/vocabulary/components/VocabCard.jsx` | 1801 |
| `client/src/features/vocabulary/components/FlashcardStage.jsx` | 1745 |
| `client/src/features/reading-lists/pages/ReadingListView.jsx` | 1469 |
| `server/.../service/impl/VocabularyServiceImpl.java` | 892 |

`App.jsx` vừa giữ toàn bộ state, vừa điều hướng bằng `currentView` thủ công (không có router, không có URL cho từng trang, nút Back của trình duyệt không hoạt động). Nên tách state theo feature (context hoặc store như Zustand) và dùng React Router; tách `AddVocabModal` thành các component con theo từng bước/khối nhập.

### 4.2. ESLint: 196 lỗi, 23 cảnh báo
Phân bố: `no-unused-vars` 62, `no-empty` 38 (khối `catch {}` rỗng nuốt lỗi), `react-hooks/set-state-in-effect` 34, `react-hooks/exhaustive-deps` 23, `react-hooks/rules-of-hooks` 20 (xem 1.2), `react-hooks/preserve-manual-memoization` 18, `react-refresh/only-export-components` 8, `react-hooks/refs` 5, `react-hooks/purity` 4, `no-useless-escape` 3, `react-hooks/immutability` 2, `no-undef` 2 (xem 1.1).
Đề xuất: sửa hết nhóm `no-undef`, `rules-of-hooks`, `immutability`, `purity` trước; sau đó đưa `npm run lint` vào CI để không tăng thêm.

### 4.3. Dependency lạ trong client
- `client/package.json` có `"all": "^0.0.0"` trong `dependencies` — không được import ở đâu, là gói rỗng trên npm. Nên xóa để tránh rủi ro chuỗi cung ứng (gói bị chiếm và cập nhật mã độc).
- `name` vẫn là `"vite-project"`, `version` `0.0.0`; `client/README.md` là README mặc định của Vite.

### 4.4. Phụ thuộc chỉ dùng cho migrate nằm trong bản chạy chính
`spring-boot-starter-jdbc` và `mysql-connector-j` chỉ phục vụ profile `migrate` nhưng nằm trong dependencies chính, buộc phải `exclude = DataSourceAutoConfiguration.class` ở `LearningEnglishApplication`. Khi đã chuyển xong sang MongoDB, nên tách migrator ra module/Maven profile riêng hoặc xóa. `DataSeeder` hiện chỉ in một dòng log — có thể xóa.

### 4.5. Logging
- `application.properties(.example)`: `logging.level.com.dolvocab.app=DEBUG` và `logging.level.org.hibernate.SQL=DEBUG` (Hibernate không còn dùng). Production nên để INFO và dùng profile.
- `JwtProvider.validateToken` log mức ERROR cho mọi token hết hạn → log rất nhiều khi người dùng để tab lâu. Nên hạ xuống DEBUG/WARN.
- `sendPasswordResetOtp` ghi email người dùng vào log mức INFO; các thông báo lỗi (`UsernameNotFoundException`, `ResourceNotFoundException`) chèn email/ID vào nội dung trả về client. Nên hạn chế đưa dữ liệu cá nhân vào log và response.

### 4.6. Trùng lặp mã
- `parsePos`, `formatPosBadge`, `formatPosLabel` có bản sao trong `VocabularyServiceImpl`, `WordFamilyServiceImpl` và cả `VocabularyQueryRepositoryImpl` → nên gom vào `PartOfSpeech` (enum method) hoặc một lớp tiện ích.
- `parseIds` lặp ở `NoteFolderController` và `NoteListController` (đã có sẵn `ReorderRequest` nhưng không dùng).
- Khối dựng `NoteListResponse` lặp trong `mapToDetailResponse` và `NoteListServiceImpl.toResponse`.
- `VocabularyServiceImpl` tự tạo `ObjectMapper` riêng thay vì inject bean của Spring.

### 4.7. Kiểm thử
- Lần chạy gần nhất: 14 test, trong đó 7 bị skip (`MongoReferenceIdIntegrationTest` 6, `LearningEnglishApplicationTests` 1) — có vẻ do không có Docker cho Testcontainers. Thực tế chỉ 7 unit test chạy.
- Chưa có test cho `AuthServiceImpl` (OTP, khóa đăng nhập, đổi mật khẩu thu hồi phiên), `RefreshTokenService`, `NoteListServiceImpl`, `NoteFolderServiceImpl`, `WordFamilyServiceImpl`, controller/security (`@WebMvcTest`).
- Client không có test nào.
- Đề xuất: ưu tiên test cho luồng xác thực và phân quyền theo `userId`; thêm Vitest + Testing Library cho các util phức tạp (`wordFamilyMatcher.js`, `phrasalVerbGrouper.js`, `vocabRelations.js`).

### 4.8. Không có CI
Thư mục `.github/` chỉ chứa 69 file của bộ công cụ "impeccable" (agents, skills, hooks), không có workflow build/test. Nên thêm GitHub Actions chạy `mvn test` và `npm run lint && npm run build` cho mỗi PR. Cân nhắc có nên commit bộ công cụ này vào repo hay đưa vào `.gitignore` như `agent/`.

### 4.9. Lịch sử Git có JWT secret mẫu cũ
Commit đầu (`053a001`) có `app.jwt.secret` với giá trị mẫu công khai. Code đã chặn đúng giá trị này trong `JwtProvider` và file `application.properties` đã bỏ khỏi Git — tốt. Chỉ cần đảm bảo secret đang dùng thật là giá trị mới sinh bằng `openssl rand -base64 64` và mật khẩu SMTP chưa từng nằm trong commit nào (kiểm tra hiện tại không thấy).

### 4.10. Tài liệu lỗi thời
- `zdocument/TaiLieuHuongDan.md` vẫn ghi Tech Stack là MySQL.
- Không có README gốc hướng dẫn chạy dự án (cần MongoDB replica set, biến môi trường, lệnh chạy client/server).
- `zdocument/stitch_giao_di_n_ng_d_ng_m_i.zip` nằm cạnh thư mục đã giải nén — trùng nội dung, làm nặng repo.

### 4.11. Điều hướng và dữ liệu cục bộ ở client
`loadBackendData` khi lỗi sẽ "sử dụng dữ liệu cục bộ" (state trong bộ nhớ) và đặt `isBackendConnected = false`; người dùng có thể thao tác trên dữ liệu không được lưu. Nên hiển thị rõ trạng thái mất kết nối và chặn các thao tác ghi khi đó. Thứ tự danh sách/thư mục lưu riêng trong `localStorage` (`reading_list_custom_order`, `note_folder_custom_order`) trong khi server đã có `sortOrder` → hai nguồn dữ liệu thứ tự có thể lệch nhau giữa các thiết bị.

### 4.12. Thay đổi chưa commit
Hiện có 10 file trong `client/` đã sửa nhưng chưa commit (App.jsx, Header, Sidebar, CategoryView, ReadingListView, AddVocabModal, FlashcardStage, RelatedVocabGroupModal, VocabCard, VocabDetailModal). Một số lỗi ở mục 1.2 nằm trong các file này — nên sửa trước khi commit.

---

## 5. Thứ tự sửa đề xuất

1. Mục 1.1 và 1.2 (crash giao diện) — sửa nhanh, ảnh hưởng trực tiếp người dùng.
2. Mục 1.3 (nâng Spring Boot + giới hạn độ dài mật khẩu).
3. Mục 2.1 (xử lý ngoại lệ đúng mã trạng thái) và 2.5, 2.6 (unique index, mã danh sách).
4. Mục 2.4 (giới hạn kích thước input) và 3.1, 3.2 (hiệu năng) — cần trước khi dữ liệu lớn dần.
5. Mục 2.2, 2.3, 3.5, 3.6, 3.8 — làm khi chuẩn bị triển khai thật / làm app iOS.
6. Nhóm 4.x — dọn dần, kết hợp thêm CI để giữ chất lượng.
