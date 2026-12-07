# Báo cáo kiểm tra lỗ hổng các ô nhập liệu

Ngày kiểm tra: 07/12/2026
Phạm vi: toàn bộ ô nhập ở client (`client/src`, 26 file có `<input>`, `<textarea>`, `<select>`, TipTap) và nơi server nhận dữ liệu tương ứng (`dto/request`, controller, service, `HtmlSanitizer`, `CloudinaryService`).
Cách kiểm tra: đọc mã nguồn, đối chiếu từng luồng client → API → lưu trữ → hiển thị lại. Chưa kiểm thử tấn công thật trên máy chạy.

> **Cập nhật 07/12/2026 (sau khi sửa):**
> - **Đính chính mục 2.1 và 2.3:** lần đọc đầu chỉ xem danh sách safelist nên kết luận sai. `HtmlSanitizer.sanitizeTipTapHtml` **đã có sẵn** bước lọc `style` (`filterSafeStyle`: chỉ giữ `color`, `background-color`, `text-align` với giá trị hợp lệ) và **đã ép** `rel="noopener noreferrer"` cho mọi `<a>`. Hai mục này **không phải lỗ hổng**; đã thêm test để khóa hành vi này.
> - Các mục còn lại đã được sửa, trạng thái ở cột "Trạng thái" bên dưới.

Mức độ: **Cao** (khai thác được, ảnh hưởng người khác), **Trung bình** (khai thác được trong điều kiện nhất định hoặc gây tốn tài nguyên), **Thấp** (thiếu ràng buộc, chủ yếu ảnh hưởng chính người dùng), **Ghi chú** (không phải lỗ hổng, nên cải thiện).

---

## 1. Tóm tắt

| # | Vấn đề | Mức | Trạng thái |
|---|---|---|---|
| 1 | Thuộc tính `style` trong nội dung bài đọc | ~~Cao~~ | **Không phải lỗ hổng** — đã lọc sẵn; thêm `HtmlSanitizerTest` |
| 2 | Ảnh `http://` / máy chủ lạ trong bài đọc chia sẻ | Trung bình | **Đã sửa:** ảnh chỉ nhận `https`; bản sao chia sẻ chỉ giữ ảnh `https://res.cloudinary.com/` (`HtmlSanitizer.keepImagesFrom`) |
| 3 | Liên kết `target="_blank"` thiếu `noopener` | ~~Trung bình~~ | **Không phải lỗ hổng** — đã ép `rel` sẵn; có test |
| 4 | Tải ảnh không giới hạn số lần | Trung bình | **Đã sửa:** 30 ảnh bài đọc / giờ, 10 lần đổi ảnh đại diện / ngày / người dùng (`CloudinaryService` + `RequestRateLimiter`) |
| 5 | Loại ảnh chỉ dựa vào `Content-Type` | Thấp | **Đã sửa:** kiểm tra thêm chữ ký đầu tệp JPEG/PNG/GIF/WebP; test `CloudinaryImageSignatureTest` |
| 6 | `wordCount`, `sortOrder` lấy từ client | Thấp | **Đã sửa:** server luôn tính lại số từ và đặt thứ tự theo vị trí; DTO thêm `@Min`/`@Max` |
| 7 | Trường thiếu ràng buộc ở server | Thấp | **Đã sửa:** xem bảng mục 3.3 |
| 8 | `audioUrl`, `imageUrl` không kiểm tra giao thức | Thấp | **Đã sửa:** `@Pattern("^(https?://\\S+)?$")` |
| 9 | Ngày sinh không chặn ngày tương lai | Thấp | **Đã sửa:** `@Past` |
| 10 | Từ khóa tìm kiếm không giới hạn độ dài | Thấp | **Đã sửa:** cắt ở 100 ký tự trước khi tạo regex |
| 11 | Ô nhập client thiếu `maxLength` | Ghi chú | **Đã sửa** cho các ô chính: đăng nhập, đăng ký, quên mật khẩu, hồ sơ, danh sách bài đọc, thư mục, chủ đề, từ vựng (từ, phiên âm, ảnh, từ đồng nghĩa) |

Những điểm **đã làm tốt** được liệt kê ở mục 5.

---

## 2. Chi tiết các vấn đề mức Cao và Trung bình

### 2.1. [Cao] CSS trong nội dung bài đọc không được lọc

**Nơi:** `server/.../utils/HtmlSanitizer.java`

