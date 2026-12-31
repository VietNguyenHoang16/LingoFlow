# APK VocabPro (Android)

Thư mục phát hành APK. Tải file `.apk` bằng điện thoại rồi mở lên để cài.

## Bản phát hành

| File | Dung lượng | Kiến trúc | Dùng cho |
|---|---|---|---|
| **`vocab-arm64-release.apk`** | **20.20 MB** | arm64-v8a | Thiết bị Android ARM 64-bit |

> Bản này quay lại **khung nhập chữ tách riêng như cũ** ở màn **Luyện tập** và **Ôn tập (chế độ Gõ từ)** (bỏ giao diện ô ký tự inline). Bản này cho **import bổ sung nghĩa cho từ đã có**: dòng thủ công `POS :: từ :: nghĩa` khi từ đã tồn tại sẽ nối nghĩa mới vào sau bằng `;` thay vì bỏ qua (vd `collar` có `cổ áo`, nhập `1 :: collar :: cái kẹp cố định tạ` → `cổ áo; cái kẹp cố định tạ`). Bản này chia **Luyện tập** thành **3 chế độ chọn trước khi vào** (Chọn nghĩa / Gõ từ / Flashcard); vào rồi không đổi chế độ, luyện tập không ghi SRS. Chế độ **Flashcard** lật mượt mặt trước/sau và **không bắt buộc lật** mới bấm được **Biết / Chưa biết**. Bản này hiện **loại từ tiếng Việt** (danh từ, động từ, tính từ…) trên thẻ luyện tập: chế độ **chọn nghĩa** thấy ngay mặt trước; chế độ **gõ từ** thấy ở mặt trước và sau khi gõ xong hiện đáp án. Bản này cho **chế độ Chọn nghĩa hiện 4 đáp án ngay** (không cần bấm **Xem lựa chọn**), nút **Không biết** nằm dưới 4 đáp án, áp dụng cho cả Ôn tập lẫn Luyện tập. Bản này cho **danh sách Gần đây** hiện **2 chip Trình độ / Độ thông dụng ngay trên thẻ** — **chạm chip** để chọn nhanh (A1–C2 / 1–10), chọn là lưu ngay; danh sách gần đây nới từ **20 lên 30 từ**. Bản này hiện **độ thông dụng + trình độ từ ngay trên thẻ** ở màn **Ôn tập** và **Luyện tập**: chế độ **nhìn từ chọn 4 đáp án** thấy 2 chip trước khi trả lời; chế độ **gõ từ** thấy sau khi hiện đáp án. **Chạm vào chip** để mở bảng chọn nhỏ (Trình độ A1–C2 / Độ thông dụng 1–10), chọn là lưu ngay, chạm lại mục đang chọn để bỏ. Bản này thêm **độ thông dụng (1–10)** và **trình độ từ (A1–C2)** cho mỗi từ: mở sheet **Sửa từ** (nhấn giữ từ → **Sửa**) có thêm hàng chip **Trình độ** (A1–C2) và **Độ thông dụng** (1–10) — mặc định **chưa chọn gì**, bấm một chip để chọn, bấm lại chip đang chọn để bỏ (về "chưa chọn"); lưu và mở lại vẫn giữ đúng lựa chọn. Bản này thêm **nút "Không biết" ở chế độ Chọn nghĩa** (Ôn tập/Luyện tập): nhìn từ đoán nghĩa mà không nhớ thì bấm **Không biết** để lật thẻ hiện thông tin từ ngay (không cần chọn đáp án), lượt đó tính **Hard**; bấm **Tiếp** để qua câu kế. Bản này sửa **lỗi hiển thị header trang Từ vựng** (tiêu đề "Từ vựng" và dòng đếm từ bị vỡ cột, chữ ngắt từng ký tự trên màn hình hẹp) — nay tiêu đề luôn đủ bề rộng và cụm nút tự xuống dòng gọn. Bản này thêm **Sao chép từ đã chọn** trong khung **Chọn từ để luyện** (nút ▶ ở trang Từ vựng): chọn các từ rồi bấm **Sao chép** cạnh nút Luyện tập, các từ vào clipboard **mỗi từ một dòng**, đúng thứ tự danh sách. Bản này thêm **danh sách Từ khó**: nút 🔥 ở header trang Từ vựng (cạnh nút tim) mở danh sách các từ bạn chấm **Hard** ở lượt ôn gần nhất, để khi rảnh mở ra đọc lại / nghe phát âm (chỉ xem, không cần làm bài). Từ nào chấm lại Good/Easy sẽ tự rời danh sách. Bản này sửa 3 việc: **nhập cụm nhiều từ nay có câu ví dụ** (như `put someone down`), **Hard bớt nặng** (từ 30 ngày bấm Hard hẹn 14 ngày thay vì 7), và **phím 1-4 hoạt động ở tab Chọn nghĩa**. Bản này có thêm **chế độ Chọn nghĩa trong Ôn tập / Luyện tập**: bấm toggle **Gõ từ / Chọn nghĩa** ngay trong màn hình để đổi cách trả lời (nhìn từ → chọn 1 trong 4 nghĩa, hoặc nhìn nghĩa → gõ từ) mà **không cần chọn trước**, giữ nguyên bộ từ và câu đang làm. 3 nghĩa nhiễu lấy **ngẫu nhiên từ toàn bộ từ vựng (list tổng)**, đổi mới mỗi lần ra đề; chấm SRS vẫn 4 mức Hard/Vague/Good/Easy. Mặc định khi mở màn là **Chọn nghĩa**, vẫn đổi sang Gõ từ được bất cứ lúc nào (đây là chế độ tùy chọn song song, khác Multiple Choice cũ đã gỡ). Bản này vẫn giữ **nhập thủ công khi AI lỗi**: dán chung một khung, dòng chỉ ghi từ thì AI tự lấy nghĩa như cũ; dòng viết theo quy tắc `POS :: từ :: nghĩa :: common` (hoặc `||`, hoặc format cũ `từ / POS / nghĩa`) thì lấy luôn nghĩa + loại từ bạn gõ, **không cần AI**. Vẫn **import không còn bị cắt kết nối** (`Software caused connection abort`): gửi từng lô nhỏ và tự thử lại. Vẫn **gộp các từ đồng nghĩa khi import thành 1 card** (viết `verbose/wordy`, hoặc để AI tự gộp khi hai từ cùng nghĩa) và **sửa từ luôn lưu được** kể cả khi AI trả câu ví dụ lỗi. Vẫn giữ mục **Cỡ chữ** trong Settings (Chuẩn / Lớn / Rất lớn / Tối đa): trên iPad và màn hình rộng chữ mặc định to hơn hẳn nên đọc dễ hơn nhiều, chọn cỡ nào cũng được lưu lại. Vẫn giữ **widget "Từ cần ôn"** trên màn hình chính Android: hiện số từ đến hạn ngay ngoài app, chạm vào là mở app. Đồng thời vẫn giữ việc **gỡ mô hình 2 loại từ**: mọi từ đều là từ muốn học, không còn tab Học ngay / Nên biết, chip loại, ôn Nên biết hay màn phân loại; toàn bộ từ về 1 danh sách như cũ, không mất lịch ôn. Muốn ôn kĩ từ nào thì dùng ▶ chọn từ để luyện. Vẫn giữ **cụm từ đi kèm** (hiện ở mặt sau thẻ) và các cải tiến trước.

