import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function seedLegacy(page: Page, key: string, value: unknown) {
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(`seeded:${key}`)) {
        localStorage.setItem(key, JSON.stringify(value));
        localStorage.setItem(`seeded:${key}`, '1');
      }
    },
    { key, value }
  );
}
async function stored(page: Page, key: string) {
  return page.evaluate(
    (key) =>
      new Promise<unknown>((resolve, reject) => {
        const request = indexedDB.open('marpilot-workspace', 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result,
            tx = db.transaction('records', 'readonly');
          const record = tx.objectStore('records').get(key);
          record.onsuccess = () => resolve(record.result?.value);
          record.onerror = () => reject(record.error);
          tx.oncomplete = () => db.close();
        };
      }),
    key
  );
}
const item = (id: string) => ({
  id,
  date: '2026-12-06',
  project: 'Audit',
  description: id,
  type: 'income',
  amount: 1,
  reconciled: false,
});
async function fillEntry(page: Page, description: string, amount = '10') {
  await expect(
    page.getByRole('button', { name: 'Thêm giao dịch', exact: true })
  ).toBeEnabled();
  await page.getByLabel('Ngày', { exact: true }).fill('2026-12-06');
  await page.getByLabel('Dự án / cửa hàng').fill('Audit');
  await page.getByLabel('Số tiền USD', { exact: true }).fill(amount);
  await page.getByLabel('Mô tả', { exact: true }).fill(description);
}

test('all modules render; URLs with repeated params no longer return 500', async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const tab of [
    'workspace',
    'overview',
    'finance',
    'marketing',
    'skus',
    'analytics',
    'forecast',
    'mmo',
    'automation',
    'supply',
    'tax',
    'playbook',
    'sync',
  ]) {
    await page.goto(`/?tab=${tab}`);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('main')).not.toContainText('Đang mở phân hệ…');
    await expect(
      page.getByRole('heading', { name: 'Phân hệ gặp lỗi hiển thị' })
    ).toHaveCount(0);
  }
  for (const query of [
    '?region=US&region=EU',
    '?tab=finance&tab=mmo',
    '?tab=unknown',
  ])
    expect((await request.get('/' + query)).status()).toBe(200);
  expect(errors).toEqual([]);
});

test('two tabs add concurrently without overwriting, and changes broadcast to both views', async ({
  page,
  context,
}) => {
  await seedLegacy(page, 'marpilot_ledger_v1', {
    openingBalance: 0,
    entries: [item('baseline')],
  });
  await page.goto('/?tab=finance');
  const second = await context.newPage();
  await second.goto('/?tab=finance');
  await Promise.all([fillEntry(page, 'From A'), fillEntry(second, 'From B')]);
  await Promise.all([
    page.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click(),
    second.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click(),
  ]);
  await expect(page.getByText('From B', { exact: true })).toBeVisible();
  await expect(second.getByText('From A', { exact: true })).toBeVisible();
  expect(
    ((await stored(page, 'marpilot_ledger_v1')) as { entries: unknown[] })
      .entries
  ).toHaveLength(3);
});

test('invalid stored data stays quarantined and remains available in the raw recovery download', async ({
  page,
}) => {
  const broken = {
    openingBalance: 0,
    entries: [item('valid'), { ...item('invalid'), amount: 'bad' }],
  };
  await seedLegacy(page, 'marpilot_ledger_v1', broken);
  await page.goto('/?tab=finance');
  await expect(page.getByText(/Bản gốc được giữ để phục hồi/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Thêm giao dịch', exact: true })
  ).toBeDisabled();
  const downloading = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Xuất dữ liệu gốc để phục hồi' })
    .click();
  const file = await downloading;
  const raw = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(JSON.parse(raw.legacy.marpilot_ledger_v1)).toEqual(broken);
  await page.reload();
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('marpilot_ledger_v1')!)
    )
  ).toEqual(broken);
});

test('10000 existing entries stay intact after reload and only a page of rows is rendered', async ({
  page,
}) => {
  await seedLegacy(page, 'marpilot_ledger_v1', {
    openingBalance: 0,
    entries: Array.from({ length: 10000 }, (_, i) => item(String(i))),
  });
  await page.goto('/?tab=finance');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await expect(
    page.getByRole('button', { name: 'Thêm giao dịch', exact: true })
  ).toBeDisabled();
  expect(
    ((await stored(page, 'marpilot_ledger_v1')) as { entries: unknown[] })
      .entries
  ).toHaveLength(10000);
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(50);
  expect(
    ((await stored(page, 'marpilot_ledger_v1')) as { entries: unknown[] })
      .entries
  ).toHaveLength(10000);
});

test('delete and undo persist the exact ledger record', async ({ page }) => {
  await page.goto('/?tab=finance');
  await fillEntry(page, 'Undo sample', '12.50');
  await page
    .getByRole('button', { name: 'Thêm giao dịch', exact: true })
    .click();
  const row = page.getByRole('row').filter({ hasText: 'Undo sample' });
  await row.getByRole('button', { name: 'Xóa', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Hoàn tác', exact: true })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Undo sample' })
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('row').filter({ hasText: 'Undo sample' })
  ).toBeVisible();
});

test('command navigation survives reload and browser Back', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Từ cơ hội đến quyết định có căn cứ.' })
  ).toBeVisible();
  await page.keyboard.press('Control+k');
  await page
    .getByRole('textbox', { name: 'Tìm lệnh hoặc sản phẩm' })
    .fill('MMO');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'MMO Business Lab' })
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'Từ cơ hội đến quyết định có căn cứ.' })
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Từ cơ hội đến quyết định có căn cứ.' })
  ).toBeVisible();
});

