import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = path.resolve('release/elcard.html');
if (!fs.existsSync(file)) {
  console.error('请先运行 npm run build:single');
  process.exit(1);
}

const html = fs.readFileSync(file, 'utf8');
assert.ok(html.includes('Third-party notices'), '单文件应包含第三方许可声明');
assert.ok(html.includes('MIT License'), '单文件应包含许可证文本');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
await page.waitForTimeout(1000);
assert.equal(await page.title(), '电子画卡 · ELCard');
assert.equal(await page.locator('.card-tile').count(), 2);
assert.equal(await page.locator('.storage-warning').count(), 0, 'Chrome 下 file:// 本地存储应可用');
await page.locator('.card-tile').first().click();
await page.waitForTimeout(1100);

const box = await page.locator('.paper').boundingBox();
await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(400);
const alpha = await page.evaluate(() => {
  const canvas = document.querySelector('.paint-layer');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
  return count;
});
assert.ok(alpha > 0, '单文件版本应能绘制');
await page.getByRole('button', { name: '保存版本' }).click();
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(700);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(900);
assert.equal(await page.locator('.version-item').count(), 1, '单文件版本刷新后版本应保留');
assert.equal(await page.locator('.storage-warning').count(), 0);
assert.deepEqual(errors, [], `页面出现错误: ${errors.join(' | ')}`);
console.log('✓ 单文件版：打开、绘制、保存版本、刷新恢复');
console.log('\n单文件版全部通过');
await browser.close();
