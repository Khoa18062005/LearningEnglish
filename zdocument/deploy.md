# Quy định triển khai (deploy) — LexiconVocab (LearningEnglish)

Ngày lập: 07/12/2026
Phạm vi: hạ tầng production cho `client/` (React 19 + Vite) và `server/` (Spring Boot 3.4, Java 21, MongoDB), cùng các việc phải làm trong codebase trước khi deploy.
Mục tiêu: chạy production với chi phí thấp nhất có thể (hạ tầng 0đ/tháng, chỉ trả tiền tên miền).
Muốn đổi hạ tầng hoặc quyết định trong tài liệu này thì sửa tài liệu trước rồi mới làm.

Giá và hạn mức các dịch vụ miễn phí thay đổi thường xuyên (Oracle đã giảm một nửa gói miễn phí năm 2026). Trước khi đăng ký, kiểm tra lại trên trang chính thức của từng dịch vụ.

---

## 1. Kiến trúc tổng quan

```
Người dùng (trình duyệt / app iOS sau này)
   |
   |  https://<domain>                    https://api.<domain>
   v                                       v
Cloudflare Pages (client tĩnh)        Cloudflare DNS + proxy (HTTPS, chống DDoS)
                                           |
                                           v
                              Oracle Cloud Always Free (VM ARM, Ubuntu)
                              Caddy :443  -->  Spring Boot :8080 (systemd)
                                           |
              +----------------------------+-----------------------------+
              v                            v                             v
     MongoDB Atlas M0               Gmail SMTP :587               Cloudinary Free
     (Singapore, replica set)       (email OTP)                   (ảnh avatar, ảnh bài đọc)
```

- Client và API ở hai subdomain khác nhau nên server phải bật CORS cho domain client (xem DEP-03).
- Server chỉ chạy **1 instance** vì `RequestRateLimiter` lưu trong RAM.
- Các API ngoài mà client gọi thẳng từ trình duyệt (provinces.open-api.vn, dictionaryapi.dev, datamuse, youdao, Google Identity) không đi qua server và không tốn chi phí.

## 2. Dịch vụ và chi phí

| Hạng mục | Dịch vụ | Cấu hình | Chi phí |
|---|---|---|---|
| Client | Cloudflare Pages (Free) | Build từ thư mục `client/` | 0đ |
| Server | Oracle Cloud Always Free | VM.Standard.A1.Flex, **1 OCPU / 6GB RAM**, Ubuntu 24.04 ARM, home region Singapore | 0đ |
| CSDL | MongoDB Atlas Free (M0) | AWS Singapore (ap-southeast-1), replica set 3 node có sẵn | 0đ |
| Email | Gmail SMTP | Tài khoản Gmail riêng cho app + App Password | 0đ |
| Media | Cloudinary Free | 25 credit/tháng | 0đ |
| HTTPS, DNS | Cloudflare Free + Cloudflare Origin Certificate | Chế độ SSL "Full (strict)" | 0đ |
| Tên miền | Cloudflare Registrar, đuôi .com | Giá gốc, gia hạn không tăng | khoảng 10,5 USD/năm (khoảng 275.000đ) |
| **Tổng** | | | **khoảng 275.000đ/năm** |

Quy định:
- Gói Oracle miễn phí hiện là tối đa 2 OCPU / 12GB RAM cho toàn bộ máy A1. **Không tạo máy vượt mức này.** Nếu tổng tài nguyên vượt giới hạn khi hết 30 ngày dùng thử, Oracle vô hiệu hóa toàn bộ máy A1. Dùng 1 OCPU / 6GB, phần còn lại để dự phòng.
- Đặt home region của Oracle ở Singapore cho gần Atlas Singapore (độ trễ khoảng 1–2ms). Nếu Singapore báo hết máy ARM ("Out of capacity") thì thử lại vào giờ khác, chưa đổi region vội.
- Bật cảnh báo ngân sách (Budget) 1 USD trên Oracle để biết ngay nếu có khoản bị tính phí.

