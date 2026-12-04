/**
 * Danh mục 180 icon Google Material Symbols Outlined đại diện cho Chủ đề từ vựng (Topic Vocabulary).
 * Đồng bộ 100% phong cách nét mảnh với thanh điều hướng (Sidebar).
 * Hỗ trợ tìm kiếm song ngữ tiếng Việt (có dấu & không dấu) và tiếng Anh.
 */

export const DEFAULT_TOPIC_ICON = 'label';

export const TOPIC_ICON_GROUPS = [
  {
    id: 'popular',
    label: 'Phổ biến',
    icons: [
      { id: 'label', name: 'Nhãn mặc định', keywords: 'label tag nhan mac dinh chu de topic' },
      { id: 'group', name: 'Con người', keywords: 'people group person human con nguoi nhom ban be xa hoi' },
      { id: 'account_balance', name: 'Tài chính & Ngân hàng', keywords: 'finance accounting bank money ke toan tai chinh ngan hang kinh te' },
      { id: 'checkroom', name: 'Thời trang', keywords: 'fashion clothes outfit wear thoi trang quan ao trang phuc' },
      { id: 'directions_car', name: 'Giao thông', keywords: 'transport car vehicle traffic giao thong xe co phuong tien o to' },
      { id: 'school', name: 'Giáo dục', keywords: 'education study school learn giao duc hoc tap truong hoc ielts toeic' },
      { id: 'work', name: 'Công việc', keywords: 'work job career office business cong viec nghe nghiep van phong kinh doanh' },
      { id: 'computer', name: 'Công nghệ', keywords: 'technology computer tech it laptop cong nghe may tinh lap trinh' },
      { id: 'public', name: 'Thế giới & Xã hội', keywords: 'world global society earth the gioi xa hoi toan cau quoc te' },
      { id: 'eco', name: 'Môi trường', keywords: 'environment nature green leaf eco moi truong thien nhien cay coi' },
      { id: 'favorite', name: 'Cảm xúc & Yêu thích', keywords: 'love emotion heart feeling favorite cam xuc tinh cam yeu thich' },
      { id: 'restaurant', name: 'Ẩm thực', keywords: 'food restaurant eat cook drink am thuc do an thuc pham nha hang' },
      { id: 'flight', name: 'Du lịch', keywords: 'travel flight trip airport vacation du lich may bay chuyen di' },
      { id: 'home', name: 'Gia đình & Nhà cửa', keywords: 'home house family living nha cua gia dinh' },
      { id: 'menu_book', name: 'Sách & Văn học', keywords: 'book reading literature novel sach doc sach van hoc' },
      { id: 'lightbulb', name: 'Ý tưởng & Đổi mới', keywords: 'idea innovation smart tip y tuong sang kien doi moi' },
    ],
  },
  {
    id: 'people',
    label: 'Con người',
    icons: [
      { id: 'person', name: 'Cá nhân', keywords: 'person individual user human profile ca nhan nguoi ban than' },
      { id: 'groups', name: 'Cộng đồng & Tập thể', keywords: 'community team crowd social cong dong tap the doi nhom' },
      { id: 'diversity_3', name: 'Đa dạng & Hợp tác', keywords: 'diversity inclusion teamwork culture da dang hop tac van hoa' },
      { id: 'family_restroom', name: 'Gia đình', keywords: 'family parents relatives generation gia dinh cha me the he' },
      { id: 'child_care', name: 'Trẻ em & Nuôi dạy', keywords: 'child kid baby parenting youth tre em nhi dong nuoi day' },
      { id: 'elderly', name: 'Người cao tuổi', keywords: 'elderly senior aging retire nguoi gia cao tuoi lao hoa' },
      { id: 'face', name: 'Ngoại hình & Chân dung', keywords: 'face appearance portrait look ngoai hinh khuon mat chan dung' },
      { id: 'psychology', name: 'Tâm lý & Tư duy', keywords: 'psychology mind brain think mental tam ly tu duy nao bo suy nghi' },
      { id: 'mood', name: 'Tâm trạng tích cực', keywords: 'happy mood emotion smile personality tam trang vui ve tinh cach' },
      { id: 'sentiment_very_dissatisfied', name: 'Cảm xúc tiêu cực', keywords: 'sad angry stress negative emotion buon gian cang thang ap luc' },
      { id: 'volunteer_activism', name: 'Thiện nguyện & Cộng đồng', keywords: 'charity volunteer help donate thien nguyen tu thien giup do' },
      { id: 'handshake', name: 'Đối tác & Đàm phán', keywords: 'deal partner contract negotiate hop tac dam phan doi tac' },
      { id: 'forum', name: 'Giao tiếp & Thảo luận', keywords: 'communication speak chat discuss language giao tiep thao luan tro chuyen' },
      { id: 'record_voice_over', name: 'Phát biểu & Thuyết trình', keywords: 'speaking presentation speech voice phat bieu thuyet trinh noi' },
      { id: 'campaign', name: 'Truyền thông & Quảng bá', keywords: 'marketing media ads promote pr truyen thong quang cao tiep thi' },
      { id: 'support_agent', name: 'Dịch vụ & Hỗ trợ', keywords: 'customer service support call center dich vu khach hang ho tro' },
      { id: 'badge', name: 'Nghề nghiệp & Nhân sự', keywords: 'hr staff employee career id nhan su nghe nghiep nhan vien' },
      { id: 'engineering', name: 'Kỹ sư & Chuyên gia', keywords: 'engineer worker expert profession ky su chuyen gia lao dong' },
    ],
  },
  {
    id: 'business',
    label: 'Kinh tế',
    icons: [
      { id: 'calculate', name: 'Kế toán & Tính toán', keywords: 'accounting calculator math budget audit ke toan tinh toan ngan sach kiem toan' },
      { id: 'payments', name: 'Tiền tệ & Thanh toán', keywords: 'money payment cash salary wage tien te thanh toan luong thuong' },
      { id: 'paid', name: 'Thu nhập & Lợi nhuận', keywords: 'income profit revenue dollar cost thu nhap loi nhuan doanh thu chi phi' },
      { id: 'credit_card', name: 'Thẻ & Tín dụng', keywords: 'credit card banking loan debt the tin dung vay no ngan hang' },
      { id: 'savings', name: 'Tiết kiệm & Quỹ', keywords: 'savings fund piggy bank wealth tiet kiem quy tai san' },
      { id: 'account_balance_wallet', name: 'Ví & Chi tiêu cá nhân', keywords: 'wallet expense personal finance vi tien chi tieu ca nhan' },
      { id: 'trending_up', name: 'Tăng trưởng & Đầu tư', keywords: 'growth invest stock market economy tang truong dau tu chung khoan thi truong' },
      { id: 'monitoring', name: 'Phân tích & Số liệu', keywords: 'analytics data statistics chart phan tich so lieu thong ke' },
      { id: 'pie_chart', name: 'Báo cáo & Thị phần', keywords: 'report share ratio percentage bao cao thi phan ty le' },
      { id: 'receipt_long', name: 'Hóa đơn & Chứng từ', keywords: 'invoice receipt bill tax accounting hoa don chung tu thue' },
      { id: 'storefront', name: 'Bán lẻ & Cửa hàng', keywords: 'shop store retail commerce market cua hang ban le thuong mai' },
      { id: 'shopping_cart', name: 'Thương mại & Mua hàng', keywords: 'ecommerce cart trade consumer thuong mai dien tu mua hang tieu dung' },
      { id: 'inventory_2', name: 'Kho bãi & Chuỗi cung ứng', keywords: 'inventory warehouse supply chain stock kho bai hang hoa cung ung' },
      { id: 'local_shipping', name: 'Vận chuyển & Logistics', keywords: 'shipping delivery logistics freight van chuyen giao hang xuat nhap khau' },
      { id: 'business_center', name: 'Kinh doanh & Doanh nghiệp', keywords: 'business enterprise management startup kinh doanh doanh nghiep quan tri' },
      { id: 'corporate_fare', name: 'Tập đoàn & Công ty', keywords: 'company corporate office headquarters cong ty tap doan tru so' },
      { id: 'gavel', name: 'Pháp luật & Tòa án', keywords: 'law legal court crime judge phap luat toa an toi pham' },
      { id: 'balance', name: 'Công lý & Quy định', keywords: 'justice policy regulation rights cong ly quy dinh chinh sach quyen' },
      { id: 'description', name: 'Hợp đồng & Tài liệu', keywords: 'document contract paper form hop dong tai lieu van ban' },
      { id: 'work_history', name: 'Kinh nghiệm & Sự nghiệp', keywords: 'career experience resume employment su nghiep kinh nghiem viec lam' },
    ],
  },
  {
    id: 'education',
    label: 'Học thuật',
    icons: [
      { id: 'auto_stories', name: 'Đọc hiểu & Tài liệu', keywords: 'reading study textbook passage doc hieu giao trinh bai doc' },
      { id: 'library_books', name: 'Thư viện & Học liệu', keywords: 'library academic research source thu vien hoc lieu kien thuc' },
      { id: 'edit_note', name: 'Viết luận & Ghi chép', keywords: 'writing essay note grammar viet luan ghi chep ngu phap' },
      { id: 'translate', name: 'Dịch thuật & Ngoại ngữ', keywords: 'translate bilingual vocabulary dictionary dich thuat ngoai ngu tu dien' },
      { id: 'language', name: 'Ngôn ngữ học', keywords: 'language linguistics international ngon ngu hoc quoc te' },
      { id: 'history_edu', name: 'Lịch sử & Văn hóa', keywords: 'history heritage tradition ancient lich su di san truyen thong' },
      { id: 'science', name: 'Khoa học & Thí nghiệm', keywords: 'science chemistry physics lab khoa hoc hoa hoc vat ly thi nghiem' },
      { id: 'biotech', name: 'Sinh học & Nghiên cứu', keywords: 'biology biotech dna lab research sinh hoc cong nghe sinh hoc' },
      { id: 'functions', name: 'Toán học', keywords: 'math mathematics formula logic toan hoc cong thuc logic' },
      { id: 'architecture', name: 'Kiến trúc & Hình học', keywords: 'architecture geometry design structure kien truc hinh hoc cau truc' },
      { id: 'hub', name: 'Mạng lưới & Hệ thống', keywords: 'network system connection relation mang luoi he thong ket noi' },
      { id: 'insights', name: 'Nghiên cứu & Khám phá', keywords: 'research discovery insight trend nghien cuu kham pha phan tich' },
      { id: 'quiz', name: 'Kiểm tra & Đề thi', keywords: 'exam test quiz question ielts toeic kiem tra de thi cau hoi' },
      { id: 'assignment', name: 'Bài tập & Dự án', keywords: 'assignment homework project task bai tap du an nhiem vu' },
      { id: 'workspace_premium', name: 'Chứng chỉ & Thành tích', keywords: 'certificate degree award quality chung chi bang cap thanh tich' },
      { id: 'military_tech', name: 'Giải thưởng & Danh hiệu', keywords: 'medal honor rank achievement giai thuong huy chuong danh hieu' },
    ],
  },
  {
    id: 'tech',
    label: 'Công nghệ',
    icons: [
      { id: 'code', name: 'Lập trình & Phần mềm', keywords: 'code programming software developer lap trinh phan mem ky thuat' },
      { id: 'terminal', name: 'Hệ thống & Dòng lệnh', keywords: 'terminal command system script he thong dong lenh' },
      { id: 'laptop_mac', name: 'Máy tính xách tay', keywords: 'laptop device digital work may tinh thiet bi so' },
      { id: 'smartphone', name: 'Điện thoại & Di động', keywords: 'phone mobile app gadget dien thoai di dong ung dung' },
      { id: 'memory', name: 'Vi mạch & Phần cứng', keywords: 'chip hardware cpu electronics phan cung vi mach dien tu' },
      { id: 'dns', name: 'Máy chủ & Dữ liệu', keywords: 'server database storage backend may chu co so du lieu' },
      { id: 'cloud', name: 'Điện toán đám mây', keywords: 'cloud internet online sync dam may truc tuyen' },
      { id: 'wifi', name: 'Internet & Kết nối', keywords: 'wifi internet network signal mang ket noi' },
      { id: 'smart_toy', name: 'Trí tuệ nhân tạo & Robot', keywords: 'ai robot automation machine learning tri tue nhan tao tu dong' },
      { id: 'precision_manufacturing', name: 'Sản xuất & Công nghiệp', keywords: 'factory industry manufacturing robotics san xuat cong nghiep nha may' },
      { id: 'build', name: 'Công cụ & Sửa chữa', keywords: 'tool repair maintenance fix cong cu sua chua bao tri' },
      { id: 'settings', name: 'Cài đặt & Cơ khí', keywords: 'settings mechanics operation process cai dat co khi van hanh' },
      { id: 'security', name: 'An ninh mạng', keywords: 'cybersecurity defense protection shield an ninh mang bao ve' },
      { id: 'verified_user', name: 'Bảo mật & An toàn', keywords: 'safety trust privacy verified bao mat an toan tin cay' },
      { id: 'lock', name: 'Quyền riêng tư', keywords: 'lock privacy password secret quyen rieng tu khoa bao mat' },
      { id: 'battery_charging_full', name: 'Năng lượng & Pin', keywords: 'energy power electricity battery nang luong dien pin' },
      { id: 'satellite_alt', name: 'Viễn thông & Vệ tinh', keywords: 'satellite telecom broadcast space vien thong ve tinh vu tru' },
      { id: 'rocket_launch', name: 'Khởi nghiệp & Vũ trụ', keywords: 'startup space rocket launch future khoi nghiep vu tru ten lua tuong lai' },
    ],
  },
  {
    id: 'travel',
    label: 'Du lịch',
    icons: [
      { id: 'directions_bus', name: 'Xe buýt & Công cộng', keywords: 'bus public transport coach xe buyt phuong tien cong cong' },
      { id: 'train', name: 'Tàu hỏa & Đường sắt', keywords: 'train railway station express tau hoa duong sat' },
      { id: 'subway', name: 'Tàu điện ngầm', keywords: 'subway metro urban transit tau dien ngam do thi' },
      { id: 'directions_bike', name: 'Xe đạp', keywords: 'bike bicycle cycling green xe dap dap xe' },
      { id: 'two_wheeler', name: 'Xe máy', keywords: 'motorbike scooter motorcycle xe may mo to' },
      { id: 'local_taxi', name: 'Taxi & Đặt xe', keywords: 'taxi cab ride carpool dat xe' },
      { id: 'directions_boat', name: 'Tàu thủy & Hàng hải', keywords: 'ship boat ferry cruise maritime tau thuy hang hai' },
      { id: 'sailing', name: 'Thuyền buồm & Biển', keywords: 'sail yacht ocean voyage thuyen buom bien khoi' },
      { id: 'luggage', name: 'Hành lý & Chuyến đi', keywords: 'luggage suitcase tourist journey hanh ly du khach chuyen di' },
      { id: 'hotel', name: 'Khách sạn & Lưu trú', keywords: 'hotel resort stay accommodation khach san luu tru nghi duong' },
      { id: 'beach_access', name: 'Bãi biển & Nghỉ dưỡng', keywords: 'beach holiday summer vacation bai bien ky nghi mua he' },
      { id: 'terrain', name: 'Núi non & Địa hình', keywords: 'mountain geography peak terrain nui dia hinh dia ly' },
      { id: 'landscape', name: 'Phong cảnh & Thiên nhiên', keywords: 'scenery view countryside landscape phong canh vung que' },
      { id: 'map', name: 'Bản đồ & Địa lý', keywords: 'map geography region route ban do dia ly khu vuc' },
      { id: 'explore', name: 'Khám phá & Định hướng', keywords: 'explore compass adventure discover kham pha phieu luu la ban' },
      { id: 'location_on', name: 'Địa điểm & Điểm đến', keywords: 'location place destination city dia diem diem den thanh pho' },
      { id: 'signpost', name: 'Chỉ đường & Hành trình', keywords: 'direction signpost way path chi duong hanh trinh loi di' },
      { id: 'commute', name: 'Đi lại hằng ngày', keywords: 'commute traffic daily travel di lai giao thong hang ngay' },
    ],
  },
  {
    id: 'food',
    label: 'Ẩm thực',
    icons: [
      { id: 'coffee', name: 'Cà phê', keywords: 'coffee espresso morning cup ca phe buoi sang' },
      { id: 'local_cafe', name: 'Quán cà phê & Trà', keywords: 'cafe tea beverage drink tra quan ca phe do uong' },
      { id: 'local_bar', name: 'Đồ uống & Tiệc', keywords: 'drink bar cocktail party wine do uong tiec ruou' },
      { id: 'lunch_dining', name: 'Bữa ăn & Món chính', keywords: 'meal lunch dinner burger dish bua an mon chinh' },
      { id: 'bakery_dining', name: 'Bánh mì & Tiệm bánh', keywords: 'bakery bread pastry croissant banh mi tiem banh' },
      { id: 'cake', name: 'Bánh ngọt & Sinh nhật', keywords: 'cake dessert birthday sweet banh ngot sinh nhat trang mieng' },
      { id: 'icecream', name: 'Tráng miệng & Kem', keywords: 'ice cream snack sweet summer kem do an vat' },
      { id: 'local_pizza', name: 'Đồ ăn nhanh', keywords: 'pizza fast food takeaway do an nhanh' },
      { id: 'ramen_dining', name: 'Món nước & Ẩm thực Á', keywords: 'noodle ramen soup asian food mi pho bun mon nuoc' },
      { id: 'kitchen', name: 'Nấu ăn & Nhà bếp', keywords: 'cook kitchen recipe ingredient nau an nha bep nguyen lieu' },
      { id: 'local_grocery_store', name: 'Thực phẩm & Siêu thị', keywords: 'grocery supermarket fresh market thuc pham sieu thi cho' },
      { id: 'shopping_bag', name: 'Mua sắm', keywords: 'shopping bag boutique buy mua sam gio hang' },
      { id: 'sell', name: 'Giá cả & Khuyến mãi', keywords: 'price sale discount tag deal gia ca giam gia khuyen mai' },
      { id: 'redeem', name: 'Quà tặng & Ưu đãi', keywords: 'gift present voucher reward qua tang uu dai' },
      { id: 'diamond', name: 'Trang sức & Cao cấp', keywords: 'luxury diamond jewelry premium trang suc cao cap kim cuong' },
      { id: 'watch', name: 'Phụ kiện & Đồng hồ', keywords: 'watch accessory style wear phu kien dong ho' },
      { id: 'dry_cleaning', name: 'Quần áo & May mặc', keywords: 'clothing apparel laundry garment quan ao may mac giat ui' },
      { id: 'face_retouching_natural', name: 'Làm đẹp & Mỹ phẩm', keywords: 'beauty cosmetic skincare makeup lam dep my pham cham soc da' },
    ],
  },
  {
    id: 'health',
    label: 'Sức khỏe',
    icons: [
      { id: 'medical_services', name: 'Y tế & Chăm sóc', keywords: 'medical doctor health clinic y te bac si cham soc suc khoe' },
      { id: 'local_hospital', name: 'Bệnh viện & Cấp cứu', keywords: 'hospital emergency surgery treatment benh vien cap cuu dieu tri' },
      { id: 'medication', name: 'Thuốc & Dược phẩm', keywords: 'medicine pill pharmacy drug thuoc duoc pham vien thuoc' },
      { id: 'vaccines', name: 'Tiêm chủng & Phòng bệnh', keywords: 'vaccine immunity disease prevention tiem chung phong benh mien dich' },
      { id: 'monitor_heart', name: 'Tim mạch & Chỉ số', keywords: 'heart pulse fitness health check tim mach nhip tim suc khoe' },
      { id: 'healing', name: 'Phục hồi & Chữa lành', keywords: 'heal recover therapy care phuc hoi chua lanh tri lieu' },
      { id: 'self_improvement', name: 'Thiền & Tinh thần', keywords: 'yoga meditation mindfulness mental health thien tinh than can bang' },
      { id: 'spa', name: 'Thư giãn & Chăm sóc', keywords: 'spa relax wellness lifestyle thu gian cham soc ban than' },
      { id: 'fitness_center', name: 'Thể hình & Tập luyện', keywords: 'gym workout exercise muscle the hinh tap luyen the thao' },
      { id: 'directions_run', name: 'Chạy bộ & Điền kinh', keywords: 'run marathon athletics jogging chay bo dien kinh' },
      { id: 'sports_soccer', name: 'Bóng đá', keywords: 'football soccer match sport bong da tran dau' },
      { id: 'sports_basketball', name: 'Bóng rổ', keywords: 'basketball sport court team bong ro' },
      { id: 'sports_tennis', name: 'Quần vợt & Cầu lông', keywords: 'tennis racket badminton sport quan vot cau long' },
      { id: 'pool', name: 'Bơi lội', keywords: 'swim swimming pool water sport boi loi ho boi' },
      { id: 'hiking', name: 'Leo núi & Dã ngoại', keywords: 'hiking trekking outdoor camping leo nui da ngoai ngoai troi' },
      { id: 'sports_esports', name: 'Trò chơi & Giải trí số', keywords: 'game gaming esports controller tro choi dien tu giai tri' },
      { id: 'emoji_events', name: 'Thành tựu & Thi đấu', keywords: 'trophy award win champion competition thanh tuu chien thang thi dau' },
      { id: 'scoreboard', name: 'Tỷ số & Cuộc thi', keywords: 'score contest tournament match ty so cuoc thi' },
    ],
  },
  {
    id: 'nature',
    label: 'Thiên nhiên',
    icons: [
      { id: 'forest', name: 'Rừng & Hệ sinh thái', keywords: 'forest jungle ecosystem wildlife rung he sinh thai' },
      { id: 'park', name: 'Công viên & Cây xanh', keywords: 'park tree green urban nature cong vien cay xanh' },
      { id: 'yard', name: 'Vườn tược & Nông nghiệp', keywords: 'garden agriculture farm plant vuon nong nghiep trong trot' },
      { id: 'local_florist', name: 'Hoa & Thực vật', keywords: 'flower flora botany plant hoa thuc vat' },
      { id: 'pets', name: 'Động vật & Thú cưng', keywords: 'animal pet dog cat fauna dong vat thu cung' },
      { id: 'cruelty_free', name: 'Động vật hoang dã', keywords: 'wildlife species conservation rabbit dong vat hoang da bao ton' },
      { id: 'water_drop', name: 'Nước & Tài nguyên', keywords: 'water resource clean river nuoc tai nguyen moi truong' },
      { id: 'waves', name: 'Đại dương & Sóng biển', keywords: 'ocean sea marine wave dai duong bien song' },
      { id: 'wb_sunny', name: 'Nắng & Thời tiết', keywords: 'weather sun summer climate thoi tiet nang khi hau' },
      { id: 'thunderstorm', name: 'Mưa bão & Khí hậu', keywords: 'storm rain disaster weather mua bao thien tai khi hau' },
      { id: 'ac_unit', name: 'Mùa đông & Băng tuyết', keywords: 'winter cold snow freeze mua dong lanh tuyet bang' },
      { id: 'air', name: 'Không khí & Gió', keywords: 'air wind atmosphere pollution khong khi gio o nhiem' },
      { id: 'recycling', name: 'Tái chế & Bền vững', keywords: 'recycle waste sustainability green tai che rac thai ben vung' },
      { id: 'solar_power', name: 'Năng lượng tái tạo', keywords: 'solar renewable clean energy nang luong mat troi tai tao' },
      { id: 'apartment', name: 'Đô thị & Bất động sản', keywords: 'city building real estate urban do thi bat dong san toa nha' },
      { id: 'cottage', name: 'Nông thôn & Nhà ở', keywords: 'village rural house suburban nong thon lang que nha o' },
      { id: 'chair', name: 'Nội thất', keywords: 'furniture interior room decor noi that trang tri phong' },
      { id: 'bed', name: 'Phòng ngủ & Nghỉ ngơi', keywords: 'sleep rest bedroom daily routine ngu nghi ngoi phong ngu' },
    ],
  },
  {
    id: 'art',
    label: 'Nghệ thuật',
    icons: [
      { id: 'palette', name: 'Nghệ thuật & Hội họa', keywords: 'art painting color gallery nghe thuat hoi hoa my thuat' },
      { id: 'brush', name: 'Thiết kế & Sáng tạo', keywords: 'design creative craft style thiet ke sang tao thu cong' },
      { id: 'draw', name: 'Vẽ & Minh họa', keywords: 'draw sketch illustration pen ve minh hoa phac thao' },
      { id: 'music_note', name: 'Âm nhạc', keywords: 'music song melody rhythm am nhac bai hat giai dieu' },
      { id: 'headphones', name: 'Nghe nhạc & Audio', keywords: 'audio listening sound music nghe nhac am thanh' },
      { id: 'piano', name: 'Nhạc cụ', keywords: 'instrument piano concert classical nhac cu bieu dien' },
      { id: 'mic', name: 'Thu âm & Ca hát', keywords: 'sing microphone stage voice ca hat thu am san khau' },
      { id: 'podcasts', name: 'Podcast & Phát thanh', keywords: 'podcast radio broadcast talk phat thanh noi chuyen' },
      { id: 'movie', name: 'Điện ảnh & Phim', keywords: 'movie film cinema entertainment dien anh phim giai tri' },
      { id: 'theaters', name: 'Sân khấu & Kịch nghệ', keywords: 'theater drama performance show san khau kich bieu dien' },
      { id: 'photo_camera', name: 'Nhiếp ảnh', keywords: 'photo camera photography image nhiep anh chup anh may anh' },
      { id: 'videocam', name: 'Quay phim & Video', keywords: 'video vlog media record quay phim truyen hinh' },
      { id: 'museum', name: 'Bảo tàng & Di sản', keywords: 'museum exhibition history monument bao tang trien lam di san' },
      { id: 'newspaper', name: 'Báo chí & Tin tức', keywords: 'news journalism press article bao chi tin tuc bai bao' },
      { id: 'celebration', name: 'Lễ hội & Sự kiện', keywords: 'festival event holiday party le hoi su kien ngay le' },
      { id: 'star', name: 'Nổi bật & Quan trọng', keywords: 'star important core essential noi bat quan trong cot loi' },
      { id: 'bookmark', name: 'Đánh dấu & Lưu trữ', keywords: 'bookmark save collection favorite danh dau luu tru bo suu tap' },
      { id: 'flag', name: 'Mục tiêu & Cột mốc', keywords: 'goal milestone target priority muc tieu cot moc uu tien' },
      { id: 'schedule', name: 'Thời gian & Lịch trình', keywords: 'time clock deadline routine thoi gian lich trinh thoi quen' },
      { id: 'calendar_month', name: 'Kế hoạch & Lịch biểu', keywords: 'calendar plan schedule date ke hoach lich bieu ngay thang' },
    ],
  },
];

