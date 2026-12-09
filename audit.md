# **MarPilot Ultimate — Production Readiness Audit & Upgrade Specification**

**Đối tượng đánh giá:** [github.com/thuongtruong109/marpilot](https://github.com/thuongtruong109/marpilot?utm_source=chatgpt.com)

**Ngày đánh giá:** 08/12/2026 — nhánh `main`.

**Phạm vi:** Software Architecture, Code Quality, Business Logic, Data Integrity, Security, Performance, Reliability, Scalability, UI/UX, Testing, DevOps và Enterprise Readiness.

Tôi đánh giá MarPilot theo hai góc độ: một công cụ hỗ trợ nghiên cứu, phân tích kinh doanh dành cho cá nhân và một nền tảng vận hành doanh nghiệp thực sự, nơi dữ liệu, tính chính xác và sự ổn định có thể ảnh hưởng trực tiếp đến quyết định tài chính.

# **PHẦN I. ĐÁNH GIÁ HIỆN TRẠNG**

## **1. Executive Summary — Kết luận tổng quan**

Production Readiness

# **Chưa đạt chuẩn Enterprise**

Advanced MVP / Local-first Business Workspace

Cần nâng cấp

**Sử dụng cá nhân**

Kiến trúc hiện tại phù hợp với mục đích phân tích và mô phỏng.

**Doanh nghiệp nhỏ**

Có thể thử nghiệm nội bộ, có kiểm soát và sao lưu độc lập.

**Enterprise / SaaS Production**

Chưa đủ điều kiện làm hệ thống vận hành hoặc nguồn dữ liệu nghiệp vụ chính thức.

MarPilot đã vượt qua giai đoạn một website demo đơn thuần. Project có sự đầu tư vào xử lý dữ liệu, kiểm tra đầu vào, lưu trữ IndexedDB, phục hồi dữ liệu, nguồn gốc thông tin, phân tích tài chính, kết nối AI và kiểm thử tự động.

Tuy nhiên, **khoảng cách giữa một ứng dụng có nhiều chức năng và một hệ thống doanh nghiệp đáng tin cậy vẫn còn tương đối lớn.**

Những vấn đề cốt lõi nằm ở:

- Kiến trúc lưu trữ dữ liệu và tính liên tục trong vận hành.
- Độ chính xác, tính xác thực của dữ liệu nghiệp vụ.
- Khả năng cộng tác, phân quyền và kiểm soát thay đổi.
- Tích hợp dữ liệu kinh doanh thực tế.
- Khả năng phát hiện, xử lý và phục hồi sự cố.
- Sự nhất quán giữa tính năng, giao diện và luồng nghiệp vụ.

Chính tài liệu của repository cũng xác định project hiện là workspace lưu trên thiết bị, chưa có đầy đủ backend, hệ thống đồng bộ, quản lý tài khoản nhóm và tích hợp nghiệp vụ thực tế.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

thuongtruong109/marpilot · GitHub+1

**Giới hạn của lần audit:** Tôi đã truy cập được README, cấu hình project và một số file mã nguồn trực tiếp trên GitHub. Tuy nhiên, môi trường hiện tại không clone được repository, một số đường dẫn thư mục không truy cập được và website Netlify không mở được qua công cụ kiểm tra. Vì vậy, đây là static architecture/source review từng phần, chưa phải kết quả thực thi toàn bộ unit test, E2E, penetration test, benchmark hoặc kiểm tra trực quan từng màn hình. Tôi sẽ phân biệt rõ vấn đề đã xác nhận với rủi ro cần kiểm chứng, không mặc định tất cả chức năng đang hoạt động tốt hoặc đang có lỗi.

## **2. Phát hiện quan trọng: CI đang có kết quả thất bại**

Đây là một trong những vấn đề cần xử lý đầu tiên, trước cả việc bổ sung tính năng mới.

## **Verify MarPilot #1**

Failure — Exit code 1

Branch: main · Commit: a61d552

Thời điểm

**06/12/2026**

Thời gian chạy

2 phút 34 giây

Annotations

1 error, 1 warning

Browser test artifacts

20,2 MB

[Xem GitHub Actions run](https://github.com/thuongtruong109/marpilot/actions/runs/47662714873?utm_source=chatgpt.com)

Workflow công khai mà tôi truy xuất được có trạng thái thất bại. Ngoài ra còn có cảnh báo về các GitHub Actions sử dụng runtime Node.js 20 đã deprecated. Log chi tiết yêu cầu đăng nhập nên chưa thể kết luận chính xác test nào bị lỗi. Cũng chưa có bằng chứng CI thành công cho HEAD hiện tại trong phạm vi kiểm tra.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub+1

**Đây là một Release Blocker.** Không nên công nhận bất kỳ phiên bản nào production-ready nếu chưa có pipeline kiểm thử thành công tương ứng với chính commit được triển khai.

## **3. Chấm điểm mức độ hoàn thiện**

Điểm dưới đây là đánh giá chuyên gia sơ bộ dựa trên kiến trúc và bằng chứng hiện có, không phải kết quả benchmark thực tế.

Mức độ phát triển tính năng

# **78/100**

Enterprise readiness

# **39/100**

Ý tưởng và định hướng sản phẩm

90/100

Độ phong phú chức năng

83/100

Công nghệ và nền tảng

80/100

Tổ chức mã nguồn

68/100

Thiết kế lưu trữ local

78/100

Business logic

62/100

Bảo mật

53/100

Độ chính xác dữ liệu thực tế

43/100

Kiến trúc UI/UX

72/100

Performance engineering

60/100

Testing & CI/CD

45/100

Reliability & Recovery

48/100

Scalability

30/100

Observability

25/100

Multi-user & Collaboration

15/100

Automation & Integrations

28/100

Điểm UI/UX ở đây phản ánh cấu trúc tương tác trong mã nguồn, chưa bao gồm usability testing trực tiếp. Các điểm số cũng không nên được lấy trung bình để quyết định phát hành: chỉ một lỗi nghiêm trọng về mất dữ liệu hoặc bảo mật cũng đủ để chặn production.

# **4. Software Architecture — Đánh giá kiến trúc**

## **4.1. Technology Stack**

Từ `package.json` và các file cấu hình, project đang sử dụng:

| Công nghệ        | Phiên bản khai báo |
| ---------------- | ------------------ |
| Next.js          | ^16.5.0            |
| React            | ^19.0.1            |
| TypeScript       | ^7.0.2             |
| Tailwind CSS     | ^4.3.3             |
| Chart.js         | ^4.6.2             |
| Motion           | ^12.23.24          |
| Lucide React     | ^0.546.0           |
| Playwright       | 1.65.2             |
| Google GenAI SDK | ^3.7.0             |
| IndexedDB        | Browser native     |
| Node.js          | 24 theo README     |

Đây là phiên bản khai báo trong manifest, chưa phải xác nhận phiên bản dependency thực tế đã được cài đặt và chạy thành công.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

### **Kiến trúc hiện tại**

Sơ đồ giản lược kiến trúc hiện tại từ những thành phần đã xác định được.

Kiến trúc này có lợi thế là dễ triển khai, ít chi phí hạ tầng, phù hợp với cá nhân và không cần gửi toàn bộ dữ liệu nghiệp vụ lên cloud.

Nhưng điểm yếu xuất hiện khi mở rộng sang:

- Nhiều nhân viên cùng làm việc.
- Nhiều cửa hàng, dự án và tài khoản quảng cáo.
- Dữ liệu lớn và cập nhật liên tục.
- Công việc chạy nền 24/7.
- Báo cáo tài chính cần khả năng kiểm toán.
- Phân quyền truy cập thông tin nhạy cảm.

## **4.2. God Component — Vấn đề tập trung quá nhiều trách nhiệm**

File [CommandCenterClient.tsx](https://github.com/thuongtruong109/marpilot/blob/main/src/components/CommandCenterClient.tsx?utm_source=chatgpt.com) có:

# **2.567**

Dòng mã nguồn

# **93,4 KB**

Kích thước source

# **High**

Complexity risk

Component này đang quản lý nhiều nhóm state, bao gồm bộ lọc, điều hướng, dữ liệu SKU, cấu hình giá, quảng cáo, lịch sử, watchlist, tỷ giá, modal và pipeline phân tích.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub+1

Đây là một dạng **God Component risk**.

Không phải cứ file dài là code xấu, nhưng việc tập trung nhiều trách nhiệm độc lập vào một component sẽ làm tăng nguy cơ:

| Rủi ro            | Hậu quả                                         |
| ----------------- | ----------------------------------------------- |
| State coupling    | Thay đổi một tính năng ảnh hưởng tính năng khác |
| Stale closure     | Kết quả phân tích sử dụng bộ lọc cũ             |
| Render cascade    | Nhiều vùng giao diện render lại không cần thiết |
| Race condition    | Kết quả request cũ ghi đè kết quả mới           |
| Logic duplication | Nhiều nơi tính cùng một chỉ số                  |
| Regression        | Sửa bug ở module A gây lỗi module B             |
| Testability       | Khó kiểm thử độc lập từng nghiệp vụ             |

### **Đề xuất**

Tách thành các feature module với ranh giới rõ ràng.

```
src/
├── app/
├── features/
│   ├── command-center/
│   ├── product-intelligence/
│   ├── market-research/
│   ├── marketing/
│   ├── finance/
│   ├── forecasting/
│   ├── supply-chain/
│   ├── compliance/
│   ├── automation/
│   ├── integrations/
│   └── workspace/
├── domain/
│   ├── products/
│   ├── economics/
│   ├── accounting/
│   ├── attribution/
│   └── risk/
├── infrastructure/
│   ├── persistence/
│   ├── cache/
│   ├── providers/
│   └── telemetry/
├── shared/
│   ├── ui/
│   ├── hooks/
│   ├── validation/
│   └── utils/
└── server/
```

Không nên rewrite toàn bộ project. Hãy refactor từng phần, giữ nguyên hành vi đã được kiểm thử và tách business logic khỏi React component.

# **5. Danh sách vấn đề kỹ thuật đã phát hiện**

Tôi phân loại theo:

- **P0:** Chặn phát hành production.
- **P1:** Rủi ro cao, cần xử lý trước khi mở rộng người dùng.
- **P2:** Cải thiện chất lượng, hiệu năng và UX.
- **P3:** Hoàn thiện, tối ưu và mở rộng.

| ID     | Phát hiện                                               | Ưu tiên | Bằng chứng         |
| ------ | ------------------------------------------------------- | ------- | ------------------ |
| AUD-01 | Workflow CI công khai thất bại                          | P0      | Đã xác nhận        |
| AUD-02 | Dữ liệu nghiệp vụ phụ thuộc browser storage             | P0      | Đã xác nhận        |
| AUD-03 | Chưa có tenant isolation và RBAC                        | P0      | Đã xác nhận        |
| AUD-04 | Thiếu cloud sync và cộng tác đa người dùng              | P0      | Đã xác nhận        |
| AUD-05 | Chưa có tích hợp dữ liệu kinh doanh thực tế đầy đủ      | P1      | Đã xác nhận        |
| AUD-06 | CommandCenterClient quá nhiều trách nhiệm               | P1      | Đã xác nhận        |
| AUD-07 | CSP chưa hạn chế đầy đủ nguồn thực thi script           | P1      | Đã xác nhận        |
| AUD-08 | Health check chỉ phản ánh tiến trình HTTP               | P1      | Đã xác nhận        |
| AUD-09 | E2E config chỉ thiết lập Desktop Chrome                 | P1      | Đã xác nhận        |
| AUD-10 | `lint` chỉ kiểm tra TypeScript                          | P1      | Đã xác nhận        |
| AUD-11 | Giá trị thiếu được điền bằng giả định                   | P1      | Đã xác nhận        |
| AUD-12 | Opportunity Score chưa hiệu chỉnh thực nghiệm           | P1      | Đã xác nhận        |
| AUD-13 | Chưa hỗ trợ dữ liệu tiền tệ thực tế đa currency         | P1      | Đã xác nhận        |
| AUD-14 | Financial ledger chưa phải hệ thống kế toán             | P1      | Đã xác nhận        |
| AUD-15 | Báo cáo PDF không tự bao gồm các trang dữ liệu chưa tải | P1      | Đã xác nhận        |
| AUD-16 | Pipeline phân tích có delay và progress định sẵn        | P2      | Đã xác nhận        |
| AUD-17 | Hình ảnh được cấu hình `unoptimized`                    | P2      | Đã xác nhận        |
| AUD-18 | Giới hạn 10.000 bản ghi                                 | P1      | Đã xác nhận        |
| AUD-19 | Automation chưa chạy khi đóng trình duyệt               | P1      | Đã xác nhận        |
| AUD-20 | Tên package là `react-example`, version `0.0.0`         | P2      | Đã xác nhận        |
| AUD-21 | Tiềm ẩn duplicate transaction khi submit lặp            | P1      | Cần runtime test   |
| AUD-22 | Tiềm ẩn stale response khi đổi context                  | P1      | Cần runtime test   |
| AUD-23 | Xung đột phạm vi bộ lọc giữa các phân hệ                | P1      | Cần runtime test   |
| AUD-24 | Khả năng sử dụng trên Safari, Firefox, mobile           | P1      | Chưa đủ bằng chứng |
| AUD-25 | Khả năng chịu tải và thời gian phục hồi                 | P1      | Chưa đo thực tế    |

Các vấn đề P0 liên quan đến mô hình cloud, tài khoản và phân quyền áp dụng khi mục tiêu là triển khai SaaS doanh nghiệp. Nếu giữ MarPilot là một công cụ local-first cá nhân, chúng là giới hạn phạm vi sản phẩm thay vì lỗi chức năng.

# **6. Data Integrity — Độ an toàn và chính xác của dữ liệu**

## **6.1. Những điểm đã làm tốt**

Tôi đánh giá cao việc project sử dụng IndexedDB thay vì chỉ lưu tất cả vào localStorage.

Trong `workspace-db.ts`, đã có thiết kế transaction đọc–sửa–ghi, kiểm tra dữ liệu trước khi sử dụng, cơ chế giữ dữ liệu cũ khi migration gặp lỗi và thông báo thay đổi giữa các tab.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Thiết kế backup cũng đã có versioning và điểm phục hồi. Đây là những phần nên giữ lại khi nâng cấp.

## **6.2. Rủi ro mất dữ liệu**

| Tình huống                  | Hậu quả tiềm ẩn                             |
| --------------------------- | ------------------------------------------- |
| Người dùng xóa site data    | Mất workspace cục bộ                        |
| Đổi trình duyệt             | Không thấy dữ liệu cũ                       |
| Đổi domain triển khai       | IndexedDB thuộc origin cũ                   |
| Máy tính bị hỏng            | Mất dữ liệu chưa backup                     |
| Dùng Incognito              | Dữ liệu có thể không tồn tại lâu dài        |
| Browser thu hồi storage     | Mất dữ liệu ngoài dự kiến                   |
| Hai thiết bị cùng chỉnh sửa | Không tự đồng bộ                            |
| Khôi phục backup cũ         | Có nguy cơ thay thế dữ liệu mới             |
| Xóa nhầm giao dịch          | Khả năng phục hồi phụ thuộc cơ chế hiện tại |
| Dữ liệu vượt giới hạn       | Không thể tiếp tục ghi thêm                 |

Đối với doanh nghiệp, dữ liệu không nên chỉ tồn tại trên một thiết bị.

### **Giải pháp**

Duy trì hai chế độ sử dụng:

**Local Workspace**

Không bắt buộc đăng nhập

- IndexedDB
- Sử dụng offline
- Backup độc lập
- Phân tích cá nhân
- Không phụ thuộc cloud

**Business Workspace**

Tổ chức và nhóm làm việc

- Cloud database
- Đồng bộ thiết bị
- Multi-user
- Audit trail
- Backup tự động

Đây là hướng phù hợp hơn việc loại bỏ toàn bộ kiến trúc local-first đang có.

## **6.3. Sample Data và dữ liệu thật đang có khả năng gây nhầm lẫn**

Trong `CommandCenterClient`, danh sách SKU tùy chỉnh được hợp nhất với `BASE_SKUS` trước khi lọc và tính toán.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Trong `data-import.ts`, khi dữ liệu nhập thiếu chi phí, hệ thống có các giá trị mặc định, ví dụ:

| Trường          | Giá trị giả định |
| --------------- | ---------------- |
| Cost of goods   | 24% giá bán      |
| Fulfillment     | $4,80            |
| Ads cost        | 17%              |
| Referral fee    | 12%              |
| Return estimate | 5%               |
| Import duty     | 12%              |
| Weight          | 0,5 kg           |

Hệ thống đã có provenance để phân biệt nguồn gốc, nhưng việc dùng giá trị giả định vẫn có thể tạo ra KPI trông rất chính xác trong khi cơ sở dữ liệu chưa đầy đủ.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Ví dụ, một SKU giá bán $39,99:

### **Minh họa tác động của dữ liệu giả định**

Mô phỏng công thức đơn giản với một số giá trị mặc định hiện tại.

Giá bán (USD)

Fulfillment (USD)

Giá vốn / giá bán

**24%**

Chi phí quảng cáo / doanh thu

**17%**

Tổng chi phí

## **$29.15**

Đóng góp/đơn

## **$10.84**

Biên đóng góp

## **27.1%**

Cam: chi phí. Xanh: phần đóng góp còn lại. Không phải lợi nhuận ròng.Khôi phục giả định ban đầu

Chỉ cần chi phí thực tế khác với giả định, kết quả có thể thay đổi hoàn toàn.

### **Production specification cho Data Provenance**

Mỗi trường dữ liệu cần quản lý độc lập:

| Thuộc tính           | Ý nghĩa                           |
| -------------------- | --------------------------------- |
| `value`              | Giá trị gốc                       |
| `unit`               | Đơn vị                            |
| `currency`           | Tiền tệ                           |
| `sourceType`         | API, manual, import, estimate, AI |
| `sourceId`           | Định danh nguồn                   |
| `observedAt`         | Thời gian quan sát                |
| `ingestedAt`         | Thời gian nhập hệ thống           |
| `verifiedAt`         | Thời gian xác minh                |
| `verifiedBy`         | Người hoặc hệ thống xác minh      |
| `expiresAt`          | Hạn sử dụng                       |
| `methodologyVersion` | Phiên bản phương pháp tính        |

Bổ sung lựa chọn dataset ngay trên thanh công cụ:

**Dữ liệu thực tế · Giả định · AI-generated · Demo**

Mặc định Business Workspace chỉ sử dụng dữ liệu thực tế phù hợp với KPI đang tính. Không tự động trộn demo data vào dashboard vận hành.

# **7. Business Logic — Logic nghiệp vụ**

## **7.1. Unit Economics**

File `economics.ts` thực hiện tính giá vốn, vận chuyển, duty, phí, chi phí quảng cáo, contribution margin, break-even CPA và ROAS. Cách tính hiện tại có ý nghĩa đối với mô hình ước tính cơ bản.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Tuy nhiên, chưa thể xem đây là lợi nhuận thực tế toàn diện.

Những khoản cần mở rộng:

| Nhóm        | Các yếu tố bổ sung                         |
| ----------- | ------------------------------------------ |
| Revenue     | Discount, coupon, partial refund           |
| Product     | Variant cost, packaging, inspection        |
| Shipping    | Zone, volumetric weight, surcharge         |
| Marketplace | Fixed fee, payment fee, subscription       |
| Advertising | CPA, blended CAC, creative production      |
| Returns     | Reverse logistics, lost COGS, restocking   |
| Tax         | VAT, GST, sales tax, customs               |
| Banking     | FX spread, payout fee, chargeback fee      |
| Operating   | Software, labor, warehouse, support        |
| Risk        | Fraud, refund reserve, inventory write-off |

Đặc biệt, tỷ lệ hoàn trả đơn hàng không mặc nhiên bằng tỷ lệ tổn thất doanh thu. Hai khái niệm cần được tách riêng.

Cần xây dựng một **Canonical Calculation Engine** dùng chung trên tất cả phân hệ, tránh tình trạng mỗi dashboard sử dụng một biến thể công thức.

### **Profit waterfall đề xuất**

Ví dụ minh họa trên $100 doanh thu. Các tầng chi phí cần được định nghĩa rõ và cấu hình theo mô hình kinh doanh.

## **7.2. Opportunity Scoring**

Trong `intelligence.ts`, score được tính bằng trọng số của các yếu tố có dữ liệu. Các yếu tố thiếu giá trị không đóng góp vào mẫu số. Hệ thống cũng có coverage, review, kiểm tra độ mới và trạng thái đủ điều kiện nghiên cứu.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Đây là cách làm hợp lý để không tự động xem dữ liệu thiếu là dữ liệu xấu. Tuy nhiên, có một vấn đề khi xếp hạng:

### **Ví dụ rủi ro khi xếp hạng theo score**

| **Sản phẩm** | **Score** | **Coverage** |
| ------------ | --------- | ------------ |
| SKU A        | 95/100    | 20%          |
| SKU B        | 82/100    | 90%          |

Ví dụ giả định: SKU A có điểm cao hơn nhưng phần lớn dữ liệu chưa được đánh giá.

Nếu chỉ sắp xếp theo score, sản phẩm thiếu thông tin có thể đứng trên sản phẩm đáng tin cậy hơn.

### **Nâng cấp hệ thống đánh giá**

Tách thành các chỉ số độc lập:

- Opportunity Score.
- Data Completeness.
- Evidence Quality.
- Freshness Score.
- Commercial Risk.
- Compliance Risk.
- Confidence Level đã được hiệu chỉnh nếu có dữ liệu thực nghiệm.

Không được gọi Data Completeness là xác suất thành công. Chỉ được sử dụng các yếu tố thực nghiệm để dự báo xác suất khi đã kiểm tra độ chính xác và hiệu chỉnh mô hình.

## **7.3. Financial Intelligence**

File `finance.ts` hiện xây dựng cash ledger với các trường ngày, dự án, mô tả, thu/chi, số tiền và trạng thái đối soát. Có kiểm tra giới hạn và xử lý tổng tiền theo cent.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub+1

Đây là một sổ thu chi cơ bản, nhưng chưa có đầy đủ:

| Chức năng tài chính | Cần bổ sung                               |
| ------------------- | ----------------------------------------- |
| Accounts            | Nhiều tài khoản ngân hàng và ví           |
| Transactions        | Transfer, refund, adjustment              |
| Payables            | Công nợ phải trả                          |
| Receivables         | Công nợ phải thu                          |
| Inventory           | Giá trị tồn kho                           |
| Payout              | Lịch thanh toán từ marketplace            |
| Reconciliation      | Đối soát đơn hàng, payout, ngân hàng      |
| General Ledger      | Hạch toán kép nếu mở rộng sang accounting |
| Reporting           | P&L, Cash Flow, Balance Sheet             |
| Financial Controls  | Duyệt chi, khóa kỳ, audit trail           |
| Multi-currency      | FX theo từng giao dịch                    |

### **Một điểm cần kiểm tra kỹ**

Trong `cashTotals`, income và expenses được tính theo tháng/dự án được chọn, trong khi balance được tính từ toàn bộ ledger.

Điều này có thể đúng nếu UI ghi rõ đó là số dư tổng toàn thời gian. Nhưng nếu hiển thị bên cạnh số liệu của tháng/dự án mà không phân biệt phạm vi, người dùng có thể hiểu nhầm.

Nên tách rõ:

| Chỉ số                | Phạm vi                   |
| --------------------- | ------------------------- |
| Opening balance       | Đầu kỳ được chọn          |
| Inflows               | Trong kỳ                  |
| Outflows              | Trong kỳ                  |
| Net cash flow         | Trong kỳ                  |
| Closing balance       | Cuối kỳ                   |
| Current total balance | Tất cả tài khoản hiện tại |

## **7.4. Trading & Risk Management**

Hiện có logic position sizing dựa trên vốn, tỷ lệ rủi ro, giá vào lệnh, giá stop và phí. Đây là chức năng calculator, không phải trading engine.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Nếu mở rộng MarPilot thành công cụ giao dịch tài chính, nên bổ sung Portfolio Tracker, Trade Journal, Drawdown, Exposure, Risk/Reward, Slippage, Funding Fee, Backtesting và Paper Trading.

Tuy nhiên, **nên tách vốn kinh doanh e-commerce khỏi vốn trading**. Hai loại nghiệp vụ có bản chất, quy trình kiểm soát và phương pháp quản trị rủi ro khác nhau.

Không nên triển khai chức năng đặt lệnh thật trong giai đoạn nâng cấp đầu tiên.

## **7.5. Tax & Compliance**

Thuế nhập khẩu mặc định và các chỉ số thuế giả định không đủ để xác định nghĩa vụ thuế thực tế.

Cần một ruleset có:

- Quốc gia/vùng lãnh thổ.
- HS code.
- Nước xuất xứ.
- Nơi nhập khẩu.
- Ngày hiệu lực.
- Loại sản phẩm.
- Loại hình pháp nhân.
- Điều kiện giao dịch.
- Nguồn tài liệu chính thức.
- Phiên bản quy tắc.

Nếu thiếu đầu vào hoặc quy định chưa được xác minh, hệ thống phải trả về `Unknown` hoặc `Estimate`, không hiển thị như kết quả tuân thủ pháp luật đã xác định.

# **8. Security Audit**

## **8.1. Các điểm tích cực**

Project đã quan tâm đến các vấn đề như giới hạn request, AI session, HTTPS, rate limiting và kiểm tra nguồn kết nối AI.

Trong `next.config.ts` có các security headers cơ bản, tắt powered-by header và bật React Strict Mode.

## **8.2. Content Security Policy chưa đủ mạnh**

CSP hiện tại gồm:

```
frame-ancestors 'none';
object-src 'none';
base-uri 'self';
form-action 'self'
```

Những directive này hữu ích nhưng chưa xác định chính sách đầy đủ cho script, style, image và network connection.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Cần nâng cấp:

| Security control        | Yêu cầu                                          |
| ----------------------- | ------------------------------------------------ |
| Content Security Policy | Nonce/hash và nguồn được cho phép                |
| XSS prevention          | Kiểm tra tất cả nội dung import, AI, markdown    |
| CSRF                    | Origin validation và cơ chế chống giả mạo        |
| SSRF                    | Kiểm soát custom AI endpoint                     |
| HSTS                    | Bật tại production HTTPS sau khi xác minh domain |
| Authentication          | User identity riêng biệt                         |
| Authorization           | Kiểm tra quyền phía server                       |
| Tenant isolation        | Không thể đọc dữ liệu workspace khác             |
| Secret management       | Server-side vault hoặc KMS                       |
| Audit logs              | Ghi lại hành động nhạy cảm                       |
| Supply chain            | Dependency scan, secret scan, SBOM               |
| Privacy                 | Data retention, deletion, consent                |

Cần triển khai CSP ở chế độ report-only trước, kiểm tra các dependency và sau đó mới enforce để tránh làm hỏng giao diện.

## **8.3. AI Authentication không đồng nghĩa với Business Authentication**

Trong mã `ai-session.ts`, session phục vụ truy cập AI được phát hành dưới dạng payload có chữ ký và thời hạn.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Đây không phải hệ thống xác thực danh tính đầy đủ cho từng thành viên doanh nghiệp.

Mô hình quyền truy cập đề xuất:

| Quyền                 | Owner | Admin      | Analyst    | Finance    | Viewer |
| --------------------- | ----- | ---------- | ---------- | ---------- | ------ |
| Quản lý workspace     | ✓     | ✓          | —          | —          | —      |
| Quản lý thành viên    | ✓     | ✓          | —          | —          | —      |
| Nghiên cứu SKU        | ✓     | ✓          | ✓          | Xem        | Xem    |
| Quản lý Ads           | ✓     | ✓          | ✓          | Xem        | Xem    |
| Ghi nhận tài chính    | ✓     | Theo quyền | —          | ✓          | —      |
| Phê duyệt giao dịch   | ✓     | Theo quyền | —          | Theo quyền | —      |
| Quản lý API keys      | ✓     | Theo quyền | —          | —          | —      |
| Xuất dữ liệu nhạy cảm | ✓     | Theo quyền | Theo quyền | Theo quyền | —      |

Các role selector phía UI chỉ được xem là công cụ tùy chỉnh trải nghiệm cho đến khi có authorization thực sự ở server.

## **8.4. AI Security và AI Governance**

Cần kiểm tra các trường hợp:

| Tình huống                            | Hành vi mong muốn                                 |
| ------------------------------------- | ------------------------------------------------- |
| API key sai                           | Hiển thị lỗi cụ thể, không báo kết nối thành công |
| API key bị thu hồi                    | Yêu cầu kết nối lại                               |
| Provider timeout                      | Cho phép retry hoặc hủy                           |
| Rate limit                            | Tôn trọng Retry-After                             |
| AI trả JSON sai                       | Validation, reject hoặc repair có giới hạn        |
| AI tạo số liệu giả                    | Gắn nhãn chưa xác minh                            |
| AI trả HTML độc hại                   | Không thực thi                                    |
| Prompt injection trong dữ liệu import | Xem dữ liệu như nội dung không đáng tin           |
| Người dùng đổi provider khi đang chạy | Request cũ không ghi đè trạng thái mới            |
| Chi phí AI vượt ngân sách             | Chặn hoặc yêu cầu phê duyệt                       |

Đối với doanh nghiệp, nên xây dựng AI Gateway có quota theo user/workspace, chi phí theo provider, quyền sử dụng, chính sách dữ liệu, kiểm soát công cụ và log đã che thông tin nhạy cảm.

# **9. Performance Audit**

## **9.1. Những tối ưu đã có**

Trong source có dynamic import cho các phân hệ như Analytics, Forecast, Marketing, Overview, Supply Chain, Tax và Finance. Đây là hướng tối ưu tốt, giúp không phải tải toàn bộ module ngay từ đầu. Các phép lọc cũng đã sử dụng `useMemo`.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub+1

## **9.2. Những điểm còn cần tối ưu**

| Hạng mục                  | Giải pháp                        |
| ------------------------- | -------------------------------- |
| React state quá tập trung | Feature-level state              |
| Tính metrics lặp lại      | Selector cache                   |
| Tìm kiếm danh sách lớn    | Debounce, deferred update        |
| Bảng dữ liệu lớn          | Virtualization/server pagination |
| CSV/JSON parsing          | Web Worker hoặc backend job      |
| Export báo cáo            | Streaming hoặc background job    |
| Biểu đồ dữ liệu lớn       | Aggregation, decimation          |
| Repeated API calls        | Request deduplication            |
| Request bị bỏ dở          | AbortController                  |
| Asset loading             | Font/image optimization          |
| Animation                 | Reduced motion, GPU-friendly     |
| IndexedDB object lớn      | Record-level persistence         |
| Large client bundle       | Bundle analysis, code splitting  |

Việc bật `images.unoptimized: true` trong Next.js có thể phù hợp với yêu cầu triển khai cụ thể. Tuy nhiên, cần kiểm tra lại nếu product research bắt đầu hiển thị nhiều ảnh sản phẩm và creative quảng cáo.

## **9.3. Pipeline phân tích và cảm giác sử dụng**

Source hiện có các mốc progress định sẵn và delay như `sleep(200)` hoặc `sleep(180)` trong luồng phân tích lại.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub+1

Vấn đề ở đây không chỉ là độ trễ, mà còn là ý nghĩa của progress bar:

- 55% không nhất thiết tương ứng với 55% khối lượng công việc.
- Người dùng không biết task bị chậm ở bước nào.
- Một request provider đang chờ không có thời lượng xác định.
- Delay nhân tạo làm tăng thời gian xử lý.

Nên thay bằng trạng thái tiến trình thực:

### **Analysis Job — giao diện đề xuất**

**Đọc workspace**

1.284 SKU đã tải

0,2s

**Đồng bộ tỷ giá**

Dữ liệu từ provider

0,8s

**Tính Unit Economics**

860 / 1.284 sản phẩm

Đánh giá chất lượng dữ liệu

Cập nhật báo cáo

Mockup trạng thái, không phải một tác vụ đang thực thi.

## **9.4. Performance Budget đề xuất**

Các mục tiêu dưới đây cần được đo trên staging và theo dõi production.

| Chỉ số                           | Mục tiêu                   |
| -------------------------------- | -------------------------- |
| LCP p75                          | ≤ 2,5 giây                 |
| INP p75                          | ≤ 200 ms                   |
| CLS p75                          | ≤ 0,1                      |
| Search/filter 10.000 records     | p95 ≤ 200 ms               |
| Mở product inspector đã cache    | ≤ 200 ms                   |
| Input feedback                   | ≤ 100 ms                   |
| Internal read API p95            | ≤ 300 ms                   |
| Internal write API p95           | ≤ 500 ms                   |
| Navigation đã tải module         | ≤ 300 ms                   |
| Long main-thread tasks           | Hạn chế tác vụ trên 50 ms  |
| Duplicate requests cùng truy vấn | 0 trong cùng cửa sổ dedupe |

Chưa có kết quả đo thực tế để khẳng định MarPilot đã đạt các mục tiêu này.

# **10. UI/UX Audit — Trải nghiệm người dùng**

## **10.1. Vấn đề của ứng dụng nhiều chức năng**

MarPilot có tiềm năng trở thành một nền tảng phân tích toàn diện. Nhưng nếu mỗi tính năng được thêm như một phân hệ độc lập, ứng dụng dễ trở thành tập hợp nhiều dashboard và calculator rời rạc.

Người dùng doanh nghiệp không chỉ cần nhìn thấy số liệu. Họ cần một luồng công việc xuyên suốt:

Mỗi giai đoạn phải kế thừa dữ liệu từ giai đoạn trước, thay vì yêu cầu người dùng nhập lại thông tin.

## **10.2. Thiết kế lại Application Shell**

Đề xuất thiết kế theo mô hình workbench, tận dụng màn hình rộng và cho phép người dùng quan sát dashboard, danh sách và chi tiết trong cùng không gian làm việc.

Wireframe đề xuất: compact header, KPI tổng quan, danh sách sản phẩm và inspector chi tiết trên cùng màn hình. Dữ liệu chỉ dùng minh họa.

### **Hướng thiết kế**

Header chứa workspace, project/store, market, date range, currency, global search, notifications và tài khoản.

Main navigation nên nhóm theo nghiệp vụ, tránh tạo một navigation item mới cho mỗi calculator nhỏ.

Desktop ưu tiên split-view có thể resize, kéo giãn theo màn hình và lưu cấu hình bố cục. Tablet sử dụng hai panel hoặc drawer. Mobile ưu tiên danh sách, thao tác chính và chi tiết dạng màn hình riêng/drawer khi cần.

## **10.3. Design System cần thống nhất**

| Thành phần  | Chuẩn hóa                         |
| ----------- | --------------------------------- |
| Button      | Primary, secondary, danger, ghost |
| Select      | Searchable, keyboard navigation   |
| Input       | Label, unit, validation, error    |
| Table       | Sort, resize, hide, pin columns   |
| Dialog      | Focus trap, Esc, confirm          |
| Drawer      | Mobile/desktop adaptive           |
| Toast       | Thành công, thất bại, undo        |
| Badge       | Status và data quality            |
| Chart       | Tooltip, legend, accessibility    |
| Skeleton    | Khớp bố cục dữ liệu thực          |
| Empty State | Giải thích + hành động tiếp theo  |
| Error State | Nguyên nhân + retry               |
| Date Picker | Range, timezone, fiscal periods   |
| Money       | Currency, rounding, locale        |
| Progress    | Task thật, hủy, thử lại           |

Đề xuất xây dựng Storybook hoặc hệ thống component documentation tương đương để kiểm tra độc lập từng trạng thái giao diện.

## **10.4. Những chức năng dư thừa hoặc cần hợp nhất**

Dưới đây là đề xuất rationalization, chưa phải khẳng định tất cả module hiện tại thực sự trùng lặp.

| Thành phần                      | Hướng xử lý                                      |
| ------------------------------- | ------------------------------------------------ |
| Overview và Command Center      | Một dashboard điều hành chính                    |
| Analytics và Marketing          | Dùng chung metric engine                         |
| Forecast và Unit Economics      | Chia sẻ scenario engine                          |
| Tax và Currency Calculator      | Gom vào Finance/Compliance                       |
| Position Sizing                 | Đưa vào Trading Workspace                        |
| Affiliate Calculator            | Đưa vào business model calculator                |
| Nhiều bộ lọc riêng lẻ           | Global context + module filters                  |
| Reanalyze và Refresh            | Tách rõ refresh data / recalculate / AI research |
| Import/export nhiều điểm        | Data Center thống nhất                           |
| Settings và AI Connections      | Integration Center                               |
| Alerts và checklist             | Task & Automation Center                         |
| Watchlist và danh sách research | Product pipeline với trạng thái                  |

Đặc biệt, không nên bắt người dùng nhấn **Phân tích lại** chỉ để lấy tỷ giá mới nếu bản chất đó là một hoạt động đồng bộ dữ liệu độc lập.

## **10.5. Tính nhất quán giữa filter và dashboard**

Đây là nhóm lỗi UX rất thường gặp trong business intelligence:

| Tình huống cần kiểm thử     | Kết quả bắt buộc                   |
| --------------------------- | ---------------------------------- |
| Chọn US rồi chuyển UK       | KPI và bảng dùng đúng market       |
| Chọn tháng 12               | Không cộng nhầm dữ liệu tháng khác |
| Đổi bộ lọc khi AI đang chạy | Kết quả giữ đúng context khởi tạo  |
| Reset filter                | Tất cả module cập nhật đúng        |
| Mở saved view               | Khôi phục chính xác filter         |
| Quay lại bằng browser Back  | Khôi phục điều hướng               |
| Xóa SKU đang mở inspector   | Inspector đóng hoặc báo đã xóa     |
| Xóa price tier đang dùng    | Chuyển sang mặc định có thông báo  |
| Export dữ liệu đã lọc       | Đúng filter snapshot               |
| Đổi currency                | Không nhân tỷ giá hai lần          |

Nên chuẩn hóa `WorkspaceContext` và `AnalysisContext` dùng chung cho mọi phân hệ.

# **11. Reliability, Testing & Error Handling**

## **11.1. Health check chưa đủ**

Route `/api/health` hiện trả về status `ok`, tên ứng dụng và timestamp. Nó không xác minh Redis, AI provider hay các dependency khác.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Cần phân biệt:

| Endpoint                   | Mục đích                             |
| -------------------------- | ------------------------------------ |
| `/api/health/live`         | Process còn sống                     |
| `/api/health/ready`        | Đủ điều kiện nhận traffic            |
| `/api/health/dependencies` | Database, Redis, queue               |
| `/api/health/integrations` | Trạng thái tích hợp, yêu cầu quyền   |
| `/api/version`             | Version và commit SHA                |
| `/api/metrics`             | Operational metrics, bảo vệ truy cập |

Không nên restart toàn bộ service chỉ vì một AI provider đang timeout. Mỗi dependency phải được phân loại critical hoặc optional.

## **11.2. Error Handling Architecture**

Mọi thao tác phải có state machine rõ ràng.

Cần thống nhất error code:

```
VALIDATION_ERROR
AUTH_REQUIRED
PERMISSION_DENIED
VERSION_CONFLICT
RATE_LIMIT_EXCEEDED
STORAGE_QUOTA_EXCEEDED
PROVIDER_UNAVAILABLE
REQUEST_TIMEOUT
NETWORK_OFFLINE
INVALID_PROVIDER_RESPONSE
DATA_CORRUPTION
IMPORT_PARTIAL_FAILURE
JOB_CANCELLED
INTERNAL_ERROR
```

Mỗi lỗi cần có thông báo thân thiện, mã hỗ trợ, khả năng retry khi phù hợp và correlation ID để truy vết. Không hiển thị stack trace hoặc API key cho người dùng.

## **11.3. Testing chưa đủ rộng**

Playwright config hiện sử dụng Desktop Chrome, một worker và retry một lần trong CI. Đây là cấu hình hợp lý để giảm flaky test khi mới phát triển, nhưng chưa đủ coverage cho doanh nghiệp.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://github.com&sz=32)

GitHub

Testing strategy đề xuất:

Testing pyramid đề xuất. Bổ sung security, accessibility, load và chaos testing xuyên suốt các tầng.

| Nhóm kiểm thử       | Công cụ đề xuất                       |
| ------------------- | ------------------------------------- |
| Unit test           | Node test runner hiện tại hoặc Vitest |
| Property-based      | fast-check                            |
| Component           | React Testing Library                 |
| Browser E2E         | Playwright                            |
| Accessibility       | axe-core                              |
| Visual regression   | Playwright screenshots                |
| API contract        | Zod/OpenAPI contract tests            |
| Integration         | Testcontainers                        |
| Load testing        | k6                                    |
| Security testing    | OWASP ZAP + manual review             |
| Dependency analysis | Dependabot, npm audit, OSV            |
| Bundle analysis     | Next.js bundle analyzer               |

Không nhất thiết thay toàn bộ công cụ test đang dùng. Quan trọng nhất là tăng coverage theo nghiệp vụ và kiểm tra các bất biến của dữ liệu.

# **PHẦN II. MARPILOT NEXT — MASTER UPGRADE PLAN & SPECIFICATION**

## **12. Product Vision**

Phát triển MarPilot thành một nền tảng **Business Intelligence, Growth Operations & Financial Decision Intelligence**, phục vụ:

| Đối tượng            | Giá trị chính                                |
| -------------------- | -------------------------------------------- |
| Dropshipper          | Tìm sản phẩm, tính chi phí, test, scale      |
| E-commerce seller    | Quản lý SKU, đối thủ, lợi nhuận              |
| Performance marketer | Ads analytics, attribution, optimization     |
| Affiliate marketer   | Offer, EPC, conversion, payout               |
| Agency               | Multi-client workspace, báo cáo              |
| Finance team         | Cash flow, ngân sách, đối soát               |
| Business owner       | Tổng hợp dữ liệu để ra quyết định            |
| Trader               | Theo dõi portfolio và risk ở workspace riêng |

MarPilot không nên cố trở thành ERP, phần mềm kế toán, trading platform, crawler và marketing suite hoàn chỉnh cùng một lúc. Giá trị cốt lõi nên là kết nối dữ liệu, phân tích, lập kế hoạch và hỗ trợ quyết định.

# **13. Target Production Architecture**

Kiến trúc đích đề xuất: modular monolith kết hợp worker độc lập, thay vì microservices quá sớm.

## **13.1. Technology Stack đề xuất**

| Layer          | Công nghệ                           |
| -------------- | ----------------------------------- |
| Frontend       | Next.js, React, TypeScript hiện tại |
| UI             | Tailwind + accessible UI primitives |
| Server state   | TanStack Query hoặc tương đương     |
| Client state   | React state, Zustand theo phạm vi   |
| Forms          | React Hook Form + schema validation |
| Table          | TanStack Table                      |
| Virtualization | TanStack Virtual                    |
| Backend        | Next.js API + domain services       |
| Database       | PostgreSQL                          |
| ORM/query      | Drizzle hoặc Prisma                 |
| Authentication | Managed identity hoặc Auth.js       |
| Cache          | Redis                               |
| Queue          | BullMQ hoặc managed queue           |
| File storage   | S3-compatible storage               |
| Offline        | IndexedDB                           |
| Observability  | OpenTelemetry + Sentry/Grafana      |
| Testing        | Node test/Vitest + Playwright       |
| Infrastructure | Docker + managed services           |
| CI/CD          | GitHub Actions                      |

Không cần cài đặt tất cả thư viện ngay. Lựa chọn cụ thể phải dựa trên deployment environment và khả năng bảo trì.

# **14. Functional Specification — Module Architecture**

## **14.1. Command Center 2.0**

**Mục đích:** Một màn hình điều hành tập trung, trả lời được tình hình kinh doanh hiện tại và việc cần làm tiếp theo.

| ID    | Yêu cầu                                       |
| ----- | --------------------------------------------- |
| CC-01 | Tổng hợp revenue, profit, spend, cash, orders |
| CC-02 | So sánh theo kỳ trước                         |
| CC-03 | Global filters đồng nhất                      |
| CC-04 | Drill-down từ KPI đến dữ liệu gốc             |
| CC-05 | Hiển thị data freshness                       |
| CC-06 | Phân loại actual, estimate, forecast          |
| CC-07 | Dashboard có thể resize/reorder               |
| CC-08 | Saved layouts và saved views                  |
| CC-09 | Action Center theo mức độ ưu tiên             |
| CC-10 | Anomaly detection                             |
| CC-11 | Data Health widget                            |
| CC-12 | Daily/weekly business summary                 |

**Acceptance criteria:** Khi người dùng đổi workspace, market hoặc date range, các KPI phải sử dụng đúng context. Tất cả số liệu tổng hợp phải truy xuất được nguồn.

## **14.2. Product & Market Intelligence**

| ID    | Yêu cầu                                       |
| ----- | --------------------------------------------- |
| PI-01 | Product catalog đa nền tảng                   |
| PI-02 | Product variant management                    |
| PI-03 | SKU mapping xuyên nền tảng                    |
| PI-04 | Import sản phẩm bằng URL hoặc file            |
| PI-05 | Product research bằng nguồn có quyền truy cập |
| PI-06 | Price history                                 |
| PI-07 | Competitor monitoring                         |
| PI-08 | Review analysis                               |
| PI-09 | Demand và seasonality                         |
| PI-10 | Supplier comparison                           |
| PI-11 | Landed cost engine                            |
| PI-12 | Product comparison                            |
| PI-13 | Product risk assessment                       |
| PI-14 | Evidence management                           |
| PI-15 | Duplicate detection                           |
| PI-16 | Opportunity scoring                           |
| PI-17 | Bulk edit                                     |
| PI-18 | Product lifecycle pipeline                    |
| PI-19 | Price change alerts                           |
| PI-20 | Market expansion analysis                     |

### **Product lifecycle**

Ngoài các trạng thái trên, cần có `Rejected`, `Paused`, `Out of stock`, `Discontinued` và lý do chuyển trạng thái.

## **14.3. E-commerce Integration Center**

Tích hợp nên ưu tiên API chính thức hoặc nguồn dữ liệu mà người dùng có quyền truy cập.

| Nền tảng     | Dữ liệu mong muốn                               |
| ------------ | ----------------------------------------------- |
| Shopify      | Products, orders, inventory, customers, payouts |
| WooCommerce  | Products, orders, coupons                       |
| Amazon       | Catalog, sales, fees, inventory theo quyền API  |
| TikTok Shop  | Products, orders, performance                   |
| Shopee       | Products, orders, logistics                     |
| Lazada       | Product, order, finance                         |
| AliExpress   | Product/supplier data theo quyền                |
| Alibaba/1688 | Supplier và sourcing data theo nguồn được phép  |
| Walmart      | Marketplace catalog và orders                   |
| eBay         | Listings, orders, marketplace metrics           |

Mỗi connector cần interface chung:

```
interface CommerceConnector {
  authorize(): Promise<AuthResult>;
  testConnection(): Promise<ConnectionHealth>;

  syncProducts(cursor?: string): Promise<SyncResult>;
  syncOrders(cursor?: string): Promise<SyncResult>;
  syncInventory(cursor?: string): Promise<SyncResult>;
  syncPayouts(cursor?: string): Promise<SyncResult>;

  getCapabilities(): ConnectorCapabilities;
  disconnect(): Promise<void>;
}
```

Đây là interface đề xuất. Không phải mọi platform đều cung cấp hoặc cho phép đầy đủ các resource này. UI chỉ hiển thị chức năng mà connector và scope được cấp thực sự hỗ trợ.

## **14.4. Marketing Intelligence**

| ID    | Tính năng                          |
| ----- | ---------------------------------- |
| MK-01 | Meta Ads integration               |
| MK-02 | Google Ads integration             |
| MK-03 | TikTok Ads integration             |
| MK-04 | GA4 integration                    |
| MK-05 | Campaign/ad set/ad hierarchy       |
| MK-06 | Creative performance library       |
| MK-07 | Attribution window configuration   |
| MK-08 | UTM management                     |
| MK-09 | Funnel analysis                    |
| MK-10 | ROAS, MER, CAC, CPA, CTR, CPC, CPM |
| MK-11 | Break-even ROAS                    |
| MK-12 | Budget pacing                      |
| MK-13 | Creative fatigue detection         |
| MK-14 | Campaign anomaly detection         |
| MK-15 | Cohort analysis                    |
| MK-16 | Customer lifetime value            |
| MK-17 | A/B testing management             |
| MK-18 | Marketing forecasting              |
| MK-19 | AI creative assistant              |
| MK-20 | Automated performance report       |

Cần đặc biệt tránh cộng conversion từ nhiều nền tảng quảng cáo rồi gọi là tổng số đơn hàng thực tế. Dữ liệu attribution và dữ liệu đơn hàng là hai phạm vi khác nhau.

## **14.5. Financial Intelligence 2.0**

| ID    | Tính năng                   |
| ----- | --------------------------- |
| FI-01 | Multi-account cash ledger   |
| FI-02 | Multi-currency              |
| FI-03 | Income/expense categories   |
| FI-04 | Transfer giữa tài khoản     |
| FI-05 | Recurring expense           |
| FI-06 | Accounts payable/receivable |
| FI-07 | Bank statement import       |
| FI-08 | Marketplace payout tracking |
| FI-09 | Reconciliation              |
| FI-10 | Realized/unrealized FX      |
| FI-11 | Project profitability       |
| FI-12 | Product profitability       |
| FI-13 | P&L management report       |
| FI-14 | Cash flow report            |
| FI-15 | Budget vs actual            |
| FI-16 | Financial approval workflow |
| FI-17 | Financial period locking    |
| FI-18 | Audit history               |
| FI-19 | Expense evidence/receipts   |
| FI-20 | Cash runway alerts          |

Tiêu chí quan trọng: một giao dịch đã được đối soát hoặc thuộc kỳ đã khóa không được tùy tiện sửa/xóa. Phải có adjustment hoặc reversal được ghi nhận trong audit trail.

## **14.6. Forecast & Scenario Engine**

Bổ sung mô hình Base, Optimistic, Conservative và Stress Case, cho phép phân tích:

| Biến đầu vào | Kịch bản                 |
| ------------ | ------------------------ |
| Revenue      | Tăng/giảm doanh thu      |
| Advertising  | CPA tăng, ROAS giảm      |
| COGS         | Supplier tăng giá        |
| FX           | Tiền tệ biến động        |
| Logistics    | Phí vận chuyển tăng      |
| Returns      | Return rate tăng         |
| Cash         | Payout chậm              |
| Inventory    | Hết hàng hoặc dư tồn kho |
| Tax          | Thay đổi giả định thuế   |
| Fixed costs  | Tăng nhân sự/phần mềm    |

### **Scenario Engine — mô phỏng tính năng đề xuất**

Doanh thu tháng

**$20,000**

Biên đóng góp

**20%**

Chi phí cố định

**$2,500**

01,0002,0003,000↑ Operating profit (USD)StressConservativeBaseOptimistic

| Scenario     | Revenue | Operating profit |
| ------------ | ------- | ---------------- |
| Stress       | $13,000 | $-940            |
| Conservative | $17,000 | $390             |
| Base         | $20,000 | $1,500           |
| Optimistic   | $25,000 | $3,500           |

Minh họa kịch bản giả định, không phải forecast được hiệu chỉnh từ dữ liệu thực tế.

## **14.7. Automation & Workflow Engine**

Hiện tại automation chạy thủ công chưa đủ để gọi là hệ thống tự động hóa doanh nghiệp.

Cần xây dựng mô hình:

**Trigger → Conditions → Actions → Approval → Execution → Audit**

Ví dụ rule:

```
name: Low margin warning
trigger:
  type: product.metrics.updated

conditions:
  - field: contribution_margin
    operator: lt
    value: 15
  - field: data_status
    operator: eq
    value: verified

actions:
  - type: create_alert
    severity: warning
  - type: create_review_task

policy:
  cooldown_minutes: 1440
  deduplicate: true
  max_executions_per_day: 100
```

Những trigger cần hỗ trợ gồm schedule, data updated, webhook, threshold crossed, manual trigger, job completed và integration disconnected.

Mọi thao tác gây thay đổi ngân sách, giao dịch hoặc dữ liệu tài chính phải có approval policy phù hợp. Automation không tự động thực hiện hành động rủi ro cao chỉ dựa trên dự đoán AI.

## **14.8. AI Copilot**

AI nên trở thành trợ lý làm việc trên dữ liệu có kiểm chứng, không chỉ là công cụ sinh SKU và viết hook.

| Tính năng             | Mục đích                      |
| --------------------- | ----------------------------- |
| Ask Your Data         | Hỏi đáp dữ liệu workspace     |
| AI Product Research   | Phân tích ứng viên có nguồn   |
| AI Marketing Analyst  | Phát hiện bất thường          |
| AI Finance Analyst    | Giải thích biến động chi phí  |
| AI Scenario Assistant | Xây dựng giả định             |
| AI Creative Studio    | Hook, script, brief           |
| AI Report Writer      | Tổng hợp báo cáo              |
| AI Workflow Builder   | Tạo rule từ ngôn ngữ tự nhiên |
| AI Data Quality       | Phát hiện thiếu và bất nhất   |
| AI Action Suggestions | Đề xuất công việc tiếp theo   |

Các phép tính tài chính phải thực hiện bằng deterministic calculation engine. AI có thể giải thích kết quả, không tự sinh con số thay cho engine.

# **15. Database Specification**

Đề xuất schema lõi:

Conceptual data model, không phải ERD đầy đủ với toàn bộ khóa ngoại.

| Domain       | Bảng dữ liệu                                         |
| ------------ | ---------------------------------------------------- |
| Identity     | users, sessions, organizations, memberships, roles   |
| Workspace    | workspaces, projects, stores, preferences            |
| Product      | products, variants, listings, product_observations   |
| Research     | evidence, competitors, product_reviews, scoring_runs |
| Marketing    | ad_accounts, campaigns, ad_sets, ads, daily_metrics  |
| Commerce     | orders, order_items, refunds, payouts                |
| Finance      | accounts, transactions, categories, reconciliations  |
| Forecast     | scenarios, assumptions, forecast_runs                |
| Automation   | workflows, triggers, executions, approvals           |
| Integrations | connections, credentials, sync_runs, cursors         |
| Reporting    | reports, exports, snapshots                          |
| Governance   | audit_logs, data_versions, deletion_requests         |

### **Database invariants**

Mỗi dữ liệu nghiệp vụ cần `organization_id` hoặc `workspace_id` có ràng buộc rõ ràng. Dùng stable IDs, foreign keys, unique constraints, versioning và transaction phù hợp.

Tiền tệ cần integer minor units hoặc decimal chính xác theo currency. Tỷ giá, percentage và unit cost dùng precision riêng. Không sử dụng floating-point không kiểm soát cho số dư kế toán.

Đối với những dữ liệu nhập từ bên ngoài, cần unique constraint dạng:

```
organization_id
+ connection_id
+ resource_type
+ external_id
```

Tránh trường hợp đồng bộ lại cùng một order tạo ra hai giao dịch.

# **16. API Specification**

Đề xuất API có versioning:

| Method | Endpoint                       | Mục đích            |
| ------ | ------------------------------ | ------------------- |
| GET    | `/api/v1/workspaces`           | Danh sách workspace |
| GET    | `/api/v1/products`             | Product search      |
| POST   | `/api/v1/products`             | Tạo sản phẩm        |
| PATCH  | `/api/v1/products/:id`         | Cập nhật            |
| POST   | `/api/v1/imports`              | Khởi tạo import     |
| GET    | `/api/v1/imports/:id`          | Kiểm tra tiến trình |
| POST   | `/api/v1/imports/:id/commit`   | Commit dữ liệu      |
| GET    | `/api/v1/metrics`              | KPI theo context    |
| POST   | `/api/v1/analysis-runs`        | Tạo analysis job    |
| POST   | `/api/v1/forecast-runs`        | Chạy forecast       |
| GET    | `/api/v1/transactions`         | Danh sách giao dịch |
| POST   | `/api/v1/transactions`         | Ghi giao dịch       |
| POST   | `/api/v1/reconciliations`      | Đối soát            |
| POST   | `/api/v1/connections/:id/sync` | Đồng bộ             |
| GET    | `/api/v1/jobs/:id`             | Theo dõi job        |
| POST   | `/api/v1/jobs/:id/cancel`      | Hủy job             |
| POST   | `/api/v1/reports`              | Tạo báo cáo         |
| GET    | `/api/v1/audit-logs`           | Lịch sử thay đổi    |

Response thành công thống nhất:

```
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_example",
    "schemaVersion": 1
  }
}
```

Response lỗi:

```
{
  "success": false,
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "Dữ liệu đã được cập nhật.",
    "retryable": false,
    "requestId": "req_example"
  }
}
```

Các write API cần hỗ trợ idempotency key khi thích hợp. Update resource hỗ trợ optimistic concurrency bằng version hoặc ETag.

# **17. Import / Export Specification**

## **17.1. Import Wizard**

1

Upload

2

Mapping

3

Validate

4

Preview

5

Commit

### **Kiểm tra dữ liệu — Ví dụ**

Hợp lệ

# **1.206**

Cảnh báo

# **27**

Không hợp lệ

# **15**

Người dùng được xem lỗi theo dòng và trường dữ liệu trước khi xác nhận nhập.

Cần hỗ trợ CSV, XLSX, JSON, API sync, paste bảng dữ liệu và reusable mapping templates.

Tùy chọn duplicate policy gồm skip, update, merge, create new và manual review. Trước commit cần dry-run; sau commit cần import summary, error report, lịch sử và rollback khi có thể thực hiện an toàn.

## **17.2. Export Center**

Định dạng nên gồm CSV, XLSX, JSON, PDF và báo cáo theo lịch.

Phải phân biệt rõ:

| Export scope     | Dữ liệu                         |
| ---------------- | ------------------------------- |
| Current view     | Dữ liệu đang hiển thị           |
| Selected rows    | Các bản ghi đã chọn             |
| Filtered dataset | Tất cả bản ghi phù hợp bộ lọc   |
| Full report      | Báo cáo hoàn chỉnh              |
| Workspace backup | Toàn bộ dữ liệu có thể phục hồi |

Đây là cải tiến quan trọng vì PDF hiện tại phản ánh phần giao diện đang tải, không tự tải các trang phân trang còn lại. Không nên dùng print view như cơ chế duy nhất để tạo báo cáo doanh nghiệp.

# **18. Offline & Synchronization Specification**

Đối với Business Workspace, kiến trúc local-first có thể tiếp tục được sử dụng làm cache và hàng đợi thao tác offline.

\#chatgpt-mermaid-\_r_ll\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_ll\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_ll\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_ll\_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-\_r_ll\_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_ll\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_ll\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_ll\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_ll\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_ll\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_ll\_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_ll\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_ll\_ p{margin:0;}#chatgpt-mermaid-\_r_ll\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-\_r_ll\_ .label text,#chatgpt-mermaid-\_r_ll\_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ .node rect,#chatgpt-mermaid-\_r_ll\_ .node circle,#chatgpt-mermaid-\_r_ll\_ .node ellipse,#chatgpt-mermaid-\_r_ll\_ .node polygon,#chatgpt-mermaid-\_r_ll\_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .rough-node .label text,#chatgpt-mermaid-\_r_ll\_ .node .label text,#chatgpt-mermaid-\_r_ll\_ .image-shape .label,#chatgpt-mermaid-\_r_ll\_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-\_r_ll\_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .rough-node .label,#chatgpt-mermaid-\_r_ll\_ .node .label,#chatgpt-mermaid-\_r_ll\_ .image-shape .label,#chatgpt-mermaid-\_r_ll\_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-\_r_ll\_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-\_r_ll\_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_ll\_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_ll\_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-\_r_ll\_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r_ll\_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_ll\_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_ll\_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-\_r_ll\_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-\_r_ll\_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-\_r_ll\_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-\_r_ll\_ .icon-shape,#chatgpt-mermaid-\_r_ll\_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-\_r_ll\_ .icon-shape p,#chatgpt-mermaid-\_r_ll\_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-\_r_ll\_ .icon-shape .label rect,#chatgpt-mermaid-\_r_ll\_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-\_r_ll\_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-\_r_ll\_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-\_r_ll\_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_ll\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_ll\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_ll\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_ll\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ll\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_ll\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_ll\_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(0, 79, 153);}#chatgpt-mermaid-\_r_ll\_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(0, 79, 153);}#chatgpt-mermaid-\_r_ll\_ .node tspan[font-weight="normal"],#chatgpt-mermaid-\_r_ll\_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-\_r_ll\_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(245, 250, 255);stroke:rgb(206, 219, 229);stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .node rect,#chatgpt-mermaid-\_r_ll\_ .node circle,#chatgpt-mermaid-\_r_ll\_ .node ellipse,#chatgpt-mermaid-\_r_ll\_ .node polygon,#chatgpt-mermaid-\_r_ll\_ .node path{fill:rgb(229, 243, 255);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-\_r_ll\_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-\_r_ll\_ .mermaid-decision .label-container{fill:rgb(245, 250, 255);stroke:rgb(206, 219, 229);stroke-dasharray:2,2;}#chatgpt-mermaid-\_r_ll\_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-\_r_ll\_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-\_r_ll\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}User mutationValidate locallyIndexedDB outboxOnline?Pending syncSend mutation to APIVersion conflict?Commit server transactionConflict resolutionUpdate local cacheMark syncedNoYesNoYes

Mỗi thao tác cần mutation ID, resource ID, expected version và trạng thái đồng bộ.

Không được tự động dùng last-write-wins với dữ liệu tài chính, quyền truy cập hoặc thông tin đã phê duyệt.

Các trường hợp xung đột metadata có thể merge theo từng field nếu an toàn; trường hợp nhạy cảm cần người dùng xác nhận.

# **19. Edge Cases — Ma trận kiểm thử bắt buộc**

Đây là phần đặc biệt quan trọng nếu mục tiêu là vận hành ổn định. Không thể chỉ test happy path.

## **19.1. Network & API**

| ID     | Tình huống               | Kết quả yêu cầu                         |
| ------ | ------------------------ | --------------------------------------- |
| NET-01 | Mất mạng khi mở app      | Local mode hoặc lỗi có hướng phục hồi   |
| NET-02 | Mất mạng khi đang save   | Pending/failed rõ ràng                  |
| NET-03 | Timeout                  | Retry có giới hạn                       |
| NET-04 | HTTP 429                 | Backoff                                 |
| NET-05 | HTTP 401                 | Re-authentication                       |
| NET-06 | HTTP 403                 | Không cho thao tác trái quyền           |
| NET-07 | HTTP 500                 | Error boundary đúng phạm vi             |
| NET-08 | Response JSON sai        | Reject có kiểm soát                     |
| NET-09 | API trả dữ liệu rỗng     | Không ghi đè dữ liệu tốt                |
| NET-10 | Response đến sai thứ tự  | Không overwrite context mới             |
| NET-11 | Người dùng hủy request   | Dừng request và cập nhật UI             |
| NET-12 | Provider mất kết nối lâu | Degraded mode                           |
| NET-13 | Redis lỗi                | Kiểm soát quota theo chính sách an toàn |

## **19.2. Data & Storage**

| ID     | Tình huống                   | Kết quả yêu cầu                     |
| ------ | ---------------------------- | ----------------------------------- |
| DAT-01 | Dữ liệu null                 | Không crash                         |
| DAT-02 | JSON bị hỏng                 | Giữ bản gốc                         |
| DAT-03 | ID trùng                     | Reject/merge theo policy            |
| DAT-04 | Import cùng file hai lần     | Không nhân đôi ngoài ý muốn         |
| DAT-05 | File vượt dung lượng         | Reject trước xử lý nặng             |
| DAT-06 | Storage quota exceeded       | Giữ dữ liệu trước đó                |
| DAT-07 | Hai tab cập nhật cùng lúc    | Không mất update hợp lệ             |
| DAT-08 | Hai thiết bị sửa cùng record | Detect conflict                     |
| DAT-09 | Restore backup lỗi           | Atomic rollback                     |
| DAT-10 | Backup phiên bản cũ          | Migration hoặc lỗi rõ ràng          |
| DAT-11 | Browser bị đóng khi save     | Không có partial commit             |
| DAT-12 | Tên chứa emoji/Unicode       | Hiển thị và lưu đúng                |
| DAT-13 | CSV formula injection        | Không thực thi công thức khi export |
| DAT-14 | Ngày quan sát tương lai      | Reject hoặc đánh dấu                |
| DAT-15 | Dataset không có records     | Empty state                         |
| DAT-16 | Backup từ workspace khác     | Validate tenant và quyền            |

## **19.3. Financial Logic**

| ID     | Tình huống              | Kết quả yêu cầu              |
| ------ | ----------------------- | ---------------------------- |
| FIN-01 | Doanh thu bằng 0        | Không chia cho 0             |
| FIN-02 | Không có conversions    | CPA = N/A                    |
| FIN-03 | Ads spend bằng 0        | ROAS không hiển thị sai      |
| FIN-04 | Lợi nhuận âm            | Hiển thị đúng số âm          |
| FIN-05 | 0,1 + 0,2               | Không sai số tiền            |
| FIN-06 | Số tiền quá lớn         | Validate và không overflow   |
| FIN-07 | Refund một phần         | Adjust đúng                  |
| FIN-08 | Refund toàn phần        | Doanh thu ròng đúng          |
| FIN-09 | Order và payout         | Không double count           |
| FIN-10 | Đổi tiền tệ             | FX đúng chiều                |
| FIN-11 | Tỷ giá cũ               | Gắn stale status             |
| FIN-12 | Phí cố định và %        | Tính đúng thứ tự             |
| FIN-13 | Payout trễ              | Dự báo cash flow chính xác   |
| FIN-14 | Giao dịch khác múi giờ  | Đúng kỳ báo cáo              |
| FIN-15 | Submit hai lần          | Chỉ tạo một giao dịch        |
| FIN-16 | Chỉnh sửa kỳ đã khóa    | Từ chối hoặc tạo điều chỉnh  |
| FIN-17 | Transfer giữa tài khoản | Không tăng giả tạo doanh thu |
| FIN-18 | Chi phí chưa biết       | Không biến thành actual zero |

## **19.4. UI/UX & Compatibility**

| ID    | Tình huống                      | Kết quả yêu cầu                     |
| ----- | ------------------------------- | ----------------------------------- |
| UI-01 | Màn hình 320–375px              | Không vỡ layout chính               |
| UI-02 | Màn hình ultrawide              | Tận dụng không gian                 |
| UI-03 | Browser zoom 200%               | Không mất chức năng                 |
| UI-04 | Keyboard-only                   | Thao tác đầy đủ                     |
| UI-05 | Dark mode                       | Contrast phù hợp                    |
| UI-06 | Reduced motion                  | Tôn trọng thiết lập                 |
| UI-07 | Chuỗi văn bản rất dài           | Wrap/truncate đúng                  |
| UI-08 | Modal chồng nhau                | Focus đúng                          |
| UI-09 | Dropdown gần mép màn hình       | Không bị cắt                        |
| UI-10 | Filter không có kết quả         | Có clear filter                     |
| UI-11 | Loading rất chậm                | Có trạng thái và cancel nếu phù hợp |
| UI-12 | Double-click submit             | Không tạo duplicate                 |
| UI-13 | Reload trang                    | Khôi phục context phù hợp           |
| UI-14 | Chuyển module khi đang chạy job | Không mất job                       |
| UI-15 | PDF light/dark mode             | Không mất biểu đồ và chữ            |
| UI-16 | Firefox/Safari                  | Không mất chức năng lõi             |
| UI-17 | Screen reader                   | Label và semantics chính xác        |
| UI-18 | Dữ liệu 100.000 records         | Không freeze UI                     |
| UI-19 | Touch device                    | Không phụ thuộc hover               |

Ngoài các case trên cần thực hiện combinatorial testing, ví dụ: vừa offline, vừa sửa record, vừa hết storage quota. Các lỗi phức tạp thường xuất hiện từ tổ hợp nhiều điều kiện chứ không phải một điều kiện đơn lẻ.

# **20. Production Infrastructure & High Availability**

## **20.1. Deployment Topology**

Nên bắt đầu bằng managed database, Redis, object storage và worker service. Chỉ sử dụng Kubernetes hoặc microservices nếu quy mô thực tế chứng minh chúng cần thiết.

## **20.2. Service Level Objectives**

| Hạng mục                    | Production target đề xuất |
| --------------------------- | ------------------------- |
| Availability                | 99,9% mỗi tháng           |
| RPO                         | ≤ 15 phút                 |
| RTO                         | ≤ 60 phút                 |
| Internal API error rate     | Dưới 0,5%                 |
| Cross-tenant data leakage   | 0                         |
| Silent data loss            | 0 trong các test bắt buộc |
| Duplicate financial posting | 0                         |
| Backup verification         | Định kỳ tự động           |
| Restore drill               | Ít nhất hàng quý          |
| Critical security findings  | 0 khi release             |
| Job failure recovery        | Retry hoặc DLQ            |
| Rollback capability         | Có và đã diễn tập         |

99,9% availability tương đương ngân sách downtime khoảng 43 phút trong tháng 30 ngày. Đây là mục tiêu cần kiểm chứng bằng monitoring thực tế, không phải cam kết hiện tại.

## **20.3. Resilience Patterns**

Áp dụng timeout, exponential backoff, jitter, circuit breaker, request deduplication, bulkhead isolation, rate limiting, load shedding, idempotency, dead-letter queue và graceful degradation.

Ví dụ, nếu AI provider bị downtime:

| Module               | Hành vi                          |
| -------------------- | -------------------------------- |
| Product Explorer     | Vẫn hoạt động                    |
| Financial Calculator | Vẫn hoạt động                    |
| Historical Reports   | Vẫn hoạt động                    |
| Import CSV           | Vẫn hoạt động                    |
| AI Research          | Báo provider unavailable         |
| AI Creative          | Cho phép retry hoặc đổi provider |

Không để một integration bên ngoài khiến toàn bộ MarPilot không sử dụng được.

# **21. CI/CD Specification**

Hiện tại script `lint` chạy TypeScript type-check. Đề xuất tách lại thành các script có mục đích rõ ràng.

```
{
  "scripts": {
    "lint": "eslint .",
    "typecheck": "tsc --noEmit --incremental false",
    "format:check": "prettier --check .",
    "test:unit": "tsx --test tests/*.test.ts",
    "test:integration": "vitest run --project integration",
    "test:e2e": "playwright test",
    "build": "next build --webpack"
  }
}
```

Đây là ví dụ target scripts, cần cài đặt và cấu hình công cụ tương ứng trước khi sử dụng.

Pipeline phát hành:

1. Install dependencies bằng lockfile
2. Formatting, lint, type-check
3. Unit & property-based tests
4. Integration & API contract tests
5. Security scan, secret scan, SBOM
6. Production build
7. Cross-browser E2E tests
8. Accessibility & visual regression
9. Deploy preview/staging
10. Smoke test và migration verification
11. Approval / Release gate
12. Production deploy và health verification

Bổ sung branch protection, required status checks, CODEOWNERS, release notes, semantic versioning, dependency update policy và rollback procedure.

Các file generated như `tsconfig.tsbuildinfo` nên được xem xét loại khỏi source control nếu không có lý do đặc biệt để theo dõi.

# **22. Implementation Roadmap — Lộ trình nâng cấp**

Đây là thứ tự triển khai tôi đề xuất để không làm project phức tạp hơn trong khi nền tảng còn chưa ổn định.

### **MarPilot Production Roadmap**

0

Phase 0

**Audit & Stabilization**

CI, bug fixing, test coverage

1

Phase 1

**Architecture & Data Integrity**

Refactor, domain engine, validation

2

Phase 2

**Business Core**

Auth, PostgreSQL, RBAC, sync

3

Phase 3

**UX & Performance**

Workbench, design system, optimization

4

Phase 4

**Real Data Integrations**

Commerce, Ads, Finance

5

Phase 5

**Automation & AI**

Workers, scheduler, AI governance

6

Phase 6

**Enterprise Hardening**

Observability, DR, load, security

7

Phase 7

**Controlled Production Release**

Pilot, staging, SLO verification

## **22.1. Detailed Engineering Backlog**

| Ticket | Công việc                                  | Priority |
| ------ | ------------------------------------------ | -------- |
| MP-001 | Xác định nguyên nhân CI failure            | P0       |
| MP-002 | Chạy lại toàn bộ build và test trên HEAD   | P0       |
| MP-003 | Thiết lập ESLint và formatting             | P1       |
| MP-004 | Dependency/security audit                  | P0       |
| MP-005 | Feature inventory và button behavior audit | P1       |
| MP-006 | Refactor CommandCenterClient               | P1       |
| MP-007 | Shared validation schemas                  | P0       |
| MP-008 | Canonical metric engine                    | P0       |
| MP-009 | Chuẩn hóa money và FX precision            | P0       |
| MP-010 | Data provenance theo từng field            | P1       |
| MP-011 | Tách demo và production dataset            | P0       |
| MP-012 | Authentication                             | P0       |
| MP-013 | Organization/workspace model               | P0       |
| MP-014 | Server-side RBAC                           | P0       |
| MP-015 | PostgreSQL persistence                     | P0       |
| MP-016 | Tenant isolation tests                     | P0       |
| MP-017 | IndexedDB migration tool                   | P0       |
| MP-018 | Local/cloud repository abstraction         | P1       |
| MP-019 | Offline outbox và conflict resolution      | P1       |
| MP-020 | Audit trail                                | P0       |
| MP-021 | Import wizard                              | P1       |
| MP-022 | Centralized Export Center                  | P1       |
| MP-023 | Background report generation               | P2       |
| MP-024 | Design system                              | P1       |
| MP-025 | Responsive workbench                       | P1       |
| MP-026 | Global context/filters                     | P1       |
| MP-027 | Virtualized data grids                     | P2       |
| MP-028 | Accessibility remediation                  | P1       |
| MP-029 | Product lifecycle                          | P1       |
| MP-030 | Evidence management                        | P1       |
| MP-031 | Scoring engine cải tiến                    | P1       |
| MP-032 | Shopify connector                          | P1       |
| MP-033 | Ads connector architecture                 | P1       |
| MP-034 | GA4 integration                            | P2       |
| MP-035 | Order và refund synchronization            | P1       |
| MP-036 | Payout reconciliation                      | P1       |
| MP-037 | Multi-currency ledger                      | P1       |
| MP-038 | Budget vs actual                           | P1       |
| MP-039 | Forecast engine nâng cao                   | P1       |
| MP-040 | Trading workspace tách riêng               | P2       |
| MP-041 | Queue và worker architecture               | P1       |
| MP-042 | Durable scheduler                          | P1       |
| MP-043 | Automation rule engine                     | P1       |
| MP-044 | AI Gateway                                 | P1       |
| MP-045 | AI structured output validation            | P1       |
| MP-046 | AI cost governance                         | P1       |
| MP-047 | Alert/notification center                  | P1       |
| MP-048 | Centralized error handling                 | P0       |
| MP-049 | Request cancellation/deduplication         | P1       |
| MP-050 | Health/readiness endpoints                 | P1       |
| MP-051 | Structured logging                         | P1       |
| MP-052 | Tracing & metrics                          | P1       |
| MP-053 | Secret management                          | P0       |
| MP-054 | CSP hardening                              | P0       |
| MP-055 | Backup/PITR                                | P0       |
| MP-056 | Disaster recovery drill                    | P0       |
| MP-057 | Cross-browser E2E                          | P1       |
| MP-058 | Load and stress testing                    | P1       |
| MP-059 | Security testing                           | P0       |
| MP-060 | Staging và production release gates        | P0       |

## **22.2. Những việc chưa nên làm ngay**

Không nên ưu tiên thêm 20–30 calculator mới, tạo thêm nhiều tab phân hệ, chuyển toàn bộ sang microservices, xây dựng hệ thống AI agent tự hành phức tạp, tích hợp giao dịch tài chính thật hoặc viết lại frontend chỉ để thay đổi thẩm mỹ.

Các tính năng đó có thể làm project trông lớn hơn, nhưng không giải quyết nguyên nhân chính khiến hệ thống chưa đạt production readiness.

# **23. UI Functionality Contract**

Để tránh tình trạng nút có trên giao diện nhưng hoạt động không đúng, mọi feature phải có contract giữa UI, business logic và persistence.

| UI Control     | Contract bắt buộc                               |
| -------------- | ----------------------------------------------- |
| Save           | Validate → persist → verify → success           |
| Delete         | Confirm → authorize → delete/reverse → feedback |
| Refresh        | Fetch actual data → update freshness            |
| Recalculate    | Tính lại từ snapshot hiện tại                   |
| AI Research    | Provider request → validate → store evidence    |
| Import         | Parse → validate → preview → commit             |
| Export         | Snapshot scope → generate → deliver             |
| Connect        | Real provider authentication                    |
| Disconnect     | Revoke hoặc remove connection                   |
| Run automation | Create execution → status → audit               |
| Cancel         | Dừng hoặc đánh dấu cancellation đúng thực tế    |
| Retry          | Chỉ retry operation an toàn                     |
| Filter         | Query context đồng nhất                         |
| Compare        | Cùng đơn vị, kỳ và phạm vi                      |
| Notification   | Phản ánh event thực                             |

Một nút không được xem là hoàn thành nếu chỉ mở modal, chạy loading animation, hiển thị toast hoặc trả mock response.

# **24. Definition of Done — Tiêu chuẩn hoàn thành mỗi tính năng**

### **Feature completion checklist**

0/15

Business requirements và scope đã rõ ràng

UI không có dead buttons hoặc placeholder giả chức năng

Validation phía client và server phù hợp

Permission và tenant isolation đã kiểm tra

Có loading, empty, error và success states

Có xử lý request trùng và race condition

Dữ liệu chỉ báo lưu thành công sau commit

Có unit test cho business logic

Có integration/E2E test cho critical flow

Responsive, keyboard và accessibility đạt yêu cầu

Performance budget được kiểm tra

Không có secret hoặc dữ liệu nhạy cảm trong log

Documentation và changelog đã cập nhật

Không làm hỏng dữ liệu hoặc feature cũ

Có rollback hoặc recovery phù hợp

&#x20;Sao chép checklist

# **25. Production Release Gate — Tiêu chuẩn Go/No-Go**

Release readiness checklist

# **NO-GO**

# **0/14**

**CI/CD**

Tất cả required checks pass trên commit phát hành

**Data integrity**

Không mất dữ liệu và không tạo duplicate trong critical flows

**Business accuracy**

Kết quả tính toán khớp golden test fixtures

**Security**

Không còn lỗ hổng critical/high chưa xử lý hoặc chưa được chấp nhận đúng quy trình

**Tenant isolation**

Không thể truy cập dữ liệu tổ chức khác

**Reliability**

Timeout, retry, recovery và degraded mode đạt test

**Performance**

Đạt performance budget trên quy mô mục tiêu

**UI/UX**

Critical flows hoạt động trên browser và viewport hỗ trợ

**Backup**

Khôi phục thành công và đạt RPO/RTO

**Observability**

Log, metrics, alerts và correlation ID hoạt động

**Integrations**

Connector thật được kiểm chứng với tài khoản có quyền

**Deployment**

Staging smoke test, migration và rollback đã được kiểm tra

**User acceptance**

Pilot/UAT được người phụ trách nghiệp vụ phê duyệt

**Documentation**

Có runbook, hướng dẫn vận hành và xử lý sự cố

Checklist dùng để nghiệm thu khi triển khai nâng cấp. Việc chưa đánh dấu không đồng nghĩa hệ thống chắc chắn thất bại ở tiêu chí đó; cần bằng chứng xác minh. Sao chép release gate

# **PHẦN III. MASTER PROMPT TRIỂN KHAI CHO CODING AGENT**

Bạn có thể sử dụng specification phía trên làm tài liệu yêu cầu, kết hợp prompt sau cho coding agent làm việc trực tiếp trong repository.

# MarPilot Next — Enterprise Production Upgrade

## Role

Act as a Principal Software Architect, Senior Full-stack Engineer, Security Engineer, QA Automation Engineer, DevOps Engineer, Business Intelligence Specialist, Financial Systems Engineer, and Senior UI/UX Designer.

Your mission is to transform the existing MarPilot repository into a reliable, maintainable, scalable, secure, high-performance, production-grade business intelligence and operations platform.

## Core directives

Do not blindly rewrite the entire project. Audit the current repository, understand all existing business logic, preserve validated functionality, and perform incremental improvements.

Prioritize correctness, data integrity, reliability, security, maintainability, accessibility, and usability before adding new features.

Never implement placeholder functionality, fake live data, misleading metrics, simulated success states, decorative buttons without working behavior, or incomplete workflows presented as production-ready features.

## Stage 1 — Repository audit

Inspect all source files, dependencies, configuration, documentation, tests, routes, components, hooks, utility functions, schemas, persistence implementations, and deployment workflows.

Identify:

- Broken or incomplete functionality.
- Dead code and unused dependencies.
- Duplicate business logic.
- Incorrect financial and marketing calculations.
- Invalid assumptions.
- Race conditions and stale closures.
- Memory leaks and excessive rendering.
- Security vulnerabilities.
- Missing validation and authorization.
- Inconsistent state and conflicting filters.
- Misleading UI controls.
- Accessibility and responsive issues.
- Missing test cases and deployment blockers.

Create a prioritized issue register with file paths, reproduction steps, evidence, root causes, severity, proposed fixes, regression tests, and acceptance criteria.

Resolve the failing CI workflow before proceeding to major feature expansion.

## Stage 2 — Core architecture

Refactor the existing application into cohesive feature modules and domain services.

Separate presentation, application logic, domain calculations, persistence, integrations, and infrastructure.

Reduce the responsibilities of CommandCenterClient. Introduce shared context, deterministic calculation engines, repository abstractions, and consistent state management.

Preserve local-first functionality while introducing an optional authenticated business workspace backed by PostgreSQL.

Implement organization isolation, user membership, RBAC, audit trails, data versioning, optimistic concurrency, idempotency, and transactional persistence.

## Stage 3 — Business logic

Create canonical calculation engines for unit economics, marketing metrics, product scoring, multi-currency finance, cash flow, forecasting, and risk analysis.

Separate actual data, estimated data, simulated data, AI-generated hypotheses, and forecasts.

Never treat missing data as verified zero. Preserve provenance, source timestamps, currency, units, completeness, verification status, and calculation versions.

Use exact monetary representations and deterministic rounding policies.

Provide golden fixtures, property-based tests, boundary tests, and cross-module consistency tests.

## Stage 4 — UI/UX

Build a unified, responsive business workbench.

Use compact navigation, consistent design tokens, accessible primitives, global context filters, resizable split panes, searchable data grids, contextual inspectors, saved views, keyboard shortcuts, and progressive disclosure.

Keep related analytics and operational data visible together where useful, especially on wide desktop screens.

Remove redundant text, duplicate controls, confusing navigation, unnecessary modal layers, fake progress animations, and unused actions.

Provide consistent loading, empty, offline, pending, validation, warning, error, retry, and success states.

Support desktop, tablet, mobile, keyboard navigation, screen readers, dark mode, high contrast, and reduced motion.

## Stage 5 — Data integrations

Build reusable connectors for commerce, advertising, analytics, finance, and AI providers.

Use authorized official APIs where available.

Implement capability discovery, OAuth scope validation, token refresh, incremental sync, pagination, webhook handling, request deduplication, rate limits, retries, reconciliation, error isolation, and data freshness indicators.

Never advertise connector capabilities that the platform or granted permissions do not support.

## Stage 6 — Automation and AI

Implement a durable job queue, scheduler, background workers, workflow engine, notification center, execution history, cancellation, retry policies, dead-letter queues, and approval gates.

Build an AI gateway with provider abstraction, structured output validation, prompt-injection defenses, secret handling, quota enforcement, cost accounting, data access policies, provenance, and human approval for high-impact operations.

All financial calculations must be deterministic and independently testable.

## Stage 7 — Production hardening

Implement environment validation, structured logging, tracing, metrics, service health and readiness checks, secure headers, tenant isolation, secret management, security scans, automated backups, recovery procedures, and deployment rollback.

Add cross-browser E2E testing, accessibility testing, integration testing, visual regression testing, load testing, failure injection, and restore verification.

Do not claim production readiness without corresponding test and operational evidence.

## Required deliverables

Maintain the following repository documentation:

- docs/AUDIT_REPORT.md
- docs/ARCHITECTURE.md
- docs/PRODUCT_SPEC.md
- docs/DATA_MODEL.md
- docs/API_SPEC.md
- docs/METRIC_DEFINITIONS.md
- docs/SECURITY_MODEL.md
- docs/UX_GUIDELINES.md
- docs/TEST_STRATEGY.md
- docs/EDGE_CASE_MATRIX.md
- docs/MIGRATION_PLAN.md
- docs/DEPLOYMENT.md
- docs/OPERATIONS_RUNBOOK.md
- docs/DISASTER_RECOVERY.md
- docs/PRODUCTION_READINESS.md
- docs/CHANGELOG.md

Maintain a prioritized engineering backlog and a traceability matrix linking requirements, implementations, tests, and release criteria.

## Implementation protocol

For every change:

1. Understand the existing behavior.
2. Identify affected dependencies and business rules.
3. Write or update the relevant tests.
4. Implement the smallest coherent change.
5. Validate data integrity and permissions.
6. Run lint, type checking, unit tests, integration tests, and relevant E2E tests.
7. Fix regressions before continuing.
8. Update documentation and the engineering backlog.
9. Record any unresolved blockers honestly.

Do not delete working functionality merely to simplify implementation. Do not introduce unnecessary dependencies or architectural complexity.

Production release is permitted only after all mandatory release gates have been verified.

# **26. Nguồn mã và bằng chứng audit**

Các tài liệu, file và cấu hình quan trọng mà tôi đã truy cập:

| Nguồn                                                                                                                                          | Nội dung                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| [Repository & README](https://github.com/thuongtruong109/marpilot?utm_source=chatgpt.com)                                                      | Kiến trúc, chức năng, giới hạn         |
| [package.json](https://github.com/thuongtruong109/marpilot/blob/main/package.json?utm_source=chatgpt.com)                                      | Dependencies, scripts                  |
| [CommandCenterClient.tsx](https://github.com/thuongtruong109/marpilot/blob/main/src/components/CommandCenterClient.tsx?utm_source=chatgpt.com) | State, filtering, navigation, analysis |
| [workspace-db.ts](https://github.com/thuongtruong109/marpilot/blob/main/src/lib/workspace-db.ts?utm_source=chatgpt.com)                        | Local persistence                      |
| [workspace-storage.ts](https://github.com/thuongtruong109/marpilot/blob/main/src/lib/workspace-storage.ts?utm_source=chatgpt.com)              | Backup/restore module                  |
| [data-import.ts](https://github.com/thuongtruong109/marpilot/blob/main/src/lib/data-import.ts?utm_source=chatgpt.com)                          | Import và provenance                   |
| [economics.ts](https://github.com/thuongtruong109/marpilot/blob/main/src/lib/economics.ts?utm_source=chatgpt.com)                              | Unit economics                         |
| [finance.ts](https://github.com/thuongtruong109/marpilot/blob/main/src/lib/finance.ts?utm_source=chatgpt.com)                                  | Cash ledger và trading calculator      |
| [intelligence.ts](https://github.com/thuongtruong109/marpilot/blob/main/src/lib/intelligence.ts?utm_source=chatgpt.com)                        | Score, review, alert rules             |
| [next.config.ts](https://github.com/thuongtruong109/marpilot/blob/main/next.config.ts?utm_source=chatgpt.com)                                  | Build/security configuration           |
| [playwright.config.ts](https://github.com/thuongtruong109/marpilot/blob/main/playwright.config.ts?utm_source=chatgpt.com)                      | Browser testing                        |
| [GitHub Actions](https://github.com/thuongtruong109/marpilot/actions?utm_source=chatgpt.com)                                                   | CI status                              |

Để audit sâu hơn ở cấp độ từng dòng code, toàn bộ test suite và log CI, bạn có thể kết nối GitHub với ChatGPT hoặc cung cấp repository dưới dạng ZIP. Trong lần đánh giá này, tôi chưa thể clone, build hay chạy project trực tiếp, nên không thể chứng nhận rằng từng button, modal, tính toán và luồng xử lý đã hoạt động đúng.

# **27. Kết luận cuối cùng**

| Câu hỏi                                    | Đánh giá                                  |
| ------------------------------------------ | ----------------------------------------- |
| Project đã hoàn thiện chưa?                | Chưa                                      |
| Đã vượt qua giai đoạn demo chưa?           | Có, xét về phạm vi và kiến trúc           |
| Có thể dùng cá nhân không?                 | Phù hợp về mục đích, cần xác minh runtime |
| Có thể dùng nội bộ doanh nghiệp nhỏ không? | Có thể pilot có kiểm soát                 |
| Đã Enterprise-ready chưa?                  | Chưa                                      |
| Đã tối ưu toàn diện chưa?                  | Chưa có bằng chứng                        |
| UI/UX đã linh hoạt hoàn toàn chưa?         | Có nền tảng tốt, cần cải tiến workflow    |
| Có thể còn lỗi phát sinh không?            | Có, nhiều edge case chưa được xác minh    |
| Business logic đã đầy đủ chưa?             | Chưa                                      |
| Có cần thêm tính năng không?               | Có, ưu tiên tính năng nền tảng            |
| Có nên rewrite toàn bộ không?              | Không                                     |
| Có tiềm năng phát triển thành SaaS không?  | Có                                        |

**Điều quan trọng nhất với MarPilot lúc này không phải là có thêm thật nhiều tính năng. Mà là biến những tính năng hiện có thành một hệ thống thống nhất, có dữ liệu đáng tin cậy, có khả năng tự phục hồi, có thể kiểm thử, có thể mở rộng và thực sự giải quyết được toàn bộ quy trình làm việc của người dùng.**

Tôi sẽ ưu tiên hướng phát triển:

**Advanced Local Workspace → Reliable Business Workspace → Multi-user Intelligence Platform → Production SaaS.**

Giữ lại những điểm mạnh đang có, đặc biệt là data provenance, IndexedDB, backup/restore, các calculation engine và kiến trúc module. Sau đó xử lý các release blocker, chuẩn hóa business logic, tái cấu trúc UI/UX, xây dựng nền tảng dữ liệu doanh nghiệp rồi mới mở rộng integration và automation. Đây là con đường giúp MarPilot trưởng thành thành một sản phẩm thực sự thay vì chỉ trở thành một ứng dụng có ngày càng nhiều chức năng.