Phương án dự phòng, khi không dùng được Oracle: VPS 2GB đặt tại Việt Nam hoặc Singapore (khoảng 5–8 USD/tháng), vẫn giữ Atlas M0. Trước khi thuê phải kiểm tra nhà cung cấp có mở cổng 587 ra ngoài không. Không dùng Render Free (chặn cổng SMTP, tự tắt khi không có người dùng) và DigitalOcean (chặn cổng SMTP).

## 3. Sức chịu tải và ngưỡng nâng cấp

| Giới hạn | Ước tính | Dấu hiệu cần xử lý |
|---|---|---|
| Atlas M0: khoảng 100 thao tác/giây | khoảng 20–30 request API/giây, tương đương 200–500 người online | API chậm khi đông người, Atlas báo chạm giới hạn |
| Atlas M0: 512MB lưu trữ | vài nghìn người dùng | Dung lượng vượt 400MB |
| Gmail SMTP: khoảng 500 email/ngày | khoảng 500 lượt OTP mỗi ngày | Gmail từ chối gửi hoặc khóa tạm |
| Cloudinary: 25 credit/tháng | khoảng 20GB lượt tải ảnh/tháng | Dashboard Cloudinary vượt 80% |
| Oracle 1 OCPU | vài trăm request/giây với API CRUD | CPU thường xuyên trên 70% |

Cách nâng cấp mà vẫn 0đ, làm theo thứ tự:
1. Làm DEP-09 (bỏ truy vấn user lặp lại ở mỗi request). Tăng gần gấp đôi sức chịu tải trên M0.
2. Chuyển MongoDB về chạy ngay trên máy Oracle, dạng replica set 1 node (`mongod --replSet rs0`, trong URI thêm `?replicaSet=rs0`). Cách này bỏ được giới hạn 100 thao tác/giây và 512MB. Đổi lại phải tự backup (mục 6) và theo dõi ổ đĩa.
3. Tăng máy Oracle lên 2 OCPU / 12GB (vẫn trong gói miễn phí).
4. Email vượt giới hạn Gmail: chuyển sang Brevo SMTP relay (Free 300 email/ngày). Chỉ cần đổi host, port và tài khoản trong biến môi trường.

## 4. Chuẩn bị codebase trước khi deploy

Đã kiểm tra code ngày 07/12/2026. Mức độ:
- **Bắt buộc**: thiếu thì deploy không chạy, hoặc chạy sai.
- **Nên làm**: deploy vẫn chạy, nhưng làm thì rẻ hơn, an toàn hơn hoặc chịu tải tốt hơn.
- **Lưu ý**: không cần sửa, chỉ cần biết khi vận hành.

| ID | Mức | Hạng mục | Trạng thái |
|---|---|---|---|
| DEP-01 | Bắt buộc | `application.properties` không nằm trong Git | Chưa làm |
| DEP-02 | Bắt buộc | Lấy đúng IP người dùng khi chạy sau proxy | Một phần |
| DEP-03 | Bắt buộc | CORS cho domain production | Code sẵn sàng, chỉ cần cấu hình |
| DEP-04 | Bắt buộc | Địa chỉ API cho client khi build production | Code sẵn sàng, chỉ cần cấu hình |
| DEP-05 | Bắt buộc | SPA fallback trên Cloudflare Pages | Cần kiểm tra |
| DEP-06 | Bắt buộc | Google OAuth cho domain production | Chưa làm |
| DEP-07 | Bắt buộc | Bí mật production riêng | Chưa làm |
| DEP-08 | Bắt buộc | Cổng chất lượng trước khi mở công khai | Chưa làm |
| DEP-09 | Nên làm | Bỏ truy vấn user lặp lại ở mỗi request | Chưa làm |
| DEP-10 | Nên làm | Tách thư viện MySQL ra khỏi bản production | Chưa làm |
| DEP-11 | Nên làm | Refresh token chuyển khỏi localStorage | Chưa làm |
| DEP-12 | Lưu ý | Rate limit lưu trong RAM | Giữ nguyên |
| DEP-13 | Lưu ý | Chuyển dữ liệu cũ (nếu có) | Tùy tình hình |

