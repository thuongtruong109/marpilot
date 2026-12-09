# MarPilot Ultimate (`marpilot@2.0.0`)

Nền tảng nghiên cứu sản phẩm, kinh tế học đơn vị (Unit Economics), marketing và quản trị dòng tiền trên Next.js 16, React 19 và TypeScript (`strict: true`). Hỗ trợ đồng thời hai chế độ không gian làm việc:

1. **Local-First Workspace (Mặc định)**: Lưu cục bộ trong IndexedDB có transaction, dùng ngay không cần đăng nhập, hỗ trợ sao lưu/khôi phục JSON v2/v3 và 5 điểm phục hồi tự động.
2. **Business Workspace (Tùy chọn đa người dùng)**: Lưu trên kho SQLite ACID (`node:sqlite` WAL) đa tổ chức (multi-tenant), xác thực scrypt + cookie `HttpOnly SameSite=Strict`, phân quyền RBAC 5 vai trò (`owner`, `admin`, `analyst`, `finance`, `viewer`), khóa kỳ kế toán, kiểm soát xung đột `409 VERSION_CONFLICT`, `Idempotency-Key`, hàng đợi đồng bộ ngoại tuyến (Outbox) và nhật ký kiểm toán máy chủ.

## Chạy và kiểm tra

Yêu cầu **Node.js 24 LTS** và `npm` (`package-lock.json` là lockfile chính thức):

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

Chạy kiểm thử trình duyệt Playwright trên bản build production tách biệt (`test-results/next-e2e` & `test-results/marpilot-e2e.sqlite`):

```sh
npx playwright install chromium
npm run test:e2e
```

## Tính năng nâng cấp nổi bật (v2.0)

- **Chế độ dữ liệu & Độ sạch (Data Provenance)**: Bộ lọc nguồn dữ liệu (`Tất cả`, `Dữ liệu thực`, `Ước tính & AI`, `Danh mục mẫu`), thanh trạng thái độ sạch dữ liệu và nguồn gốc chi tiết từng trường (`fieldProvenance`).
- **Đánh giá sản phẩm 7 trục & Vòng đời 5 trạng thái**: Điểm cơ hội, Điểm hiệu chỉnh độ phủ Bayesian (`confidenceAdjustedScore`), Độ đầy đủ, Chất lượng bằng chứng, Độ tươi dữ liệu, Rủi ro thương mại, Rủi ro tuân thủ; hỗ trợ trạng thái `active`, `rejected`, `paused`, `out_of_stock`, `discontinued`.
- **Kinh tế học & Tài chính chuẩn xác (`marpilot-canonical-v2.0`)**: Tính toán tiền tệ bằng số nguyên minor-unit (tránh sai số `0.1 + 0.2`), sổ thu chi đa ví & đa tiền tệ quy chuẩn USD cents, chuyển khoản nội bộ không làm phình thu/chi, **Khóa kỳ tài chính (`lockedThroughMonth`)**, bảo vệ giao dịch đã đối soát/khóa sổ bằng bút toán **Đảo chiều (Reversal)**, và tách biệt **Sandbox Quản trị Rủi ro Vị thế** khỏi tiền vận hành.
- **Dự báo 12 tháng & Đánh giá Thuế lô hàng**: Bảng ma trận 4 kịch bản (`Stress`, `Conservative`, `Base`, `Optimistic`) và bộ đánh giá thuế trả rõ `UNKNOWN` khi thiếu mã HS/xuất xứ/ngày hiệu lực hoặc `ESTIMATE` kèm nguồn cơ quan hải quan chính thức.
- **Import Wizard 5 bước & Export Center**: Giữ nguyên dropzone USD 1 chạm, bổ sung trình thuật sĩ ánh xạ cột, quy đổi ngoại tệ có chọn lọc, kiểm lỗi từng dòng dry-run và chính sách khử trùng (`merge` / `skip` / `create_new`).
- **Re-analyze thực tế & Bảo mật**: Bỏ hoàn toàn độ trễ giả `sleep()`, đo thời gian thực từng bước, ghim ngữ cảnh bộ lọc và hỗ trợ hủy giữa chừng (`AbortController`); gia cố CSP chặt, self-hosted fonts (`public/fonts/`), phòng vệ prompt-injection AI (`<untrusted_user_input>`), log ẩn bí mật và bộ endpoint vận hành (`/api/health/live`, `/api/health/ready`, `/api/health/dependencies`, `/api/version`, `/api/metrics`).

## Tài liệu kỹ thuật (`docs/`)

- [AUDIT_REPORT.md](docs/AUDIT_REPORT.md) — Ma trận đối chiếu hoàn tất `AUD-01`..`AUD-25`
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — Kiến trúc hệ thống & giới hạn đã biết
- [PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) — Đặc tả chức năng sản phẩm
- [DATA_MODEL.md](docs/DATA_MODEL.md) — Lược đồ IndexedDB & SQLite WAL
- [API_SPEC.md](docs/API_SPEC.md) — Hợp đồng `/api/v1/*` & Operational APIs
- [METRIC_DEFINITIONS.md](docs/METRIC_DEFINITIONS.md) — Công thức tài chính, kinh tế học & chấm điểm 7 trục
- [SECURITY_MODEL.md](docs/SECURITY_MODEL.md) — Mô hình bảo mật, RBAC, CSP & AI safety
- [UX_GUIDELINES.md](docs/UX_GUIDELINES.md) — Nguyên tắc giao diện, A11y & xuất PDF
- [TEST_STRATEGY.md](docs/TEST_STRATEGY.md) & [EDGE_CASE_MATRIX.md](docs/EDGE_CASE_MATRIX.md) — Chiến lược kiểm thử & ma trận biên
- [MIGRATION_PLAN.md](docs/MIGRATION_PLAN.md) — Lộ trình nâng cấp Local → Business Workspace
- [DEPLOYMENT.md](docs/DEPLOYMENT.md), [OPERATIONS_RUNBOOK.md](docs/OPERATIONS_RUNBOOK.md), [DISASTER_RECOVERY.md](docs/DISASTER_RECOVERY.md) — Triển khai, vận hành & sao lưu phục hồi
- [PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) & [CHANGELOG.md](docs/CHANGELOG.md) — Danh mục sẵn sàng production & lịch sử thay đổi
