# Đặc tả chức năng: Câu hỏi Reading cho bài đọc (IELTS & TOEIC)

Ngày lập: 05/12/2026
Phạm vi: trang danh sách bài đọc (`ReadingListView.jsx`, khu "Tài liệu liên quan") và các API `note-lists` phía server.
Tài liệu này là quy định để triển khai. Các quyết định đã được chủ dự án chốt ngày 05–06/12/2026 (xem mục 13). Muốn đổi quyết định thì sửa tài liệu trước rồi mới sửa code.

Cập nhật 06/12/2026: thêm chức năng **chia sẻ bài đọc bằng mã** (mục 14).

### Trạng thái triển khai (06/12/2026)

| Phần | Trạng thái | Ghi chú |
|---|---|---|
| Server: dữ liệu, API câu hỏi, sửa `updateNoteList` (mục 5, 6) | Đã code | Chưa chạy `./mvnw test` trên máy chủ dự án |
| Server: dán nhanh `ReadingQuestionParser` (mục 8) | Đã code | Test bằng mẫu tự soạn; chờ mẫu đề thật |
| Server: chia sẻ bằng mã (mục 14) | Đã code | Dọn mã khi xóa bài / xóa danh sách |
| Server: JUnit | Đã viết | `ReadingQuestionValidatorTest`, `ReadingQuestionParserTest`, `ShareCodeGeneratorTest`, `NoteListQuestionPreservationTest`, `ReadingShareServiceImplStaticTest` |
| Client: chấm điểm, mã chia sẻ, mô hình câu hỏi | Đã code + test | `npm test` (Node test runner): 18/18 đạt |
| Client: cột câu hỏi, chế độ Luyện tập, chế độ soạn, dán nhanh (mục 7.1–7.3) | Đã code | `components/questions/`; 4 dạng con gộp trong `QuestionGroupView.jsx` thay vì 4 file riêng |
| Client: `ShareCodeModal`, `RedeemShareCodeModal`, lối vào ở List Vocabulary và Sidebar | Đã code | |
| Kiểm thử thủ công trên trình duyệt (mục 10) | Chưa làm | Cần chạy server bản mới + đăng nhập |
| Giao diện cột câu hỏi theo bản thiết kế đã chốt (canvas "Lexicon - Thiết kế lại cột câu hỏi Reading") | Đã code | Thanh tiến độ, ô số câu để chuyển nhanh, thẻ câu hỏi, chân cột ghim điểm; nút Thi thử hiện nhưng khóa |
| Thi thử có đồng hồ, cuộn tới câu bằng chứng (giai đoạn 3) | Chưa làm | Bản này đã hiện giải thích và trích dẫn sau khi kiểm tra |

---

## 1. Mục tiêu

- Mỗi bài đọc (mỗi tab trong "Tài liệu liên quan") có thể kèm một bộ câu hỏi đọc hiểu.
- Người học đọc bài bên trái và làm câu hỏi bên phải, không phải chuyển qua sách/PDF khác.
- Hỗ trợ cả định dạng TOEIC Part 7 và IELTS Reading qua 4 dạng câu hỏi:
  1. Trắc nghiệm (Multiple choice)
  2. Điền từ (Gap fill / Completion)
  3. Ghép đáp án (Matching)
  4. True / False / Not Given (và biến thể Yes / No / Not Given)

- Chủ bài đọc tạo **mã chia sẻ**; người khác nhập mã để nhận một bản sao độc lập của bài đọc (kèm bộ câu hỏi) vào tài khoản của họ (mục 14).

Không thuộc phạm vi bản này: quy đổi điểm IELTS band / TOEIC scaled score, câu hỏi dạng nghe, câu hỏi có hình ảnh, chia sẻ cả danh sách/thư mục, chế độ lớp học (giáo viên xem điểm học viên).

---

## 2. Thuật ngữ

| Thuật ngữ | Nghĩa |
|---|---|
| Bài đọc (passage) | Một tab trong "Tài liệu liên quan" — entity `ReadingPassage` đang có |
| Nhóm câu hỏi (question group) | Một khối câu cùng dạng, cùng hướng dẫn. Ví dụ "Questions 1–5, TRUE/FALSE/NOT GIVEN" |
| Câu hỏi (question) | Một câu được đánh số, chấm điểm độc lập |
| Lựa chọn dùng chung (shared option) | Danh sách heading i–viii hoặc A–G dùng cho cả nhóm Matching |
| Chế độ soạn | Người dùng thêm/sửa câu hỏi, thấy đáp án |
| Chế độ làm bài | Người dùng trả lời, đáp án bị ẩn tới khi kiểm tra/nộp |
| Mã chia sẻ (share code) | Chuỗi ngẫu nhiên dạng `LXR-7K3M-9QPD-2HXA` gắn với một bài đọc, dùng để người khác nhận bản sao |
| Chủ bài | Người tạo mã chia sẻ |
| Người nhận | Người nhập mã để lấy bản sao về tài khoản của mình |

---

## 3. Quy tắc nghiệp vụ

### 3.1. Quan hệ dữ liệu

```
NoteList (danh sách)
 └─ passages[]  (bài đọc = tab)
     └─ questionGroups[]  (nhóm câu hỏi, có thứ tự)
         ├─ sharedOptions[]  (chỉ dạng Matching)
         └─ questions[]  (câu hỏi, có thứ tự)
```

- **Một tab = một bộ câu hỏi.** Đề nhiều văn bản (TOEIC double/triple passages) thì dán tất cả văn bản vào cùng một tab.
- Một bài đọc có 0 hoặc nhiều nhóm. Bài đọc không có nhóm nào thì giao diện giữ nguyên như hiện tại (bài đọc chiếm toàn bộ bề ngang).
- Dạng câu hỏi được chọn **cho cả nhóm**, không chọn riêng từng câu.

### 3.2. Đánh số câu

- Mỗi bài đọc có `questionStartNumber` (mặc định 1). Số câu chạy liên tục qua các nhóm theo thứ tự.
- Ví dụ IELTS Passage 2: đặt số bắt đầu 14 → nhóm 1 có câu 14–18, nhóm 2 có câu 19–26.
- Số câu **không lưu cứng** vào từng câu; luôn tính lại khi hiển thị từ `questionStartNumber` + thứ tự. Câu trắc nghiệm chọn N đáp án chiếm N số (xem 4.1).
- Tiêu đề nhóm tự sinh: "Questions 14–18" (có thể ghi đè bằng `title`).

### 3.3. Giới hạn (server kiểm tra, client nhắc trước)

| Mục | Giới hạn |
|---|---|
| Nhóm / bài đọc | 20 |
| Câu / nhóm | 40 |
| Lựa chọn dùng chung / nhóm | 26 |
| Đáp án trắc nghiệm / câu | 2–10 |
| Đáp án chấp nhận (điền từ) / chỗ trống | 10 |
| Đề bài câu hỏi | 1.000 ký tự |
| Hướng dẫn nhóm | 1.000 ký tự |
| Nội dung đoạn văn có chỗ trống | 5.000 ký tự |
| Giải thích | 2.000 ký tự |
| Trích dẫn bằng chứng | 500 ký tự |

### 3.4. Chế độ và hiển thị đáp án

- Mặc định mở trang ở **chế độ làm bài**: không hiện đáp án đúng, giải thích, bằng chứng.
- Hai cách chấm, người dùng chọn ở đầu cột câu hỏi:
  - **Luyện tập**: mỗi câu có nút "Kiểm tra"; chấm ngay câu đó.
  - **Thi thử**: trả lời hết rồi bấm "Nộp bài"; chấm cả bộ, có đồng hồ đếm thời gian đã làm (không giới hạn giờ ở bản đầu).
