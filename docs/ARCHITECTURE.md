# MarPilot 2.0 — Tài liệu kiến trúc & vận hành

Tài liệu tổng hợp các nội dung đã triển khai theo `audit.md`. Các tài liệu chuyên đề nằm cùng thư mục.

## Kiến trúc

- **Local Workspace** (mặc định): IndexedDB, offline, không cần đăng nhập, backup v2/v3.
- **Business Workspace** (tùy chọn): SQLite (`node:sqlite`, WAL) đa tenant, RBAC 5 vai trò, `VERSION_CONFLICT`, `Idempotency-Key`, audit log, client Outbox.
- `src/domain/*`: logic tính toán thuần (money, economics, scoring, tax-compliance, import-wizard).
- `src/server/*`: DB, auth, service. `src/app/api/*`: HTTP. `src/features/*`: UI theo module.

## Công thức chính

- Tiền: số nguyên minor unit; quy đổi `USD = amount / ratePerUsd`, làm tròn 1 lần.
- Điểm hiệu chỉnh: co Bayesian về 50 theo độ phủ dữ liệu; 82 @ 90% phủ > 95 @ 20% phủ.
- Chuyển ví nội bộ không đổi thu/chi/tổng tiền.
- Thuế lô hàng: `Unknown` nếu thiếu HS/xuất xứ/ngày; ngược lại `Estimate`, không phải kết luận pháp lý.

## RBAC

| Quyền | owner | admin | analyst | finance | viewer |
|---|---|---|---|---|---|
| workspace:read | ✓ | ✓ | ✓ | ✓ | ✓ |
| products:write, marketing:write, automation:run | ✓ | ✓ | ✓ | | |
| finance:write, finance:approve (khóa kỳ) | ✓ | ✓ | | ✓ | |
| members:manage, workspace:manage | ✓ | ✓ | | | |

## API `/api/v1`

`auth`, `workspaces`, `workspaces/[id]` (ETag, `If-Match`), `members`, `transactions`, `jobs`, `jobs/[id]/cancel`, `audit-logs`, `metrics`. Phản hồi `{success,data|error{code,message,details},requestId}`. Mã lỗi: `AUTH_REQUIRED`, `PERMISSION_DENIED`, `VALIDATION_ERROR`, `VERSION_CONFLICT`, `RATE_LIMITED`, `AI_PROVIDER_UNAVAILABLE`, …

## Vận hành

- Probe: `/api/health` (tương thích cũ), `/live`, `/ready` (503 nếu SQLite lỗi), `/dependencies`, `/api/version`, `/api/metrics` (production: owner/admin hoặc `METRICS_BEARER_TOKEN`).
- Cấu hình: `MARPILOT_DB_PATH` (mặc định `.data/marpilot-business.sqlite`), `APP_URL` (bật HSTS nếu https), `METRICS_BEARER_TOKEN`.
- Sao lưu: sao chép file SQLite (WAL checkpoint trước) theo lịch; khôi phục = thay file khi tắt app. AI/FX lỗi không làm fail readiness.
- Bảo mật: CSP chặt, cookie HttpOnly SameSite=Strict, scrypt, log che bí mật, `<untrusted_user_input>` cho prompt AI.

## Kiểm thử

`npm run lint` (static + tsc strict), `npm test` (unit + service contract), `npm run test:e2e` (Playwright, cần cổng 3102).

## Giới hạn đã biết

- Kết nối Shopify/TikTok/Amazon/Ads OAuth chưa có (chỉ hợp đồng `CommerceConnector`).
- Job nền chạy đồng bộ trong request; chưa có worker riêng.
- SQLite một node; cần DB server nếu mở rộng ngang.