### DEP-01. `application.properties` không nằm trong Git (Bắt buộc)
- Hiện trạng: `server/.gitignore` bỏ qua `src/main/resources/application.properties`, Git chỉ có `application.properties.example`. Nếu build từ một bản clone sạch (trên server hoặc CI), JAR sẽ **không có file cấu hình**: không đọc biến `MONGODB_URI`, không có cấu hình mail, JWT, Cloudinary, CORS.
- File `.example` hiện chỉ chứa placeholder dạng `${MONGODB_URI}`, không có bí mật nào.
- Cách làm:
  1. Commit nội dung của `.example` thành `server/src/main/resources/application.properties`.
  2. Xóa dòng `src/main/resources/application.properties` trong `server/.gitignore`. Giữ dòng `application-*.properties` để cấu hình riêng trên máy cá nhân không bị đẩy lên.
  3. Cấu hình MySQL dùng cho công cụ migrate (đang để dạng comment trong file local) chuyển sang `application-migrate.properties`. File này đã bị gitignore sẵn.
  4. Quy định từ nay: bí mật **chỉ** nằm trong `.env` (máy cá nhân) hoặc biến môi trường (server). Không bao giờ ghi bí mật vào `application.properties`.
- Kiểm tra: `git clone` ra thư mục tạm, chạy `./mvnw -DskipTests package`, rồi `unzip -l target/*.jar | grep application.properties` phải thấy file.

### DEP-02. Lấy đúng IP người dùng khi chạy sau proxy (Bắt buộc)
- Hiện trạng: `AuthController.clientIp()` dùng `getRemoteAddr()`. IP này là khóa giới hạn số lần đăng nhập sai và gửi OTP. Cấu hình đã có sẵn `server.forward-headers-strategy=native`, nên Tomcat sẽ đọc header `X-Forwarded-For` khi request đến từ proxy nội bộ (127.0.0.1).
- Vấn đề: request đi qua 2 lớp proxy là Cloudflare và Caddy. Nếu Caddy chỉ chuyển tiếp mặc định, IP mà Tomcat nhận được có thể là IP của Cloudflare. Khi đó mọi người dùng chung một IP, và chỉ 20 lần đăng nhập sai bất kỳ là khóa đăng nhập của tất cả.
- Cách làm: cấu hình Caddy tin cậy dải IP của Cloudflare, lấy IP thật từ header `CF-Connecting-IP` rồi ghi đè `X-Forwarded-For` (mẫu ở mục 5.4). Code Java giữ nguyên.
- Kiểm tra: tạm thời log `clientIp` khi đăng nhập, đăng nhập từ 4G và từ wifi, phải thấy 2 IP khác nhau và không phải IP Cloudflare. Kiểm tra xong thì xóa log.

### DEP-03. CORS cho domain production (Bắt buộc)
- `SecurityConfig` đọc `app.cors.allowed-origin-patterns` từ biến môi trường `APP_CORS_ALLOWED_ORIGIN_PATTERNS`. Mặc định chỉ cho phép localhost.
- Trên server đặt: `APP_CORS_ALLOWED_ORIGIN_PATTERNS=https://<domain>,https://www.<domain>`
- Không dùng `*`, vì cấu hình đang bật `allowCredentials(true)`.

### DEP-04. Địa chỉ API cho client khi build production (Bắt buộc)
- `client/src/api/axiosClient.js` dùng `import.meta.env.VITE_API_BASE_URL`, mặc định là `/api/v1`. Giá trị mặc định này chỉ đúng khi chạy dev với proxy của Vite.
- Trong Cloudflare Pages, đặt biến môi trường build: `VITE_API_BASE_URL=https://api.<domain>/api/v1`.
- Không commit file `.env.production` chứa domain thật. Giữ `client/.env.development` như hiện tại.