- Sau khi chấm: hiện đúng/sai, đáp án đúng, giải thích; bấm vào câu thì bài đọc bên trái cuộn tới và tô câu bằng chứng (mục 7.4).
- Nút "Làm lại" xóa câu trả lời trên màn hình.
- Chuyển sang chế độ soạn bằng nút sửa riêng của khu câu hỏi (không dùng chung nút sửa bài đọc).

### 3.5. Lịch sử làm bài

- **Bản đầu: không lưu lịch sử lên server.** Câu trả lời đang làm dở lưu tạm ở `sessionStorage` theo khóa `reading_answers_<passageId>` để tải lại trang không mất bài; đăng xuất thì xóa.
- Bản 3 (mục 11) mới thêm collection `reading_attempts` để lưu điểm, thời gian, số lần làm.
- Quy tắc khi đã có lịch sử (áp dụng từ bản 3): sửa đáp án đúng **không** chấm lại các lần làm cũ; lần làm lưu kèm bản sao đáp án tại thời điểm nộp.

---

## 4. Bốn dạng câu hỏi

### 4.1. Trắc nghiệm — `MULTIPLE_CHOICE`

| Thuộc tính | Mức | Mô tả |
|---|---|---|
| `choiceCount` | nhóm | Số đáp án cần chọn. Mặc định 1. IELTS "Choose TWO letters" = 2 |
| `question.prompt` | câu | Đề bài |
| `question.options[]` | câu | `{ key: "A", text: "..." }`, 2–10 đáp án, key là A, B, C… liên tiếp |
| `question.correctKeys[]` | câu | Đúng `choiceCount` phần tử, mỗi phần tử phải là key có trong `options` |

- Giao diện làm bài: mỗi đáp án là một ô bấm được (cả ô, không chỉ chấm tròn). `choiceCount = 1` dùng kiểu radio, `> 1` dùng kiểu checkbox và chặn chọn quá số lượng.
- Chấm: mỗi key đúng được chọn = 1 điểm. Câu `choiceCount = 2` chiếm 2 số câu (ví dụ 11–12), tối đa 2 điểm — giống cách đếm của IELTS.
- TOEIC Part 7: `choiceCount = 1`, 4 đáp án A–D.

### 4.2. Điền từ — `GAP_FILL`

Hai kiểu trình bày trong cùng dạng, chọn ở cấp nhóm bằng `layout`:

- `SENTENCES` — mỗi câu là một câu riêng có một chỗ trống (sentence completion, short answer):
  `question.prompt = "The school was founded by [[blank]]."`
- `SUMMARY` — một đoạn văn chung có nhiều chỗ trống (summary / note / table completion):
  `group.content = "The project began in [[1]] and was funded by [[2]] ..."`
  Mỗi `[[n]]` ứng với câu thứ n (tính từ 1) trong `questions[]` của nhóm.

| Thuộc tính | Mức | Mô tả |
|---|---|---|
| `layout` | nhóm | `SENTENCES` hoặc `SUMMARY` |
| `wordLimit` | nhóm | Số từ tối đa, `null` = không giới hạn. Ví dụ "NO MORE THAN TWO WORDS" = 2 |
| `allowNumber` | nhóm | `true` khi đề ghi "AND/OR A NUMBER"; số không tính vào `wordLimit` |
| `content` | nhóm | Chỉ dùng với `SUMMARY` |
| `question.acceptedAnswers[]` | câu | 1–10 cách viết được chấp nhận, ví dụ `["10%", "ten percent"]` |

- Giao diện làm bài: chỗ trống hiện thành ô nhập ngay trong câu / đoạn văn; ô hiện số câu. Gõ vượt `wordLimit` thì viền ô chuyển màu cảnh báo và hiện "Tối đa 2 từ" (không chặn gõ).
- Chuẩn hóa trước khi so sánh (cả đáp án người làm và đáp án chấp nhận):
  1. cắt khoảng trắng đầu/cuối, gộp nhiều khoảng trắng thành một;
  2. chuyển chữ thường;
  3. bỏ dấu chấm, dấu phẩy ở cuối;
  4. chuẩn hóa dấu nháy cong `’` thành `'`.
- Đúng khi chuỗi đã chuẩn hóa trùng với **một** đáp án chấp nhận. Không chấm gần đúng (sai chính tả = sai), vì IELTS cũng chấm như vậy.

### 4.3. Ghép đáp án — `MATCHING`

Dùng cho: matching headings, matching information (paragraph A–G), matching features, matching sentence endings, summary completion chọn từ hộp từ.

| Thuộc tính | Mức | Mô tả |
|---|---|---|
| `keyStyle` | nhóm | `ROMAN` (i, ii, iii… — dùng cho headings) hoặc `LETTER` (A, B, C…) |
| `sharedOptions[]` | nhóm | `{ key: "iii", text: "The benefits of ..." }`, 2–26 phần tử, key sinh tự động theo `keyStyle` |
| `allowReuse` | nhóm | `true` khi đề ghi "You may use any letter more than once" |
| `optionsTitle` | nhóm | Ví dụ "List of Headings", "List of People" |
| `question.prompt` | câu | Ví dụ "Paragraph B", "The first person to ..." |
| `question.correctKey` | câu | Một key có trong `sharedOptions` |

- Giao diện làm bài: danh sách lựa chọn hiện một lần ở đầu nhóm; mỗi câu chọn bằng danh sách thả xuống (desktop) hoặc bảng chọn (điện thoại). **Không gõ ký tự** để tránh gõ sai.
- `allowReuse = false`: lựa chọn đã dùng ở câu khác hiển thị mờ kèm số câu đang dùng, vẫn chọn được (chọn lại sẽ gỡ khỏi câu cũ).
- Chấm: đúng khi key chọn trùng `correctKey`.

#### 4.3.1. Ghép tiêu đề (Matching Headings) — cập nhật 06/12/2026

- **Nhãn đoạn trong bài đọc**: `ReadingPassage.paragraphLabels` (lưu cùng bộ câu hỏi qua `PUT .../questions`). Bật thì mỗi đoạn có chữ (`<p>` không rỗng) hiện nhãn A, B, C… ở lề trái, chỉ là lớp hiển thị (CSS counter), không ghi vào nội dung. `updateNoteList` giữ nguyên giá trị này như bộ câu hỏi.
- **Mẫu "Ghép tiêu đề"** trong danh sách thêm nhóm: dạng `MATCHING`, ký hiệu La Mã, `optionsTitle = "List of Headings"`, hướng dẫn chuẩn, mỗi đoạn của bài đọc một câu "Paragraph A…", số tiêu đề = số đoạn + 2; tự bật nhãn đoạn. Nhóm ghép bất kỳ có nút "Tạo câu Paragraph A–X theo số đoạn".
- **Câu ví dụ** (`ReadingQuestion.example = true`, chỉ với `MATCHING`): hiện sẵn đáp án, không đánh số, không làm, không chấm, không tính vào số câu khi xem trước mã chia sẻ. Bắt buộc có đáp án kể cả khi soạn dở. Khi không cho dùng lại, tiêu đề của câu ví dụ bị khóa ở các câu khác. Nhóm phải có ít nhất 1 câu không phải ví dụ.
- **Nhắc thiếu lựa chọn**: không cho dùng lại mà số lựa chọn < số câu (kể cả câu ví dụ) → nhắc màu vàng, không chặn lưu.
- **Làm bài**: thay ô chọn thả xuống bằng danh sách mở ngay trong thẻ câu, hiện đủ nội dung tiêu đề; lựa chọn đã dùng hiện mờ kèm câu đang dùng (cả trong "List of Headings"); chọn lựa chọn đang dùng ở câu khác thì gỡ khỏi câu đó và báo "Đã gỡ iv khỏi câu 15".
- **Dán nhanh**: nhận La Mã viết hoa (`I.`, `II.`, `IV.` — có ít nhất một số La Mã nhiều ký tự thì cả danh sách là La Mã), danh sách không đánh số ngay dưới dòng "List of …" (mỗi dòng một lựa chọn; tiêu đề có chữ "heading" thì ký hiệu La Mã), dòng `Example: Paragraph A   iii` thành câu ví dụ (đọc được đáp án thì giữ, không thì thành câu thường).
- Chưa làm (giai đoạn sau): chọn tiêu đề ngay tại nhãn đoạn trong bài đọc / kéo thả tiêu đề vào đoạn.

