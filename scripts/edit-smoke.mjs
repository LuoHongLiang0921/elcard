import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const url = process.env.ELCARD_URL ?? 'http://127.0.0.1:5173/';
const testImage = path.join(os.tmpdir(), 'elcard-edit-smoke.png');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('favicon')) {
    errors.push(message.text());
  }
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const dataUrl = await page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1600;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1200, 1600);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 14;
  ctx.strokeRect(70, 70, 1060, 1460);
  ctx.strokeRect(280, 650, 640, 560);
  ctx.beginPath();
  ctx.moveTo(280, 650);
  ctx.lineTo(600, 380);
  ctx.lineTo(920, 650);
  ctx.stroke();
  return canvas.toDataURL('image/png');
});
fs.writeFileSync(testImage, Buffer.from(dataUrl.split(',')[1], 'base64'));

const borderInk = (selector) =>
  page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const bandX = Math.floor(canvas.width * 0.06);
    const bandY = Math.floor(canvas.height * 0.06);
    let count = 0;
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (x > bandX && x < canvas.width - bandX && y > bandY && y < canvas.height - bandY) {
          continue;
        }
        if (data[(y * canvas.width + x) * 4 + 3] > 20) count += 1;
      }
    }
    return count;
  }, selector);

console.log('✓ 生成带黑框的测试线稿');

await page.getByRole('button', { name: '导入画卡' }).click();
await page.locator('input[type=file]').setInputFiles(testImage);
await page.waitForTimeout(900);
await page.locator('.import-check input').uncheck();
await page.waitForTimeout(700);
await page.locator('.import-settings .field input').fill('去边框测试');
await page.getByRole('button', { name: '导入并开始创作' }).click();
await page.waitForTimeout(1100);

await page.getByRole('button', { name: '编辑画卡线稿' }).click();
await page.waitForTimeout(1000);
assert.ok(await page.getByRole('dialog').isVisible(), '点击编辑后应打开编辑器');
const before = await borderInk('.edit-canvas');
console.log('边框像素（编辑前）:', before);

const box = await page.locator('.edit-preview').boundingBox();
await page.mouse.move(box.x + box.width * 0.08, box.y + box.height * 0.08);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.92, box.y + box.height * 0.92, { steps: 14 });
await page.mouse.up();
await page.getByRole('button', { name: '应用裁切' }).click();
await page.waitForTimeout(500);
const after = await borderInk('.edit-canvas');
console.log('边框像素（裁切后）:', after);
assert.ok(after < before * 0.2, '裁切后外圈边框像素应大幅减少');
await page.getByRole('button', { name: '保存线稿' }).click();
await page.waitForTimeout(1000);
assert.equal(await page.getByRole('dialog').count(), 0, '保存后编辑器应关闭');
assert.match(await page.locator('.toast').textContent(), /线稿已更新/);
console.log('✓ 裁切去掉黑框并保存');

await page.locator('.card-cell').filter({ hasText: '去边框测试' }).locator('.card-tile').click();
await page.waitForTimeout(1100);
const afterStudio = await borderInk('.lineart-layer');
console.log('边框像素（创作台线稿）:', afterStudio);
assert.ok(afterStudio < before * 0.2, '创作台应使用裁切后的线稿');

// 在编辑后的卡上填色并保存版本
const paper = await page.locator('.paper').boundingBox();
await page.getByRole('button', { name: '块涂', exact: true }).click();
await page.mouse.click(paper.x + paper.width * 0.5, paper.y + paper.height * 0.55);
await page.waitForTimeout(500);
const paintAlpha = await page.evaluate(() => {
  const canvas = document.querySelector('.paint-layer');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
  return count;
});
assert.ok(paintAlpha > 0, '编辑后的画卡应能块涂');
await page.getByRole('button', { name: '保存版本' }).click();
await page.locator('.modal').getByRole('button', { name: '保存', exact: true }).click();
await page.waitForTimeout(800);
assert.equal(await page.locator('.version-item').count(), 1);
console.log('✓ 编辑后仍可块涂、保存版本');

// 刷新后线稿与作品都在
await page.reload({ waitUntil: 'networkidle' });
await page.locator('.loading-veil').waitFor({ state: 'detached', timeout: 10000 });
await page.waitForTimeout(700);
assert.equal(await page.locator('.studio-title h1').textContent(), '去边框测试');
assert.equal(await page.locator('.version-item').count(), 1);
assert.ok((await borderInk('.lineart-layer')) < before * 0.2);
console.log('✓ 刷新后线稿与版本保留');

assert.deepEqual(errors, [], `页面出现错误: ${errors.join(' | ')}`);
console.log('\n画卡编辑链路全部通过');
await browser.close();