### DEP-05. SPA fallback trên Cloudflare Pages (Bắt buộc)
- `App.jsx` đọc `window.location.pathname` để chọn màn hình. Vì vậy khi người dùng mở thẳng hoặc tải lại một đường dẫn con, server tĩnh phải trả về `index.html`.
- Cloudflare Pages tự làm việc này **khi trong thư mục build không có file `404.html`**. Không đặt `404.html` vào `client/public/`.
- Kiểm tra sau deploy: mở thẳng một đường dẫn con rồi nhấn F5, trang phải hiện bình thường.

### DEP-06. Google OAuth cho domain production (Bắt buộc)
- Client lấy Client ID từ server qua `GET /api/v1/auth/google/config`, giá trị lấy từ biến `GOOGLE_CLIENT_ID`.
- Trong Google Cloud Console, phần OAuth Client: thêm `https://<domain>` và `https://www.<domain>` vào Authorized JavaScript origins.
- Màn hình đồng ý (OAuth consent screen) chuyển sang trạng thái In production. Nếu không, chỉ các tài khoản test mới đăng nhập được.

### DEP-07. Bí mật production riêng (Bắt buộc)
Không dùng lại bất kỳ bí mật nào đang có trên máy cá nhân:
- `APP_JWT_SECRET`: tạo mới bằng `openssl rand -base64 64`.
- Gmail: dùng một tài khoản Gmail **riêng cho app**, bật xác minh 2 bước, tạo App Password riêng.
- Atlas: tạo database user riêng, chỉ quyền `readWrite` trên database của app (đủ để `MongoIndexConfig` tạo index khi khởi động). Network Access chỉ cho phép IP công khai của máy Oracle.
- Cloudinary: dùng thư mục riêng, ví dụ `CLOUDINARY_FOLDER=lexicon-vocab-prod`.

### DEP-08. Cổng chất lượng trước khi mở công khai (Bắt buộc)
Mọi lệnh sau phải chạy qua, không lỗi:
```bash
cd server && ./mvnw test
cd client && npm run lint && npm test && npm run build
```
- Rà lại `zdocument/report.md`. Các mục mức Nghiêm trọng và Cao phải xong trước khi mở cho người ngoài dùng.
- Kiểm tra ngày 07/12/2026 thấy các mục sau đã được xử lý trong code: Spring Boot đã nâng lên 3.4.5 (vá CVE-2025-22228); mật khẩu đã giới hạn `@Size(max = 72)`; `GlobalExceptionHandler` đã có handler riêng cho từng loại lỗi 4xx; lỗi biến chưa khai báo trong `ListVocabularyPage.jsx` đã được sửa.
- Các mục còn lại cần xác nhận lại theo báo cáo, nhất là 2.2 (dò email đã đăng ký) và 2.3 (token lưu localStorage, xem DEP-11).

### DEP-09. Bỏ truy vấn user lặp lại ở mỗi request (Nên làm)
- Hiện trạng: `JwtAuthenticationFilter` gọi `userRepository.findByEmail` ở mọi request. Sau đó hầu hết service lại gọi `SecurityUtils.getCurrentUser()`, hàm này chạy `findByEmail` thêm một lần nữa. Như vậy mỗi request tốn 2 thao tác CSDL chỉ để lấy user.
- Cách làm: lưu đối tượng `User` mà filter đã tải vào `Authentication` (principal), rồi để `SecurityUtils` lấy lại từ đó. Có thể thêm cache ngắn hạn (Caffeine, khoảng 1–5 phút) nếu cần. Khi đổi mật khẩu hoặc khóa tài khoản thì xóa cache để `passwordChangedAt` vẫn có tác dụng.
- Lợi ích: giảm khoảng 40–50% số thao tác CSDL, gần gấp đôi sức chịu tải trên Atlas M0.

### DEP-10. Tách thư viện MySQL ra khỏi bản production (Nên làm)
- `pom.xml` vẫn có `spring-boot-starter-jdbc` và `mysql-connector-j`, chỉ dùng cho `MySqlToMongoMigrator` (profile `migrate`). App đã loại `DataSourceAutoConfiguration` nên bản production vẫn khởi động được.
- Sau khi chuyển dữ liệu xong (DEP-13), gỡ 2 dependency này cùng gói `migrator`, hoặc chuyển chúng vào một Maven profile riêng. JAR sẽ nhẹ hơn và ít bề mặt tấn công hơn.