### 4.4. True / False / Not Given — `TRUE_FALSE_NOT_GIVEN`

| Thuộc tính | Mức | Mô tả |
|---|---|---|
| `variant` | nhóm | `TFNG` (TRUE / FALSE / NOT GIVEN) hoặc `YNNG` (YES / NO / NOT GIVEN) |
| `question.prompt` | câu | Câu nhận định |
| `question.correctValue` | câu | `TRUE`, `FALSE` hoặc `NOT_GIVEN` (YES lưu là `TRUE`, NO lưu là `FALSE`) |

- Giao diện làm bài: 3 nút bấm trên một hàng; chữ hiển thị theo `variant`.
- Chấm: đúng khi giá trị trùng `correctValue`.

### 4.5. Thuộc tính chung của mọi câu

| Thuộc tính | Bắt buộc | Mô tả |
|---|---|---|
| `id` | có | ObjectId dạng chuỗi, sinh ở server nếu thiếu |
| `explanation` | không | Giải thích, hiện sau khi chấm |
| `evidenceQuote` | không | Đoạn chữ trích nguyên văn từ bài đọc làm bằng chứng (mục 7.4) |

---

## 5. Dữ liệu (MongoDB, nhúng trong `note_lists.passages[]`)

### 5.1. Lý do nhúng

Câu hỏi luôn được đọc cùng bài đọc và thuộc một người dùng; tổng dung lượng một bộ (vài chục câu) nhỏ hơn rất nhiều so với giới hạn 16 MB của một document. Vì vậy nhúng vào `ReadingPassage` thay vì tạo collection riêng.

### 5.2. Entity (Java)

`ReadingPassage` thêm 2 trường:

```java
@Builder.Default
private Integer questionStartNumber = 1;

@Builder.Default
private List<QuestionGroup> questionGroups = new ArrayList<>();
```

Class mới trong `entity/`:

```java
// entity/QuestionGroup.java
public class QuestionGroup {
    private String id;                       // ObjectId hex
    private QuestionType type;               // MULTIPLE_CHOICE | GAP_FILL | MATCHING | TRUE_FALSE_NOT_GIVEN
    private String title;                    // null = tự sinh "Questions x–y"
    private String instruction;              // hướng dẫn của đề
    // MULTIPLE_CHOICE
    private Integer choiceCount;             // mặc định 1
    // GAP_FILL
    private GapFillLayout layout;            // SENTENCES | SUMMARY
    private Integer wordLimit;               // null = không giới hạn
    private Boolean allowNumber;
    private String content;                  // đoạn văn có [[n]] (layout SUMMARY)
    // MATCHING
    private MatchingKeyStyle keyStyle;       // ROMAN | LETTER
    private String optionsTitle;
    private List<ChoiceOption> sharedOptions;
    private Boolean allowReuse;
    // TRUE_FALSE_NOT_GIVEN
    private TfngVariant variant;             // TFNG | YNNG
    private List<ReadingQuestion> questions;
}

// entity/ReadingQuestion.java
public class ReadingQuestion {
    private String id;
    private String prompt;
    private List<ChoiceOption> options;      // MULTIPLE_CHOICE
    private List<String> correctKeys;        // MULTIPLE_CHOICE
    private List<String> acceptedAnswers;    // GAP_FILL
    private String correctKey;               // MATCHING
    private String correctValue;             // TRUE_FALSE_NOT_GIVEN: TRUE | FALSE | NOT_GIVEN
    private String explanation;
    private String evidenceQuote;
}

// entity/ChoiceOption.java
public class ChoiceOption {
    private String key;                      // "A" | "iii"
    private String text;
}
```

Enum mới trong `entity/enums/`: `QuestionType`, `GapFillLayout`, `MatchingKeyStyle`, `TfngVariant`.

Dữ liệu cũ không có `questionGroups` → đọc ra `null`; mọi chỗ đọc phải coi `null` là danh sách rỗng.

### 5.3. Bắt buộc sửa `NoteListServiceImpl.updateNoteList`

Hiện tại `updateNoteList` dựng lại từng `ReadingPassage` từ request và chỉ giữ `id`, `title`, `content`, `wordCount`, `sortOrder`, `createdAt`. Nếu không sửa, **mọi lần lưu bài đọc (sửa nội dung, tô highlight, kéo đổi thứ tự tab) sẽ xóa sạch câu hỏi**.

Quy tắc mới: khi bài đọc trong request trùng `id` với bài đọc cũ (`previous != null`), sao chép `questionStartNumber` và `questionGroups` từ `previous` sang bài đọc mới. Câu hỏi **chỉ** thay đổi qua API riêng ở mục 6. Bổ sung test cho quy tắc này (mục 10).

---

## 6. API

Tất cả nằm dưới `/api/v1/note-lists/{listId}/passages/{passageId}/questions`, yêu cầu đăng nhập, luôn lọc theo `userId` như các API hiện có.

| Phương thức | Đường dẫn | Việc làm |
|---|---|---|
| `GET` | `.../questions` | Lấy bộ câu hỏi của bài đọc |
| `PUT` | `.../questions` | Ghi đè toàn bộ bộ câu hỏi (dùng khi bấm "Lưu" ở chế độ soạn) |
| `POST` | `.../questions/parse` | Chỉ phân tích văn bản dán nhanh, **không lưu**, trả về nhóm đã tách để người dùng xem lại (mục 8) |

Lý do dùng `PUT` ghi đè cả bộ: chế độ soạn sửa nhiều nhóm/câu cùng lúc và đổi thứ tự; ghi đè cả bộ đơn giản và không lệch thứ tự. Bộ câu hỏi nhỏ nên không tốn băng thông.

### 6.1. `PUT` request

```json
{
  "questionStartNumber": 1,
  "groups": [
    {
      "id": null,
      "type": "TRUE_FALSE_NOT_GIVEN",
      "instruction": "Do the following statements agree with the information given in the passage?",
      "variant": "TFNG",
      "questions": [
        { "id": null, "prompt": "Ms. Gouveia joined Sunnyside High in ninth grade.", "correctValue": "TRUE",
          "explanation": "...", "evidenceQuote": "first entered Sunnyside High as a ninth grader" }
      ]
    },
    {
      "type": "MULTIPLE_CHOICE",
      "choiceCount": 1,
      "questions": [
        { "prompt": "What is the purpose of the letter?",
          "options": [ {"key":"A","text":"To recommend a student"}, {"key":"B","text":"To request a transcript"},
                       {"key":"C","text":"To complain about admissions"}, {"key":"D","text":"To announce an event"} ],
          "correctKeys": ["A"] }
      ]
    }
  ]
}
```

