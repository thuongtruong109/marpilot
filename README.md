# MarPilot Ultimate

Workspace nghiên cứu sản phẩm, marketing và quản trị dòng tiền, xây dựng trên Next.js App Router, React và TypeScript. Giao diện tiếng Việt, hỗ trợ US, EU, UK, CA và AU.

## Chạy ứng dụng

```sh
npm install
npm run dev
```

Sao chép `.env.example` thành `.env.local` khi cần AI. Cấu hình `GEMINI_API_KEY`, tùy chọn `GEMINI_MODEL` và `APP_URL` bằng URL triển khai thật. Khóa AI chỉ được đọc ở máy chủ. Model mặc định hiện có là `gemini-4-hydrogen`; xem [danh sách model chính thức](https://aistudio.google.com/docs/models) trước khi đổi.

```sh
npm run lint
npm test
npm run build
npm run start
```

`lint` hiện là kiểm tra TypeScript. Nếu môi trường Windows chặn socket nội bộ của Turbopack, dùng `npm run build -- --webpack`. Không cần đổi cấu hình production. Bản Bun cũ có thể chưa đọc được `bun.lock` phiên bản 2; không tự hạ định dạng lockfile.

## Những gì hoạt động trong bản nâng cấp

| Phần | Hành vi hiện có |
| --- | --- |
| Command Center | Danh mục và inspector song song, tìm kiếm, sắp xếp, theo dõi và lưu truy vấn/trạng thái dưới dạng góc nhìn |
| Product Intelligence | Điểm cơ hội có công thức và tỷ lệ trọng số có dữ liệu; độ tin cậy tách riêng; nguồn, phương pháp, thời điểm và trạng thái; nhật ký báo giá nhà cung cấp/giá đối thủ gắn theo sản phẩm và thị trường |
| Risk & Operations | Ghi bằng chứng rà soát, đánh dấu rủi ro nghiêm trọng, quản lý giai đoạn; yêu cầu biên dương, độ tin cậy từ 60%, dữ liệu không mô phỏng/cũ và ghi chú rà soát trước giai đoạn test |
| Financial Intelligence | Sổ thu chi USD theo dự án, số dư mở sổ, lọc tháng/dự án, đánh dấu đối soát, xuất CSV; mô phỏng vị thế giới hạn bằng vốn |
| P&L | Unit economics và dự báo 12 tháng; thuế NK trên trị giá hải quan, giữ đúng chi phí bằng 0, tách lợi nhuận khỏi tiền dự phòng được giữ/giải phóng |
| Marketing | Phễu chỉnh sửa được và phễu từ báo cáo nhập; tỷ lệ chuyển đổi, bỏ giỏ và điểm rơi; không tạo dữ liệu cho sự kiện thiếu |
| MMO | Mô phỏng Affiliate, Digital Product/POD và SaaS: EPC, lợi nhuận, MRR, ARR run rate, LTV, hoàn CAC |
| Quy tắc | Tạo/sửa/bật/tắt điều kiện theo biên, độ tin cậy hoặc điểm; chạy thủ công, xem và xuất kết quả tại thời điểm chạy |
| Data Hub | CSV/JSON tối đa 5 MB và 10.000 dòng; kiểm tra số, báo lỗi, khử trùng theo tên/nền tảng, giữ chi phí nhập; sao lưu/khôi phục JSON phiên bản 2 |
| Điều hướng | Ctrl/⌘ K mở lệnh nhanh; ↑/↓ chọn, Enter mở, Esc đóng; `/` tập trung ô tìm kiếm; deep link cho toàn bộ phân hệ |

## Quy ước dữ liệu và tài chính

- Danh mục tích hợp, benchmark, mùa vụ và phần lớn số liệu phân tích cũ là mô phỏng/tham khảo, chưa phải dữ liệu kinh doanh quan sát trực tiếp. Điểm tốt không có nghĩa bằng chứng tốt.
- Các trạng thái hỗ trợ: verified, observed, estimated, forecast, manual, simulated, stale, unavailable. Danh mục gốc mặc định simulated; tệp nhập là manual; ý tưởng AI là estimated. Dữ liệu quá 30 ngày kể từ thời điểm thu thập được đánh dấu stale trong inspector và giảm độ tin cậy còn tối đa 30%.
- Điểm cơ hội = tổng điểm nhân trọng số / tổng trọng số có dữ liệu. Trọng số: nhu cầu 20, biên 20, cạnh tranh 15, tăng trưởng 15, marketing 10, nguồn hàng 10, logistics 5, an toàn 5. Các phần thiếu hiển thị rõ, không được tự điền điểm cao. Công thức là heuristic chưa hiệu chỉnh thực nghiệm.
- Độ tin cậy nhập tệp = 20 + 8 × số trường chi phí được cung cấp (COGS, fulfillment, ads, returns, platform); trần 60%. Đây là chỉ báo đầy đủ đầu vào, không phải xác suất thống kê hay xác nhận độc lập. Mô phỏng/AI không vượt 25% khi nhập lại.
- Thuế NK mặc định 12% là giả định kịch bản, không phải biểu thuế quốc gia. Cơ sở mặc định là COGS, có thể cung cấp customsValue và dutyPct khi nhập sản phẩm. Mô phỏng theo phân khúc giá dùng COGS của phân khúc làm cơ sở. VAT/GST, thuế thu nhập, phí thanh toán cố định và các khoản ngoài đầu vào chưa được tự tính.
- Đóng góp/đơn = giá bán − COGS − fulfillment − duty − phí nền tảng − dự phòng đổi trả − ads. Chưa phải lợi nhuận ròng sau toàn bộ chi phí. ROAS hòa vốn không xác định nếu đóng góp trước ads không dương.
- Dự báo 12 tháng giả định reserve giữ ba tháng rồi giải phóng; cuối kỳ còn ba tháng reserve. Vốn lưu động là heuristic 75% chi phí hàng/fulfillment + 50% ads + reserve, chưa thay thế mô hình công nợ/tồn kho thực tế.
- Sổ thu chi dùng cơ sở tiền mặt. Số dư tổng gồm mọi kỳ; thẻ tiền vào/ra dùng bộ lọc. Không nhập đồng thời doanh thu đơn và payout làm hai khoản thu cho cùng một dòng tiền.
- Phễu phải dùng cùng kỳ, phạm vi và cửa sổ attribution; số sự kiện không đồng nghĩa số người dùng duy nhất. Định dạng số nhập dùng dấu chấm thập phân, có thể có dấu phẩy nhóm nghìn; giá trị mơ hồ như `12,50` bị từ chối.
- FX chỉ nhận đủ năm tỷ giá dương và hữu hạn, base USD. Dữ liệu nhà cung cấp quá bảy ngày không gắn nhãn live. Mất kết nối dùng bộ tham chiếu có nhãn mô phỏng.
- Báo cáo Census Q3/2026 đã đối chiếu ngày 06/12/2026 với [báo cáo gốc](https://www.census.gov/retail/ecommerce.html): 347,3 tỷ USD đã điều chỉnh mùa vụ, +10,4% YoY, tỷ trọng 17,9%. Điều này không xác nhận dự báo cả năm hoặc dữ liệu từng SKU.

## Nhập và sao lưu

CSV sản phẩm cần `name,price`; tùy chọn `category,cogs,weightKg,fulfill,refPct,adsPct,returnEst,dutyPct,customsValue,trendYoY,ltvMult,platforms,evidence,angle,barrier`. `platforms` phân cách bằng dấu chấm phẩy. Các chi phí thiếu sử dụng giả định được ghi trong metadata. CSV hỗ trợ BOM, CRLF, dấu ngoặc kép và ô nhiều dòng; xuất dữ liệu người dùng có chống công thức bảng tính.

CSV quảng cáo nhận `spend,clicks,impressions,purchases,revenue,addToCart,checkouts` và một số tên cột Ads Manager tương đương. Các sự kiện không có trong tệp giữ trạng thái thiếu. Báo cáo chỉ có spend/purchases/revenue vẫn nhập được.

Dùng **Data & AI → Tải xuống Backup JSON** để giữ danh mục tùy chỉnh, watchlist, checklist, cấu hình giá, lịch sử, reviews, sổ thu chi, quy tắc, nhật ký nguồn hàng/đối thủ và góc nhìn. Nạp lại tệp JSON phiên bản 2 để thay thế các phần tương ứng. Bản xuất cũng kèm danh mục tham khảo và FX tại thời điểm xuất; tỷ giá khi mở lại vẫn lấy từ máy chủ. CSV dùng để trao đổi bảng, JSON dùng để khôi phục workspace đầy đủ.

Dữ liệu lưu ở localStorage theo trình duyệt và origin, chưa đồng bộ giữa thiết bị. Các khóa cũ `mmo_cmd_*` được giữ để tương thích. Các phần mới dùng `marpilot_*_v1`. Hãy xuất bản sao khi cần chuyển môi trường.

## Cấu trúc mã

- `src/lib/economics.ts`: công thức unit economics dùng chung.
- `src/lib/calculations.ts`: lọc, mùa vụ, xuất danh mục và forecast.
- `src/lib/csv.ts`, `data-import.ts`: đọc/ghi CSV, chuẩn hóa, kiểm tra và khử trùng nhập liệu.
- `src/lib/intelligence.ts`: provenance, điểm cơ hội, reviews, điều kiện và risk gate.
- `src/lib/finance.ts`: sổ tiền mặt, affiliate và quản trị vị thế.
- `src/lib/workspace-*.ts`: lưu/khôi phục và kiểm tra dữ liệu workspace.
- `src/hooks/useLocalWorkspace.ts`: hydrate và lưu dữ liệu sau mount, báo lỗi bộ nhớ.
- `src/components/workspace/`: các phân hệ mới, palette, phễu và nhãn dữ liệu.
- `src/app/api/ai/route.ts`: AI phía máy chủ, giới hạn đầu vào, timeout và kiểm tra kết quả có cấu trúc. Không gửi chi tiết lỗi nhà cung cấp về client.

## Kiểm thử trình duyệt

`tests/browser-smoke.mjs` chạy Chromium qua Playwright, dùng máy chủ production tại `http://127.0.0.1:3100` hoặc `SMOKE_URL`. Script kiểm tra tất cả phân hệ, phễu, sổ thu chi qua reload, nhập hợp lệ/sai, risk gate, góc nhìn, quy tắc, backup/restore, mobile và đầu vào AI API. Cần Playwright được cài trong môi trường kiểm thử; có thể truyền `PLAYWRIGHT_MODULE` (đường dẫn `index.mjs`) và `CHROMIUM_PATH` để dùng bản đã cài. Chạy `node tests/browser-smoke.mjs`; ảnh kiểm tra nằm trong `test-results/` và không commit.

## Phạm vi tiếp theo của đề án

| Nhóm đề xuất | Phần còn cần triển khai ngoài bản hiện tại |
| --- | --- |
| Unified Data Engine | PostgreSQL, lịch sử thay đổi, xác thực người dùng, RBAC, đồng bộ đa thiết bị, hàng đợi và object storage |
| Marketplace / Supplier / Fulfillment | OAuth/API được cấp quyền, báo giá thực tế, đối soát kho/đơn/nhà cung cấp và worker crawler riêng |
| Marketing / Competitor / Creative | Kết nối Ads/GA4, dữ liệu đối thủ có nguồn, creative library và attribution từ dữ liệu sự kiện thật |
| SEO / Customer Intelligence | Search Console/keyword provider, dữ liệu khách hàng, RFM/cohort theo lịch sử mua thực tế |
| AI Strategy Center | Retrieval có bằng chứng, nguồn ở cấp nhận định, điều phối job và phê duyệt hành động |
| Automation | Scheduler/worker bền vững, retry, webhook đã xác thực và kênh thông báo |
| Trading & Investment | Dữ liệu thị trường có giấy phép, portfolio/journal/backtest/paper trading. Hiện chỉ có công cụ quản trị rủi ro vốn |

Ứng dụng hiện không kết nối store/ads/broker, không đặt đơn hoặc đặt lệnh thật, và không có workflow chạy nền khi đóng trình duyệt. Các trạng thái này được hiển thị trong Data Hub; không có nút kết nối giả. Không triển khai đồng loạt microservices khi chưa có nền dữ liệu và yêu cầu vận hành tương ứng.