```java
.addAttributes("p", "style")
.addAttributes("h1".."h4", "style")
.addAttributes("span", "style")
.addAttributes("mark", "style", "data-color")
```

jsoup chỉ lọc thẻ và thuộc tính, **không lọc nội dung bên trong `style`**. Người dùng có thể gửi thẳng lên API (bỏ qua trình soạn TipTap) một bài đọc như:

```html
<p style="position:fixed;inset:0;z-index:9999;background:#fff">Phiên đăng nhập hết hạn, vui lòng ... </p>
<span style="background-image:url(https://attacker.example/t.png)">x</span>
```

**Tác động**
- Bài đọc này được **chia sẻ bằng mã** sang người khác (mục 14 `reading.md`). Bản sao chỉ bỏ `<mark>` (`stripHighlights`) rồi lọc lại bằng cùng safelist, nên `style` độc hại vẫn đi theo.
- Người nhận mở bài: một lớp phủ toàn màn hình che giao diện (giả thông báo, dụ bấm link), hoặc trình duyệt tự tải ảnh từ máy chủ lạ → lộ IP, thời điểm đọc.
- Không chạy được JavaScript (jsoup đã chặn), nên không đánh cắp token trực tiếp, nhưng đủ để lừa đảo giao diện.

**Cách sửa đề xuất**
1. Chỉ cho phép danh sách thuộc tính CSS mà TipTap thực sự dùng: `color`, `background-color`, `text-align`, `font-weight`, `font-style`, `text-decoration`. Giá trị màu phải khớp `^#[0-9a-fA-F]{3,8}$` hoặc `rgb(a)(...)`.
2. Viết hàm lọc `style` sau khi jsoup xử lý: tách theo `;`, giữ khai báo hợp lệ, bỏ mọi giá trị chứa `url(`, `expression(`, `@import`, `position`, `z-index`.
3. `mark` chỉ cần `data-color` + `background-color` khớp bảng màu highlight có sẵn.
4. Thêm test JUnit cho `HtmlSanitizer` với các mẫu ở trên.

### 2.2. [Trung bình] Ảnh `http://` bất kỳ trong bài đọc chia sẻ

**Nơi:** `HtmlSanitizer` — `.addProtocols("img", "src", "http", "https")`

Bài đọc có thể chèn `<img src="http://may-chu-la/pixel.gif">`. Khi chia sẻ, người nhận tự tải ảnh này → lộ IP và thời điểm mở bài. `http://` còn gây cảnh báo "mixed content" khi app chạy HTTPS.

**Cách sửa:** chỉ cho `https`, và với ảnh bài đọc chỉ chấp nhận ảnh từ Cloudinary của dự án (`https://res.cloudinary.com/<cloud-name>/`). Ảnh ngoài danh sách thì bỏ thẻ hoặc chuyển thành chữ `[ảnh]`. Ít nhất áp dụng khi **sao chép bài chia sẻ** (`ReadingShareServiceImpl.copyPassage`).

### 2.3. [Trung bình] Liên kết mở tab mới không có `noopener`

**Nơi:** `HtmlSanitizer` — `.addAttributes("a", "href", "target", "rel")`

`rel` do người gửi tự đặt; bài chia sẻ có thể chứa `<a href="https://..." target="_blank">` không có `rel`. Trang đích dùng `window.opener` để chuyển tab Lexicon sang trang giả đăng nhập (reverse tabnabbing).

**Cách sửa:** sau khi lọc, với mọi `<a>` có `target` thì ép `rel="noopener noreferrer nofollow"` (jsoup: `doc.select("a[target]").attr("rel", ...)`), hoặc bỏ hẳn thuộc tính `target` và để client tự mở link an toàn.

### 2.4. [Trung bình] Tải ảnh bài đọc không giới hạn số lần

**Nơi:** `MediaController.uploadPassageImage`, `AuthController.uploadAvatar`

`RequestRateLimiter` đã có nhưng chỉ dùng cho OTP và đăng nhập. Một tài khoản có thể gọi liên tục `POST /media/passage-image` (mỗi lần tới 10 MB), làm cạn dung lượng và lượt biến đổi Cloudinary, đồng thời chiếm băng thông server.