DTO: `ReadingQuestionSetRequest`, `QuestionGroupRequest`, `ReadingQuestionRequest`, `ChoiceOptionRequest` với `@Valid` lồng nhau và `@Size` theo bảng 3.3.

### 6.2. Kiểm tra ở server (ngoài `@Size`)

Viết trong `ReadingQuestionValidator`, ném `IllegalArgumentException` (đã map sang 400) với thông báo chỉ rõ nhóm/câu, ví dụ "Nhóm 2, câu 3: đáp án đúng phải là một trong A–D".

- `MULTIPLE_CHOICE`: 2–10 `options`, key là A, B, C… liên tiếp không trùng; `correctKeys` đúng `choiceCount` phần tử, không trùng, đều có trong `options`; `choiceCount` từ 1 tới số đáp án − 1.
- `GAP_FILL`: mỗi câu có 1–10 `acceptedAnswers` không rỗng; `layout = SUMMARY` thì `content` bắt buộc và số chỗ trống `[[n]]` phải đúng bằng số câu, n chạy 1..N không thiếu; `wordLimit` null hoặc 1–10.
- `MATCHING`: 2–26 `sharedOptions`, key sinh lại ở server theo `keyStyle` (bỏ qua key client gửi); `correctKey` có trong `sharedOptions`; `allowReuse = false` thì không được hai câu cùng `correctKey`.
- `TRUE_FALSE_NOT_GIVEN`: `correctValue` thuộc `TRUE`, `FALSE`, `NOT_GIVEN`.
- Mọi nhóm có ít nhất 1 câu.
- `id` rỗng hoặc không phải ObjectId → server sinh mới.
- Mọi chuỗi: cắt khoảng trắng đầu/cuối; lưu **văn bản thuần** (không nhận HTML). Giao diện hiển thị bằng text node của React, không dùng `dangerouslySetInnerHTML`.

### 6.3. Response

`ReadingPassageResponse` thêm `questionStartNumber` và `questionGroups` (cùng cấu trúc request, có `id`). `GET` danh sách note-list trả kèm câu hỏi luôn để không phải gọi thêm khi mở tab. Đáp án đúng được trả về client vì dữ liệu thuộc chính người dùng; việc ẩn đáp án là trách nhiệm của giao diện.

---

## 7. Giao diện

### 7.1. Bố cục

- **≥ 1280px**: khu "Tài liệu liên quan" chia 2 cột dưới hàng tab:
  - Trái: bài đọc, rộng phần còn lại (`flex-1 min-w-0`).
  - Phải: cột câu hỏi rộng cố định `440px` (`w-[440px] shrink-0`), viền trái `border-slate-200`.
  - Khối hai cột cao bằng vùng nhìn thấy trừ Header và hàng tab; **mỗi cột tự cuộn riêng** (`overflow-y-auto`). Cuộn bài đọc không làm trôi câu hỏi và ngược lại.
- **1024–1279px**: hai tab con "Bài đọc | Câu hỏi (n)" ngay dưới hàng tab bài đọc; mỗi lần hiện một bên, rộng toàn bộ.
- **< 1024px (điện thoại, máy tính bảng)**: hai tab con như trên, dính đầu khi cuộn; tuân theo các quy tắc trong `zdocument/responsive.md` (chỉ thêm class `max-*`, vùng chạm ≥ 44px).
- Bài đọc **chưa có câu hỏi**: không có cột phải; ở góc tiêu đề bài đọc có nút "+ Thêm câu hỏi". Giao diện giữ nguyên như hiện tại.
- Nút ẩn/hiện cột câu hỏi (ở đầu cột) để đọc toàn màn hình; trạng thái nhớ trong `localStorage` (`reading_questions_panel_open`).
- Đang sửa nội dung bài đọc (nút bút chì bài đọc): tạm ẩn cột câu hỏi để trình soạn thảo rộng toàn bộ.

### 7.2. Cột câu hỏi — chế độ làm bài

```
┌──────────────────────────────────────┐
│ Câu hỏi   [Luyện tập | Thi thử]   ✏️ │  ← đầu cột dính khi cuộn
│ 3/13 đã trả lời   00:04:12  [Nộp bài]│
├──────────────────────────────────────┤
│ Questions 1–5                         │
│ Do the following statements agree...  │
│ 1. Ms. Gouveia joined ...             │
│   [ TRUE ] [ FALSE ] [ NOT GIVEN ]    │
│ ...                                   │
│ Questions 6–9                         │
│ List of Headings                      │
│   i. ...  ii. ...  iii. ...           │
│ 6. Paragraph B      [ chọn ▾ ]        │
└──────────────────────────────────────┘
```

- Màu theo hệ màu hiện tại: nền trắng, viền `slate`, trạng thái đang chọn và nút chính dùng `crimson-primary`. Sau khi chấm: đúng dùng chữ/viền xanh lá đậm, sai dùng đỏ đậm; **không dùng nền pastel**.
- Không dùng icon/emoji trang trí trong nội dung câu hỏi; nút chỉ dùng Material Symbols như phần còn lại của app.

### 7.3. Chế độ soạn

- Bấm ✏️ ở đầu cột → cột chuyển sang chế độ soạn (trên điện thoại mở toàn màn hình).
- Ô "Số câu bắt đầu".
- Nút "+ Thêm nhóm" → chọn dạng → form theo dạng (mục 4). Nút "Dán nhanh" trong mỗi nhóm (mục 8).
- Mỗi nhóm: kéo để đổi thứ tự (desktop), nút Đưa lên/Đưa xuống (cảm ứng), xóa nhóm (có hộp xác nhận dùng `DeleteOptionsModal`/`NotificationModal` sẵn có).
- Mỗi câu: thêm, xóa, đổi thứ tự; chọn đáp án đúng ngay trên form (bấm vào đáp án để đánh dấu đúng).
- Lỗi kiểm tra (mục 6.2) hiển thị ngay dưới đúng câu/nhóm; client kiểm tra trước cùng quy tắc để không phải đợi server.
- "Lưu" gọi `PUT`; "Hủy" bỏ thay đổi (hỏi xác nhận nếu đã sửa). `Ctrl/Cmd + S` lưu, `Esc` hủy — giống chế độ sửa bài đọc hiện có.

### 7.4. Câu bằng chứng

- Sau khi chấm, bấm vào một câu có `evidenceQuote`: bài đọc bên trái tìm đoạn chữ đó (so khớp không phân biệt hoa/thường, gộp khoảng trắng) rồi cuộn tới và tô tạm (lớp tô riêng, **không** ghi vào highlight đã lưu của người dùng); bấm chỗ khác thì bỏ tô.
- Không tìm thấy (bài đọc đã bị sửa) → chỉ hiện trích dẫn trong phần giải thích, kèm chữ "Không tìm thấy trong bài đọc hiện tại".
- Lưu trích dẫn dạng chữ, **không** lưu vị trí ký tự, vì vị trí lệch ngay khi bài đọc bị sửa.

### 7.5. Tương tác với tính năng có sẵn

