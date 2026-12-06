# MarPilot Ultimate

Workspace nghiên cứu sản phẩm, marketing và quản trị tiền mặt trên Next.js, React và TypeScript. Giao diện tiếng Việt; hỗ trợ phân tích US, EU, UK, CA và AU. Tiền nhập liệu và sổ thu chi hiện dùng USD.

## Chạy và kiểm tra

Dùng Node.js 24 và npm; `package-lock.json` là lockfile chính thức.

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
npm run start
```

`lint` kiểm tra TypeScript. Build dùng Webpack. Chạy kiểm thử Chromium trên một bản production riêng, không dùng chung `.next` với máy chủ dev:

```sh
npx playwright install chromium
npm run test:e2e
```

Nếu đã có Chromium tương thích, đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` bằng đường dẫn executable. CI cài dependency bằng `npm ci`, kiểm tra kiểu, chạy unit test, build và kiểm thử trình duyệt. Kết quả lỗi nằm trong `test-results/playwright/`; mã nguồn được dựng tạm tại `test-results/browser-app/`.

## Lưu trữ, sao lưu và phục hồi

Dữ liệu nghiệp vụ dùng IndexedDB theo trình duyệt và origin. Mỗi lần sửa thực hiện đọc–sửa–ghi trong cùng transaction; tab cùng trình duyệt nhận thông báo cập nhật. Dữ liệu localStorage cũ được kiểm tra và di chuyển lần đầu; bản gốc được giữ lại. Các tùy chọn giao diện vẫn dùng localStorage.

Dữ liệu lỗi không bị tự ghi đè bằng danh sách trống. Giao dịch thứ 10.001 bị từ chối và giữ nguyên 10.000 giao dịch đã lưu. UI báo đang tải/lưu/lỗi; sổ thu chi hỗ trợ hoàn tác xóa. Danh sách lớn hiển thị theo trang 50 dòng.

Trong **Data & AI**, xuất backup JSON v3 để chuyển toàn bộ workspace sang trình duyệt khác. Khôi phục kiểm tra mọi phần trước khi ghi; các phần và điểm phục hồi cùng commit hoặc cùng hủy. Giữ năm điểm trước khôi phục gần nhất. Có thể tải điểm trước khôi phục hoặc bản phục hồi thô khi dữ liệu đang lỗi. Bản phục hồi thô dùng để chẩn đoán/cứu dữ liệu, không phải định dạng nhập trực tiếp.

Backup v3 phải đủ các phần; `null` đưa phần đó về mặc định. Vẫn nhận backup v2: phần không có giữ nguyên dữ liệu hiện tại, phần có `null` được xóa/đặt mặc định. Dữ liệu trình duyệt có thể mất khi xóa site data hoặc trình duyệt thu hồi bộ nhớ; backup tải xuống là bản sao độc lập cần giữ bên ngoài trình duyệt.

## Quy ước nhập và chất lượng dữ liệu

CSV/JSON bảng tối đa 5 MB và 10.000 dòng; backup tối đa 64 MB. CSV sản phẩm cần `name,price`; có thể thêm `currency,externalId,market,category,cogs,weightKg,fulfill,refPct,adsPct,returnEst,dutyPct,customsValue,trendYoY,ltvMult,platforms,evidence,angle,barrier,observed_at`. `platforms` phân cách bằng dấu chấm phẩy. Chỉ nhận USD hoặc tệp không khai báo tiền tệ; tiền tệ khác bị từ chối để tránh gán nhầm giá trị.

Khử trùng ưu tiên mã sản phẩm ngoài + thị trường, nếu thiếu dùng danh tính tên/nền tảng đã chuẩn hóa. Xuất CSV giữ metadata nguồn của từng trường qua `provenance_json`; xuất rồi nhập lại không biến giá giả định thành đầu vào thủ công. Có hỗ trợ BOM, CRLF, ô nhiều dòng và chống công thức bảng tính trong dữ liệu người dùng xuất ra.

- Danh mục có sẵn là mô phỏng; AI chỉ đề xuất giả thuyết chưa được xác minh.
- Chỉ báo **đầy đủ đầu vào** tách khỏi xác minh: 20 + 8 × số trường chi phí thực sự được cung cấp, tối đa 60%. Đây không phải xác suất hay chứng nhận dữ liệu đúng.
- Thời điểm nhập không thay thế thời điểm quan sát. Dữ liệu quan sát quá 30 ngày bị đánh dấu cũ; tệp tự khai `verified/observed` được hạ về thủ công.
- Điều kiện chuyển sang test yêu cầu dữ liệu thủ công đủ đầu vào, có thời điểm quan sát gần, biên dương và bằng chứng rà soát. Review gắn với thị trường, dấu vân tay sản phẩm và hạn 30 ngày; thay đổi dữ liệu liên quan yêu cầu rà soát lại. Đây là kiểm tra nội bộ, không chứng nhận tuân thủ pháp lý.
- Điểm cơ hội là heuristic có trọng số theo phần có dữ liệu, chưa hiệu chỉnh bằng kết quả kinh doanh thực nghiệm.

CSV quảng cáo nhận `spend,clicks,impressions,purchases,revenue,addToCart,checkouts`. Mỗi dòng cần spend rõ ràng. Chỉ số thiếu ở bất kỳ dòng nào không được dùng để tính tỷ lệ tổng; UI báo mức bao phủ và N/A. Mặc định đây là báo cáo sự kiện tổng hợp: purchases có thể lớn hơn checkouts. Chỉ khi mọi dòng khai `funnel_mode=cohort` mới kiểm tra thứ tự phễu và tính tỷ lệ chuyển tiếp. Cần cùng kỳ, phạm vi và cửa sổ attribution để so sánh có ý nghĩa.