test('modal moves focus, traps Tab, restores focus, and dropdown supports arrow navigation', async ({
  page,
}) => {
  await page.goto('/');
  const open = page.getByRole('button', {
    name: 'Mở mô phỏng chi phí & quảng cáo',
  });
  await open.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement)
      )
    ).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  const navigation = page.getByRole('button', {
    name: 'Chọn phân hệ hiển thị',
  });
  await navigation.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(navigation).not.toContainText('Command Center');
});

test('mobile product details open as a short modal rather than after the entire list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('tbody tr').first().getByRole('button').first().click();
  const details = page.getByRole('dialog', { name: 'Chi tiết sản phẩm' });
  await expect(details).toBeVisible();
  const rect = await details.boundingBox();
  expect(rect!.y).toBeGreaterThanOrEqual(0);
  expect(rect!.height).toBeLessThanOrEqual(844);
  await details.getByRole('button', { name: 'Đóng chi tiết' }).click();
  await expect(details).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390
  );
  await page.screenshot({
    path: 'test-results/mobile-workspace.png',
    fullPage: true,
  });
});

test('backup v3 restores into a new browser context and clears explicit null sections', async ({
  page,
  browser,
}) => {
  await page.goto('/?tab=finance');
  await fillEntry(page, 'Backup sample', '125.50');
  await page
    .getByRole('button', { name: 'Thêm giao dịch', exact: true })
    .click();
  await expect(page.getByText('Backup sample', { exact: true })).toBeVisible();
  await page.goto('/?tab=sync');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải xuống Backup JSON' }).click();
  const file = await downloading;
  const payload = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(payload.schemaVersion).toBe(3);
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  try {
    await other.goto('http://127.0.0.1:3102/?tab=sync');
    await other.locator('main input[type=file]').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(payload)),
    });
    await expect(
      other.getByText(/Đã khôi phục toàn bộ snapshot/)
    ).toBeVisible();
    await other.goto('http://127.0.0.1:3102/?tab=finance');
    await expect(
      other.getByText('Backup sample', { exact: true })
    ).toBeVisible();
    payload.snapshot.ledger = null;
    await other.goto('http://127.0.0.1:3102/?tab=sync');
    await other.locator('main input[type=file]').setInputFiles({
      name: 'empty.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(payload)),
    });
    await expect(
      other.getByText(/Đã khôi phục toàn bộ snapshot/)
    ).toBeVisible();
    await other.goto('http://127.0.0.1:3102/?tab=finance');
    await expect(
      other.getByText('Chưa có giao dịch trong phạm vi này.')
    ).toBeVisible();
  } finally {
    await fresh.close();
  }
});

test('non-USD imports are rejected and aggregate Ads with more conversions than clicks are accepted', async ({
  page,
}) => {
  await page.goto('/?tab=sync');
  await page.locator('main input[type=file]').setInputFiles({
    name: 'cad.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,price,currency\nCAD product,100,CAD'),
  });
  await expect(page.getByText(/Tiền tệ CAD chưa được hỗ trợ/)).toBeVisible();
  await page.locator('main input[type=file]').setInputFiles({
    name: 'ads.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'spend,clicks,purchases,revenue,currency\n10,1,2,100,USD'
    ),
  });
  await expect(
    page.getByRole('heading', { name: 'Marketing Funnel Analyzer' })
  ).toBeVisible();
  await expect(
    page.getByText(/Đây là sự kiện quảng cáo tổng hợp/)
  ).toBeVisible();
});

test('AI remains locked without production quota and rejects untrusted origins', async ({
  request,
}) => {
  const valid = await request.post('/api/ai', {
    headers: { origin: 'http://127.0.0.1:3102' },
    data: { action: 'test' },
  });
  expect(valid.status()).toBe(503);
  const cross = await request.post('/api/ai', {
    headers: { origin: 'https://untrusted.example' },
    data: { action: 'test' },
  });
  expect(cross.status()).toBe(403);
  const missing = await request.post('/api/ai', { data: { action: 'test' } });
  expect(missing.status()).toBe(403);
});

test('rapid review typing persists without losing characters; simulated products remain gated and reviews stay market scoped', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/?tab=workspace&region=US');
  const note = page.getByRole('textbox', { name: 'Ghi chú kiểm chứng' });
  await expect(note).toBeEditable();
  const text = 'Rapid typing: supplier quote and safety evidence 12345';
  await note.pressSequentially(text);
  await expect(note).toHaveValue(text);
  await page.getByRole('button', { name: 'Đánh giá rủi ro sản phẩm' }).click();
  await page
    .getByRole('option', { name: 'Người dùng đã rà soát', exact: true })
    .click();
  await page.getByRole('button', { name: 'Giai đoạn sản phẩm' }).click();
  await page
    .getByRole('option', { name: '4. Thử nghiệm', exact: true })
    .click();
  await expect(
    page.getByText(/Chưa đủ điều kiện: cần dữ liệu đầy đủ/)
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Giai đoạn sản phẩm' })
  ).toContainText('1. Khám phá');
  await page.reload();
  await expect(note).toHaveValue(text);
  await page.goto('/?tab=workspace&region=EU');
  await expect(note).toHaveValue('');
});
