// Run with an installed Playwright or set PLAYWRIGHT_MODULE to its index.mjs.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
    : 'playwright'
);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {}),
});
const base = process.env.SMOKE_URL ?? 'http://127.0.0.1:3100';
const context = await browser.newContext({
  viewport: { width: 1536, height: 1100 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = async (name, fn) => {
  await fn();
  console.log(`PASS ${name}`);
};
const goto = async (tab) => {
  await page.goto(`${base}/?tab=${tab}`, { waitUntil: 'networkidle' });
};
await mkdir('test-results', { recursive: true });
try {
  await check('default workspace and desktop layout', async () => {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page
      .getByRole('heading', { name: 'Từ cơ hội đến quyết định có căn cứ.' })
      .waitFor();
    assert.equal(await page.getByRole('table').count(), 1);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth
      ),
      false
    );
    await page.screenshot({
      path: 'test-results/workspace-desktop.png',
      fullPage: true,
    });
  });
  await check('command palette keyboard navigation', async () => {
    await page.keyboard.press('Control+k');
    await page
      .getByRole('textbox', { name: 'Tìm lệnh hoặc sản phẩm' })
      .fill('MMO');
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'MMO Business Lab' }).waitFor();
    assert.ok(page.url().includes('tab=mmo'));
  });
  await check(
    'all module deep links render without runtime errors',
    async () => {
      for (const tab of [
        'overview',
        'marketing',
        'skus',
        'analytics',
        'forecast',
        'supply',
        'tax',
        'playbook',
        'sync',
        'finance',
        'mmo',
        'automation',
      ]) {
        await goto(tab);
        assert.ok(
          await page
            .getByRole('heading', { name: 'MarPilot Ultimate', exact: true })
            .count()
        );
        assert.ok((await page.locator('main').innerText()).length > 100);
      }
    }
  );
  await check('funnel edits and invalid sequence validation', async () => {
    await goto('marketing');
    const funnel = page
      .locator('section')
      .filter({
        has: page.getByRole('heading', { name: 'Marketing Funnel Analyzer' }),
      });
    assert.ok((await funnel.innerText()).includes('4.5%'));
    await funnel.getByLabel('Purchases', { exact: true }).fill('999999');
    await funnel.getByRole('alert').waitFor();
  });
  await check('manual ledger persists and calculates cash flow', async () => {
    await goto('finance');
    await page.getByLabel('Ngày', { exact: true }).fill('2026-12-06');
    await page.getByLabel('Dự án / cửa hàng').fill('Smoke Store');
    await page.getByLabel('Số tiền USD', { exact: true }).fill('125.50');
    await page.getByLabel('Mô tả', { exact: true }).fill('Smoke payout');
    await page.getByRole('button', { name: 'Thêm giao dịch' }).click();
    await page.getByText('Đã ghi giao dịch vào sổ thu chi.').waitFor();
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Smoke payout', { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('marpilot_ledger_v1')).entries[0]
            .amount
      ),
      125.5
    );
  });
  await check(
    'product import keeps supplied costs, rejects malformed data',
    async () => {
      await goto('sync');
      await page
        .locator('main input[type=file]')
        .setInputFiles({
          name: 'smoke.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(
            'Name,Price,COGS,fulfill,refPct,adsPct,returnEst,platform\nSmoke Product,50,0,0,0,0,0,Shopify'
          ),
        });
      await page
        .getByRole('heading', { name: 'Từ cơ hội đến quyết định có căn cứ.' })
        .waitFor();
      await page
        .getByRole('textbox', { name: 'Tìm trong workspace' })
        .fill('Smoke Product');
      await page
        .getByRole('button', { name: 'Smoke Product', exact: true })
        .waitFor();
      const imported = await page.evaluate(
        () => JSON.parse(localStorage.getItem('mmo_cmd_custom_skus_2026'))[0]
      );
      assert.equal(imported.cogs, 0);
      assert.equal(imported.fulfill, 0);
      await page.getByLabel('Giai đoạn sản phẩm').selectOption('3');
      await page.getByText('Chưa đủ điều kiện:', { exact: false }).waitFor();
        await page.getByRole('button', { name: 'Mở mô phỏng chi phí & quảng cáo' }).click();
        await page.locator('#calc-customs-value').fill('20');
        await page.getByTestId('unit-economics-results').getByText('$2.40', { exact: true }).waitFor();
        await page.getByTestId('unit-economics-results').getByText('$47.60', { exact: true }).waitFor();
        await page.keyboard.press('Escape');
      await goto('sync');
      await page
        .locator('main input[type=file]')
        .setInputFiles({
          name: 'bad.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('name,price\nBad,-20'),
        });
      await page
        .getByText('Cột price phải là số hữu hạn không âm.', { exact: true })
        .waitFor();
    }
  );
  await check('saved view and manual rules work', async () => {
    await goto('workspace');
    await page
      .getByRole('textbox', { name: 'Tìm trong workspace' })
      .fill('Smoke');
    await page
      .getByRole('textbox', { name: 'Tên góc nhìn' })
      .fill('Smoke View');
    await page.getByRole('button', { name: 'Lưu góc nhìn' }).click();
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Smoke View', exact: true }).click();
    assert.equal(
      await page
        .getByRole('textbox', { name: 'Tìm trong workspace' })
        .inputValue(),
      'Smoke'
    );
    await page.getByText('Nguồn hàng & đối thủ', { exact: false }).click();
    await page
      .getByLabel('Tên nhà cung cấp hoặc đối thủ')
      .fill('Smoke Supplier');
    await page
      .getByLabel('URL nguồn nghiên cứu')
      .fill('https://example.com/source');
    await page.getByLabel('Giá sản phẩm USD', { exact: true }).fill('12');
    await page
      .getByRole('button', { name: 'Lưu bản ghi', exact: true })
      .click();
    await page.getByText('Smoke Supplier', { exact: true }).waitFor();
    await goto('automation');
    await page.getByRole('button', { name: /Chạy kiểm tra/ }).click();
    await page.getByText('Ảnh chụp tại', { exact: false }).waitFor();
  });
  await check('backup restores ledger, products and saved views', async () => {
    await goto('sync');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Tải xuống Backup JSON' }).click();
    const download = await downloading;
    const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
    assert.equal(backup.schemaVersion, 2);
    assert.equal(backup.workspace.ledger.entries[0].amount, 125.5);
    assert.equal(backup.workspace.research[0].name, 'Smoke Supplier');
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page
      .locator('main input[type=file]')
      .setInputFiles({
        name: 'restore.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(backup)),
      });
    await page
      .getByText(
        'Đã khôi phục danh mục, theo dõi, sổ thu chi, quy tắc và góc nhìn.',
        { exact: true }
      )
      .waitFor();
    await goto('finance');
    await page.getByText('Smoke payout', { exact: true }).waitFor();
  });
  await check('mobile workspace and empty state', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await goto('workspace');
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth
      ),
      false
    );
    await page.screenshot({
      path: 'test-results/workspace-mobile.png',
      fullPage: true,
    });
    await page
      .getByRole('textbox', { name: 'Tìm trong workspace' })
      .fill('no-such-product-xyz');
    await page
      .getByText('Không có sản phẩm phù hợp.', { exact: false })
      .waitFor();
  });
  await check('dark theme restores on reload', async () => {
    await page.evaluate(() => localStorage.setItem('mmo_theme_2026', 'dark'));
    await goto('workspace');
    assert.equal(
      await page
        .locator('html')
        .getAttribute('class')
        .then((value) => value.includes('dark')),
      true
    );
    await page.screenshot({
      path: 'test-results/workspace-dark.png',
      fullPage: true,
    });
  });
  await check(
    'AI API rejects malformed and cross-origin requests',
    async () => {
      const invalid = await context.request.post(`${base}/api/ai`, {
        data: null,
        headers: { 'content-type': 'application/json' },
      });
      assert.equal(invalid.status(), 400);
      const crossOrigin = await context.request.post(`${base}/api/ai`, {
        data: { action: 'test' },
        headers: { origin: 'https://untrusted.example' },
      });
      assert.equal(crossOrigin.status(), 403);
    }
  );
  assert.deepEqual(errors, []);
  console.log('PASS no browser runtime errors');
} finally {
  await browser.close();
}