### DEP-11. Refresh token chuyển khỏi localStorage (Nên làm)
- Xem mục 2.3 trong `report.md`. Hướng sửa: refresh token chuyển sang cookie `HttpOnly; Secure; SameSite`, access token giữ trong bộ nhớ.
- Khi đã làm mục này: client (`<domain>`) và API (`api.<domain>`) là cùng site nên dùng `SameSite=Lax` hoặc `Strict` được. Cookie đặt `Domain=api.<domain>`.

### DEP-12. Rate limit lưu trong RAM (Lưu ý)
- `RequestRateLimiter` lưu trong bộ nhớ. Khởi động lại server là bộ đếm bị xóa, và nếu chạy nhiều instance thì mỗi instance đếm riêng.
- Quy định: production chỉ chạy **1 instance**. Muốn chạy nhiều instance thì phải chuyển rate limit sang MongoDB hoặc Redis trước.

### DEP-13. Chuyển dữ liệu cũ (Lưu ý)
- Nếu còn dữ liệu thật trên MySQL (Aiven): chạy công cụ migrate (profile `migrate`) **một lần**, trỏ vào Atlas production. Làm theo `agent/report_data.md`, mục M5 và M8.
- Sau khi chuyển: kiểm tra số bản ghi từng collection khớp với MySQL, rồi mới cho người dùng vào.
- Nếu không còn dữ liệu cũ thì bỏ qua bước này. App tự tạo index khi khởi động (`MongoIndexConfig`).

## 5. Các bước dựng hạ tầng

### 5.1. Tên miền và Cloudflare
1. Mua tên miền trên Cloudflare Registrar. DNS tự nằm trên Cloudflare.
2. SSL/TLS: chọn chế độ **Full (strict)**, bật Always Use HTTPS.
3. Tạo Origin Certificate (SSL/TLS > Origin Server) cho `<domain>` và `*.<domain>`, thời hạn 15 năm. Lưu file `origin.pem` và `origin.key` để dùng ở bước 5.4.
4. Bản ghi DNS: `api` là bản ghi A trỏ về IP công khai của máy Oracle, bật proxy (đám mây màu cam). Domain gốc trỏ về Pages ở bước 5.5.

### 5.2. MongoDB Atlas
1. Tạo cluster Free, nhà cung cấp AWS, region Singapore (ap-southeast-1).
2. Tạo database user theo DEP-07. Network Access chỉ cho IP máy Oracle.
3. Lấy chuỗi kết nối dạng `mongodb+srv://...`, thêm tên database (`/lexicon_vocab`), đặt vào biến `MONGODB_URI` trên server.