- Highlight tô màu bài đọc vẫn dùng được khi đang làm câu hỏi.
- Đổi tab bài đọc khi đang làm dở: giữ câu trả lời của tab cũ (mục 3.5) và không hỏi xác nhận.
- Xóa bài đọc: xóa luôn bộ câu hỏi (nhúng trong bài đọc nên tự mất). Hộp xác nhận xóa cần ghi thêm "kèm N câu hỏi" nếu có.
- Nút "sao chép" bài đọc giữ nguyên hành vi (chỉ chép nội dung bài đọc).

---

## 8. Dán nhanh

Người dùng chọn dạng của nhóm trước, rồi dán văn bản; client gọi `POST .../questions/parse` với `{ "type": "...", "text": "..." }`; server trả về nhóm đã tách; giao diện hiển thị để người dùng sửa và chọn đáp án đúng, rồi mới lưu bằng `PUT`.

Bộ tách viết ở server (`ReadingQuestionParser`) để test được bằng JUnit. Quy tắc tách theo dạng:

| Dạng | Nhận diện |
|---|---|
| Trắc nghiệm | Dòng câu: `^\s*(\d+)[.)]\s+(.+)` ; dòng đáp án: `^\s*\(?([A-J])[.)]\s+(.+)` |
| T/F/NG | Mỗi dòng bắt đầu bằng số là một câu: `^\s*(\d+)[.)]\s+(.+)` |
| Matching | Phần danh sách lựa chọn: dòng bắt đầu bằng `i.`… `xx.` hoặc `A.`… ; phần câu: dòng bắt đầu bằng số |
| Điền từ | Mỗi dòng bắt đầu bằng số là một câu; chuỗi `___` (từ 3 dấu gạch dưới) hoặc `……` đổi thành `[[blank]]` |

- Số câu được nhận ở các dạng: `1.`, `1)`, `1:`, `1/`, `(1)`, `[1]`, `Question 1:`, `Câu 1:`; đáp án `A.`, `A)`, `A/`, `(A)`; La Mã `i.`, `i)`, `i/`, `(i)`.
- Đề chép từ trang web hay có số câu **không có dấu** (`9` đứng riêng một dòng, hoặc `9 The children ...`). Số không dấu chỉ được nhận là câu mới khi đúng số kế tiếp câu trước; ở câu đầu tiên thì dòng phải chỉ có số, hoặc chữ sau số viết hoa. Nhờ vậy dòng nội dung như `3 people were ...` không bị tách nhầm.
- Dòng chỉ gồm ô trống (`______`, `……`, `-----`) bị bỏ qua.
- Dòng không khớp quy tắc được nối vào dòng trước (đề bài/đáp án xuống dòng).
- Dòng hướng dẫn đứng trước câu số đầu tiên đưa vào `instruction`.
- Số câu trong văn bản dán chỉ dùng để gợi ý `questionStartNumber`, không lưu.
- Bộ tách không đoán đáp án đúng.
- Chủ dự án cung cấp ít nhất một mẫu đề TOEIC Part 7 và một mẫu IELTS (mỗi dạng một đoạn) để làm dữ liệu test cho bộ tách; trước khi có mẫu thật, test dùng các mẫu tự soạn theo đúng định dạng ở bảng trên.

---

## 9. Chấm điểm (client)

Viết thành hàm thuần trong `client/src/features/reading-lists/utils/readingGrader.js` để test được:

```js
gradeQuestion(group, question, answer)  // -> { correct: boolean, points: number, maxPoints: number }
gradePassage(passage, answersByQuestionId) // -> { points, maxPoints, byQuestion }
normalizeGapAnswer(text)                 // quy tắc chuẩn hóa mục 4.2
countWords(text, allowNumber)            // đếm từ cho wordLimit
```

Điểm tổng hiển thị dạng "9 / 13". Không quy đổi band/scaled score.

---

## 10. Kiểm thử bắt buộc

**Server (JUnit)**
- `updateNoteList` giữ nguyên `questionGroups` khi request không gửi câu hỏi (sửa nội dung, đổi thứ tự tab, lưu highlight).
- `PUT questions` từ chối: đáp án đúng không có trong danh sách; `SUMMARY` lệch số chỗ trống; `MATCHING` trùng đáp án khi `allowReuse = false`; vượt giới hạn mục 3.3; bài đọc của người dùng khác (404).
- `ReadingQuestionParser`: mỗi dạng một mẫu thật; dòng xuống dòng; văn bản rỗng.
- Chia sẻ (mục 14): tạo mã khi bài chưa hoàn chỉnh bị từ chối; mã sai/thu hồi/bài gốc đã xóa trả cùng một thông báo; bản sao có id mới cho bài, nhóm, câu; nội dung bản sao không còn thẻ `<mark>`; bản sao không có trường nào trỏ về chủ bài; danh sách đích của người khác bị 404; danh sách đích đã đủ 50 bài bị 400.

**Client**
- `readingGrader`: chuẩn hóa điền từ (hoa/thường, khoảng trắng, dấu chấm cuối, nháy cong); chọn nhiều đáp án; đếm từ có/không tính số.
- Thủ công: bố cục 1440px, 1280px, 1100px, 390px (iPhone); hai cột cuộn độc lập; bài không có câu hỏi giữ giao diện cũ; tải lại trang giữ câu trả lời đang làm.
- `shareCode.js`: chuẩn hóa mã nhập (hoa/thường, dấu gạch, khoảng trắng, có/không tiền tố `LXR`); định dạng hiển thị.
- Thủ công chia sẻ: dùng 2 tài khoản; tạo mã → nhập ở tài khoản kia → xem trước → lấy về danh sách có sẵn và danh sách mới → kiểm tra bản sao không có highlight, sửa/xóa bản sao không ảnh hưởng bài gốc; chủ sửa bài rồi người khác nhập lại nhận bản mới; thu hồi mã → nhập lại bị báo không hợp lệ.

---

## 11. Giai đoạn triển khai

| Giai đoạn | Nội dung |
|---|---|
| **1 (MVP)** | Dữ liệu + API câu hỏi (mục 5, 6) kèm sửa `updateNoteList`; 4 dạng câu hỏi (trắc nghiệm có chọn nhiều đáp án); chế độ soạn (chưa dán nhanh); chế độ Luyện tập; bố cục mục 7.1; chấm điểm client; lưu tạm `sessionStorage` |
| **2** | Chia sẻ bài đọc bằng mã (mục 14); dán nhanh (mục 8) |
| **3** | Chế độ Thi thử có đồng hồ; giải thích + câu bằng chứng (mục 7.4) |
| **4** | Lưu lịch sử làm bài (`reading_attempts`); thống kê trên trang Hồ sơ; nhãn đoạn A/B/C trong bài đọc và chọn heading ngay cạnh đoạn; thêm từ vựng từ câu làm sai; thời hạn / giới hạn lượt nhập cho mã chia sẻ |

Chia sẻ (giai đoạn 2) không phụ thuộc giao diện làm bài: nếu bài đọc đã có câu hỏi thì sao chép kèm, chưa có thì chỉ sao chép bài đọc.

## 12. Danh sách file dự kiến