## Tài chính và tỷ giá

Đóng góp/đơn trừ COGS, fulfillment, thuế nhập khẩu giả định, phí sàn, đổi trả và ads; chưa phải lợi nhuận sau mọi chi phí/thuế. Thuế nhập khẩu mặc định 12% là giả định kịch bản, không phải biểu thuế theo quốc gia. Không tự tính VAT/GST, thuế thu nhập hay các khoản không có trong đầu vào.

Dự báo có tiền đầu kỳ, số dư cuối tháng, dự phòng giữ/giải phóng theo số tháng, thiếu hụt tiền tích lũy và runway theo kịch bản. Vốn bổ sung để tránh âm tiền khác với buffer vốn lưu động. Mô hình chưa có lịch công nợ, nhập kho và thanh toán thực tế. Sổ thu chi dùng cơ sở tiền mặt, lưu đến cent; tránh ghi đồng thời doanh thu và payout thành hai khoản thu cho cùng dòng tiền.

FX lấy phía client sau khi trang đã hiển thị. Chỉ nhận đủ năm tỷ giá dương hữu hạn, base USD và timestamp hợp lệ; nguồn chính cũ được thử tiếp nguồn phụ. Dữ liệu quá bảy ngày không mang nhãn live. Mất kết nối dùng tham chiếu có nhãn rõ.

## Bật AI và triển khai

Sao chép `.env.example` thành `.env.local`. Đặt API key, model thực sự được tài khoản nhà cung cấp cho phép, mật khẩu AI dài ít nhất 16 ký tự và khóa ký phiên ngẫu nhiên ít nhất 32 ký tự. Không commit các giá trị này. Trên production, cấu hình APP_URL đúng origin HTTPS và Upstash Redis REST URL/token. Nếu thiếu cấu hình an toàn hoặc không kiểm tra được quota, API từ chối yêu cầu. Không có Redis thì chỉ development/test mới dùng bộ đếm trong tiến trình.

Người dùng mở **Cài đặt / Data & AI → Quyền dùng AI** để đăng nhập. Phiên ký có thời hạn tám giờ, cookie HttpOnly/SameSite Strict và Secure trên production. API kiểm tra origin, giới hạn JSON 10 KB, thời gian đọc, trường đầu vào, output token, timeout nhà cung cấp và hạn mức chung: mặc định 5 yêu cầu/phút, 50/ngày, 2 đồng thời. Số lần đăng nhập giới hạn 10/phút. Hạn mức tính cho cả ứng dụng; ngày tính theo UTC. Cần đặt thêm ngân sách ở nhà cung cấp vì số yêu cầu không tương đương chi phí tiền cố định.

Đây là quyền sử dụng AI cho một chủ workspace; chưa phải tài khoản SaaS/RBAC. Đăng xuất xóa cookie ở trình duyệt đó; đổi `AI_SESSION_SECRET` thu hồi mọi phiên cũ. `/api/health` chỉ phản ánh tiến trình đang phục vụ, không xác minh Gemini/Redis. Phản hồi AI lỗi có mã yêu cầu để đối chiếu log metadata phía máy chủ, không trả chi tiết lỗi nhà cung cấp.

Trước khi phục vụ khách hàng production, cần cấp secrets/Redis thật, kiểm thử HTTPS/proxy/origin, gọi model được cấp quyền, xác minh quota khi nhiều instance, kiểm tra khả năng phục hồi backup ở thiết bị đích và theo dõi lỗi/chi phí. Bộ test hiện mock Gemini và Redis; chưa thay thế kiểm chứng tích hợp với dịch vụ thật hoặc thử tải production.

## Trải nghiệm và kiến trúc

Ctrl/⌘ K mở lệnh nhanh; phím mũi tên/Enter/Esc hoạt động trong palette và select. Hộp thoại giữ focus, khôi phục focus khi đóng; inspector trên mobile hiển thị như drawer. Deep link/back/forward giữ phân hệ; góc nhìn lưu đầy đủ bộ lọc và thứ tự. Phân hệ nặng được tải khi cần; có trạng thái tải và ranh giới lỗi với đường phục hồi dữ liệu.

- `src/lib/workspace-db.ts`: IndexedDB, transaction, thông báo giữa tab, điểm phục hồi.
- `src/lib/workspace-schema.ts`, `workspace-validation.ts`, `validation.ts`: giới hạn và kiểm tra dữ liệu.
- `src/lib/workspace-storage.ts`: backup v2/v3 và xuất dữ liệu gốc.
- `src/lib/data-import.ts`, `data-quality.ts`, `intelligence.ts`: nhập liệu, provenance, đánh giá và review.
- `src/lib/economics.ts`, `calculations.ts`, `finance.ts`: công thức và dòng tiền.
- `src/lib/server/`: phiên AI, quota và giới hạn request.
- `src/hooks/`, `src/components/workspace/`: lưu trữ phía client, accessibility và các phân hệ.

Ứng dụng hiện phù hợp workspace phân tích lưu trên thiết bị. Chưa có đồng bộ cloud/đa thiết bị, tài khoản nhóm, PostgreSQL, OAuth sàn/Ads/GA4, đối soát kho/đơn, crawler, scheduler bền vững hay giao dịch thật. Quy tắc được chạy thủ công; không chạy nền khi đóng trình duyệt. Các tích hợp này cần backend, quyền truy cập và dữ liệu thực tế trước khi mở rộng thành nền tảng SaaS nhiều người dùng.