Link tải nhanh:
<https://raw.githubusercontent.com/VietNguyenHoang16/LingoFlow/main/apk/vocab-arm64-release.apk>

## Thông tin bản phát hành

- Kích thước: `21,183,488 bytes` (20.20 MB)
- SHA256: `541B3ED5D89A7BF3146F79C5E7AD26CFDD1ABC79780279C62243B0AE1D6E6400`
- Ngày build: `01/01/2027` — bản mới nhất:
  - **Mỗi vế có một ví dụ (v1.2.2+5)** — dấu `/` giữ các từ hoặc cụm từ trên cùng một thẻ,
    mỗi vế có một câu tiếng Anh và bản dịch riêng. Các cách viết như `24/7` vẫn là một mục.
  - **Hiển thị trọn từ vựng trên thẻ (v1.2.1+4)** — từ và cụm từ dài tự xuống dòng,
    thẻ giãn theo nội dung ở cả hai mặt flashcard, Ôn tập và Luyện tập.
  - **Khoá bảo mật tài khoản & ẩn API key AI (v1.2.0+3)** — bắt buộc **Mật khẩu /
    Mã PIN** (hash `scrypt`, tự khoá 15 phút khi nhập sai 5 lần liên tiếp, hạn token
    90 ngày, đăng xuất xoá thật token trên máy chủ). Tài khoản cũ có thể đặt mật khẩu
    ngay trong **Cài đặt → Đặt mật khẩu bảo vệ** (hoặc ở lần đăng nhập đầu tiên) để
    thu hồi toàn bộ phiên cũ. API `getAiConfigs`/`saveAiConfigs` ẩn hoàn toàn `apiKey`
    (`••••••••xxxx`, chặn đổi Base URL để trục lợi key cũ). Gỡ bỏ toàn bộ SĐT/repo
    cứng khỏi mã nguồn, chuyển sang biến môi trường mã hoá trên Vercel.
  - **Tối ưu hiệu năng, SRS & dọn code thừa (v1.1.0+2)** — chốt ngày ôn tiếp theo
    về **04:00 sáng giờ VN** (hết trôi giờ ôn khi học muộn/qua nửa đêm); đẩy đồng bộ
    Obsidian sang chạy nền (`waitUntil`) để thêm/sửa/xoá từ phản hồi tức thì;
    validate chặt `updateWordReview` + bổ sung index DB; chuẩn hoá tiếng Việt có dấu
    ở màn **Cài đặt** & SRS; hiển thị **Phiên bản 1.1.0 (build 2)** cuối màn Cài đặt;
    gỡ ~3,500 dòng code thừa/mồ côi và `cupertino_icons`.
  - **Loại bỏ hoàn toàn tính năng Mẹo nhớ** — xoá nút/chip Mẹo nhớ trên các
    thẻ, sheet xem/sửa Mẹo nhớ, mục AI gợi ý mẹo nhớ và các API liên quan
    (`generateWordMnemonic`, `updateWordMnemonic`). Sheet quản lý ví dụ giữ lại
    chỉ còn **Ví dụ**.
  - **Sửa lỗi ổn định & bảo mật** — gửi `nextReviewDate` theo chuẩn UTC (tránh lệch +7h),
    tự chuyển về màn đăng nhập khi phiên hết hạn (HTTP 401), chạm màn intro bỏ qua ngay
    không chờ hết 2.2s, kiểm tra `token` khi giữ phiên đăng nhập, dọn dẹp file thừa và
    sửa `GoogleVoiceService` dùng `/api/tts` tương đối trên web.
  - **Nhấn giữ nút Gợi ý/Hint để tự động hiện từng chữ** — ở màn **Ôn tập** và
    **Luyện tập** (chế độ Gõ từ), giữ nút **Hint / Gợi ý** sẽ tự động mở lần lượt
    từng chữ ở tốc độ vừa phải (chờ 400ms rồi hiện mỗi 500ms); thả tay là dừng.
    Chạm nhanh từng lần vẫn hiện 1 chữ như cũ.
  - **Quay lại khung nhập chữ như cũ** — màn **Luyện tập** và **Ôn tập (chế độ
    Gõ từ)** dùng lại ô nhập chữ tách riêng và khung chữ che như trước (bỏ
    giao diện ô ký tự inline vì không phù hợp). Tính ngày/SRS không đổi.
  - **Import bổ sung nghĩa cho từ đã có** — dòng thủ công
    `POS :: từ :: nghĩa` khi từ đã tồn tại sẽ **nối nghĩa mới vào sau bằng `;`**
    thay vì bỏ qua (vd `collar` có `cổ áo`, nhập `1 :: collar :: cái kẹp cố định tạ`
    → `cổ áo; cái kẹp cố định tạ`). Preview hiện **Thêm nghĩa**; không đụng phát âm,
    câu ví dụ hay lịch ôn.
  - **4 mức ôn luôn tăng dần** — thứ tự nút đổi thành **Vague (1) → Hard (2)
    → Good (3) → Easy (4)** và số ngày của 4 nút luôn tăng. Trước đây từ đã
    ôn lâu bị ngược (Hard 4d trong khi Vague 2d) vì Vague cố định 1–2 ngày còn
    Hard lấy 50% lịch cũ. Nay Hard luôn ≥ Vague+1, Good ≥ Hard+1, Easy ≥
    Good+1 (trước khi áp trần 4 ngày cho từ khó / 180 ngày).
  - **Chọn chế độ ôn trước khi vào** — bấm **Ôn tập** (trang chủ, danh mục, bộ
    từ) sẽ hiện bảng chọn **Chọn nghĩa / Gõ từ** trước; vào phiên rồi **không
    đổi được** chế độ nữa (bỏ nút gạt trong màn ôn). Ôn ngữ pháp vẫn vào thẳng
    chế độ gõ từ.
  - **Nút "Thoát" khi đang ôn tập** — trên thanh trên của màn Ôn tập có nút
    **Thoát** rõ ràng (cạnh bộ đếm `x / y`). Bấm là ra ngay, không hỏi. Các từ
    đã chấm vẫn giữ **ngày ôn mới** (mỗi lượt được ghi ngay khi chấm); từ đang
    làm dở không bị tính.
  - **Bỏ giới hạn phiên ôn** — trở lại như trước: phiên ôn lấy **toàn bộ** từ
    đến hạn, số trên nút Ôn tập ở trang chủ là tổng số từ đến hạn.
  - **Chạm 1 lần là ăn (web/iPad)** — nút **Hint** / **Gợi ý** / **Check answer** và các
    nút cạnh ô nhập không còn bị “nuốt” cú chạm đầu khi bàn phím đang mở: trước đây
    chạm lần 1 làm bàn phím đóng giữa lúc chạm nên màn hình nhảy và phải chạm lần 2,
    nay ăn ngay lần đầu và bố cục đứng yên.
  - **3 chế độ luyện tập chọn trước khi vào** — **Chọn nghĩa / Gõ từ / Flashcard**;
    vào rồi không đổi chế độ giữa chừng. Luyện tập không ghi SRS, không đổi lịch ôn.
    Flashcard lật mượt mặt trước/sau, **không bắt buộc lật** mới bấm được
    **Biết / Chưa biết** (**Enter** = lật, **1** = Chưa biết, **2** = Đã biết, **3** = nghe).
  - **Bỏ nút loa nghe từ** — giao diện Luyện tập / Ôn tập trở về như trước
    (không còn nút loa cạnh từ hay trong khung đáp án).
  - **Mẹo nhớ dựa trên gốc từ + cảnh cụ thể** — AI không còn lặp một khuôn
    ("Từ ... Hãy tưởng tượng: ..."). Với từ có gốc thật, mẹo nêu gốc + nghĩa gốc
    + từ họ hàng (vd *critically ← critic ← Greek kritikos "able to judge"*),
    rồi gắn vào một cảnh nhìn thấy được; từ không có gốc thì dùng âm/viết hoặc
    cảnh cụ thể. AI được dặn **không đoán bừa gốc từ**. Mẹo đã lưu giữ nguyên —
    bấm **AI gợi ý** trong sheet Mẹo nhớ để tạo lại.
  - **Mẹo nhớ cho từng từ** — mỗi từ có thể có một đoạn **Mẹo nhớ** tiếng Việt
    (ví dụ: *immune ← Latin immunis "được miễn nghĩa vụ": cả xóm cúm, riêng bà Lan vẫn bán rau vì cơ thể đã được miễn.*).
    Trong **danh sách từ**, bấm **"Mẹo nhớ"** ngay trên thẻ (mặt trước hoặc sau)
    để thêm/sửa; ở **Ôn tập / Luyện tập** có **icon bóng đèn** cạnh từ — bấm để
    thêm khi chưa có, hoặc đọc trong sheet cuộn được khi đã có. Sheet có nút
    **AI gợi ý mẹo nhớ**; nhấn giữ từ → **Ví dụ & Mẹo nhớ** vẫn dùng được.
  - **Sao chép toàn bộ Từ khó** — ở trang **Từ khó**, bấm nút **sao chép** trên
    header để copy cả danh sách vào clipboard, **mỗi từ một dòng**; có thông báo
    số từ đã sao chép.
  - **Phím ~ = "Không biết" (web)** — trong **Ôn tập**, bấm phím **~** (bên
    trái số 1) để lật thẻ như nút **Không biết** (tính Hard), rồi bấm **Enter**
    để qua câu tiếp.
  - **Bỏ bước "Xem lựa chọn"** — vào chế độ **Chọn nghĩa** là 4 đáp án hiện
    ngay, không phải bấm mở nữa; bấm số 1–4 hoặc chạm để chọn. Áp dụng cho cả
    **Ôn tập** lẫn **Luyện tập**.
  - **Bỏ Again, thêm mức Vague (Mơ hồ)** — màn Ôn tập chỉ còn 4 nút **Hard /
    Vague / Good / Easy** (phím 1–4 tương ứng). **Vague** dành cho từ **nhận diện
    được nhưng chưa gợi nhớ**: hẹn ôn lại **2 ngày** (từ mới 1 ngày), streak về 0,
    +1 lapse — luôn sớm hơn **Good**. Luyện tập trả lời sai cũng tính **Vague**
    thay vì Again, không còn lặp lại từ trong phiên.
  - **Loại từ tiếng Việt trên màn luyện tập** — badge loại từ hiện **danh từ /
    động từ / tính từ…** thay vì Nouns/Verbs. Chế độ **chọn nghĩa** thấy ngay mặt
    trước. Chế độ **gõ từ** thấy ở mặt trước (khi đang nhập) và trên khung đáp án
    sau khi gõ xong. Áp dụng cho cả **Ôn tập** lẫn **Luyện tập**.
  - **Chọn nghĩa: 4 đáp án hiện ngay** — thẻ hiện từ + phiên âm + 2 chip Trình
    độ/Độ thông dụng cùng 4 đáp án; nút **Không biết** nằm dưới 4 đáp án (lượt
    đó tính Hard). Bộ 4 đáp án giữ nguyên suốt câu hỏi, không bị xáo lại giữa
    lúc chọn. Áp dụng cho cả **Ôn tập** lẫn **Luyện tập**.
  - **Danh sách Gần đây: xem + sửa nhanh + 30 từ** — 2 chip **Trình độ** / **Độ
    thông dụng** hiện ngay trên thẻ trong danh sách **Gần đây**; **chạm chip** mở
    bảng chọn nhanh (A1–C2 / 1–10), chọn là lưu ngay. Danh sách gần đây nới từ
    **20 lên 30 từ**.
  - **Hiện + sửa nhanh trên thẻ (Ôn tập / Luyện tập)** — 2 chip **Trình độ** và
    **Độ thông dụng** hiện ngay trên thẻ: chế độ **chọn nghĩa** (nhìn từ chọn 1
    trong 4 đáp án) thấy trước khi trả lời; chế độ **gõ từ** thấy sau khi hiện
    đáp án. **Chạm chip** để mở bảng chọn nhỏ (Trình độ A1–C2, Độ thông dụng
    1–10): chọn là lưu ngay, chạm lại mục đang chọn để bỏ.
  - **Độ thông dụng (1–10) + Trình độ từ (A1–C2)** — mỗi từ có thêm 2 thông tin,
    mặc định **chưa chọn gì**. Mở sheet **Sửa từ** (nhấn giữ từ → **Sửa**) có thêm
    hàng chip **Trình độ** (A1, A2, B1, B2, C1, C2) và **Độ thông dụng** (1–10):
    bấm một chip để chọn, bấm lại chip đang chọn để bỏ (về "chưa chọn"). Áp dụng ở
    các màn có sửa từ (Danh mục, Bộ từ, Gần đây, Tìm kiếm); lưu xong mở lại vẫn giữ.
  - **Nút "Không biết" ở chế độ Chọn nghĩa** — trong Ôn tập/Luyện tập, khi nhìn
    từ đoán nghĩa, dưới 4 đáp án có thêm nút **Không biết**: bấm vào là lật thẻ
    hiện thông tin từ ngay (không cần chọn đáp án), lượt đó tính là **Hard**, chỉ
    còn một nút **Tiếp** để qua câu sau.
  - **Sửa lỗi hiển thị header trang Từ vựng** — trước đây hàng nút (tim, từ khó,
    Import, luyện tập, cài đặt) ép tiêu đề "Từ vựng" và dòng đếm từ co lại còn vài
    điểm ảnh, khiến chữ ngắt từng ký tự và kéo dài theo chiều dọc. Nay tiêu đề luôn
    được cấp đủ bề rộng (ngắt theo từ) và cụm nút tự xuống dòng gọn khi màn hình hẹp,
    nút giữ nguyên kích thước.
  - **Sao chép từ đã chọn** — trong khung **Chọn từ để luyện** (bấm ▶ ở trang Từ
    vựng), chọn từ đầu rồi từ cuối để chọn cả khoảng, bấm **Sao chép** cạnh nút
    **Luyện tập**: các từ được chọn vào clipboard **mỗi từ một dòng**, đúng thứ tự
    trong danh sách, kèm thông báo "Đã sao chép N từ".
  - **Danh sách Từ khó** — nút 🔥 ở **header trang Từ vựng** (cạnh nút tim) mở trang
    **"Từ khó"**: liệt kê các từ bạn chấm **Hard** ở **lượt ôn gần nhất** để khi rảnh
    mở ra đọc lại / nghe phát âm (chỉ để xem, không cần làm bài). Từ nào chấm lại
    **Good/Easy** sẽ tự rời danh sách; nút có kèm số từ khó hiện có.
  - **Nhập cụm nhiều từ nay có câu ví dụ** — `put someone down`, `give something up`…
    trước đây AI lấy được nghĩa nhưng câu ví dụ luôn bị coi là "thiếu từ khoá" nên từ
    bị bỏ khỏi lần nhập. Nay câu được chấp nhận khi cụm xuất hiện **đúng thứ tự** (đã
    thay `someone/something` bằng danh từ cụ thể) và nếu AI vẫn lỗi thì dùng **câu mẫu
    dự phòng** — không mất từ nữa.
  - **Hard bớt nặng (mức nhẹ vừa)** — bấm Hard: giãn 50% thay vì cắt 70%, trần **14
    ngày** (trước 7), và bỏ phạt ease thêm (ease chỉ còn `-0.14`, trước `-0.20` ngang
    Again). Phù hợp với từ chỉ cần gợi ý nhẹ là nhớ nhưng nhìn lần đầu chưa nhớ ra.
  - **Phím 1-4 ở tab Chọn nghĩa** — bấm **1-4 để chọn đáp án** (trước đây bấm không có
    tác dụng), sau khi hiện đáp án bấm **1-4 để chấm** Hard/Vague/Good/Easy; nút đáp án
    hiện số 1-4. Tab Gõ từ vẫn chấm bằng 1-4 như trước.
  - **Ôn tập / Luyện tập: chế độ "Chọn nghĩa"** — thêm chế độ song song với gõ từ,
    đổi ngay trong màn hình bằng toggle **Gõ từ / Chọn nghĩa** (không cần chọn
    trước), giữ nguyên bộ từ, câu đang làm, điểm và queue ôn. Câu hỏi hiện **từ
    tiếng Anh + phiên âm + loại từ** và 4 lựa chọn nghĩa; 3 nghĩa nhiễu lấy
    **ngẫu nhiên từ toàn bộ từ vựng (list tổng)**, bộ nhiễu đổi mới mỗi lần ra đề.
    Trả lời
    xong lật thẻ hiện đáp án + ví dụ; chấm SRS vẫn 4 mức Hard / Vague / Good / Easy
    (Luyện tập: đúng/sai như cũ, sai lặp lại). Áp dụng cho cả màn **Ôn tập hằng
    ngày** và **Luyện tập**; màn Ôn grammar không có toggle (vì không gõ/chọn).
    **Mặc định khi mở màn là Chọn nghĩa** — đổi sang Gõ từ ngay trong màn hình.
  - **Nhập thủ công khi AI lỗi** — cùng một khung dán, dòng chỉ ghi từ vẫn nhờ
    AI lấy nghĩa như cũ; dòng viết theo quy tắc `POS :: từ :: nghĩa :: common`
    (hoặc `||`, hoặc format cũ `từ / POS / nghĩa`) thì lấy luôn nghĩa + loại từ
    bạn gõ và **không gọi AI**, phòng khi AI hỏng. Số POS 1–12 (1 Danh từ,
    2 Động từ, 3 Tính từ, 4 Trạng từ, 5 Giới từ, 6 Liên từ, 7 Đại từ, 8 Thán từ,
    9 Cụm động từ, 10 Thành ngữ, 11 Collocation, 12 Ngữ pháp) hiện ngay trong
    dialog. Nghĩa thêm `- chủ đề` để gắn nhãn; `common` tối đa 3 từ (ngăn cách
    bởi `·` `,` `;` `|` `/`). Dòng lỗi được báo rõ: Sai định dạng, Thiếu từ,
    Thiếu nghĩa, Số POS không hợp lệ, Common tối đa 3 từ, Trùng từ. Khi có dòng
    thủ công, nút đổi thành **Kiểm tra**; dòng thủ công không bị AI ghi đè và
    không bị gộp đồng nghĩa.
  - **Import không còn bị cắt kết nối** — trước đây import nhiều từ bị lỗi
    `Software caused connection abort` và cả danh sách hỏng. Giờ gửi từng lô
    nhỏ và tự thử lại khi mạng/socket bị cắt.
  - **Gộp từ đồng nghĩa khi import** — viết `verbose/wordy` (hoặc `verbose = wordy`)
    trên cùng một dòng là ra **1 card**: `verbose` là từ chính, `wordy` vào
    **Common synonyms**. Không viết gì đặc biệt thì AI vẫn tự gộp: hai từ cùng
    nghĩa (AI báo là đồng nghĩa, hoặc nghĩa tiếng Việt giống nhau) thành 1 card.
    Ở bước xem trước, dòng bị gộp tô màu riêng và ghi **Gộp vào "verbose"**,
    thống kê có ô **Gộp nghĩa**; mỗi nhóm tối đa 4 từ (1 từ chính + 3 synonyms).
  - **Sửa từ không còn thất bại vì câu ví dụ** — trước đây AI trả câu ví dụ thiếu
    từ khoá là cả lần sửa bị huỷ, thẻ giữ nguyên từ cũ. Giờ từ vẫn được lưu; câu
    ví dụ lỗi thì dùng câu mẫu an toàn, và vẫn bấm tạo lại ví dụ được như thường.
  0. **Cỡ chữ trong Settings** — mở bánh răng → mục **Cỡ chữ**, chọn
     **Chuẩn / Lớn / Rất lớn / Tối đa** (có ô xem trước chữ Aa). Áp dụng ngay
     cho toàn app, lưu lại cho lần mở sau. Trên iPad / web màn hình rộng chữ
     mặc định là **Rất lớn** và cột app nới rộng theo, nên không còn cảnh chữ
     nhỏ xíu giữa màn hình; điện thoại giữ nguyên cỡ cũ.
  1. **Widget "Từ cần ôn" ngoài màn hình chính** (chỉ Android): thêm widget hiện
     **số từ đến hạn** ngay trên màn hình chính, không cần mở app. Số to ở giữa,
     dòng chữ "từ cần ôn"; 0 từ thì ghi "Hôm nay xong hết 🎉"; chưa cập nhật lần
     nào thì hiện `--` + "Mở app để cập nhật"; chạm widget là mở app. Số tự cập
     nhật mỗi lần bạn mở app (widget cố ý không chạy nền/không đánh thức máy để
     đỡ tốn pin). Cách thêm: nhấn giữ màn hình chính → **Widget** → **VocabPro**
     → kéo **Từ cần ôn** ra chỗ trống.
  1. **Từ yêu thích** — chạm tim ở danh sách trang chủ, kết quả tìm kiếm, thẻ ôn tập, chủ đề, bộ từ, flashcard và luyện tập. Nút tim ở header trang chủ mở trang **Từ yêu thích** (có số lượng) và luyện đúng các từ đó. Cột "từ khó" cũ được bỏ, dữ liệu đánh dấu khó được reset.
  1. **Flashcard: phím tắt 1 / 2 / 3 / Enter** — bản web và máy có bàn phím cứng:
     **Enter** = lật thẻ, sau khi lật mới bấm **1** = Chưa biết, **2** = Đã biết,
     **3** = Nghe từ. Nút loa có chip **3**; dòng gợi ý phím nằm ngay dưới 2 nút.
  1. **Flashcard: nút loa to, đặt dưới thẻ** — loa không còn nằm cạnh từ; giờ là
     nút tròn lớn căn giữa, nằm giữa khung thẻ và 2 nút **Chưa biết / Đã biết**,
     bấm là đọc từ ngay. Hai nút to rõ hơn, bố cục kín, không còn khoảng trống.
  2. **Luyện tập: 3 chế độ chọn trước khi vào** — bấm **Luyện tập** rồi chọn
     **Chọn nghĩa / Gõ từ / Flashcard**; vào rồi không đổi chế độ giữa chừng.
     **Flashcard**: thẻ hiện từ tiếng Anh + phiên âm + loa; chạm thẻ (hoặc **Enter**)
     để lật mặt sau xem nghĩa/ví dụ/cụm từ nếu muốn, rồi bấm **Đã biết** hoặc
     **Chưa biết** (không bắt buộc lật trước). Thẻ chưa biết quay lại hàng đợi
     đến khi tất cả đều biết.
     Luyện tập không ghi SRS, không ảnh hưởng lịch ôn tập hằng ngày.
  3. **Luyện tập: khung đáp án phủ kín màn hình** — khi hiện đáp án, bàn phím tự
     đóng nên khung đáp án dùng trọn chiều cao màn hình từ trên xuống dưới
     (không còn bị bóp nhỏ), chữ to hơn (đáp án 44 → 48, nghĩa 18 → 20), nội
     dung canh giữa nên nhìn cân đối. Kết quả vẫn hiện **ngay lập tức** (không
     chờ mạng); PC / iPad có bàn phím cứng thì Enter vẫn sang câu tiếp, còn lại
     bấm nút **Tiếp**.
     **Xoá từ ngay trong kết quả tìm kiếm**: từ vừa xoá biến mất tức thì ở cả
     panel kết quả lẫn danh sách từ bên dưới (trước đây danh sách bên dưới vẫn
     giữ từ đã xoá cho tới khi tải lại trang).
  4. **Gỡ mô hình 2 loại** (theo yêu cầu): mọi từ đã thêm đều là từ muốn học,
     nên đã bỏ tab Học ngay / Nên biết, chip loại, phiên ôn Nên biết 4 đáp án và
     màn Phân loại lô 20 từ. Toàn bộ từ về 1 danh sách như trước (không xoá từ,
     không mất lịch ôn). Muốn ôn kĩ từ nào thì bấm ▶ ở màn chính rồi chạm chọn từ
     → Luyện tập. **Cụm từ đi kèm** vẫn được AI gợi ý 2–3 cụm/từ và hiện ở mặt
     sau thẻ ("Cụm từ: …").
  5. **Luyện tập: kết quả gọn trong 1 khung** — trả lời xong thì phần gõ từ được
     ẩn đi, toàn bộ kết quả (đúng/sai, đáp án, phiên âm, "Bạn gõ", ví dụ, lịch
     ôn) nằm gọn trong một màn hình, **không phải kéo xuống**; nút Tiếp luôn ở
     đáy. Ví dụ trong khung kết quả giới hạn 5–6 dòng cho gọn.
  6. **Luyện tập: bỏ Multiple Choice, dọn giao diện**: màn luyện tập chỉ còn
     **gõ từ** (không còn chọn đáp án 4 lựa chọn / phím tắt 1–4). Bố cục gọn
     lại: thẻ chỉ còn mức ghi nhớ + nghĩa; đáp án/phát âm/ví dụ/SRS hiện một lần;
     màn kết thúc rút gọn còn **"Đúng X/Y"** + **Làm lại** / **Thoát**. Nhãn
     chuyển hết sang tiếng Việt (kể cả mức ghi nhớ: Mới / Đang học / Đang ôn /
     Đã thuộc).
  7. **Tìm kiếm không thay danh sách**: gõ vào ô tìm kiếm thì kết quả nằm trong
     panel riêng ngay dưới ô (cao tối đa ~38% màn hình, tự cuộn), còn danh sách
     từ bên dưới **giữ nguyên từ và vị trí cuộn** — nhìn được cả 2 phần để kiểm
     tra từ đã tồn tại chưa. Mỗi dòng kết quả có từ, loại từ, chip **"Đã có"**,
     phát âm, nghĩa và nút loa; chạm để nghe, nhấn giữ để mở menu sửa/xoá.
     Không có kết quả → hiện **"Chưa có từ này trong bộ từ của bạn"** + nút
     **Thêm từ** (mở import với từ điền sẵn, AI lấy nghĩa/loại từ ngay, thêm
     xong tự đóng).
  8. **Import — loại trừ & trùng từ**:
     - Từ bạn bấm ⊘ loại trừ **không còn xuất hiện (và không bị tick)** ở danh sách
       đang lưu trong lúc import; danh sách chỉ còn đúng số từ sẽ được thêm.
     - Từ **trùng với bộ từ đã lưu** hiện luôn **nghĩa + loại từ** đã lưu ngay trong
       bảng import (dòng tô teal thay vì đỏ như lỗi); từ trùng ngay trong danh sách
       dán vào cũng hiện nghĩa của dòng đầu tiên.
  9. **Bỏ số thứ tự khi import**: dán danh sách đánh số (`29. asset`,
     `3) give up`, `29 - take off`) thì số thứ tự bị bỏ, từ lưu vào chỉ còn
     `asset`; số không phải thứ tự (`8-bit`, `3.14`, `24/7`) giữ nguyên. Áp
     dụng cả ở màn Import hàng loạt lẫn dialog Thêm từ (nhập nhiều dòng).
  10. **Chọn từ để luyện theo khoảng**: ở màn Gần đây bấm ▶ rồi chạm từ đầu,
     chạm từ cuối là chọn cả khoảng ở giữa; chạm lại một từ đã chọn để bỏ đúng
     từ đó. Dòng nhắc dưới tiêu đề hướng dẫn thao tác, áp dụng cả khi đang tìm
     kiếm.
  11. **Loại trừ từ khi import hàng loạt**: ở bước xem trước, mỗi dòng hợp lệ có
     nút ⊘ để bỏ từ đó khỏi lần import. Từ bị loại vẫn hiện (mờ, gạch ngang) và
     bấm lại là hoàn tác; số trên nút Import và thống kê cập nhật theo, màn kết
     quả ghi rõ đã loại trừ bao nhiêu từ.
  12. **Cài đặt → Cách AI sinh ví dụ**: chọn nghĩa phổ biến thay vì nghĩa hiếm
     (`concrete` → “cụ thể, rõ ràng”, `harness` → “tận dụng, khai thác”), chọn
     bối cảnh câu ví dụ (đời sống, công việc, IT, du lịch…), thêm yêu cầu riêng
     và xem trước đúng chỉ dẫn gửi AI. Lưu theo tài khoản, dùng ngay cho lần tạo
     nghĩa/ví dụ kế tiếp. Câu ví dụ không còn bị giới hạn trình độ A2–B1.
  13. **Mất mạng không còn làm mất tiến độ ôn tập**: mỗi lượt chấm điểm chỉ
     chuyển sang từ tiếp theo sau khi server đã ghi xong SRS. Nếu lưu thất bại,
     app chặn lại bằng hộp thoại **"Mất kết nối mạng"** với hai lựa chọn
     **Thử lại** / **Thoát** — lượt ôn đó không bị đánh rơi âm thầm.
  14. **Mở màn Ôn tập / Luyện tập khi offline** hiện đúng trạng thái
     **"Cần kết nối mạng"** + nút **Thử lại**, không còn hiện nhầm
     "All caught up!" / "No words to study".
  15. **Sửa từ ở mọi màn** (Ôn tập, Luyện tập, Gần đây, danh mục, bộ từ, tìm
     kiếm) có lớp phủ mờ khoá thao tác **"Đang lưu…"**, xong đổi thành dấu tick
     **"Đã lưu" + tên từ** rồi tan dần (blur nhẹ, spring, rung haptic). Không
     còn bấm nhầm trong lúc chờ.
  16. **Hết giật sau khi sửa từ**: màn danh mục / bộ từ cập nhật tại chỗ thay vì
     tải lại cả danh sách (nguyên nhân màn hình nhảy một cái).
  17. Giữ nguyên các cải tiến trước: import dán từ ngăn cách dấu phẩy + AI lấy
     nghĩa/phân loại, sửa từ trong Ôn tập, tìm kiếm toàn bộ từ, thẻ học hiển thị
     trọn vẹn ví dụ dài, và TTS trên iPad Safari tự phục hồi sau khi chuyển app.
