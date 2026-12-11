import { expect, test } from '@playwright/test';

test('health, readiness, version and CSP headers are served', async ({
  request,
}) => {
  const live = await request.get('/api/health/live');
  expect(live.status()).toBe(200);
  const ready = await request.get('/api/health/ready');
  expect(ready.status()).toBe(200);
  const version = await request.get('/api/version');
  expect((await version.json()).name).toBe('marpilot');
  const root = await request.get('/');
  const csp = root.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  const scriptSrc =
    csp
      .split(';')
      .find((d) => d.trim().startsWith('script-src')) ?? '';
  expect(scriptSrc).toContain("'nonce-");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
});

test('business API rejects anonymous access', async ({ request }) => {
  const res = await request.get('/api/v1/workspaces');
  expect(res.status()).toBe(401);
});

test('finance period lock blocks new entries and offers reversal', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (/content security policy/i.test(m.text())) errors.push(m.text());
  });
  await page.goto('/?tab=finance');
  await page.getByLabel('Khóa sổ đến hết tháng').fill('2026-01');
  await page.getByLabel('Ngày').fill('2026-01-10');
  await page.getByLabel('Dự án / cửa hàng').fill('Shop');
  await page.getByLabel('Số tiền USD').fill('10');
  await page.getByLabel('Mô tả').fill('Late entry');
  await page.getByRole('button', { name: 'Thêm giao dịch' }).click();
  await expect(page.getByText(/đã khóa sổ/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('tax evaluator reports Unknown until required inputs exist', async ({
  page,
}) => {
  await page.goto('/?tab=tax');
  await expect(page.getByText('Kết luận: UNKNOWN')).toBeVisible();
  await page.getByPlaceholder('3924.10').fill('3924.10');
  await page.getByPlaceholder('CN').fill('CN');
  await page.locator('main input[type=date]').first().fill('2026-12-01');
  await expect(page.getByText('Kết luận: ESTIMATE')).toBeVisible();
});

test('import wizard maps columns and previews valid rows', async ({ page }) => {
  await page.goto('/?tab=sync');
  await page
    .getByRole('button', { name: 'Mở Trình thuật sĩ Import 5 bước' })
    .click();
  await page.getByLabel('Nội dung CSV hoặc JSON cho Import Wizard').fill(
    'item_title,retail_price,curr\n"Bamboo Organizer",68,CAD'
  );
  await page.getByRole('button', { name: /Tiếp tục Ánh xạ Cột/ }).click();
  await page.getByRole('button', { name: /Chạy Kiểm lỗi Dry-Run/ }).click();
  await expect(page.getByText('Dòng hợp lệ')).toBeVisible();
});
