# MarPilot: Đánh giá dự án và Plan Spec nâng cấp

Dec 8, 2026 · @bbgaming12

## Kết luận

**MarPilot chưa sẵn sàng production cho doanh nghiệp.** Nó dùng tốt như công cụ nghiên cứu cá nhân với dữ liệu mô phỏng. Phần doanh nghiệp (tài khoản, phân quyền, đồng bộ, sổ tài chính) có lỗi chặn phát hành.

Năm lý do chính, tất cả đã tái hiện trên commit [5fd71b9](https://github.com/thuongtruong109/marpilot/commit/5fd71b9):

1. Đăng nhập không bị giới hạn số lần thử khi không có Redis: 40 lần sai liên tiếp đều chỉ trả 401.
2. Admin hạ được Owner xuống Viewer.
3. Khóa sổ không có hiệu lực thật trên máy chủ, và giao diện có thể bỏ mất thao tác khóa mà không báo.
4. Vai trò Analyst và Finance không thể đồng bộ dữ liệu từ giao diện (luôn 403).
5. Số liệu có thể sai: wizard đọc "12,50" EUR thành 1.388,89 USD; đổi thị trường không đổi biên lợi nhuận.

| Hạng mục                | Điểm /10 | Nhận xét ngắn                                                  |
| ----------------------- | -------- | -------------------------------------------------------------- |
| Độ hoàn thiện tính năng | 5        | Nhiều màn hình, nhưng một phần là số tĩnh hoặc khung chưa chạy |
| Độ đúng của số liệu     | 4        | Lỗi nhập số, dự báo tiền mặt, thị trường                       |
| Bảo mật và phân quyền   | 3        | Nền băm mật khẩu tốt, luật nghiệp vụ hở                        |
| Ổn định                 | 5        | Build và 72 unit test đạt; test trình duyệt còn đỏ             |
| UI/UX                   | 6        | Gọn, nhất quán; điều hướng và mobile còn nặng                  |
| Vận hành                | 3        | Chưa có Docker, migration, backup máy chủ tự động              |

Điểm số là đánh giá chủ quan của người rà soát, dùng để xếp ưu tiên.

**Điểm mạnh nên giữ:** giao dịch IndexedDB an toàn giữa nhiều tab, có điểm phục hồi; chặn SSRF cho endpoint AI tùy chỉnh; API key cá nhân chỉ nằm trong bộ nhớ; mật khẩu băm scrypt, token phiên chỉ lưu dạng băm; SQL dùng tham số và lọc theo tổ chức; giao diện ghi rõ dữ liệu mô phỏng; `npm audit` 0 lỗ hổng.

## Phạm vi và cách kiểm tra

Bản được đánh giá là commit 5fd71b9 ("complete AUD-01 to AUD-25", đẩy ngày 09/12/2026). Đợt rà soát đầu đọc bản trước đó (a61d552); các lỗi chưa kiểm lại trên bản mới được ghi rõ.

| Kiểm tra                                                              | Kết quả                             |
| --------------------------------------------------------------------- | ----------------------------------- |
| `npm run lint` (script kiểm tĩnh + TypeScript)                        | Đạt                                 |
| `npm test`                                                            | 72/72 đạt                           |
| `npm run build`                                                       | Đạt                                 |
| `npm audit`                                                           | 0 lỗ hổng                           |
| Playwright e2e                                                        | 18/22 đạt, 4 trượt                  |
| [GitHub Actions](https://github.com/thuongtruong109/marpilot/actions) | Cả 2 lần chạy gần nhất đều thất bại |

Tài liệu `docs/PRODUCTION_READINESS.md` trong repo đánh dấu e2e đạt 22/22. Kết quả này không khớp với lần chạy của tôi và trạng thái CI.

Môi trường thử: Node 22.23.5 (CI dùng 24.15.0), Chromium có sẵn (khác bản Playwright ghim). Nhãn bằng chứng dùng trong tài liệu:

- **Chạy**: đã tái hiện trên app hoặc API chạy cục bộ với dữ liệu giả.
- **Mã**: xác định bằng đọc mã.
- **Mã (bản cũ)**: đọc trên a61d552, chưa kiểm lại.

Chưa kiểm tra: gọi AI provider thật, Redis thật, tỷ giá trực tiếp, Safari/Firefox, tải đồng thời lớn, tính đúng pháp lý của quy tắc thuế.

## Kiến trúc và bản đồ tính năng

Ứng dụng vẫn là "local-first": người dùng làm việc trên trình duyệt, còn Business Workspace trên máy chủ là một bản sao đẩy lên bằng tay. Đây là gốc của nhiều xung đột bên dưới.

&#91;embedded content: kiến trúc hiện tại ở commit 5fd71b9\]

| Nhóm                 | Phân hệ                                        | Tình trạng thực tế                                                 |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------------------ |
| Nghiên cứu           | Command Center, Thị trường, Kho SKU, DA/BA Lab | Chạy; danh mục 45 SKU và nhiều biểu đồ là mô phỏng hoặc số cố định |
| Marketing            | Phễu, break-even, phân bổ ngân sách            | Nhập Ads chạy; benchmark là số tĩnh                                |
| Tài chính            | Sổ thu chi, Dự báo, MMO Lab                    | Chạy; có lỗi số dư dự báo và khóa sổ                               |
| Chuỗi cung ứng, Thuế | 3PL, MOQ, đánh giá lô hàng                     | Chủ yếu là máy tính giả định                                       |
| Dữ liệu              | Import thường, Import Wizard, backup           | Hai đường nhập song song                                           |
| Doanh nghiệp         | Đăng nhập, thành viên, audit, đồng bộ          | Mới thêm; chưa dùng được cho nhóm thật                             |
| Mở rộng              | Connectors, Jobs                               | Connectors chỉ là danh mục mô tả; Jobs không thực thi việc gì      |

## Lỗi nghiêm trọng: bảo mật, dữ liệu, ổn định

P0 là chặn phát hành, P1 phải sửa trước khi có khách thật. Đường dẫn tính từ `src/`.

### Bảo mật và phân quyền

| ID    | Mức | Lỗi và hậu quả                                                                                                                                                                    | Vị trí                                                         | Bằng chứng |
| ----- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------- |
| SEC-1 | P0  | Lỗi 503 của bộ giới hạn bị nuốt, nên production không Redis (hoặc Redis hỏng) không giới hạn đăng nhập, đăng ký. Dò mật khẩu tự do; `scryptSync` chặn event loop, dễ bị làm nghẽn | `app/api/v1/auth/route.ts`                                     | Chạy       |
| SEC-2 | P0  | Admin gửi email của Owner với role `viewer` là Owner bị hạ quyền. Không có luật "luôn còn ít nhất 1 Owner"                                                                        | `server/services/workspace-service.ts` `addOrganizationMember` | Chạy       |
| SEC-3 | P1  | Ai truy cập được máy chủ cũng tự đăng ký tổ chức mới; không có công tắc tắt                                                                                                       | `api/v1/auth` mode `register`                                  | Chạy       |
| SEC-4 | P1  | Khi có Redis, hạn mức đăng nhập dùng chung một bộ đếm 10 lần/phút cho mọi người. Một người có thể khóa tất cả                                                                     | `lib/server/ai-quota.ts` `consumeLoginAttempt`                 | Mã         |
| SEC-5 | P1  | Thêm được tài khoản của tổ chức khác vào tổ chức mình mà họ không đồng ý. Không có mời, xóa thành viên, đổi hay đặt lại mật khẩu, thu hồi mọi phiên                               | `workspace-service.ts`, `server/auth/rbac.ts`                  | Mã         |
| SEC-6 | P2  | Viewer đọc được sổ tài chính, danh sách thành viên và audit log (có email). `/api/health/dependencies` công khai cấu hình hạ tầng                                                 | `workspace-service.ts`, `api/health/dependencies`              | Mã         |
| SEC-7 | P2  | CSP còn `'unsafe-inline'` cho script                                                                                                                                              | `next.config.ts`                                               | Chạy       |

### Tài chính và đồng bộ

| ID    | Mức | Lỗi và hậu quả                                                                                                                                                                 | Vị trí                                                                  | Bằng chứng          |
| ----- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------- |
| FIN-1 | P0  | Khóa sổ đặt trên giao diện chỉ nằm trong `ledger`. Đẩy lên, cột khóa của máy chủ vẫn `null` và API vẫn nhận giao dịch vào kỳ đã khóa                                           | `features/workspace/BusinessWorkspacePanel.tsx`, `workspace-service.ts` | Chạy                |
| FIN-2 | P0  | Hai sổ lệch nhau: đồng bộ snapshot xóa sạch ledger trong khi bảng `transactions` vẫn còn dòng                                                                                  | `syncBusinessWorkspaceSnapshot`                                         | Chạy                |
| FIN-3 | P1  | Đang khóa kỳ vẫn đổi được số dư mở sổ; vai trò có `finance:approve` tự mở khóa, không cần lý do hay người thứ hai                                                              | `assertLockedPeriodRespected`                                           | Chạy                |
| FIN-4 | P1  | `reversalOfId` trỏ tới giao dịch không tồn tại vẫn được nhận. `refund` luôn tính là chi, `adjustment` luôn là thu. Quá 10.000 dòng thì giao dịch không vào ledger mà không báo | `createBusinessTransaction`                                             | Chạy (reversal), Mã |
| FIN-5 | P1  | Máy chủ quy đổi ngoại tệ bằng tỷ giá cố định trong mã, hoặc tỷ giá client tự gửi                                                                                               | `createBusinessTransaction`                                             | Mã                  |
| SYN-1 | P0  | Giao diện đẩy cả snapshot, nên Analyst bị 403 `finance:write`, Finance bị 403 `marketing:write`. Chỉ Owner/Admin đồng bộ được                                                  | `BusinessWorkspacePanel.handlePushLocalToServer`                        | Chạy                |
| SYN-2 | P1  | Báo "tự gửi lại khi có mạng" nhưng không có listener `online`. Mục `failed` đứng đầu hàng đợi chặn các mục sau, UI chỉ cho xóa mục xung đột                                    | `infrastructure/persistence/outbox.ts`                                  | Mã                  |
| SYN-3 | P1  | "Kéo về" ghi đè dữ liệu cục bộ ngay, không hỏi, không xem trước khác biệt                                                                                                      | `handlePullServerToLocal`                                               | Mã                  |

### Độ đúng dữ liệu và ổn định

| ID    | Mức | Lỗi và hậu quả                                                                                                                                                | Vị trí                                               | Bằng chứng          |
| ----- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------- |
| DAT-1 | P0  | Wizard bỏ mọi dấu phẩy: "12,50" EUR thành 1.388,89 USD; "1.234" EUR thành 1,37 USD. Chỉ cảnh báo chung, vẫn cho nhập                                          | `domain/products/import-wizard.ts`                   | Chạy                |
| DAT-2 | P0  | Import thường đọc "1.234" (kiểu Việt = 1234) thành 1,234                                                                                                      | `lib/data-import.ts` `number()`                      | Chạy                |
| STB-1 | P0  | Thao tác trước khi IndexedDB nạp xong bị bỏ: ô khóa sổ trở về trống và giao dịch kỳ đó vẫn được lưu                                                           | `hooks/useLocalWorkspace.ts`, `FinanceWorkspace.tsx` | Chạy                |
| STB-2 | P1  | Nạp file Ads ngay sau khi mở trang thỉnh thoảng báo "Không lưu được báo cáo quảng cáo" (3/8 lần chạy test, tính cả hai commit). Nhiều khả năng cùng gốc STB-1 | `handleImportedData`                                 | Chạy                |
| DAT-3 | P0  | Chọn file backup JSON là thay toàn bộ workspace ngay, không xác nhận                                                                                          | `CommandCenterClient.tsx`                            | Mã                  |
| DAT-4 | P0  | Thẻ "Tiền mặt cuối kỳ (T12)" bỏ tiền đầu kỳ: mặc định hiện 126.743 USD thay vì 136.743 USD                                                                    | `components/ForecastTab.tsx` `endCash`               | Chạy (hàm tính), Mã |
| DAT-5 | P1  | `observed_at` là ngày hôm nay bị từ chối từ 00:00 đến 07:00 giờ Việt Nam                                                                                      | `lib/data-import.ts`                                 | Chạy                |
| DAT-6 | P1  | CSV phân cách `;` hoặc tab (Excel tiếng Việt) không nhập được                                                                                                 | `lib/csv.ts`                                         | Mã                  |
| DAT-7 | P1  | Header Ads Manager thật như "Amount spent (USD)" không nhận; dòng Total bị cộng đôi; "Results" bị coi là đơn mua                                              | `lib/data-import.ts`                                 | Mã (bản cũ)         |
| DAT-8 | P1  | Nhập lại file SKU do chính app xuất làm nhân đôi 45 SKU gốc và mất một số trường                                                                              | `data-import.ts`, `calculations.ts`                  | Mã (bản cũ)         |

## Chức năng chưa đúng, dư thừa, xung đột

### Giao diện nói một đằng, hệ thống làm một nẻo

| ID     | Hiện tượng                                                                                                                                             | Bằng chứng  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| UIX-1  | Đổi thị trường US/EU/UK/CA/AU không đổi biên: cả 5 đều 27,9% và +9,34 USD/đơn. Dự báo cũng không dùng `region` (chỉ điểm nhu cầu có cộng riêng cho AU) | Chạy        |
| UIX-2  | Không có chỗ nào chọn tệp giá đang áp dụng, dù có nút "Mức giá (6)" và logic `activeTier`                                                              | Mã          |
| UIX-3  | Sửa mức giá lưu ngay từng phím; xóa ô là ghi 0 vào toàn dashboard; không có Hủy                                                                        | Chạy        |
| UIX-4  | SKU thiếu hoặc bằng 0 tăng trưởng hiển thị "+20%" (`trendYoY \|\| 20`) ở 4 chỗ                                                                         | Mã          |
| UIX-5  | Công tắc Free ship ghi "+18% AOV" nhưng tính 1,15                                                                                                      | Mã          |
| UIX-6  | "Ngách mặc định khi AI Research" được lưu nhưng không nơi nào khác dùng                                                                                | Mã          |
| UIX-7  | Số cố định trông như phân tích trực tiếp: "84.4% Traffic", tỷ lệ hoàn 19.3%, "+10.4% YoY" của Mỹ hiện cho mọi thị trường                               | Mã          |
| UIX-8  | Thanh MOQ chỉ làm nổi thẻ gần nhất, không tính cho đúng số lượng đã chọn                                                                               | Mã          |
| UIX-9  | Dự báo dùng phí sàn 14% và hoàn trả 4,5% nhưng không có ô sửa                                                                                          | Mã          |
| UIX-10 | "Phân tích lại" chế độ tức thì chỉ làm mới tỷ giá và ghi snapshot, nhưng thông báo như đã chấm điểm lại                                                | Mã (bản cũ) |
| UIX-11 | API Jobs (`analysis`, `forecast`, …) trả `completed` chỉ với vài số đếm; job hoãn nằm `queued` mãi                                                     | Chạy        |
| UIX-12 | Connectors Shopify, TikTok Shop chỉ là mô tả và interface, chưa có triển khai                                                                          | Mã          |

### Xung đột

- **Hai sổ tài chính** (snapshot ledger và bảng transactions), không đối soát.
- **Hai khái niệm khóa sổ** (trong ledger và cột máy chủ), không đồng bộ.
- **Hai đường nhập liệu** (import thường và Wizard) với luật đọc số khác nhau: cùng một file cho hai kết quả.
- **Hai hệ đăng nhập** (Business Workspace và mật khẩu AI máy chủ), người dùng khó phân biệt.
- **Hai bộ phân quyền theo vai trò**: "góc nhìn vai trò" trên header không liên quan RBAC.
- Phím Esc khi đang mở dropdown trong hộp Cài đặt đóng luôn cả hộp thoại (Chạy).

### Dư thừa hoặc nên gộp

| Thành phần                                                                                                         | Đề xuất                                       |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `AiStatusModal` được khai báo nhưng không dùng                                                                     | Xóa                                           |
| `ref/` (4 file HTML khoảng 13.000 dòng) và một bản sao trong `public/assets/aistudio/` đang được phục vụ công khai | Xóa khỏi repo, hoặc chuyển ra ngoài `public/` |
| `tsconfig.tsbuildinfo` vẫn nằm trong git dù đã có trong .gitignore                                                 | `Gỡ khỏi git`                                 |
| `metadata.json` còn tên cũ "NexusCommerce 2026"                                                                    | Cập nhật hoặc xóa                             |
| 16 file `docs/` và `audit.md` mô tả trạng thái đạt hơn thực tế                                                     | Rút gọn, sinh trạng thái từ CI                |
| Hai ô tìm kiếm trên trang chủ; hai bộ chọn thị trường                                                              | Giữ một                                       |
| Máy tính position size (giao dịch tài chính) nằm trong sổ thu chi (bản cũ)                                         | Chuyển sang MMO Lab hoặc bỏ                   |
| Nhiều máy tính unit economics với công thức khác nhau (bản cũ)                                                     | Một hàm chuẩn duy nhất                        |

## UI/UX và luồng sử dụng

Giao diện gọn và nhất quán, không tràn ngang ở màn 390 px, không có lỗi console khi duyệt các phân hệ. Chưa mượt ở ba điểm: khó tìm đường, quá dày thông tin, thiếu an toàn khi thao tác.

| Bước người dùng         | Vướng mắc                                                                                                                     | Cần làm                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Vào lần đầu             | Không có onboarding. Header, thanh tìm kiếm, cảnh báo, banner, bộ lọc thứ hai đẩy sản phẩm đầu tiên xuống gần cuối màn 900 px | Onboarding 3 bước; gộp tìm kiếm và lọc; thu gọn banner                   |
| Điều hướng              | 14 phân hệ nằm trong một dropdown. Bảng lệnh chỉ mở bằng Ctrl/⌘ K, điện thoại không dùng được                                 | Sidebar chia nhóm trên desktop, thanh dưới trên mobile, nút mở bảng lệnh |
| Nạp dữ liệu             | Hai đường nhập; không xem trước ở đường thường; lỗi khó hiểu                                                                  | Một wizard duy nhất, có chọn định dạng số và xem trước                   |
| Quản lý SKU             | Không thấy chức năng sửa hay xóa từng SKU tự nhập                                                                             | Sửa, xóa, hoàn tác, thao tác hàng loạt                                   |
| Lọc, xem                | Trang không reset khi đổi bộ lọc; nút "Đặt lại" đổi cả thị trường về US (bản cũ)                                              | Reset trang; reset đúng phạm vi                                          |
| Thao tác xóa, khôi phục | Nhiều nơi không xác nhận, không hoàn tác                                                                                      | Hộp xác nhận kèm tóm tắt thay đổi                                        |
| Phản hồi                | Thông báo nằm đầu trang, không tự ẩn, dễ bị che (bản cũ)                                                                      | Toast cố định, `aria-live`, phân loại lỗi và thành công                  |
| Đồng bộ nhóm            | Nằm sâu trong tab Data & AI; phải tự đẩy và kéo; không biết đang xem bản nào                                                  | Chỉ báo trạng thái đồng bộ trên header; tự đồng bộ                       |
| Mobile                  | Trang Kho SKU cao khoảng 19.000 px; 140 nút thấp hơn 32 px                                                                    | Danh sách ảo hóa, thẻ thu gọn, vùng chạm tối thiểu 44 px                 |
| Đọc số liệu             | 225 đoạn chữ dưới 11 px ở Kho SKU, 99 ở trang chủ                                                                             | Cỡ tối thiểu 12 px                                                       |

Về trợ năng, nên bổ sung: tìm kiếm có vai trò combobox và phím mũi tên, nhãn cho ô nhập trong bảng mức giá, trạng thái `aria-pressed`, vòng focus cho slider (Mã, bản cũ). Chế độ tối nên áp trước khi hydrate để tránh nháy sáng, và màu biểu đồ cần theo theme (bản cũ).

## Hiệu năng, kiểm thử, vận hành

**Chưa tối ưu, nhưng đây chưa phải nút thắt chính.** Ưu tiên độ đúng trước.

### Hiệu năng

- `CommandCenterClient.tsx` đã giảm từ 2.567 còn 1.790 dòng nhưng vẫn giữ gần hết state; gõ một phím có thể render lại cả cây.
- Hàm so sánh khi sắp xếp tính lại metrics và điểm ở mỗi lần so.
- `ChartCanvas` hủy và tạo lại biểu đồ mỗi lần config đổi.
- Tổng JS chunk khoảng 1,5 MB chưa nén (tất cả phân hệ, không phải tải lần đầu). Chưa đo Core Web Vitals.
- Máy chủ dùng SQLite và scrypt đồng bộ, chặn event loop khi tải cao. Mỗi workspace là một khối JSON, càng lớn đọc ghi càng chậm.

### Kiểm thử

- 4 test e2e trượt: khóa sổ (3/3 lần, do STB-1), nạp Ads (chập chờn, STB-2), hai test PDF so ảnh biểu đồ (nguyên nhân chưa xác định, nghi do animation).
- Test khóa sổ chỉ chờ giao diện hiện ra, không chờ dữ liệu sẵn sàng. Test đang bắt đúng một lỗi thật, không nên chỉ thêm `waitForTimeout`.
- Chưa có test cho: giới hạn đăng nhập, bảo vệ Owner, đồng bộ theo từng vai trò, khóa sổ qua đồng bộ, định dạng số Việt Nam.
- `lint` là script tự viết cộng TypeScript; chưa có ESLint (hooks, a11y).

### Vận hành

| Hạng mục       | Hiện trạng                                                                             | Cần                                   |
| -------------- | -------------------------------------------------------------------------------------- | ------------------------------------- |
| Triển khai     | Không thấy Dockerfile; SQLite trên đĩa cục bộ không hợp serverless hoặc nhiều instance | Docker + volume, hoặc chuyển Postgres |
| Database       | `node:sqlite` còn báo thử nghiệm trên Node 22; `package.json` không có `engines`       | Ghim Node, cân nhắc driver ổn định    |
| Schema         | `CREATE TABLE IF NOT EXISTS`, không có phiên bản                                       | Migration có đánh số                  |
| Backup máy chủ | Chỉ là mục việc người vận hành tự làm                                                  | Backup tự động và diễn tập khôi phục  |
| Giám sát       | Metrics trong bộ nhớ, log console                                                      | Theo dõi lỗi, cảnh báo, uptime        |
| Phát hành      | CI đỏ vẫn đẩy thẳng `main`                                                             | Bảo vệ nhánh, bắt buộc CI xanh        |

## Tính năng nên thêm

Chỉ thêm sau khi xong Giai đoạn 0 và 1 của plan.

| Ưu tiên | Tính năng                                                                             | Giá trị cho doanh nghiệp            |
| ------- | ------------------------------------------------------------------------------------- | ----------------------------------- |
| 1       | Giả định theo thị trường (VAT/GST, thuế NK, phí sàn, ship), có nguồn và ngày hiệu lực | Con số theo thị trường mới có nghĩa |
| 1       | Quản lý SKU đầy đủ: sửa, xóa, lịch sử giá vốn, báo giá nhà cung cấp cập nhật COGS     | Dữ liệu thật thay dữ liệu mẫu       |
| 1       | Mời thành viên qua email, đổi và đặt lại mật khẩu, 2FA, quản lý phiên                 | Dùng được cho nhóm                  |
| 2       | Một connector thật trước (Shopify: sản phẩm, đơn, payout)                             | Hết nhập tay                        |
| 2       | Nhập chi tiêu quảng cáo theo ngày, chiến dịch, SKU; lãi lỗ thực theo SKU              | Quyết định scale hay tắt            |
| 2       | Nhập sao kê, payout và đối soát với sổ                                                | Số liệu tài chính tin được          |
| 2       | Tự đồng bộ, hợp nhất theo từng bản ghi                                                | Nhiều người cùng làm                |
| 3       | Job chạy nền thật, cảnh báo qua email, Telegram                                       | Quy tắc tự chạy                     |
| 3       | Tồn kho, điểm đặt hàng lại, lịch công nợ trong dự báo                                 | Dự báo dòng tiền sát thực tế        |
| 3       | Báo cáo định kỳ cho lãnh đạo (PDF/Excel đầy đủ, không chỉ trang đang xem)             | Chia sẻ nhanh                       |
| 3       | Song ngữ Việt/Anh, tiền tệ báo cáo VND                                                | Mở rộng người dùng                  |

**Nên chưa làm:** thêm tab mới, thêm biểu đồ mô phỏng, thêm nhà cung cấp AI. Ứng dụng đang rộng hơn mức đã làm chắc.

## Plan Spec nâng cấp

Mục tiêu: một nhóm 5–20 người dùng chung, số liệu tài chính đúng và truy vết được. Thứ tự bắt buộc: chặn lỗi → một nguồn dữ liệu → trải nghiệm → tính năng. Ước lượng tính theo ngày công của 1 lập trình viên quen Next.js, chưa kiểm chứng.

| Giai đoạn | Nội dung                               | Ước lượng | Cổng ra          |
| --------- | -------------------------------------- | --------- | ---------------- |
| GĐ0       | Vá lỗi chặn phát hành                  | 5–7 ngày  | Hết P0, CI xanh  |
| GĐ1       | Một nguồn dữ liệu, tài khoản, vận hành | 4–5 tuần  | Pilot nội bộ     |
| GĐ2       | Độ đúng nghiệp vụ và UX                | 4 tuần    | Pilot khách thật |
| GĐ3       | Tích hợp và tự động hóa                | 6–8 tuần  | Phát hành        |

Trước khi GĐ0 xong, không nên đưa Business Workspace lên Internet. Nếu đã đưa lên, hãy đặt nó sau VPN hoặc lớp xác thực ở reverse proxy.

### Quy tắc chung cho mọi việc

- Mỗi lỗi: viết test tái hiện trước, rồi mới sửa.
- Một PR một việc; CI xanh mới được merge vào `main`.
- Số tiền lưu bằng số nguyên đơn vị nhỏ nhất; công thức chỉ nằm ở `src/domain/`.
- Mọi số hiển thị có một trong ba nhãn: dữ liệu của bạn, giả định, tham chiếu (nguồn + ngày). Không có số thì hiện "N/A", không gán mặc định.

### GĐ0: vá lỗi chặn phát hành

| Việc                                  | Đặc tả                                                                                                                                                                                                                                                             | Nghiệm thu                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| 0.1 Giới hạn đăng nhập (SEC-1, SEC-4) | Bộ đếm theo IP và theo email: 5 lần/15 phút, tăng dần thời gian chờ. Không có Redis thì dùng bộ đếm trong SQLite. Lỗi bộ đếm thì từ chối. Chỉ tin `X-Forwarded-For` từ proxy khai báo. Đổi `scryptSync` sang bản bất đồng bộ; luôn băm giả khi email không tồn tại | Lần sai thứ 6 trả 429 kèm `Retry-After`; người dùng khác vẫn đăng nhập được |
| 0.2 Đăng ký (SEC-3)                   | Biến `ALLOW_SIGNUP`, mặc định `false` ở production; tổ chức đầu tiên tạo bằng mã khởi tạo                                                                                                                                                                          | Tắt thì `register` trả 403                                                  |
| 0.3 Bảo vệ vai trò (SEC-2, SEC-5)     | Admin không sửa được Owner; không tự đổi vai trò mình; luôn còn ít nhất 1 Owner; không âm thầm thêm tài khoản đã tồn tại ở tổ chức khác                                                                                                                            | Test ma trận 5 vai trò × 5 vai trò                                          |
| 0.4 Khóa sổ (FIN-1, FIN-3)            | Một nguồn duy nhất là cột máy chủ; endpoint riêng `POST /workspaces/:id/period-lock` cần lý do; mở khóa chỉ Owner; khóa cả số dư mở sổ                                                                                                                             | Mọi đường ghi vào kỳ khóa trả 403                                           |
| 0.5 Hai sổ (FIN-2, FIN-4)             | Tạm thời: từ chối snapshot làm mất hoặc sửa dòng có trong `transactions`; kiểm tra `reversalOfId` tồn tại, cùng workspace, chưa bị đảo                                                                                                                             | Test xóa qua sync trả 409                                                   |
| 0.6 Đồng bộ theo vai trò (SYN-1)      | Client chỉ gửi phần đã đổi và được phép ghi; máy chủ trả danh sách phần bị từ chối                                                                                                                                                                                 | Analyst và Finance đẩy thành công phần của mình                             |
| 0.7 Sẵn sàng dữ liệu (STB-1, STB-2)   | Khóa mọi điều khiển ghi và hiện skeleton đến khi `ready`; hoặc xếp hàng thao tác rồi áp sau khi nạp                                                                                                                                                                | 4 test e2e xanh 20 lần liên tiếp                                            |
| 0.8 Đọc số (DAT-1, DAT-2, DAT-6)      | Một bộ đọc dùng chung; người dùng chọn locale `vi-VN` hoặc `en-US`; giá trị mơ hồ thì chặn dòng; tự nhận `,` `;` tab                                                                                                                                               | Bảng test: "12,50", "1.234", "1.234,56", "1,234.56", "₫25.000"              |
| 0.9 Ghi đè dữ liệu (DAT-3, SYN-3)     | Hộp xác nhận hiện số bản ghi thêm, sửa, mất; tự tải backup trước khi ghi                                                                                                                                                                                           | Không có đường ghi đè một chạm                                              |
| 0.10 Số dư và ngày (DAT-4, DAT-5)     | Thẻ T12 dùng `closingCash`, thêm cột vào CSV; so ngày theo lịch địa phương                                                                                                                                                                                         | Test mặc định ra 136.743; test giờ UTC+7                                    |

### GĐ1: một nguồn dữ liệu, tài khoản, vận hành

**1.1 Quyết định chế độ.** Local (cá nhân, IndexedDB) và Business (máy chủ là nguồn đúng, IndexedDB chỉ là cache). Header luôn hiện đang ở chế độ nào.

**1.2 Mô hình dữ liệu** thay cho `snapshot_json`:

| Bảng                | Trường chính                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `products`          | org_id, workspace_id, sku, tên, giá (minor), tiền tệ, provenance, version, deleted_at                           |
| `product_costs`     | product_id, thị trường, COGS, ship, hiệu lực từ ngày                                                            |
| `ledger_entries`    | account_id, ngày, loại, số tiền (minor), tiền tệ, tỷ giá + nguồn, reversal_of, external_id; chỉ thêm, không xóa |
| `period_locks`      | tháng, người khóa, lý do, thời điểm                                                                             |
| `ad_daily`          | ngày, kênh, chiến dịch, spend, click, đơn, doanh thu                                                            |
| `settings`          | mức giá, quy tắc, góc nhìn, dự báo; có version riêng                                                            |
| `schema_migrations` | số phiên bản                                                                                                    |

**1.3 API.** CRUD theo tài nguyên, phân trang cursor, `If-Match` theo bản ghi, `Idempotency-Key` gắn với băm nội dung và ghi cùng transaction. Gộp `/api/session` vào đăng nhập chung; quyền dùng AI máy chủ là một permission.

**1.4 Chuyển đổi.** Script đưa snapshot và bảng `transactions` sang bảng mới, có báo cáo dòng lệch để người dùng duyệt; giữ bản gốc 30 ngày.

**1.5 Tài khoản.** Mời bằng link có hạn, xóa thành viên, đổi và đặt lại mật khẩu, xem và thu hồi phiên, 2FA TOTP cho Owner/Admin, chọn tổ chức.

**1.6 Hạ tầng.** Chọn Postgres nếu chạy nhiều instance, SQLite + volume nếu một máy. Dockerfile, healthcheck, backup hằng ngày, diễn tập khôi phục, theo dõi lỗi, CSP dùng nonce, bảo vệ nhánh `main`.

**Nghiệm thu GĐ1:** hai người khác vai trò sửa đồng thời không mất dữ liệu; khôi phục từ backup đạt trong 30 phút; tổng sổ trước và sau chuyển đổi khớp đến cent.

### GĐ2: độ đúng nghiệp vụ và UX

| Việc                         | Đặc tả                                                                                                               | Nghiệm thu                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 2.1 Giả định theo thị trường | `MarketProfile` {thuế NK, VAT/GST, phí sàn theo nền tảng, ship theo kg, nguồn, ngày}; sửa được; quá hạn thì cảnh báo | Đổi thị trường thì số đổi và xem được vì sao                 |
| 2.2 Một công thức            | Mọi màn gọi `domain/economics`; xóa công thức riêng ở Analytics, Marketing, Supply                                   | Cùng đầu vào ra cùng kết quả ở mọi màn                       |
| 2.3 Mức giá                  | Có bộ chọn tệp giá; sửa trên bản nháp, bấm Áp dụng mới lưu, có Hủy                                                   | e2e chọn, sửa, hủy                                           |
| 2.4 Số giả                   | Bỏ `\|\| 20`, sửa Free ship, MOQ tính thật, thêm ô phí sàn và hoàn trả; gắn nguồn cho benchmark hoặc bỏ              | Không còn số không rõ gốc                                    |
| 2.5 Quản lý SKU              | Sửa, xóa mềm, hoàn tác, hàng loạt; xuất rồi nhập lại không đổi dữ liệu                                               | Test round-trip                                              |
| 2.6 Một wizard nhập          | Upload → nhận định dạng → ánh xạ → xem trước → xung đột → ghi; có mẫu Meta, TikTok, Google Ads; bỏ dòng Total        | Nhập được file thật của 3 nền tảng                           |
| 2.7 Điều hướng               | Sidebar 5 nhóm: Tổng quan, Sản phẩm, Marketing, Tài chính, Dữ liệu & Cài đặt; breadcrumb; nút bảng lệnh              | Đến mọi phân hệ trong tối đa 2 lần bấm                       |
| 2.8 Tương tác                | Toast chuẩn, xác nhận và hoàn tác, Esc chỉ đóng lớp trên cùng, trạng thái rỗng, lỗi, đang tải                        | Test bàn phím                                                |
| 2.9 Mobile và a11y           | Vùng chạm 44 px, chữ ≥ 12 px, danh sách ảo hóa, WCAG 2.1 AA                                                          | axe không còn lỗi nghiêm trọng                               |
| 2.10 Hiệu năng               | Tách state theo phân hệ, `useDeferredValue`, tính metrics một lần, cập nhật chart tại chỗ, lazy modal                | 10.000 SKU: gõ tìm kiếm phản hồi dưới 200 ms; LCP dưới 2,5 s |

### GĐ3: tích hợp và tự động hóa

1. Hàng đợi job thật có retry, hủy, nhật ký; bỏ trạng thái `completed` giả.
2. Connector Shopify: OAuth, token mã hóa, đồng bộ tăng dần, webhook, đối soát đơn và payout.
3. Connector quảng cáo đầu tiên (Meta hoặc TikTok, theo khách pilot).
4. Quy tắc chạy theo lịch, cảnh báo email và Telegram, chống gửi trùng.
5. Dự báo có tồn kho và công nợ; báo cáo định kỳ.

**Nghiệm thu GĐ3:** 7 ngày đồng bộ liên tục, số đơn và payout khớp nguồn; job lỗi được thử lại và có cảnh báo.

### Ma trận kiểm thử bắt buộc

| Nhóm        | Trường hợp                                                                            |
| ----------- | ------------------------------------------------------------------------------------- |
| Dữ liệu vào | File rỗng, 10.000 dòng, BOM, UTF-16, số kiểu Việt/Mỹ, trùng mã, ngày biên, đa tiền tệ |
| Đồng thời   | Hai tab, hai người, offline rồi online, gửi lặp, xung đột version                     |
| Quyền       | Mỗi endpoint × 5 vai trò × tổ chức khác                                               |
| Lỗi ngoài   | Redis, AI, tỷ giá hỏng hoặc chậm; đĩa đầy; IndexedDB bị chặn                          |
| Phiên       | Hết hạn giữa chừng, đổi vai trò khi đang đăng nhập, đăng xuất mọi thiết bị            |
| Trình duyệt | Chrome, Safari iOS, Firefox; màn 360 px đến 1920 px                                   |

### Định nghĩa "sẵn sàng production"

- [ ] Không còn lỗi P0, P1 đang mở
- [ ] CI xanh trên `main`, bắt buộc trước khi merge
- [ ] Một nguồn dữ liệu cho tài chính, đối soát khớp
- [ ] Rà soát bảo mật độc lập
- [ ] Diễn tập khôi phục backup thành công
- [ ] Có theo dõi lỗi, cảnh báo và quy trình xử lý sự cố
- [ ] Pilot 2–4 tuần với người dùng thật
- [ ] Điều khoản, chính sách dữ liệu; chuyên gia xác nhận quy tắc thuế
