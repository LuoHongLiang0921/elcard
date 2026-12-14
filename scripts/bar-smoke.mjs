import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const url = process.env.ELCARD_URL ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('favicon')) {
    errors.push(message.text());
  }
});

await page.goto(`${url}#/card/circle-garden`, { waitUntil: 'networkidle' });
await page.locator('.loading-veil').waitFor({ state: 'detached', timeout: 10000 });
await page.waitForTimeout(400);

const barBox = () => page.locator('.zoom-bar').boundingBox();
const resetButton = page.getByRole('button', { name: '复位工具条位置' });
const initial = await barBox();
assert.equal(await resetButton.isDisabled(), true, '默认位置时复位按钮应禁用');
console.log('✓ 默认工具条在右下角');

const grip = await page.locator('.zoom-grip').boundingBox();
await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
await page.mouse.down();
await page.mouse.move(grip.x + grip.width / 2 - 220, grip.y + grip.height / 2 - 140, {
  steps: 12,
});
await page.mouse.up();
await page.waitForTimeout(300);
const moved = await barBox();
assert.ok(Math.abs(moved.x - (initial.x - 220)) < 2, '工具条应随拖动横向移动');
assert.ok(Math.abs(moved.y - (initial.y - 140)) < 2, '工具条应随拖动纵向移动');
assert.equal(await resetButton.isEnabled(), true);
assert.ok(await page.evaluate(() => localStorage.getItem('elcard.zoom-bar.v1')), '应记住位置');
const alpha = await page.evaluate(() => {
  const canvas = document.querySelector('.paint-layer');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
  return count;
});
assert.equal(alpha, 0, '拖动工具条不应在画纸上留下笔迹');
console.log('✓ 拖动工具条，且不误触画布');

await page.reload({ waitUntil: 'networkidle' });
await page.locator('.loading-veil').waitFor({ state: 'detached', timeout: 10000 });
await page.waitForTimeout(500);
const restored = await barBox();
assert.ok(Math.abs(restored.x - moved.x) < 2 && Math.abs(restored.y - moved.y) < 2, '刷新后应恢复位置');
assert.equal(await resetButton.isEnabled(), true);
await page.getByRole('button', { name: '放大画卡' }).click();
await page.waitForTimeout(250);
assert.equal(await page.locator('.zoom-value').textContent(), '125%', '移动后缩放按钮仍应正常');
console.log('✓ 刷新后位置保留，缩放按钮仍可用');

await resetButton.click();
await page.waitForTimeout(300);
const reset = await barBox();
assert.ok(Math.abs(reset.x - initial.x) < 2 && Math.abs(reset.y - initial.y) < 2, '复位应回到右下角');
assert.equal(await resetButton.isDisabled(), true);
assert.equal(await page.evaluate(() => localStorage.getItem('elcard.zoom-bar.v1')), null);
console.log('✓ 复位工具条位置');

assert.deepEqual(errors, [], `页面出现错误: ${errors.join(' | ')}`);
console.log('\n工具条拖动全部通过');
await browser.close();