export const ALL_TOPIC_ICONS = TOPIC_ICON_GROUPS.flatMap((group) =>
  group.icons.map((icon) => ({ ...icon, groupId: group.id, groupLabel: group.label }))
);

const normalizeVietnamese = (str) =>
  (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();

export function searchTopicIcons(query) {
  const q = normalizeVietnamese(query);
  if (!q) return ALL_TOPIC_ICONS;
  return ALL_TOPIC_ICONS.filter((item) => {
    const haystack = normalizeVietnamese(`${item.id} ${item.name} ${item.keywords}`);
    return haystack.includes(q);
  });
}

export function normalizeMaterialSymbolSlug(query) {
  const slug = (query || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (/^[a-z0-9_]{2,64}$/.test(slug)) {
    return slug;
  }
  return null;
}

const ligatureSupportCache = new Map();

/**
 * Kiểm tra thực tế bằng phép đo chiều rộng ligature xem slug có phải là icon thật
 * trong font Material Symbols Outlined đang tải trên trình duyệt hay không.
 * - Icon thật (vd: "anchor", "castle") sẽ gộp thành 1 glyph vuông ~24px.
 * - Chuỗi không tồn tại (vd: "con", "abc") sẽ render thành chữ thường rộng hơn nhiều và không khác chế độ tắt ligature.
 */
export function isValidMaterialSymbolLigature(slug) {
  if (!slug || typeof document === 'undefined') return false;
  if (ligatureSupportCache.has(slug)) {
    return ligatureSupportCache.get(slug);
  }

  try {
    const container = document.createElement('div');
    container.style.cssText =
      'position:fixed;top:-9999px;left:-9999px;visibility:hidden;pointer-events:none;white-space:nowrap;line-height:1;';

    const baseStyle =
      "display:inline-block;font-family:'Material Symbols Outlined';font-size:24px;font-weight:400;font-style:normal;letter-spacing:normal;text-transform:none;";

    const ligaSpan = document.createElement('span');
    ligaSpan.style.cssText = `${baseStyle}font-variant-ligatures:normal;font-feature-settings:'liga' 1;`;
    ligaSpan.textContent = slug;

    const rawSpan = document.createElement('span');
    rawSpan.style.cssText = `${baseStyle}font-variant-ligatures:none;font-feature-settings:'liga' 0;`;
    rawSpan.textContent = slug;

    container.appendChild(ligaSpan);
    container.appendChild(rawSpan);
    document.body.appendChild(container);

    const ligaWidth = ligaSpan.getBoundingClientRect().width;
    const rawWidth = rawSpan.getBoundingClientRect().width;

    document.body.removeChild(container);

    const isValid = ligaWidth > 0 && ligaWidth <= 30 && rawWidth - ligaWidth >= 6;
    ligatureSupportCache.set(slug, isValid);
    return isValid;
  } catch {
    return false;
  }
}

export function getTopicIcon(category) {
  const raw = typeof category === 'string' ? category : category?.icon;
  if (typeof raw === 'string' && /^[a-z0-9_]{1,64}$/.test(raw.trim())) {
    return raw.trim();
  }
  return DEFAULT_TOPIC_ICON;
}