**Cách sửa:** dùng `RequestRateLimiter` cho cả hai endpoint, ví dụ 30 ảnh bài đọc / giờ / người dùng và 10 lần đổi ảnh đại diện / ngày. Ảnh bài đọc đã được trình duyệt nén (tối đa 1600px, WebP), nên có thể hạ `max-file-size` cho riêng endpoint này xuống 3 MB.

---

## 3. Chi tiết các vấn đề mức Thấp

### 3.1. Kiểm tra loại ảnh chỉ dựa vào `Content-Type`
`validateImageFile` tin vào `file.getContentType()` do client khai. Tệp bất kỳ đổi tên thành `.png` vẫn qua bước này. Cloudinary sẽ từ chối tệp không phải ảnh nên rủi ro thấp, nhưng nên kiểm tra thêm vài byte đầu (magic bytes JPEG `FF D8 FF`, PNG `89 50 4E 47`, GIF `47 49 46 38`, WebP `52 49 46 46 .... 57 45 42 50`).

### 3.2. `wordCount`, `sortOrder` lấy từ client
`NoteListServiceImpl` dùng `pr.getWordCount()` nếu > 0 và `pr.getSortOrder()` nguyên giá trị. Có thể gửi số từ sai (hiển thị sai thống kê) hoặc `sortOrder` âm/rất lớn. Nên luôn tính lại `wordCount` từ nội dung đã lọc và đặt `sortOrder` theo vị trí trong mảng.

### 3.3. Trường thiếu ràng buộc ở server
| DTO | Trường | Thiếu | Đề xuất |
|---|---|---|---|
| `SendOtpRequest`, `VerifyOtpRequest` | `email` | `@Size` | `@Size(max = 254)` như các DTO khác |
| `GoogleLoginRequest` | `idToken` | `@Size` | `@Size(max = 4096)` |
| `RefreshTokenRequest` | `refreshToken` | `@Size` | `@Size(max = 512)` |
| `NoteListCreateRequest` | `code` | định dạng | Đã thêm `@Pattern` chặn `<`, `>` và ký tự điều khiển (không siết hơn để không chặn sửa danh sách có mã cũ) |
| `ReadingPassageRequest` | `wordCount`, `sortOrder` | `@Min`/`@Max` | xem 3.2 |
| `QuestionGroupRequest` | `choiceCount`, `wordLimit` | `@Min`/`@Max` | `@Min(1) @Max(10)`; validator đã kiểm tra nhưng chặn sớm ở DTO cho thông báo rõ |
| `RegisterRequest`, `UpdateProfileRequest` | `provinceCode`, `wardCode` | `@Positive` | thêm `@Positive` |
| `AuthController.logout` | `RefreshTokenRequest` | `@Valid` | đã thêm `@Valid` |

Tất cả dòng trong bảng này đã được áp dụng ngày 07/12/2026.

### 3.4. `audioUrl`, `imageUrl` không kiểm tra giao thức
Chỉ giới hạn 2.000 ký tự. Giá trị như `javascript:...` không chạy được trong `<img src>` / `<audio src>` hiện tại, và dữ liệu từ vựng không được chia sẻ cho người khác, nên rủi ro thấp. Nên thêm `@Pattern("^(https?://.*)?$")` để sau này dùng các URL này trong `<a href>` không phát sinh lỗ hổng.

### 3.5. Ngày sinh
`dateOfBirth` chỉ kiểm tra định dạng. Nên thêm `@Past` và chặn trước năm 1900.

### 3.6. Từ khóa tìm kiếm không giới hạn độ dài
`GET /vocabularies?keyword=` đã dùng `Pattern.quote` (chống ReDoS / injection, tốt), nhưng chuỗi rất dài vẫn tạo regex dài chạy trên nhiều trường. Nên cắt ở 100 ký tự trong `VocabularyServiceImpl`. `limit` đã được giới hạn tối đa 50.

---

## 4. Rà soát theo từng màn hình