- Yêu cầu: Android 7.0 (API 24) trở lên, CPU arm64-v8a
- Version: `1.2.0` (versionCode 3)
- Chữ ký: debug keystore (cùng khoá với các bản trước) nên cài đè trực tiếp, không cần gỡ app cũ

## Cách cài

1. Mở link tải APK bằng điện thoại (nên dùng Chrome).
2. Khi máy hỏi, bật **"Cho phép cài đặt ứng dụng từ nguồn không xác định"** cho trình duyệt
   (hoặc vào `Cài đặt` > `Bảo mật` > `Cài đặt ứng dụng không rõ nguồn gốc`).
3. Mở file vừa tải > **Cài đặt**.
4. Nếu Google Play Protect cảnh báo: chọn **"Vẫn cài đặt"** — APK ký bằng debug key và không phát hành qua Play Store.

## Ghi chú build

Lệnh tạo bản arm64 (nhẹ nhất):

```bash
flutter build apk --release --target-platform android-arm64 \
  --obfuscate --split-debug-info=build/symbols
```

- Đã bật sẵn `isMinifyEnabled` + `isShrinkResources` trong `android/app/build.gradle.kts`
  và tree-shake icon của Flutter.
- Bản arm64 chỉ chứa 1 ABI (`libflutter.so` ~11.1 MB + `libapp.so` ~5.4 MB) nên nhẹ hơn
  APK universal gộp 4 ABI.
- File giải mã crash log khi cần debug: `build/symbols/app.android-arm64.symbols`
  (không đưa vào repo; cần giữ lại sau mỗi lần build obfuscate).