**Server**
- Sửa: `entity/ReadingPassage.java`, `dto/response/ReadingPassageResponse.java`, `service/impl/NoteListServiceImpl.java`, `controller/NoteListController.java` (hoặc tạo `ReadingQuestionController.java`)
- Thêm: `entity/QuestionGroup.java`, `entity/ReadingQuestion.java`, `entity/ChoiceOption.java`, `entity/enums/{QuestionType, GapFillLayout, MatchingKeyStyle, TfngVariant}.java`, `dto/request/{ReadingQuestionSetRequest, QuestionGroupRequest, ReadingQuestionRequest, ChoiceOptionRequest, ParseQuestionsRequest}.java`, `service/ReadingQuestionService.java` + `impl`, `utils/ReadingQuestionValidator.java`, `utils/ReadingQuestionParser.java`, test tương ứng
- Chia sẻ (mục 14): `entity/ReadingShareCode.java`, `repository/ReadingShareCodeRepository.java`, `dto/request/{RedeemShareCodeRequest, PreviewShareCodeRequest}.java`, `dto/response/{ShareCodeResponse, SharedPassagePreviewResponse, RedeemShareCodeResponse}.java`, `service/ReadingShareService.java` + `impl/ReadingShareServiceImpl.java`, `controller/ReadingShareController.java`, `utils/ShareCodeGenerator.java`; sửa `config/MongoIndexConfig.java` (index), `service/impl/NoteListDeletionHelper.java` và `NoteListServiceImpl.updateNoteList` (dọn mã khi xóa bài/danh sách), `utils/HtmlSanitizer.java` (thêm hàm bỏ highlight)

**Client**
- Sửa: `features/reading-lists/pages/ReadingListView.jsx` (bố cục 2 cột), `api/noteListApi.js` (thêm 3 hàm gọi API)
- Chia sẻ: thêm `api/readingShareApi.js`, `utils/shareCode.js`, `features/reading-lists/components/ShareCodeModal.jsx`, `features/reading-lists/components/RedeemShareCodeModal.jsx`; sửa `ReadingListView.jsx` (nút Chia sẻ), `ListVocabularyPage.jsx` và `components/Sidebar.jsx` (lối vào "Nhập mã bài đọc"), `App.jsx` (mở modal, điều hướng sau khi lấy bài)
- Thêm: `features/reading-lists/components/questions/` gồm `QuestionPanel.jsx`, `QuestionGroupView.jsx` (làm bài), `QuestionGroupEditor.jsx` (soạn), mỗi dạng một component con (`MultipleChoiceQuestion`, `GapFillQuestion`, `MatchingQuestion`, `TfngQuestion`), `utils/readingGrader.js`

---

## 13. Các quyết định đã chốt

| # | Quyết định | Mục |
|---|---|---|
| 1 | Một tab = một bộ câu hỏi; đề nhiều văn bản dán chung một tab | 3.1 |
| 2 | Bản đầu không lưu lịch sử lên server, chỉ lưu tạm `sessionStorage` | 3.5 |
| 3 | Có hai chế độ Luyện tập và Thi thử; bản đầu chỉ làm Luyện tập | 3.4, 11 |
| 4 | Matching chọn từ danh sách, không gõ ký tự | 4.3 |
| 5 | Trắc nghiệm chọn nhiều đáp án có ngay trong bản đầu | 4.1 |
| 6 | Bộ dán nhanh dùng mẫu đề thật khi chủ dự án cung cấp; trước đó dùng mẫu tự soạn | 8 |
| 7 | Chia sẻ theo kiểu **bản sao độc lập**; sau khi nhận, bài là của người nhận, **không lưu dấu vết chủ bài** | 14.1 |
| 8 | Nội dung chia sẻ: bài đọc + bộ câu hỏi; **không** kèm từ vựng, **không** kèm highlight | 14.2 |
| 9 | Mỗi mã gắn với **một bài đọc**; mỗi bài đọc có tối đa 1 mã đang hiệu lực | 14.3 |
| 10 | Người nhận lấy **bản mới nhất** của bài gốc tại thời điểm nhập mã | 14.3 |
| 11 | Mã không hết hạn, không giới hạn lượt nhập ở bản này; chủ bài thu hồi / tạo mã mới được | 14.3 |
| 12 | Không hiện bất kỳ thông tin nào của chủ bài cho người nhận, kể cả ở bước xem trước | 14.2 |
| 13 | Chủ bài chỉ thấy số lượt đã nhập, không thấy ai nhập, không thấy điểm của người nhận | 14.3 |
| 14 | Không giới hạn số lần nhập sai mã chia sẻ | 14.4, 14.7 |
| 15 | Lưu bộ câu hỏi **được phép để trống đáp án đúng** (soạn đề trước, chọn đáp án sau). Câu chưa có đáp án vẫn làm được nhưng không chấm, không tính điểm. Tạo mã chia sẻ vẫn bắt buộc mọi câu có đáp án | 6.2, 9, 14.3 |

---

## 14. Chia sẻ bài đọc bằng mã

### 14.1. Mô hình

- **Bản sao độc lập (snapshot).** Người nhận nhập mã → hệ thống tạo **một bài đọc mới** trong danh sách của người nhận, sao chép nội dung tại thời điểm nhập.
- Sau khi nhận, bài đọc là của người nhận như mọi bài tự tạo: sửa, tô màu, thêm câu hỏi, xóa, chia sẻ tiếp đều được.
- Bài gốc và bản sao **không liên kết**: chủ sửa/xóa bài gốc không ảnh hưởng bản sao và ngược lại.
- **Không lưu dấu vết chủ bài trên bản sao**: không có trường nào trong bản sao chứa id người dùng, id danh sách, id bài đọc gốc hay mã chia sẻ đã dùng. Toàn bộ id (bài đọc, nhóm câu, câu) được sinh mới.

### 14.2. Nội dung được sao chép

| Nội dung | Sao chép | Cách xử lý |
|---|---|---|
| Tiêu đề bài đọc | Có | Giữ nguyên |
| Nội dung bài đọc (HTML) | Có | Bỏ toàn bộ highlight (mục 14.6), sau đó làm sạch bằng `HtmlSanitizer.sanitizeTipTapHtml` |
| Số từ | Có | Tính lại từ nội dung đã bỏ highlight |
| `questionStartNumber`, bộ câu hỏi (nhóm, câu, đáp án, giải thích, trích dẫn bằng chứng) | Có | Sinh id mới; chạy lại `ReadingQuestionValidator` |
| Highlight tô màu của chủ | **Không** | Bỏ khi sao chép |
| Từ vựng gắn với danh sách của chủ | **Không** | Không đụng tới collection `vocabularies` |
| Thông tin danh sách gốc (mã, tiêu đề, nguồn, ghi chú, thư mục) | **Không** | |
| Tên, email, id của chủ | **Không** | Không xuất hiện ở bước xem trước lẫn bản sao |

### 14.3. Quy tắc mã chia sẻ

- Mỗi bài đọc có **tối đa 1 mã đang hiệu lực**. Mở lại hộp chia sẻ thì thấy lại mã cũ.
- **Điều kiện tạo mã (bài hoàn chỉnh)**:
  - nội dung bài đọc có ít nhất 1 từ (sau khi bỏ thẻ HTML);
  - nếu bài có câu hỏi thì toàn bộ bộ câu hỏi phải qua `ReadingQuestionValidator` (mọi câu có đáp án đúng hợp lệ).
  Không đạt → server trả 400 kèm lý do; giao diện khóa nút "Tạo mã" và hiện lý do.
- **Thu hồi**: mã chuyển `active = false`; nhập mã này báo "Mã không hợp lệ hoặc đã bị thu hồi". Bản sao người khác đã nhận vẫn giữ nguyên.
- **Tạo mã mới**: thu hồi mã hiện tại và tạo mã khác trong cùng một thao tác.
- **Nội dung lấy theo bản mới nhất**: mã chỉ trỏ tới bài gốc; mỗi lần có người nhập, server đọc bài gốc ở thời điểm đó.
- Bài gốc bị xóa (xóa bài, xóa danh sách, xóa thư mục kèm danh sách) → mã bị thu hồi.
- Không hết hạn, không giới hạn lượt nhập (để giai đoạn 4).
- Chủ bài thấy **số lượt đã nhập** (`redeemCount`), không thấy danh sách người nhập.
- Người dùng nhập mã của chính mình vẫn được (tạo một bản sao nữa, ví dụ để chép sang danh sách khác).
- Vì không lưu dấu vết, hệ thống **không** phát hiện người nhận đã lấy bài này trước đó; nhập lại là có thêm một bản sao.