| Màn hình / ô nhập | Client | Server | Nhận xét |
|---|---|---|---|
| Đăng nhập (email, mật khẩu) | không `maxLength` | `@Email`, 254 / 72 ký tự, khóa theo email + IP | Tốt |
| Đăng ký (họ tên, ngày sinh, địa chỉ, OTP, mật khẩu) | một phần có `maxLength` | đủ `@Size`, mật khẩu có quy tắc độ mạnh, OTP 6 số | Thiếu `@Past` (3.5), `@Positive` (3.3) |
| Quên mật khẩu / OTP | — | OTP giới hạn theo IP và email/ngày | Thiếu `@Size` email (3.3) |
| Hồ sơ, ảnh đại diện | cắt ảnh 1:1 ở client | 10 MB, kiểm tra loại ảnh | Thiếu giới hạn số lần (2.4), magic bytes (3.1) |
| Thêm/sửa từ vựng (AddVocabModal) | không `maxLength` | `@Size` đầy đủ, danh sách có giới hạn số phần tử | URL không kiểm tra giao thức (3.4) |
| Chủ đề (CategoryModal) | — | màu hex, icon theo mẫu | Tốt |
| Thư mục ghi chú | — | mã chỉ chữ/số ≤ 8 | Tốt |
| Danh sách bài đọc (tiêu đề, mã, nguồn, ghi chú) | — | `@Size` | Mã chưa có định dạng (3.3) |
| Nội dung bài đọc (TipTap) | trình soạn giới hạn định dạng | jsoup safelist, 200.000 ký tự | **CSS, ảnh, link (2.1–2.3)** |
| Ảnh trong bài đọc (PassageImageEditor) | nén WebP 1600px | 10 MB | Giới hạn số lần (2.4) |
| Câu hỏi bài đọc (đề, đáp án, giải thích, bằng chứng) | không `maxLength` | `@Size` từng trường + `ReadingQuestionValidator` | Tốt; hiển thị bằng React (tự thoát HTML) |
| Dán nhanh câu hỏi | `maxLength` 30.000 | 30.000 ký tự, tối đa 1.000 dòng, regex tuyến tính | Tốt |
| Mã chia sẻ (nhập mã) | lọc ký tự, định dạng | `normalize` chặt, cùng thông báo cho mọi mã sai | Không giới hạn lần nhập sai là quyết định có chủ ý (`reading.md` mục 13, #14); khóa mã 12 ký tự / 31 ký hiệu ≈ 7,9 × 10¹⁷ tổ hợp nên dò mã không khả thi |
| Nhận bài (tên danh sách mới, thư mục) | `maxLength` 200 | `@Size`, kiểm tra quyền sở hữu thư mục / danh sách đích | Tốt |
| Tìm kiếm, lọc | chỉ lọc phía client hoặc gửi `keyword` | `Pattern.quote` | Độ dài (3.6) |
| Tham số URL (`list`, `passage`, ID trên đường dẫn) | — | `ObjectIdValidator` | Tốt |
| Sắp xếp (reorder) | — | ≤ 500 ID, mỗi ID ≤ 64 | Tốt |

---

## 5. Những điểm đã làm tốt

- **Không có `dangerouslySetInnerHTML`** trong toàn bộ client; mọi chữ người dùng nhập được React tự thoát HTML. Nội dung bài đọc hiển thị qua TipTap (chỉ dựng các node được khai báo).
- **Mọi `@RequestBody` đều có `@Valid`** (trừ `logout`, xem 3.3); các DTO có `@Size` cho hầu hết trường chữ và giới hạn số phần tử cho danh sách lồng nhau (`@Valid` + `@Size` trên `List`).
- **Truy vấn MongoDB** dùng `Criteria` có tham số và `Pattern.quote` cho tìm kiếm — không có NoSQL injection hay ReDoS từ từ khóa.
- **ID** luôn qua `ObjectIdValidator` / `ObjectId.isValid`; truy vấn danh sách, bài đọc, câu hỏi, mã chia sẻ đều lọc theo `userId` hiện tại (không đọc chéo dữ liệu người khác).
- **Đăng nhập và OTP** có giới hạn số lần theo email và IP.
- **Mã chia sẻ:** không lộ thông tin chủ bài, cùng một thông báo cho mã sai / đã thu hồi / bài đã xóa, mã gửi trong body thay vì URL.
- **Bộ tách Dán nhanh** giới hạn 30.000 ký tự và 1.000 dòng, các regex không có lặp lồng nhau.

---

## 6. Thứ tự sửa đề xuất

1. **2.1 + 2.2 + 2.3** — sửa `HtmlSanitizer` (lọc `style`, chỉ `https` + Cloudinary cho ảnh, ép `rel` cho link) và thêm `HtmlSanitizerTest`. Nên làm **trước khi** dùng chức năng chia sẻ bài đọc với người ngoài.
2. **2.4** — giới hạn số lần tải ảnh.
3. **3.1 – 3.6** — bổ sung ràng buộc DTO, tính lại `wordCount` / `sortOrder`.
4. **Ghi chú 11** — thêm `maxLength` ở client trùng với giới hạn server cho các ô chính (từ vựng, tiêu đề, ghi chú, hồ sơ) để người dùng thấy giới hạn ngay khi gõ.

---

## 7. Rà soát bổ sung (07/12/2026) — đăng nhập, xử lý lỗi, cấu hình

| # | Vấn đề | Mức | Trạng thái |
|---|---|---|---|
| 7.1 | Form Hồ sơ gắn cứng email cá nhân của chủ dự án và ngày tham gia làm giá trị mặc định (`EditProfileModal.jsx`) | Trung bình (lộ dữ liệu cá nhân) | **Đã sửa:** bỏ giá trị cứng, thiếu dữ liệu thì để trống |
| 7.2 | Access token và refresh token (30 ngày) lưu trong `localStorage` — một lỗi XSS là mất cả phiên dài hạn | Trung bình | **Đã sửa:** refresh token chuyển sang cookie `HttpOnly; SameSite=Strict; Path=/api/v1/auth` (tên `lexicon_rt`), không còn trả trong body; client gửi `credentials: 'include'`, xóa bản cũ trong `localStorage`. Access token (15 phút) vẫn ở `localStorage` để giữ đồng bộ nhiều tab |
| 7.3 | Chưa có Content-Security-Policy | Trung bình | **Cấu hình khi triển khai** — xem mục 7.8 |
| 7.4 | CORS mặc định chỉ có localhost | Ghi chú | **Cấu hình khi triển khai** — xem mục 7.8 |
| 7.5 | Dò được email đã đăng ký qua bước gửi OTP đăng ký và qua `POST /auth/register` | Thấp | **Đã sửa:** gửi OTP luôn trả cùng một thông báo; email đã có tài khoản thì gửi thư "email đã có tài khoản" thay cho mã. `register` kiểm tra OTP trước, rồi mới kiểm tra trùng email |
| 7.6 | `IllegalArgumentException` / `IllegalStateException` do thư viện ném có thể trả nguyên thông báo kỹ thuật cho người dùng | Thấp | **Đã sửa:** `GlobalExceptionHandler` chỉ trả nguyên thông báo khi lỗi được ném từ mã của dự án (`com.dolvocab.*`), còn lại trả "Dữ liệu gửi lên không hợp lệ." và ghi log |
| 7.7 | Không giới hạn tổng dữ liệu mỗi tài khoản | Thấp | **Đã sửa:** `UserQuota` — tối đa 2.000 danh sách, 500 thư mục, 20.000 từ vựng, 500 chủ đề, 5.000 gia đình từ mỗi tài khoản (áp dụng cả khi nhận bài bằng mã vào danh sách mới) |

### 7.8. Việc cần làm khi triển khai production

1. **Cookie refresh token:** đặt `app.auth.refresh-cookie-secure=true` (chỉ gửi cookie qua HTTPS). Khi chạy `http://localhost` hoặc `http://IP-LAN` lúc phát triển giữ mặc định `false`, nếu không trình duyệt sẽ không lưu cookie và người dùng bị đăng xuất sau 15 phút.
2. **CORS:** đặt `app.cors.allowed-origin-patterns` đúng tên miền frontend (ví dụ `https://lexicon.example.com`), không dùng `*` (server đang bật `allowCredentials`).
3. **CSP** đặt ở nơi phục vụ frontend (Nginx / Vercel / Netlify), gợi ý:
   ```
   Content-Security-Policy: default-src 'self'; script-src 'self' https://cdn.tailwindcss.com https://accounts.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.tailwindcss.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data: blob:; media-src 'self' https:; connect-src 'self' https://<api-domain>; frame-src https://accounts.google.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
   ```
   Tailwind Play CDN cần `cdn.tailwindcss.com`; khi chuyển sang Tailwind build sẵn thì bỏ nguồn này.
4. Bật HTTPS và HSTS (`Strict-Transport-Security: max-age=31536000; includeSubDomains`) ở reverse proxy.

### 7.9. Ảnh hưởng tới người dùng hiện tại

- Phiên đăng nhập cũ (refresh token còn trong `localStorage`) vẫn làm mới được một lần nhờ server nhận token cũ trong body; sau lần đó token chuyển sang cookie và bản trong `localStorage` bị xóa.
- Đăng ký bằng email đã có tài khoản: màn hình vẫn báo "đã gửi mã", người dùng nhận thư hướng dẫn đăng nhập thay cho mã.

---

## 8. Rà soát lần 3 (07/12/2026) — bí mật, phiên đăng nhập, hạ tầng

| # | Vấn đề | Mức | Đề xuất |
|---|---|---|---|
| 8.1 | `server.forward-headers-strategy=native` để Tomcat tin `X-Forwarded-For` từ các địa chỉ mạng nội bộ (10.x, 192.168.x, 172.16–31.x…). Khi server chạy trực tiếp trong mạng LAN (như lúc thử trên iPhone) hoặc proxy không ghi đè header, người dùng tự gửi `X-Forwarded-For` giả để **đổi IP mỗi lần**, vượt giới hạn đăng nhập / OTP theo IP | Trung bình | Chỉ bật khi chạy sau reverse proxy và đặt `server.tomcat.remoteip.internal-proxies` đúng IP proxy; lúc phát triển đặt `server.forward-headers-strategy=none` |
| 8.2 | Tailwind Play CDN (`cdn.tailwindcss.com`) nạp script từ bên ngoài, không có Subresource Integrity — nếu CDN bị chiếm, script lạ chạy trong trang và đọc được access token | Trung bình | Chuyển sang Tailwind build sẵn (PostCSS / `@tailwindcss/vite`) trước khi đưa lên production; Play CDN vốn chỉ dành cho thử nghiệm |
| 8.3 | Khóa đăng nhập theo email (sau nhiều lần sai) có thể bị lạm dụng: người khác cố ý nhập sai mật khẩu để **khóa tài khoản của nạn nhân** | Thấp | Khi bị khóa theo email vẫn cho đăng nhập bằng Google / Quên mật khẩu (đang có); có thể chỉ tính số lần sai theo cặp email + IP, giữ khóa theo email với ngưỡng cao hơn |
| 8.4 | Bộ đếm giới hạn (`RequestRateLimiter`) nằm trong bộ nhớ, tối đa 50.000 khóa; kết hợp 8.1 có thể làm đầy bộ đếm và đẩy khóa cũ ra | Thấp | Sửa 8.1 là đủ; khi chạy nhiều instance chuyển sang Redis/MongoDB như ghi chú trong lớp |
| 8.5 | Không có giới hạn tốc độ chung cho API (ví dụ `POST .../questions/parse` xử lý tới 30.000 ký tự mỗi lần) | Thấp | Thêm giới hạn theo người dùng cho các API nặng (dán nhanh, lưu bài đọc lớn), ví dụ 60 lần / phút |
| 8.6 | Khi chưa cấu hình gửi mail, mã OTP được ghi ra log (`EmailServiceImpl`) | Ghi chú | Chỉ xảy ra ở môi trường dev; đảm bảo production luôn cấu hình mail, hoặc chỉ ghi khi profile `dev` |
| 8.7 | Phiên bản thư viện | Ghi chú | Spring Boot 3.4.5, jjwt 0.12.6, jsoup 1.18.3 đều còn được hỗ trợ; định kỳ nâng lên bản vá mới nhất cùng dòng (`./mvnw versions:display-dependency-updates`, `npm outdated`, `npm audit`) |

**Đã kiểm tra và ổn:**
- Không có bí mật nào trong git: `application.properties` đã bỏ khỏi theo dõi; các commit cũ chỉ chứa `${BIẾN_MÔI_TRƯỜNG}`; `.env.example` và `application.properties.example` chỉ có giá trị mẫu; `client/.env.development` chỉ có `VITE_API_BASE_URL` và tiêu đề.
- Mật khẩu băm bằng BCrypt; JWT ký HS256, kiểm tra chữ ký và hạn bằng jjwt 0.12, khóa tối thiểu 256 bit, chặn khóa mẫu.
- Access token bị vô hiệu khi đổi / đặt lại mật khẩu (so `iat` với thời điểm đổi mật khẩu).
- Refresh token xoay vòng theo "family", phát hiện dùng lại thì thu hồi cả family.
- Mọi truy vấn dữ liệu người dùng đều kèm `userId` hiện tại (không có IDOR); công cụ chuyển dữ liệu MySQL → MongoDB chỉ chạy với profile `migrate`.