### 5.3. Máy Oracle
1. Tạo instance VM.Standard.A1.Flex, 1 OCPU / 6GB, Ubuntu 24.04 (aarch64), ổ boot 50GB, đăng nhập bằng SSH key.
2. Security List của VCN, chiều vào (ingress):
   - 22/TCP: chỉ từ IP của bạn.
   - 443/TCP: chỉ từ các dải IP của Cloudflare (https://www.cloudflare.com/ips/).
   - Không mở 8080 ra ngoài.
3. Image Ubuntu của Oracle có sẵn luật iptables chặn mọi cổng. Phải mở thêm 443 trong iptables:
   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```
4. Cài phần mềm:
   ```bash
   sudo apt update && sudo apt -y upgrade
   sudo apt -y install openjdk-21-jre-headless caddy
   ```
5. Tạo user và thư mục chạy app:
   ```bash
   sudo useradd --system --home /opt/lexicon --shell /usr/sbin/nologin lexicon
   sudo mkdir -p /opt/lexicon /etc/lexicon
   sudo chown lexicon:lexicon /opt/lexicon
   ```
6. Kiểm tra cổng SMTP ra ngoài: `nc -zv smtp.gmail.com 587` phải báo `succeeded`.

### 5.4. Caddy (reverse proxy, HTTPS, IP thật)
Chép `origin.pem` và `origin.key` vào `/etc/caddy/` (chủ sở hữu `caddy`, quyền 600). Nội dung `/etc/caddy/Caddyfile`:
```
{
	servers {
		# Dải IP Cloudflare: lấy đủ từ https://www.cloudflare.com/ips/ (IPv4 và IPv6)
		trusted_proxies static 173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22
		client_ip_headers CF-Connecting-IP
	}
}

api.<domain> {
	tls /etc/caddy/origin.pem /etc/caddy/origin.key
	encode gzip
	request_body {
		max_size 11MB
	}
	reverse_proxy 127.0.0.1:8080 {
		header_up X-Forwarded-For {client_ip}
	}
}
```
Chạy `sudo systemctl reload caddy`. Dải IP Cloudflare thỉnh thoảng thay đổi, nên đối chiếu lại mỗi khi rà soát định kỳ (mục 7).

### 5.5. Cloudflare Pages (client)
1. Workers & Pages > Create > Pages > kết nối repo GitHub.
2. Cấu hình build:
   - Root directory: `client`
   - Build command: `npm ci && npm run build`
   - Output directory: `dist`
   - Biến môi trường: `NODE_VERSION=22`, `VITE_API_BASE_URL=https://api.<domain>/api/v1`, `VITE_APP_TITLE=...`
3. Production branch: `main`. Các nhánh khác chỉ tạo bản preview.
4. Custom domains: thêm `<domain>` và `www.<domain>`.

### 5.6. Server: biến môi trường và systemd
File `/etc/lexicon/lexicon.env` (chủ sở hữu `root:lexicon`, quyền 640):
```
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/lexicon_vocab?retryWrites=true&w=majority
APP_JWT_SECRET=<openssl rand -base64 64>
MAIL_USERNAME=<gmail riêng của app>
MAIL_PASSWORD=<app password 16 ký tự>
GOOGLE_CLIENT_ID=<client id>
CLOUDINARY_CLOUD_NAME=<...>
CLOUDINARY_API_KEY=<...>
CLOUDINARY_API_SECRET=<...>
CLOUDINARY_FOLDER=lexicon-vocab-prod
APP_CORS_ALLOWED_ORIGIN_PATTERNS=https://<domain>,https://www.<domain>
```

File `/etc/systemd/system/lexicon.service`:
```
[Unit]
Description=LexiconVocab API
After=network-online.target
Wants=network-online.target

[Service]
User=lexicon
WorkingDirectory=/opt/lexicon
EnvironmentFile=/etc/lexicon/lexicon.env
ExecStart=/usr/bin/java -Xms256m -Xmx768m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError \
  --add-opens=java.base/java.lang=ALL-UNNAMED \
  --add-opens=java.base/java.lang.reflect=ALL-UNNAMED \
  --add-opens=java.base/java.util=ALL-UNNAMED \
  -jar /opt/lexicon/app.jar
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```
- Các cờ `--add-opens` lấy từ `server/.mvn/jvm.config`. File đó chỉ có tác dụng khi chạy bằng Maven, nên chạy JAR thì phải ghi lại ở đây.
- Kích hoạt: `sudo systemctl daemon-reload && sudo systemctl enable --now lexicon`
- Xem log: `journalctl -u lexicon -f`

### 5.7. Quy trình phát hành bản mới (server)
1. Trên máy cá nhân, ở nhánh `main` đã qua DEP-08: `cd server && ./mvnw -DskipTests package`
2. Chép lên server: `scp target/learning-english-backend-0.0.1-SNAPSHOT.jar <user>@<ip>:/tmp/app.jar`
3. Trên server:
   ```bash
   sudo cp /opt/lexicon/app.jar /opt/lexicon/app-previous.jar
   sudo mv /tmp/app.jar /opt/lexicon/app.jar && sudo chown lexicon:lexicon /opt/lexicon/app.jar
   sudo systemctl restart lexicon
   ```
4. Kiểm tra: `curl -s https://api.<domain>/api/v1/auth/google/config` phải trả về JSON.
5. Rollback: chép `app-previous.jar` đè lên `app.jar` rồi restart.

Client tự deploy khi push lên `main` (Cloudflare Pages). Nếu đổi API theo kiểu không tương thích ngược thì deploy server trước, client sau.

## 6. Sao lưu

Atlas M0 không có backup tự động đáng tin cậy, nên tự sao lưu bằng `mongodump` trên máy Oracle:
1. Cài MongoDB Database Tools bản arm64 (gói `.deb` từ trang tải chính thức của MongoDB).
2. Tạo `/etc/lexicon/backup.sh`:
   ```bash
   #!/bin/bash
   set -euo pipefail
   source /etc/lexicon/lexicon.env
   DIR=/var/backups/lexicon
   mkdir -p "$DIR"
   mongodump --uri="$MONGODB_URI" --gzip --archive="$DIR/lexicon-$(date +%F).gz"
   find "$DIR" -name 'lexicon-*.gz' -mtime +14 -delete
   ```
3. Chạy hằng ngày lúc 3 giờ sáng (crontab của root): `0 3 * * * /etc/lexicon/backup.sh`
4. Mỗi tuần chép 1 bản ra ngoài máy (Oracle Object Storage có 10GB miễn phí, hoặc tải về máy cá nhân).
5. Mỗi tháng thử khôi phục 1 lần vào MongoDB local (`mongorestore --gzip --archive=...`) để chắc bản sao lưu dùng được.

## 7. Vận hành và theo dõi

- Theo dõi uptime: dùng một dịch vụ giám sát miễn phí, gọi `GET https://api.<domain>/api/v1/auth/google/config` 5 phút một lần, báo qua email khi lỗi.
- Hằng tuần xem: dung lượng Atlas, credit Cloudinary, log lỗi (`journalctl -u lexicon -p err --since "7 days ago"`).
- Hằng tháng: `sudo apt update && sudo apt -y upgrade` cho máy Oracle, đối chiếu lại dải IP Cloudflare trong Caddyfile, kiểm tra cảnh báo ngân sách Oracle.
- Oracle có thể thu hồi máy Always Free chạy gần như không tải trong thời gian dài. Nếu gặp tình trạng này, nâng tài khoản lên Pay As You Go (vẫn miễn phí trong hạn mức) và giữ cảnh báo ngân sách.

## 8. Checklist go-live

- [ ] DEP-01 đến DEP-08 xong
- [ ] Atlas: user riêng, chỉ cho IP máy Oracle
- [ ] Máy Oracle: chỉ mở 22 (IP của bạn) và 443 (dải Cloudflare); `nc -zv smtp.gmail.com 587` thành công
- [ ] `https://api.<domain>/api/v1/auth/google/config` trả JSON qua HTTPS
- [ ] Đăng ký bằng email: nhận được OTP
- [ ] Đăng nhập Google trên domain production
- [ ] Upload avatar và ảnh bài đọc lên Cloudinary (thư mục prod)
- [ ] Mở thẳng một đường dẫn con và nhấn F5: trang hiện bình thường (DEP-05)
- [ ] Đăng nhập sai nhiều lần từ một máy không làm khóa máy khác (DEP-02)
- [ ] Đã chạy backup thủ công 1 lần và khôi phục thử thành công
- [ ] Đã bật theo dõi uptime và cảnh báo ngân sách Oracle

## 9. Về sau: app iOS

- Hạ tầng trên dùng lại nguyên vẹn: app iOS gọi thẳng `https://api.<domain>/api/v1`. App native không bị ràng buộc bởi CORS.
- Chi phí phát sinh: Apple Developer Program 99 USD/năm để đưa app lên App Store.
- Nếu làm DEP-11 (cookie HttpOnly) thì app iOS cần một cách lấy refresh token phù hợp với app native, ví dụ trả token trong body cho client mobile. Phải quyết định việc này trước khi làm app.