### 14.4. Định dạng mã

- 12 ký tự ngẫu nhiên từ bảng 31 ký tự `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (bỏ `0 O 1 I L`) → khoảng 7,9 × 10^17 tổ hợp.
- Sinh bằng `SecureRandom` trong `ShareCodeGenerator`.
- **Lưu**: 12 ký tự viết hoa, không dấu gạch, không tiền tố (ví dụ `7K3M9QPD2HXA`).
- **Hiển thị**: `LXR-7K3M-9QPD-2HXA`.
- **Chuẩn hóa khi nhập** (client và server cùng quy tắc):
  1. viết hoa;
  2. bỏ mọi ký tự không phải chữ/số (dấu gạch, khoảng trắng, xuống dòng);
  3. nếu bắt đầu bằng `LXR` và dài 15 ký tự thì bỏ 3 ký tự đầu;
  4. không tự đổi ký tự dễ nhầm (`O`, `0`, `I`, `1`…); sau 3 bước trên mà còn ký tự ngoài bảng 31 ký tự hoặc độ dài khác 12 → báo "Mã không đúng định dạng" ngay ở client, không gọi server.
- Mã không phải bí mật tuyệt đối (ai có mã đều lấy được bài) nên lưu dạng chữ thường trong DB để chủ bài xem lại được. Không giới hạn số lần nhập sai (quyết định 14): với 12 ký tự ngẫu nhiên (~7,9 × 10^17 tổ hợp), đoán trúng một mã đang hiệu lực bằng cách thử liên tục là không khả thi trong thực tế.

### 14.5. Dữ liệu

Collection mới `reading_share_codes`:

```java
// entity/ReadingShareCode.java
@Document(collection = "reading_share_codes")
public class ReadingShareCode {
    @Id private String id;
    private String code;                         // 12 ký tự đã chuẩn hóa
    @Field(targetType = FieldType.OBJECT_ID) private String ownerUserId;
    @Field(targetType = FieldType.OBJECT_ID) private String noteListId;
    private String passageId;                    // id bài đọc (chuỗi hex, nhúng trong note_lists)
    private boolean active;
    private long redeemCount;
    private LocalDateTime lastRedeemedAt;
    @CreatedDate private LocalDateTime createdAt;
    private LocalDateTime revokedAt;
}
```

Index (thêm vào `MongoIndexConfig`, dùng `ensureIndexSafely`):
- `code` — unique.
- `(ownerUserId, passageId, active)` — tìm mã đang hiệu lực của một bài.
- `(ownerUserId, noteListId)` — thu hồi khi xóa danh sách.

Bản ghi mã đã thu hồi được giữ lại (để mã cũ không bao giờ được sinh lại trùng); không cần TTL.

### 14.6. Bỏ highlight khỏi nội dung

Highlight được lưu ngay trong HTML bài đọc dưới dạng thẻ `<mark ...>`. Thêm vào `HtmlSanitizer`:

```java
/** Gỡ thẻ <mark> (giữ nguyên chữ bên trong) để bỏ toàn bộ highlight */
public static String stripHighlights(String html) {
    if (html == null) return null;
    Document doc = Jsoup.parseBodyFragment(html);
    doc.outputSettings(new Document.OutputSettings().prettyPrint(false));
    doc.select("mark").unwrap();
    return doc.body().html();
}
```

Thứ tự khi sao chép: `stripHighlights` → `sanitizeTipTapHtml` → tính lại số từ.

### 14.7. API

Tất cả yêu cầu đăng nhập.

**Phía chủ bài** — `/api/v1/note-lists/{listId}/passages/{passageId}/share-code`

| Phương thức | Việc làm | Kết quả |
|---|---|---|
| `GET` | Lấy mã đang hiệu lực | `200 ShareCodeResponse` hoặc `200 { "data": null }` nếu chưa có |
| `POST` | Tạo mã (nếu đã có mã hiệu lực thì trả lại mã đó) | `200/201 ShareCodeResponse` |
| `POST .../regenerate` | Thu hồi mã hiện tại và tạo mã mới | `201 ShareCodeResponse` |
| `DELETE` | Thu hồi mã hiện tại | `200` |

Mọi API trên kiểm tra danh sách thuộc người dùng hiện tại (`findByIdAndUserId`) và bài đọc có trong danh sách; không thỏa → 404.

```json
// ShareCodeResponse
{ "code": "LXR-7K3M-9QPD-2HXA", "redeemCount": 3, "createdAt": "2026-12-06T09:00:00" }
```

**Phía người nhận** — `/api/v1/shared-passages`

| Phương thức | Đường dẫn | Body | Kết quả |
|---|---|---|---|
| `POST` | `/preview` | `{ "code": "..." }` | `200 SharedPassagePreviewResponse` |
| `POST` | `/redeem` | xem dưới | `201 RedeemShareCodeResponse` |

Dùng `POST` cho cả xem trước để mã không nằm trên URL (không vào log truy cập, lịch sử trình duyệt).

```json
// SharedPassagePreviewResponse — KHÔNG có thông tin chủ bài
{
  "title": "Part 07 - Bài 01",
  "wordCount": 214,
  "excerpt": "To: Justin Roberts, Director of Admissions at Rivers University From: Daniel Newman...",
  "questionCount": 5,
  "questionTypes": ["MULTIPLE_CHOICE", "TRUE_FALSE_NOT_GIVEN"]
}
```
`excerpt`: 300 ký tự đầu của nội dung dạng chữ thuần (bỏ thẻ HTML), cắt ở ranh giới từ, thêm `...`.

```json
// RedeemShareCodeRequest — chọn đúng một trong hai cách
{ "code": "...", "targetListId": "6b0c..." }
{ "code": "...", "newList": { "title": "Part 07 - Bài 01", "folderId": "6a1f..." } }
```
- `targetListId`: danh sách có sẵn của người nhận (kiểm tra quyền sở hữu, còn chỗ < 50 bài).
- `newList`: tạo danh sách mới (mã danh sách tự sinh như `getOrCreateNoteList`, `folderId` tùy chọn, phải thuộc người nhận). Mặc định tiêu đề = tiêu đề bài đọc.
- Gửi cả hai hoặc không gửi cái nào → 400.

```json
// RedeemShareCodeResponse
{ "noteListId": "...", "passageId": "...", "noteList": { /* NoteListResponse đầy đủ */ } }
```

**Thông báo lỗi người nhận** — mã không tồn tại, đã thu hồi, hay bài gốc đã bị xóa đều trả **cùng một** câu `404 "Mã không hợp lệ hoặc đã bị thu hồi."` để không lộ trạng thái mã.

**Không giới hạn số lần nhập sai** (quyết định 14). Nhập sai chỉ trả 404 như trên, không đếm, không khóa.

### 14.8. Xử lý ở server

**`ShareCodeGenerator`**
- `generate()` trả 12 ký tự ngẫu nhiên; `normalize(String raw)` theo mục 14.4 (trả `null` nếu sai định dạng); `format(String code)` trả dạng `LXR-XXXX-XXXX-XXXX`.

**Tạo mã (`ReadingShareServiceImpl.createOrGet`)**
1. Kiểm tra quyền sở hữu danh sách và bài đọc.
2. Kiểm tra bài hoàn chỉnh (mục 14.3).
3. Có mã `active` cho `(ownerUserId, passageId)` → trả về luôn.
4. Sinh mã, `insert`; gặp `DuplicateKeyException` (trùng mã, xác suất cực nhỏ) → sinh lại, tối đa 5 lần.
5. **Không** đặt `@Transactional` cho bước insert có thử lại: lỗi trùng khóa trong transaction MongoDB làm hủy cả transaction nên không thử lại được (đã gặp ở các service khác).

**Thu hồi / tạo mới**
- Thu hồi: `updateMulti` các bản ghi `active = true` của `(ownerUserId, passageId)` → `active = false, revokedAt = now`.
- Tạo mới: thu hồi rồi chạy lại các bước tạo mã.

**Dọn mã khi xóa**
- `NoteListDeletionHelper.deleteLists(...)`: thu hồi mọi mã có `ownerUserId` + `noteListId` thuộc danh sách bị xóa.
- `NoteListServiceImpl.updateNoteList(...)`: bài đọc có trong danh sách cũ nhưng không còn trong request (bị xóa khỏi danh sách) → thu hồi mã của các bài đó.
- Phòng hờ: lúc `preview`/`redeem`, nếu không tìm thấy bài gốc thì thu hồi mã và trả 404 như mục 14.7.

**Xem trước (`preview`)**
1. Chuẩn hóa mã (sai định dạng → 400 "Mã không đúng định dạng").
2. Tìm mã `active`; tìm bài gốc theo `ownerUserId` + `noteListId` + `passageId`. Không có → 404.
3. Trả `SharedPassagePreviewResponse` (không có trường nào của chủ bài).

**Nhận bài (`redeem`)** — `@Transactional` (chỉ đọc bài gốc và ghi danh sách của người nhận, không có bước bắt lỗi trùng khóa bên trong):
1. Các bước 1–2 như xem trước.
2. Xác định danh sách đích (có sẵn hoặc tạo mới) của **người nhận**; kiểm tra < 50 bài đọc.
3. Dựng bản sao theo mục 14.2: id mới cho bài đọc, mọi nhóm và mọi câu; `sortOrder` = cuối danh sách; `createdAt`, `updatedAt` = thời điểm nhận.
4. Thêm bản sao vào `passages` của danh sách đích (`$push`), lọc theo `_id` + `userId` của người nhận.
5. Tăng `redeemCount` và đặt `lastRedeemedAt` của mã bằng `$inc` / `$set`.
6. Trả `RedeemShareCodeResponse`.
7. Log mức INFO chỉ ghi id bản ghi mã và id danh sách đích; **không** log mã và nội dung bài.

**Controller**: `ReadingShareController` cho cả hai nhóm đường dẫn.

### 14.9. Giao diện — chủ bài

- **Nút Chia sẻ** (icon Material `share`) trong hàng nút của bài đọc, cạnh các nút sao chép / sửa / xóa ở `ReadingListView.jsx`; cùng kiểu, cùng kích thước với các nút đó, có `touch-target` (theo `responsive.md`).
- Bấm → **`ShareCodeModal`**:
  - Chưa có mã: mô tả ngắn ("Người nhận mã sẽ có một bản sao bài đọc và bộ câu hỏi, không kèm từ vựng và highlight của bạn"), dòng nhắc "Chỉ chia sẻ nội dung bạn có quyền chia sẻ.", nút "Tạo mã". Bài chưa hoàn chỉnh → nút khóa, hiện lý do server/validator trả về.
  - Có mã: mã hiển thị lớn, font mono, dạng `LXR-7K3M-9QPD-2HXA`; nút "Sao chép mã" (đổi thành "Đã sao chép" 2 giây); dòng "Đã có N lượt nhập"; nút phụ "Tạo mã mới" và "Thu hồi mã" — cả hai hỏi xác nhận bằng `NotificationModal` sẵn có, ghi rõ "Mã cũ sẽ không dùng được nữa. Những người đã nhận bài vẫn giữ bản của họ."
  - Màu theo hệ màu hiện có (nền trắng, viền `slate`, nút chính `crimson-primary`), không nền pastel, không icon trang trí.
  - Điện thoại: theo quy tắc modal trong `responsive.md` mục 4.
- Sửa nội dung bài khi đã có mã: không cần cảnh báo (người nhận sau sẽ lấy bản mới, đúng quyết định 10).

### 14.10. Giao diện — người nhận

**Lối vào "Nhập mã bài đọc"**
- Trang List Vocabulary (`ListVocabularyPage.jsx`): nút "Nhập mã bài đọc" cạnh nút tạo danh sách/thư mục.
- Sidebar: thêm mục "Nhập mã bài đọc" vào menu `+` của mục List Vocabulary (cạnh "Thêm danh sách", "Thêm thư mục").

**`RedeemShareCodeModal`** — 3 bước trong cùng một modal:

1. **Nhập mã**
   - Ô nhập một dòng, font mono, tự định dạng thành `LXR-XXXX-XXXX-XXXX` khi gõ/dán, `autoCapitalize="characters"`, `autoComplete="off"`, `spellCheck={false}`, `inputMode="text"`.
   - Dán cả đoạn văn có chứa mã vẫn nhận được (lọc ra bằng `shareCode.normalize`).
   - Sai định dạng → báo ngay dưới ô, không gọi server. Đúng → nút "Xem trước" gọi `preview`.
2. **Xem trước**
   - Tiêu đề, số từ, số câu hỏi và các dạng câu (tên tiếng Việt), đoạn trích 300 ký tự.
   - Không hiện thông tin người chia sẻ.
   - Lỗi 400/404 hiện đúng thông báo server trả về.
3. **Chọn nơi lưu**
   - Hai lựa chọn: "Thêm vào danh sách có sẵn" (dùng `SearchableSelect` sẵn có, chỉ liệt kê danh sách còn < 50 bài) hoặc "Tạo danh sách mới" (mặc định được chọn; ô tiêu đề điền sẵn tiêu đề bài đọc; chọn thư mục tùy chọn).
   - Nút "Lấy bài đọc" gọi `redeem`; đang gọi thì khóa nút, chặn bấm hai lần.

**Sau khi nhận thành công**
- Cập nhật danh sách bài đọc trong `App.jsx` bằng `noteList` trả về (thêm mới hoặc thay thế danh sách đích) — không tải lại toàn bộ dữ liệu.
- Đóng modal, điều hướng tới danh sách đích, mở đúng tab bài đọc mới (`passageId` trả về), hiện toast "Đã thêm bài đọc vào <tên danh sách>".

**Client — file và hàm**
- `api/readingShareApi.js`: `getShareCode(listId, passageId)`, `createShareCode(listId, passageId)`, `regenerateShareCode(listId, passageId)`, `revokeShareCode(listId, passageId)`, `previewSharedPassage(code)`, `redeemSharedPassage(payload)`; mọi hàm dùng `axiosClient` để có sẵn làm mới token.
- `utils/shareCode.js`: `normalizeShareCode(raw)` (cùng quy tắc mục 14.4, trả `null` nếu sai), `formatShareCode(code)`, `SHARE_CODE_ALPHABET`.
- Không lưu mã người khác đã nhập vào `localStorage`/`sessionStorage`.
